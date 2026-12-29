import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createInputLabIpc,LAB_SCOPE,LAB_PROJECT,LAB_ACTION,parsePairTicket,verifyLabReceipt,pipeAddress,sendLabPipe} from '../input-lab-ipc.mjs';
const adapter='tgg-astro',cred='11111111-1111-4111-8111-111111111111',otherCred='22222222-2222-4222-8222-222222222222',session='a'.repeat(32),capability='b'.repeat(64);
const owner={kind:'master'},principal={kind:'adapter',adapter_id:adapter,credential_id:cred,scopes:[LAB_SCOPE],projects:[LAB_PROJECT]};
const ticket=()=>({schema:'tgg.input-lab.ipc-pair.v1',session,capability,issued_ms:Date.now()-50,expires_ms:Date.now()+40_000});
const proof=q=>({schema:'tgg.input-lab.ipc-receipt.v1',session:q.session,request_id:q.request_id,requester_adapter_id:q.requester_adapter_id,credential_id:q.credential_id,action:q.action,issued_ms:q.issued_ms,expires_ms:q.expires_ms,allowed_ms:q.issued_ms,completed_ms:q.issued_ms,state:'passed',actions:10,value_match:true,pointer_target:true,render_pixel_changed:true});
function fixture(transport,requester=adapter){
 const credentials=[{id:cred,adapter_id:requester,scopes:[LAB_SCOPE],projects:[LAB_PROJECT],expires_at:new Date(Date.now()+60_000).toISOString(),revoked_at:null}];
 const lane=createInputLabIpc({enabled:true,host:'127.0.0.1',port:47833,platform:'win32',listCredentials:async()=>credentials,listAdapters:async()=>[{adapter_id:requester,capabilities:['input-lab.ipc.request']}],transport});
 async function call(path,principal,body,method='POST',extra={}){
  const req={socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:47833'},method,...extra};
  const res=new EventEmitter();res.writableEnded=false;res.destroyed=false;
  let result;
  await lane.route(req,res,new URL('http://127.0.0.1:47833/v1/input-lab-ipc/'+path),{principal,json:(_r,status,data)=>{res.writableEnded=true;result={status,data};return result;},readJson:async()=>body});
  return result;
 }
 return {lane,call,credentials};
}
test('strict local fixed ticket and exact receipt; no path or arbitrary action',()=>{
 const t=ticket();assert.equal(parsePairTicket(t),t);
 for(const v of [{...t,pipe:'\\\\remote\\pipe\\x'},{...t,session:'anything'},{...t,capability:'short'},{...t,expires_ms:0}])assert.equal(parsePairTicket(v),null);
 assert.equal(pipeAddress(session),'\\\\.\\pipe\\TGG.InputLab.VirtualPad.'+session);
 assert.throws(()=>pipeAddress('\\\\remote\\pipe\\anything'));
 assert.throws(()=>createInputLabIpc({enabled:true,host:'0.0.0.0',platform:'win32'}));
 assert.throws(()=>createInputLabIpc({enabled:true,host:'127.0.0.1',platform:'linux'}));
});
test('owner pairs view-only; exact scoped requester triggers only one native fixed action and validated receipt',async()=>{
 let calls=0,request;
 const f=fixture(async q=>{calls++;request=q;return proof(q);});
 try{
  const pair={ticket:ticket(),adapter_id:adapter,credential_id:cred};
  assert.equal((await f.call('pair',principal,pair)).status,403);
  const accepted=await f.call('pair',owner,pair);assert.equal(accepted.status,201);assert.equal(accepted.data.session.state,'paired_view_only');assert.equal(calls,0);
  assert.doesNotMatch(JSON.stringify(accepted.data),new RegExp(capability));
  assert.equal((await f.call('request',owner,{session,action:LAB_ACTION})).status,403);
  assert.equal((await f.call('request',{...principal,credential_id:otherCred},{session,action:LAB_ACTION})).status,403);
  assert.equal((await f.call('request',principal,{session,action:LAB_ACTION,keys:['a']})).status,403);
  assert.equal((await f.call('request',principal,{session,action:'desktop-control'})).status,403);
  const result=await f.call('request',principal,{session,action:LAB_ACTION});assert.equal(result.status,200);assert.equal(calls,1);assert.equal(request.requester_adapter_id,adapter);assert.equal(request.credential_id,cred);assert.equal(request.action,LAB_ACTION);
  assert.equal(verifyLabReceipt(result.data.receipt,request),true);
  assert.doesNotMatch(JSON.stringify(result.data),new RegExp(capability));
  assert.equal((await f.call('request',principal,{session,action:LAB_ACTION})).status,403);
  assert.equal((await f.call('pair',owner,pair)).status,409);
 }finally{f.lane.stop();}
});
test('Take Back and credential revocation abort active request; wrong target receipt held',async()=>{
 for(const action of ['take-back','revoke','bad-proof']){
  let entered,aborted=false;const ready=new Promise(r=>entered=r);
  const f=fixture(async(q,{signal})=>{entered();if(action==='bad-proof')return {...proof(q),requester_adapter_id:'tgg-skydrive'};
   return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(new Error('held'));},{once:true}));
  });
  try{
   await f.call('pair',owner,{ticket:ticket(),adapter_id:adapter,credential_id:cred});
   const task=f.call('request',principal,{session,action:LAB_ACTION});await ready;
   if(action==='take-back')assert.equal((await f.call('take-back',owner,{session})).status,200);
   if(action==='revoke'){f.credentials[0].revoked_at=new Date().toISOString();f.lane.cancelCredential(cred);}
   assert.equal((await task).status,409);if(action!=='bad-proof')assert.equal(aborted,true);
   const status=await f.call('status',owner,undefined,'GET');assert.doesNotMatch(JSON.stringify(status.data),new RegExp(capability));
  }finally{f.lane.stop();}
 }
});
test('pipe client framing fixed local address, rejects extra/unbounded data and abort',async()=>{
 const request={session,capability,action:LAB_ACTION};
 const fake=(reply,seen)=>opts=>{seen.push(opts);const s=new EventEmitter();s.destroy=()=>{};s.write=raw=>{assert.equal(JSON.parse(raw).action,LAB_ACTION);queueMicrotask(()=>s.emit('data',Buffer.from(reply)));};queueMicrotask(()=>s.emit('connect'));return s;};
 let seen=[];assert.deepEqual(await sendLabPipe(request,{platform:'win32',connect:fake('{"state":"fixture"}\n',seen)}),{state:'fixture'});assert.deepEqual(seen,[{path:pipeAddress(session)}]);
 await assert.rejects(()=>sendLabPipe(request,{platform:'linux'}));
 await assert.rejects(()=>sendLabPipe(request,{platform:'win32',connect:fake('{"state":"fixture"}\nextra',[])}));
 await assert.rejects(()=>sendLabPipe(request,{platform:'win32',connect:fake('a'.repeat(2000),[])}));
 const abort=new AbortController();abort.abort();await assert.rejects(()=>sendLabPipe(request,{platform:'win32',signal:abort.signal,connect:fake('never',[])}));
});

