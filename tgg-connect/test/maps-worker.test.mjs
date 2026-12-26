import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const adapter='tgg-maps-2027',project='tgg-maps-android';
const operation='maps.trip.summary';

async function freePort(){
  const server=net.createServer();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
async function waitFor(url,child){
  for(let i=0;i<80;i++){
    if(child.exitCode!==null)throw Error('relay exited before ready');
    try{if((await fetch(url+'/health')).ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('relay startup timeout');
}

test('Maps worker acknowledges only approved summaries',async(t)=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-maps-approval-'));
  const port=await freePort(),base='http://127.0.0.1:'+port;
  const master=crypto.randomBytes(32).toString('hex');
  const child=spawn(process.execPath,[path.join(ROOT,'server.mjs')],{
    env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_TOKEN:master,TGG_CONNECT_DATA:temp,TGG_SOURCE_URL:'http://127.0.0.1:1',TGG_PROJECTS_URL:'http://127.0.0.1:1'},
    stdio:['ignore','ignore','pipe']
  });
  let stderr='';child.stderr.on('data',chunk=>stderr+=chunk);
  async function api(route,token,method='GET',body){
    const response=await fetch(base+route,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    return {status:response.status,data:await response.json()};
  }
  function envelope(required=true){
    const id=crypto.randomUUID();
    return {schema:'tgg.connect.task.v1',task_id:id,created_at:new Date().toISOString(),requested_by:adapter,project_id:project,operation,target_adapter:adapter,inputs:{summary:'Synthetic test only'},approval:{required,policy:'operator'},idempotency_key:'maps-test-'+id};
  }
  try{
    await waitFor(base,child).catch(e=>{throw Error(e.message+' '+stderr);});
    assert.equal((await api('/v1/adapters',master,'POST',{schema:'tgg.connect.adapter.v1',adapter_id:adapter,display_name:'TGG Maps 2027',version:'2027.1.0',runtime:'android',capabilities:[operation],auth_modes:['scoped-adapter-token'],scopes:['project:'+project],limits:{}})).status,201);
    const issued=await api('/v1/credentials',master,'POST',{adapter_id:adapter,scopes:['registry:read','tasks:read','tasks:write'],projects:[project]});
    assert.equal(issued.status,201);
    const phone=issued.data.token;
    const workerCredential=await api('/v1/credentials',master,'POST',{adapter_id:adapter,scopes:['tasks:read','tasks:write'],projects:[project]});
    assert.equal(workerCredential.status,201);
    const workerToken=workerCredential.data.token;
    async function runWorker(operations){
      const worker=spawn(process.execPath,[path.join(ROOT,'worker.mjs'),'--once'],{
        env:{...process.env,TGG_CONNECT_URL:base,TGG_CONNECT_TOKEN:workerToken,TGG_CONNECT_WORKER_ADAPTER:adapter,TGG_CONNECT_WORKER_OPERATIONS:operations,TGG_CONNECT_WORKER_MAX_PER_CYCLE:'4'},
        stdio:['ignore','pipe','pipe']
      });
      let output='';
      worker.stdout.on('data',chunk=>output+=chunk);
      worker.stderr.on('data',chunk=>output+=chunk);
      const [code]=await once(worker,'close');
      assert.equal(code,0,output);
      assert.ok(!output.includes('Synthetic test only'),'Worker must not log the summary');
      return output;
    }
    async function get(input){return (await api('/v1/tasks/'+input.task_id,phone)).data.task;}
    const input=envelope();
    assert.equal((await api('/v1/tasks',phone,'POST',input)).status,201);
    await t.test('blocked task stays blocked even with operation enabled',async()=>{
      await runWorker(operation);
      assert.equal((await get(input)).status,'blocked');
    });
    await t.test('operation is explicit opt-in after operator approval',async()=>{
      assert.equal((await api('/v1/tasks/'+input.task_id+'/approve',master,'POST',{actor:'test-operator'})).status,200);
      await runWorker('artifact.verify');
      assert.equal((await get(input)).status,'queued');
    });
    await t.test('approved summary completes with minimal acknowledgement evidence',async()=>{
      const output=await runWorker(operation);
      assert.ok(output.includes('task succeeded: '+input.task_id),output);
      const actual=await get(input);
      assert.equal(actual.status,'succeeded');
      const sha256=crypto.createHash('sha256').update(input.inputs.summary).digest('hex');
      assert.deepEqual(actual.outputs,{acknowledged:true,bytes:Buffer.byteLength(input.inputs.summary),sha256,route_verified:false});
      assert.ok(actual.evidence.some(item=>item.type==='maps.trip.summary.received'&&item.sha256===sha256));
      assert.ok(!JSON.stringify(actual.outputs).includes(input.inputs.summary));
    });
    await t.test('malformed summary fails without false success',async()=>{
      const bad=envelope();bad.inputs.summary='   ';
      assert.equal((await api('/v1/tasks',phone,'POST',bad)).status,201);
      assert.equal((await api('/v1/tasks/'+bad.task_id+'/approve',master,'POST',{actor:'test-operator'})).status,200);
      await runWorker(operation);
      assert.equal((await get(bad)).status,'failed');
    });
  }finally{
    if(child.exitCode===null){child.kill();await once(child,'exit');}
    await fs.rm(temp,{recursive:true,force:true});
  }
});
