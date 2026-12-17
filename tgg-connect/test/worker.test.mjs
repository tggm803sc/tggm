import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {generateMasterToken} from '../master-token.mjs';
import {uploadFile} from '../client.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function freePort(){
  const server=net.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
async function waitFor(url,child){
  for(let i=0;i<80;i++){
    if(child.exitCode!==null)throw new Error('relay_exited_before_ready');
    try{if((await fetch(url+'/health')).ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error('relay_start_timeout');
}
async function api(url,token,route,options={}){
  const response=await fetch(url+route,{...options,headers:{authorization:'Bearer '+token,...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'http_'+response.status);
  return data;
}

test('TGG CONNECT worker claims and completes an allowlisted artifact verification task',async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-worker-test-'));
  const port=await freePort();
  const master=generateMasterToken();
  const url='http://127.0.0.1:'+port;
  const data=path.join(temp,'data');
  const server=spawn(process.execPath,[path.join(ROOT,'server.mjs')],{
    env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_TOKEN:master,TGG_CONNECT_DATA:data,TGG_SOURCE_URL:'http://127.0.0.1:1',TGG_PROJECTS_URL:'http://127.0.0.1:1'},
    stdio:['ignore','pipe','pipe']
  });
  let serverError='';server.stderr.on('data',chunk=>serverError+=chunk);
  let worker=null;
  try{
    await waitFor(url,server).catch(error=>{throw new Error(error.message+' '+serverError);});
    const credential=await api(url,master,'/v1/credentials',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({adapter_id:'tgg-relay',scopes:['tasks:read','tasks:write','artifacts:read'],projects:['tgg-connect-test']})
    });
    const adapterToken=credential.token;
    const artifact=path.join(temp,'verify.bin');
    await fs.writeFile(artifact,Buffer.from('worker verifies this exact TGG artifact'));
    const transfer=await uploadFile({baseUrl:url,token:master,filePath:artifact,projectId:'tgg-connect-test',source:'test',destination:'worker'});
    const taskId=crypto.randomUUID();
    const taskInput={
      schema:'tgg.connect.task.v1',task_id:taskId,created_at:new Date().toISOString(),
      requested_by:'worker-test',project_id:'tgg-connect-test',operation:'artifact.verify',
      target_adapter:'tgg-relay',inputs:{transfer_id:transfer.id},
      approval:{required:false,policy:'non-mutating-verification'},idempotency_key:'worker-verify-'+transfer.id
    };
    const created=await api(url,master,'/v1/tasks',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(taskInput)
    });
    assert.equal(created.task.status,'queued');
    // Fill the worker's entire polling window with newer, ineligible tasks.
    for(let index=0;index<100;index++){
      const otherProject=index%3===0;
      const otherAdapter=index%3===1;
      await api(url,master,'/v1/tasks',{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({
          ...taskInput,
          task_id:crypto.randomUUID(),
          created_at:new Date(Date.parse(created.task.created_at)+index+1).toISOString(),
          project_id:otherProject?'other-project':created.task.project_id,
          target_adapter:otherAdapter?'freebuff':'tgg-relay',
          operation:otherProject?'artifact.verify':'artifact.download',
          idempotency_key:'ineligible-'+index
        })
      });
    }

    const scopedList=await api(url,adapterToken,'/v1/tasks?status=queued&operation=artifact.verify&limit=1');
    assert.deepEqual(scopedList.tasks.map(task=>task.task_id),[taskId]);

    const masterList=await api(url,master,'/v1/tasks?target_adapter=freebuff&operation=artifact.download&limit=1');
    assert.equal(masterList.tasks.length,1);
    assert.equal(masterList.tasks[0].target_adapter,'freebuff');

    const mismatchedAdapter=await api(url,adapterToken,'/v1/tasks?target_adapter=freebuff');
    assert.deepEqual(mismatchedAdapter.tasks,[]);
    worker=spawn(process.execPath,[path.join(ROOT,'worker.mjs')],{
      env:{...process.env,TGG_CONNECT_URL:url,TGG_CONNECT_TOKEN:adapterToken,TGG_CONNECT_WORKER_ADAPTER:'tgg-relay',TGG_CONNECT_WORKER_OPERATIONS:'artifact.verify',TGG_CONNECT_POLL_MS:'500',TGG_CONNECT_WORKER_ONCE:'1'},
      stdio:['ignore','pipe','pipe']
    });
    let workerError='';worker.stderr.on('data',chunk=>workerError+=chunk);
    let completed=null;
    for(let i=0;i<100;i++){
      const status=await api(url,master,'/v1/tasks/'+taskId);
      if(status.task.status==='succeeded'){completed=status.task;break;}
      if(status.task.status==='failed')throw new Error('worker task failed: '+status.task.error+' '+workerError);
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert.ok(completed,'worker did not complete task '+workerError);
    await new Promise((resolve,reject)=>{if(worker.exitCode!==null)return resolve();const timer=setTimeout(()=>reject(new Error('one-shot worker did not exit')),3000);timer.unref();worker.once('exit',()=>{clearTimeout(timer);resolve();});});
    assert.equal(completed.outputs.verified,true);
    assert.equal(completed.outputs.sha256,transfer.sha256);
    assert.equal(completed.evidence[0].type,'artifact.sha256');
    assert.equal(completed.attempts,1);
    assert.equal(completed.claim_id,null);
  }finally{
    if(worker){worker.kill('SIGTERM');await new Promise(resolve=>{if(worker.exitCode!==null)return resolve();const timer=setTimeout(resolve,1000);timer.unref();worker.once('exit',()=>{clearTimeout(timer);resolve();});});}
    server.kill('SIGTERM');
    await new Promise(resolve=>{if(server.exitCode!==null)return resolve();const timer=setTimeout(resolve,1000);timer.unref();server.once('exit',()=>{clearTimeout(timer);resolve();});});
    await fs.rm(temp,{recursive:true,force:true});
  }
});
