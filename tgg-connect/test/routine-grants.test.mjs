import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {uploadFile} from '../client.mjs';
import {createRoutineGrants} from '../routine-grants.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function reserve(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
const master='synthetic-routine-owner-only-'.padEnd(48,'x');
async function boot(temp,enabled='1'){
 const port=await reserve(),url='http://127.0.0.1:'+port,server=spawn(process.execPath,[path.join(ROOT,'server.mjs')],{env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_TOKEN:master,TGG_CONNECT_DATA:temp,TGG_ROUTINE_GRANTS:enabled,TGG_SKYDRIVE_PASSWORD:'',TGG_CONTROL_REVIEW:'',TGG_SOURCE_URL:'http://127.0.0.1:1',TGG_PROJECTS_URL:'http://127.0.0.1:1'},stdio:['ignore','pipe','pipe']});
 let errors='';server.stderr.on('data',x=>errors+=x);
 for(let i=0;i<100;i++){try{if((await fetch(url+'/health')).ok)return {server,url};}catch{}if(server.exitCode!==null)throw Error(errors);await new Promise(r=>setTimeout(r,50));}
 server.kill();throw Error('startup timeout');
}
async function stop(child){if(!child||child.exitCode!==null)return;const done=new Promise(r=>child.once('exit',r));child.kill();await done;}
async function call(url,token,route,body,expect=200,method=body===undefined?'GET':'POST'){
 const r=await fetch(url+route,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const result=await r.json();assert.equal(r.status,expect,JSON.stringify(result));return result;
}
test('real owner-only routine grant, worker claim/preflight/hash receipt, project equality, caps, revoke and isolation',async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-routine-proof-')),data=path.join(tmp,'data');
 let service,worker;
 try{
  service=await boot(data);const {url}=service;
  const credentialInput={adapter_id:'tgg-relay',scopes:['routine:run'],projects:['tgg-routine-fixture']};
  const c=await call(url,master,'/v1/credentials',credentialInput,201);
  const otherCredential=await call(url,master,'/v1/credentials',credentialInput,201);
  await call(url,master,'/v1/credentials',{...credentialInput,scopes:['routine:run','tasks:write']},400);
  await call(url,master,'/v1/credentials',{...credentialInput,projects:['tgg-routine-fixture','tgg-routine-other']},400);
  const art=async(name,projectId)=>{const p=path.join(tmp,name);await fs.writeFile(p,Buffer.from('synthetic routine fixture '+name));return uploadFile({baseUrl:url,token:master,filePath:p,projectId,source:'fixture',destination:'fixture'});};
  const first=await art('first.bin','tgg-routine-fixture'),second=await art('second.bin','tgg-routine-fixture'),outside=await art('outside.bin','tgg-routine-other');
  const grantInput={project_id:'tgg-routine-fixture',adapter_id:'tgg-relay',credential_id:c.credential.id,artifact_ids:[first.id,second.id],minutes:5,max_actions:1};
  await call(url,c.token,'/v1/routine/grants',grantInput,403);
  await call(url,master,'/v1/routine/grants',{...grantInput,artifact_ids:[outside.id]},403);
  await call(url,master,'/v1/routine/grants',{...grantInput,project_id:'tgg-routine-other',artifact_ids:[outside.id]},403);
  await call(url,master,'/v1/routine/grants',{...grantInput,operation:'git.bundle.import'},400);
  const {grant}=await call(url,master,'/v1/routine/grants',grantInput,201);
  await call(url,master,'/v1/routine/grants',grantInput,409);
  const queue='/v1/routine/grants/'+grant.id+'/queue';
  await call(url,otherCredential.token,queue,{artifact_id:first.id},403);
  await call(url,c.token,queue,{artifact_id:outside.id},403);
  const {task}=await call(url,c.token,queue,{artifact_id:first.id},201);
  assert.equal((await call(url,c.token,queue,{artifact_id:first.id},201)).task.id,task.id);
  await call(url,c.token,queue,{artifact_id:second.id},403);
  await call(url,c.token,'/v1/tasks',undefined,403);
  await call(url,c.token,'/v1/transfers/'+first.id,undefined,403);
  await call(url,master,'/v1/tasks/'+task.id+'/claim',{adapter_id:'tgg-relay'},403);
  await call(url,master,'/v1/tasks',{routine_grant_id:grant.id},403);
  await call(url,c.token,'/v1/routine/tasks/'+task.id+'/run',{claim_id:crypto.randomUUID()},409);
  worker=spawn(process.execPath,[path.join(ROOT,'worker.mjs'),'--routine-only','--once'],{env:{...process.env,TGG_CONNECT_URL:url,TGG_CONNECT_TOKEN:c.token,TGG_CONNECT_WORKER_ADAPTER:'tgg-relay'},stdio:['ignore','pipe','pipe']});
  let log='';worker.stderr.on('data',x=>log+=x);worker.stdout.on('data',x=>log+=x);
  for(let i=0;i<100&&worker.exitCode===null;i++)await new Promise(r=>setTimeout(r,50));
  assert.equal(worker.exitCode,0,log);
  const completed=(await call(url,master,'/v1/tasks/'+task.id)).task;
  assert.equal(completed.status,'succeeded');assert.equal(completed.outputs.sha256,first.sha256);assert.equal(completed.outputs.project_id,'tgg-routine-fixture');assert.equal(completed.outputs.grant_id,grant.id);assert.equal(completed.attempts,1);assert.equal(completed.evidence[0].type,'artifact.sha256');
  await call(url,master,'/v1/routine/grants/'+grant.id+'/revoke',{});
  await call(url,c.token,queue,{artifact_id:second.id},403);
  // No individual queue or approval call: the worker runs the exact owner nomination.
  const auto=(await call(url,master,'/v1/routine/grants',{...grantInput,artifact_ids:[second.id]},201)).grant;
  worker=spawn(process.execPath,[path.join(ROOT,'worker.mjs'),'--routine-only','--once'],{env:{...process.env,TGG_CONNECT_URL:url,TGG_CONNECT_TOKEN:c.token,TGG_CONNECT_WORKER_ADAPTER:'tgg-relay'},stdio:['ignore','pipe','pipe']});
  for(let i=0;i<100&&worker.exitCode===null;i++)await new Promise(r=>setTimeout(r,50));
  assert.equal(worker.exitCode,0);
  const autoTasks=(await call(url,master,'/v1/tasks')).tasks.filter(t=>t.routine_grant_id===auto.id);
  assert.equal(autoTasks.length,1);assert.equal(autoTasks[0].status,'succeeded');assert.equal(autoTasks[0].outputs.sha256,second.sha256);
  await call(url,master,'/v1/routine/grants/'+auto.id+'/revoke',{});
  const next=(await call(url,master,'/v1/routine/grants',{...grantInput,max_actions:2},201)).grant;
  const a=(await call(url,c.token,'/v1/routine/grants/'+next.id+'/queue',{artifact_id:first.id},201)).task;
  const b=(await call(url,c.token,'/v1/routine/grants/'+next.id+'/queue',{artifact_id:second.id},201)).task;
  const claimed=(await call(url,c.token,'/v1/routine/tasks/'+a.id+'/claim',{})).task;
  await call(url,c.token,'/v1/routine/tasks/'+b.id+'/claim',{},409);
  await call(url,c.token,'/v1/routine/tasks/'+a.id+'/run',{claim_id:claimed.claim_id},409);
  await call(url,c.token,'/v1/routine/tasks/'+a.id+'/preflight',{claim_id:claimed.claim_id});
  await call(url,c.token,'/v1/routine/grants/'+next.id+'/revoke',{},403);
  await call(url,master,'/v1/routine/grants/'+next.id+'/revoke',{});
  await call(url,c.token,'/v1/routine/tasks/'+a.id+'/run',{claim_id:claimed.claim_id},409);
  assert.equal((await call(url,master,'/v1/tasks/'+a.id)).task.status,'cancelled');
  assert.equal((await call(url,master,'/v1/tasks/'+b.id)).task.status,'cancelled');
  const events=(await fs.readFile(path.join(data,'core','audit.jsonl'),'utf8')).trim().split('\n').map(JSON.parse);
  assert.ok(['routine.created','routine.task_queued','routine.preflight','routine.verified','routine.revoked','routine.task_cancelled'].every(type=>events.some(e=>e.type===type)));
  assert.ok(!JSON.stringify(events).includes(c.token));assert.ok(!JSON.stringify(events).includes('synthetic routine fixture'));
  const orphanGrant=(await call(url,master,'/v1/routine/grants',grantInput,201)).grant;
  const orphan=(await call(url,c.token,'/v1/routine/grants/'+orphanGrant.id+'/queue',{artifact_id:first.id},201)).task;
  await stop(service.server);service=await boot(data);
  assert.equal((await call(service.url,master,'/v1/tasks/'+orphan.id)).task.status,'cancelled','unfinished routine is held terminally on opt-in restart');
  assert.equal((await call(service.url,c.token,'/v1/routine/grants')).grants.length,0,'no grant rearm on restart');
  await call(service.url,c.token,'/v1/routine/grants/'+next.id+'/queue',{artifact_id:second.id},404);
 }finally{await stop(worker);await stop(service?.server);await fs.rm(tmp,{recursive:true,force:true});}
});
test('monotonic expiry, disabled and nonloopback boundary refuse authority',async()=>{
 let wall=1800000000000,mono=0;const artifact=crypto.randomUUID(),credential=crypto.randomUUID(),events=[];
 const owner={kind:'master'},adapter={kind:'adapter',credential_id:credential,adapter_id:'tgg-relay',scopes:['routine:run'],projects:['fixture']};
 const deps={enabled:true,host:'127.0.0.1',port:10050,now:()=>wall,mono:()=>mono,loadTransfer:async()=>({id:artifact,status:'complete',project_id:'fixture',size:1,sha256:'a'.repeat(64)}),listAdapters:async()=>[{adapter_id:'tgg-relay',capabilities:['artifact.verify']}],listCredentials:async()=>[{id:credential,adapter_id:'tgg-relay',projects:['fixture'],scopes:['routine:run'],expires_at:new Date(wall+600000).toISOString()}],audit:async e=>events.push(e)};
 assert.throws(()=>createRoutineGrants({...deps,host:'0.0.0.0'}),/loopback/);
 const r=createRoutineGrants(deps),off=createRoutineGrants({...deps,enabled:false});
 const request=async(obj,principal,route,body,method='POST')=>{let answer;await obj.route({method,socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:10050'}},null,new URL('http://127.0.0.1:10050'+route),{principal,readJson:async()=>body,json:(_,status,json)=>answer={status,...json}});return answer;};
 const data={project_id:'fixture',adapter_id:'tgg-relay',credential_id:credential,artifact_ids:[artifact],minutes:1,max_actions:1};
 assert.equal((await request(off,owner,'/v1/routine/grants',data)).status,404);
 const g=(await request(r,owner,'/v1/routine/grants',data)).grant;
 mono=60001;wall-=5000; // rollback wall clock cannot extend a monotonic lease
 assert.equal((await request(r,adapter,'/v1/routine/grants/'+g.id+'/queue',{artifact_id:artifact})).status,403);
 assert.ok(events.some(e=>e.type==='routine.revoked'&&e.reason==='expired'));
});