test('actual Windows Connect route and native local pipe client with synthetic same-user peer', {skip:process.platform!=='win32'}, async()=>{
 const [{default:net},{default:fs},{default:os},{default:path},{default:crypto},{spawn},{fileURLToPath}]=await Promise.all([import('node:net'),import('node:fs/promises'),import('node:os'),import('node:path'),import('node:crypto'),import('node:child_process'),import('node:url')]);
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-input-lab-ipc-qa-'));
 const portProbe=net.createServer();await new Promise(r=>portProbe.listen(0,'127.0.0.1',r));const port=portProbe.address().port;await new Promise(r=>portProbe.close(r));
 const runtime=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
 const master='synthetic-owner-'.padEnd(48,'x');
 const child=spawn(process.execPath,[path.join(runtime,'server.mjs')],{env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_TOKEN:master,TGG_CONNECT_DATA:temp,TGG_INPUT_LAB_IPC:'1'},stdio:['ignore','ignore','ignore']});
 const base='http://127.0.0.1:'+port;
 const pairTicket={schema:'tgg.input-lab.ipc-pair.v1',session:crypto.randomBytes(16).toString('hex'),capability:crypto.randomBytes(32).toString('hex'),issued_ms:Date.now(),expires_ms:Date.now()+55_000};
 let connections=0,passed=false;
 const peer=net.createServer(socket=>{
  connections++;let raw='';
  socket.on('data',chunk=>{raw+=chunk.toString('utf8');if(raw.length>1900){socket.destroy();return;}if(!raw.endsWith('\n'))return;
   try{const q=JSON.parse(raw);assert.equal(q.capability,pairTicket.capability);assert.equal(q.session,pairTicket.session);assert.equal(q.action,LAB_ACTION);assert.equal(q.requester_adapter_id,adapter);
    passed=true;socket.end(JSON.stringify(proof(q))+'\n');}catch{socket.destroy();}
  });
 });
 async function api(token,route,body,method='POST'){
  const r=await fetch(base+route,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:r.status,data:await r.json()};
 }
 try{
  await new Promise((resolve,reject)=>{peer.once('error',reject);peer.listen(pipeAddress(pairTicket.session),resolve);});
  for(let i=0;i<80;i++){try{if((await fetch(base+'/health')).ok)break;}catch{}if(i===79)throw Error('isolated Connect not ready');await new Promise(r=>setTimeout(r,100));}
  const manifest={schema:'tgg.connect.adapter.v1',adapter_id:adapter,display_name:'Synthetic Astro fixture',version:'1',runtime:'local',capabilities:['input-lab.ipc.request'],auth_modes:['scoped-adapter-token'],scopes:[LAB_SCOPE],limits:{}};
  assert.equal((await api(master,'/v1/adapters',manifest)).status,201);
  assert.equal((await api(master,'/v1/credentials',{adapter_id:adapter,scopes:[LAB_SCOPE,'tasks:write'],projects:[LAB_PROJECT]})).status,400);
  const credential=await api(master,'/v1/credentials',{adapter_id:adapter,scopes:[LAB_SCOPE],projects:[LAB_PROJECT]});assert.equal(credential.status,201);
  const token=credential.data.token;
  const pair=await api(master,'/v1/input-lab-ipc/pair',{ticket:pairTicket,adapter_id:adapter,credential_id:credential.data.credential.id});assert.equal(pair.status,201);assert.equal(connections,0);assert.doesNotMatch(JSON.stringify(pair.data),new RegExp(pairTicket.capability));
  assert.equal((await api(token,'/v1/tasks',undefined,'GET')).status,403);
  const result=await api(token,'/v1/input-lab-ipc/request',{session:pairTicket.session,action:LAB_ACTION});assert.equal(result.status,200);assert.equal(connections,1);assert.equal(passed,true);assert.equal(result.data.receipt.credential_id,credential.data.credential.id);
  assert.equal((await api(token,'/v1/input-lab-ipc/request',{session:pairTicket.session,action:LAB_ACTION})).status,403);
  assert.doesNotMatch(JSON.stringify(result.data),new RegExp(pairTicket.capability));
 }finally{
  child.kill();await new Promise(resolve=>{if(child.exitCode!==null)resolve();else{child.once('exit',resolve);setTimeout(resolve,1500).unref();}});
  if(peer.listening)await new Promise(r=>peer.close(r));await fs.rm(temp,{recursive:true,force:true});
 }
});


test('Codex is a distinct owner-paired fixture requester; never borrows Astro or other scope',async()=>{
 const codex={...principal,adapter_id:'tgg-codex'};let calls=0;const f=fixture(async q=>{calls++;assert.equal(q.requester_adapter_id,'tgg-codex');return proof(q);},'tgg-codex');
 try{
  const pair={ticket:ticket(),adapter_id:'tgg-codex',credential_id:cred};
  assert.equal((await f.call('pair',codex,pair)).status,403);
  assert.equal((await f.call('pair',owner,pair)).status,201);assert.equal(calls,0);
  for(const p of [principal,{...codex,credential_id:otherCred},{...codex,projects:['world']},{...codex,scopes:[LAB_SCOPE,'tasks:write']}])assert.equal((await f.call('request',p,{session,action:LAB_ACTION})).status,403);
  const r=await f.call('request',codex,{session,action:LAB_ACTION});assert.equal(r.status,200);assert.equal(r.data.receipt.requester_adapter_id,'tgg-codex');assert.equal(calls,1);
  assert.equal((await f.call('request',codex,{session,action:LAB_ACTION})).status,403);
 }finally{f.lane.stop();}
});
