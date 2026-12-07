import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStudioCloud} from '../studio-cloud/server.mjs';

const token='test-token-'.padEnd(40,'x');

async function start(dir){
  const app=createStudioCloud({queuePath:join(dir,'queue.json'),workersPath:join(dir,'workers.json'),token});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  return {app,base};
}

async function call(base,path,{method='GET',body,auth=true}={}){
  const response=await fetch(base+path,{method,headers:{...(auth?{Authorization:`Bearer ${token}`} : {}),...(!auth?{}:{'Content-Type':'application/json'})},body:body?JSON.stringify(body):undefined});
  return {status:response.status,json:await response.json()};
}

test('studio cloud authenticates, queues work, tracks workers and survives restart',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-studio-'));
  try{
    const first=await start(dir);
    try{
      const health=await call(first.base,'/health',{auth:false});
      assert.equal(health.status,200);
      assert.equal(health.json.status,'ok');
      assert.equal(health.json.workerConnected,false);
      assert.equal((await call(first.base,'/status',{auth:false})).status,401);
      assert.equal((await call(first.base,'/status',{auth:false})).json.error,'Unauthorized');

      const registered=await call(first.base,'/workers/register',{method:'POST',body:{id:'studio-test',capabilities:['ollama','model-probe']}});
      assert.equal(registered.status,200);
      assert.equal(registered.json.worker.online,true);

      assert.equal((await call(first.base,'/jobs/enqueue',{method:'POST',body:{id:'probe',type:'model-probe',priority:5,payload:{prompt:'hello'}}})).status,200);
      assert.equal((await call(first.base,'/jobs/enqueue',{method:'POST',body:{id:'probe',type:'model-probe'}})).status,200);

      const claimed=await call(first.base,'/jobs/claim',{method:'POST',body:{worker:'studio-test',ttl:60000}});
      assert.equal(claimed.json.job.id,'probe');
      assert.equal(claimed.json.job.attempt,1);
      const afterClaim=await call(first.base,'/status');
      assert.deepEqual(afterClaim.json.workers[0].capabilities,['ollama','model-probe'],'claiming preserves registered capabilities');
      assert.equal((await call(first.base,'/jobs/log',{method:'POST',body:{id:'probe',worker:'studio-test',attempt:1,line:'model started'}})).json.logs,1);

      const finished=await call(first.base,'/jobs/finish',{method:'POST',body:{id:'probe',worker:'studio-test',attempt:1,evidence:{kind:'model-probe',tests:'not-applicable',build:'not-applicable',review:'passed'}}});
      assert.equal(finished.json.job.status,'review');

      const status=await call(first.base,'/status');
      assert.equal(status.json.total,1,'duplicate enqueue did not create a second job');
      assert.equal(status.json.counts.review,1);
      assert.equal(status.json.workerConnected,true);
      const detail=await call(first.base,'/jobs/probe');
      assert.equal(detail.status,200);
      assert.equal(detail.json.job.evidence.review,'passed');
      assert.equal(detail.json.job.logs[0].line,'model started','job logs are retained with the evidence');
    }finally{await new Promise(resolve=>first.app.server.close(resolve));}

    const second=await start(dir);
    try{
      const status=await call(second.base,'/status');
      assert.equal(status.json.total,1,'queue survives restart');
      assert.equal(status.json.jobs[0].status,'review');
      assert.equal(status.json.workers[0].id,'studio-test','worker registry survives restart');
    }finally{await new Promise(resolve=>second.app.server.close(resolve));}
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('a failed job can be requeued and reclaimed with a higher attempt',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-studio-retry-'));
  try{
    const {app,base}=await start(dir);
    try{
      await call(base,'/workers/register',{method:'POST',body:{id:'studio-test'}});
      await call(base,'/jobs/enqueue',{method:'POST',body:{id:'retry-me',type:'model-probe'}});
      const first=await call(base,'/jobs/claim',{method:'POST',body:{worker:'studio-test',ttl:60000}});
      assert.equal(first.json.job.attempt,1);
      const requeued=await call(base,'/jobs/requeue',{method:'POST',body:{id:'retry-me',worker:'studio-test',attempt:1,error:'probe failed'}});
      assert.equal(requeued.json.job.status,'queued');
      assert.equal(requeued.json.job.lastError,'probe failed');
      const second=await call(base,'/jobs/claim',{method:'POST',body:{worker:'studio-test',ttl:60000}});
      assert.equal(second.json.job.attempt,2);
      assert.equal((await call(base,'/jobs/claim',{method:'POST',body:{worker:'studio-test'}})).json.job,null);
      assert.equal((await call(base,'/jobs/log',{auth:false,method:'POST',body:{}})).status,401);
    }finally{await new Promise(resolve=>app.server.close(resolve));}
  }finally{await rm(dir,{recursive:true,force:true});}
});
