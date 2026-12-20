import test from 'node:test';
import assert from 'node:assert/strict';
import { deterministic, validateSelection, buildBlueprint } from './house-builder.mjs';
import { validateRoom, FAMILY_BUILD_UNIT } from '../../world/src/world/life/furniture-room.js';
import { eligible, client } from './worker.mjs';
test('literal design request selects allowed catalog IDs',()=>assert.deepEqual(deterministic('Chester sofa and lamp'),['two-seat-sofa','warm-floor-lamp']));
test('structured mobile house plan maps catalog',()=>assert.deepEqual(deterministic('Implement House plan','[{"type":"TV"},{"type":"Rug"}]'),['flat-screen-tv','woven-area-rug']));
test('rejects unknown objects, duplicates, negative constraints, oversized prompts',()=>{
 assert.throws(()=>deterministic('House','[{"type":"Road"}]'));assert.throws(()=>validateSelection(['warm-floor-lamp','warm-floor-lamp']));assert.throws(()=>deterministic('No sofa'));assert.throws(()=>deterministic('x'.repeat(241)));assert.throws(()=>validateSelection(['../../script']));
});
test('real World validator accepts manufactured blueprint; deterministic digest',()=>{
 const ids=['flat-screen-tv','warm-floor-lamp','side-table'];const a=buildBlueprint(ids),b=buildBlueprint(ids);
 assert.equal(a.items,3);assert.equal(a.sha256,b.sha256);assert.equal(a.blueprint.unit,FAMILY_BUILD_UNIT);assert.equal(validateRoom(a.blueprint,{unit:FAMILY_BUILD_UNIT}).ok,true);
});
test('rejects unapproved, foreign project and altered operation',()=>{
 const t={task_id:'12345678-1234-1234-1234-123456789abc',project_id:'tggm',target_adapter:'star-mobile',operation:'studio.draft.review',status:'queued',approval:{required:true,approved:true},inputs:{branch_policy:'isolated-draft-only'}};
 assert.equal(eligible(t),true);assert.equal(eligible({...t,approval:{required:true,approved:false}}),false);assert.equal(eligible({...t,project_id:'other'}),false);assert.equal(eligible({...t,operation:'git.push'}),false);assert.throws(()=>client('https://example.com','x'.repeat(32)));
});

import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { runOne } from './worker.mjs';
import { autoDrafts, PLAN } from './auto-drafts.mjs';
test('real CONNECT: phone submits blocked task, owner approves, worker generates valid room', {timeout:30000},async()=>{
 const listener=createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const dir=await mkdtemp(join(tmpdir(),'tgg-mobile-bridge-'));const master=randomBytes(32).toString('hex');const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['tgg-connect/server.mjs'],{env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_TOKEN:master,TGG_CONNECT_DATA:dir},stdio:'ignore'});
 const admin=client(base,master);
 try{
  let ready=false;for(let i=0;i<40;i++){try{await admin('/v1/adapters');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
  await admin('/v1/adapters','POST',{schema:'tgg.connect.adapter.v1',adapter_id:'star-mobile',display_name:'test',version:'1',runtime:'node',capabilities:['studio.draft.review'],auth_modes:['scoped-adapter-token'],scopes:['tasks:read','tasks:write'],limits:{}});
  const cfg={adapter_id:'star-mobile',scopes:['tasks:read','tasks:write'],projects:['tggm']};
  const phone=client(base,(await admin('/v1/credentials','POST',cfg)).token),worker=client(base,(await admin('/v1/credentials','POST',cfg)).token);
  const id=randomUUID();
  const envelope={schema:'tgg.connect.task.v1',task_id:id,created_at:new Date().toISOString(),requested_by:'phone',project_id:'tggm',operation:'studio.draft.review',target_adapter:'star-mobile',idempotency_key:id,inputs:{prompt:'Chester TV and lamp',draft:'',branch_policy:'isolated-draft-only'},approval:{required:true,policy:'owner-review'}};
  const posted=await phone('/v1/tasks','POST',envelope);assert.equal(posted.task.status,'blocked');
  assert.equal(await runOne(worker),null);
  await assert.rejects(phone('/v1/tasks/'+id+'/approve','POST',{actor:'phone'}));
  await admin('/v1/tasks/'+id+'/approve','POST',{actor:'test-owner'});
  const built=await runOne(worker);assert.equal(built.items,2);assert.equal(built.liveSaveChanged,false);assert.equal(validateRoom(built.blueprint,{unit:FAMILY_BUILD_UNIT}).ok,true);
  const receipt=await phone('/v1/tasks/'+id);assert.equal(receipt.task.status,'succeeded');assert.equal(receipt.task.outputs.sha256,built.sha256);
  assert.equal(await runOne(worker),null);
  const other=randomUUID();
  await phone('/v1/tasks','POST',{...envelope,task_id:other,idempotency_key:other});
  assert.deepEqual(await autoDrafts(admin,worker,{next:true,stopped:()=>true}),[]);
  let stopped=false;
  const first=await autoDrafts(admin,worker,{next:true,stopped:()=>stopped,log:s=>{if(s.startsWith('AUTO TEST PASS'))stopped=true;}});
  assert.equal(first.length,1);
  const ids=await autoDrafts(admin,worker,{next:true});assert.equal(ids.length,PLAN.length);
  for(const autoId of ids){const {task}=await phone('/v1/tasks/'+autoId);assert.equal(task.status,'succeeded');assert.equal(task.outputs.liveSaveChanged,false);assert.ok(validateRoom(task.outputs.blueprint,{unit:FAMILY_BUILD_UNIT}).ok);}
  assert.equal((await phone('/v1/tasks/'+other)).task.status,'blocked');
 }finally{if(child.exitCode===null){child.kill();await once(child,'exit').catch(()=>{});}await rm(dir,{recursive:true,force:true});}
});
