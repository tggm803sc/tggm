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

test('Maps trip summaries enforce operator approval in the relay, including legacy tasks',async(t)=>{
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
    await t.test('client and master cannot submit approval=false',async()=>{
      for(const token of [phone,master]){
        const result=await api('/v1/tasks',token,'POST',envelope(false));
        assert.equal(result.status,403);
        assert.equal(result.data.error,'approval_required_by_policy');
      }
      const missing=envelope();delete missing.approval;
      assert.notEqual((await api('/v1/tasks',phone,'POST',missing)).status,201);
    });
    await t.test('scoped phone may submit but cannot approve or claim blocked task',async()=>{
      const input=envelope();
      const result=await api('/v1/tasks',phone,'POST',input);
      assert.equal(result.status,201);
      assert.equal(result.data.task.status,'blocked');
      const route='/v1/tasks/'+input.task_id;
      assert.equal((await api(route+'/approve',phone,'POST',{actor:'phone'})).status,403);
      assert.equal((await api(route+'/claim',phone,'POST',{adapter_id:adapter})).status,409);
      assert.equal((await api(route,phone)).data.task.status,'blocked');
      const approved=await api(route+'/approve',master,'POST',{actor:'test-operator'});
      assert.equal(approved.status,200);
      assert.equal(approved.data.task.approval.approved,true);
      assert.equal((await api(route+'/claim',phone,'POST',{adapter_id:adapter})).status,200);
    });
    await t.test('legacy queued unapproved Maps task cannot be claimed until explicit approval',async()=>{
      const input=envelope();
      const result=await api('/v1/tasks',phone,'POST',input);
      assert.equal(result.status,201);
      const task=result.data.task;
      task.status='queued';task.approval.required=false;
      await fs.writeFile(path.join(temp,'core','tasks',task.task_id+'.json'),JSON.stringify(task));
      const route='/v1/tasks/'+task.task_id;
      const claim=await api(route+'/claim',phone,'POST',{adapter_id:adapter});
      assert.equal(claim.status,403);
      assert.equal(claim.data.error,'task_approval_required');
      const approved=await api(route+'/approve',master,'POST',{actor:'test-operator'});
      assert.equal(approved.status,200);
      assert.equal(approved.data.task.approval.required,true);
      assert.equal((await api(route+'/claim',phone,'POST',{adapter_id:adapter})).status,200);
    });
    await t.test('legacy running unapproved Maps task cannot renew lease or report success',async()=>{
      const input=envelope();
      const result=await api('/v1/tasks',phone,'POST',input);
      const task=result.data.task;
      task.status='running';task.approval.required=false;task.claimed_by=adapter;
      task.claim_id=crypto.randomUUID();task.lease_expires_at=new Date(Date.now()+60000).toISOString();
      await fs.writeFile(path.join(temp,'core','tasks',task.task_id+'.json'),JSON.stringify(task));
      const route='/v1/tasks/'+task.task_id;
      assert.equal((await api(route+'/heartbeat',phone,'POST',{claim_id:task.claim_id})).status,403);
      assert.equal((await api(route+'/status',phone,'POST',{status:'succeeded',claim_id:task.claim_id,evidence:[{type:'synthetic'}]})).status,403);
    });
    await t.test('cross-project or credential admin calls remain forbidden',async()=>{
      const input={...envelope(),project_id:'another-project'};
      assert.equal((await api('/v1/tasks',phone,'POST',input)).status,403);
      assert.equal((await api('/v1/credentials',phone)).status,403);
    });
  }finally{
    if(child.exitCode===null){child.kill();await once(child,'exit');}
    await fs.rm(temp,{recursive:true,force:true});
  }
});
