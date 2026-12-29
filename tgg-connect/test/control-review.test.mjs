import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createSelectedSessionPolicy,SCOPE,FRAME_LIMIT_MS,MAX_LEASE_MS} from '../control-review/policy.mjs';

const target={windowId:'synthetic-window',roomId:'synthetic-room',sessionId:'synthetic-session',receiverId:'synthetic-owner'};
const descriptor={...target,kind:'studio-shared-test-room',surface:'disposable-game-canvas',disposable:true,isolatedSave:true,protected:false,visible:true,focused:true};
function policyFixture(){
  let now=1000,frame=0,grant=0;
  const host=Symbol('host'),receiver=Symbol('receiver'),game=Symbol('game');
  const p=createSelectedSessionPolicy({now:()=>now,random:()=>('grant-'+(++grant)),
    verifyTarget:x=>x.proof===host,verifyReceiver:x=>x.proof===receiver,verifyGame:x=>x.proof===game});
  const bind=(d=descriptor,proof=host)=>p.bind(d,proof);
  const beat=(updates={},proof=host)=>p.observe({...descriptor,frame:++frame,observedAt:now,...updates},proof);
  const select=()=>{assert.equal(bind(),true);assert.equal(p.select(target),true);assert.equal(beat(),true);};
  const offer=(mode='game_input',leaseMs=MAX_LEASE_MS)=>p.allow({target,mode,leaseMs});
  const ack=o=>{assert.equal(p.confirmReceiver(o,receiver),true);assert.equal(p.confirmGame(o,game),true);};
  return {p,bind,beat,select,offer,ack,receiver,game,advance:n=>now+=n};
}
const assertNoAuthority=s=>{assert.equal(s.nativeConnected,false);assert.equal(s.captureAvailable,false);assert.equal(s.inputAvailable,false);assert.equal(s.forwarded,false);assert.equal(s.screenBytesRetained,false);};

test('default read-only metadata; reject protected/non-disposable/unverified or wrong selected targets',()=>{
  const f=policyFixture(),{p}=f;
  assert.equal(p.status().state,'unselected');assert.equal(p.status().defaultMode,'view_only');assertNoAuthority(p.status());
  for(const invalid of [{...descriptor,protected:true},{...descriptor,disposable:false},{...descriptor,isolatedSave:false},
    {...descriptor,kind:'desktop'},{...descriptor,surface:'os-screen'},{...descriptor,focused:false}])assert.equal(f.bind(invalid),false);
  assert.equal(f.bind(descriptor,'untrusted'),false);assert.equal(f.bind(),true);
  assert.equal(p.select({...target,windowId:'other-window'}),false);assert.equal(p.select(target),true);
  assert.equal(f.offer(),null,'no fresh observed frame yet');
  assert.equal(f.beat(),true);assert.equal(f.offer('desktop'),null);assert.equal(f.offer('game_input',MAX_LEASE_MS+1),null);
  const grant=p.allow({target});assert.equal(grant.mode,'view_only');f.ack(grant);
  assert.equal(p.status().reviewReady,true);assertNoAuthority(p.status());
  assert.equal(p.reviewPulse({scope:SCOPE,target,grantId:grant.grantId,sequence:1,command:{kind:'pulse',key:'w'}}).policyEligible,false);
});

test('same grant, room/session/receiver and independent dual proofs; typed pulses are reviewed, never forwarded',()=>{
  const f=policyFixture(),{p}=f;f.select();const grant=f.offer();
  assert.equal(p.confirmReceiver({...grant,target:{...target,sessionId:'wrong'}},f.receiver),false);
  assert.equal(p.confirmGame(grant,f.receiver),false);
  assert.equal(p.confirmReceiver(grant,f.receiver),true);assert.equal(p.status().reviewReady,false);
  const action={scope:SCOPE,target,grantId:grant.grantId,sequence:1,command:{kind:'pulse',key:'w'}};
  assert.equal(p.reviewPulse(action).policyEligible,false,'only receiver acknowledgement');
  assert.equal(p.confirmGame(grant,f.game),true);assert.equal(p.confirmGame(grant,f.game),false);
  for(const invalid of [{...action,sequence:2},{...action,grantId:'stale'},{...action,target:{...target,receiverId:'other'}},
    {...action,command:{kind:'shell',key:'cmd'}},{...action,command:{kind:'pulse',key:'Escape'}},
    {...action,command:{kind:'pulse',key:'w',osX:400}},{...action,pointerX:2}]){
    const r=p.reviewPulse(invalid);assert.equal(r.policyEligible,false);assertNoAuthority(r);
  }
  const reviewed=p.reviewPulse(action);assert.equal(reviewed.policyEligible,true);assertNoAuthority(reviewed);
  assert.equal(p.reviewPulse(action).policyEligible,false,'replay rejected');
  assert.equal(p.reviewPulse({...action,sequence:2,command:{kind:'pulse',key:'e'}}).policyEligible,true);
});

test('700ms freshness, 30s expiry, no auto-rearm, focus/protected/disconnect and Take Back clear current grant',()=>{
  const f=policyFixture(),{p}=f;f.select();let g=f.offer();f.ack(g);f.advance(FRAME_LIMIT_MS);
  assert.equal(p.status().grant,null);assert.equal(f.beat(),true);assert.equal(p.status().reviewReady,false);
  assert.equal(p.confirmGame(g,f.game),false);
  g=f.offer();f.ack(g);for(let i=0;i<59;i++){f.advance(500);assert.equal(f.beat(),true);}
  assert.equal(p.status().reviewReady,true);f.advance(500);f.beat();assert.equal(p.status().grant,null);
  assert.equal(f.offer('game_input',10)?.mode,'game_input');f.advance(10);assert.equal(p.status().grant,null);
  for(const update of [{focused:false},{visible:false},{protected:true},{observedAt:Number.NaN},{sessionId:'other-session'}]){
    f.select();g=f.offer();f.ack(g);assert.equal(f.beat(update),false);assert.equal(p.status().grant,null);assert.equal(p.status().reviewReady,false);
    assert.equal(f.offer(),null);
  }
  f.select();g=f.offer();f.ack(g);p.takeBack();assert.equal(p.status().state,'view-only');
  assert.equal(p.reviewPulse({scope:SCOPE,grantId:g.grantId,target,sequence:1,command:{kind:'pulse',key:'w'}}).policyEligible,false);
  f.select();g=f.offer();f.ack(g);p.disconnect();assert.equal(p.status().target,null);assert.equal(p.status().grant,null);
});

const MASTER='synthetic-control-review-master-token-'.padEnd(50,'x');
async function start(data,enabled=true,host='127.0.0.1'){
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const url='http://127.0.0.1:'+port;
 const env={...process.env,TGG_CONNECT_HOST:host,TGG_CONNECT_PORT:String(port),TGG_CONNECT_DATA:data,TGG_CONNECT_TOKEN:MASTER,
   TGG_SKYDRIVE_PASSWORD:'',TGG_CONTROL_REVIEW:enabled?'1':'0',TGG_SOURCE_URL:'http://127.0.0.1:1',TGG_PROJECTS_URL:'http://127.0.0.1:1'};
 const child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],{env,stdio:['ignore','pipe','pipe']});let errors='';child.stderr.on('data',v=>errors+=v);
 const stop=async()=>{if(child.exitCode!==null)return;const ended=new Promise(r=>child.once('exit',r));child.kill();await ended;};
 try{for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(errors);try{if((await fetch(url+'/health')).ok)return {url,stop};}catch{}await new Promise(r=>setTimeout(r,50));}
 throw Error('start timeout '+errors);}catch(e){await stop();throw e;}
}
const req=(f,route,{token=MASTER,headers={},...options}={})=>fetch(f.url+route,{...options,headers:{...headers,...(token?{Authorization:'Bearer '+token}:{})}});
const post=body=>({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const P='/v1/control-review/';
async function value(response,status=200){assert.equal(response.status,status,await response.clone().text());return response.json();}

test('real Connect owner/loopback API rehearsal: explicit target selection, nonce consumption, revoke, no transport',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-review-api-'));let f=await start(dir);
 try{
  assert.equal((await req(f,P+'status',{token:null})).status,401);
  assert.equal((await req(f,P+'status',{headers:{Origin:'http://untrusted.invalid'}})).status,403);
  const badHost=await new Promise((resolve,reject)=>http.get(f.url+P+'status',{headers:{Host:'other.invalid',Authorization:'Bearer '+MASTER}},r=>{r.resume();resolve(r.statusCode);}).on('error',reject));assert.equal(badHost,403);
  const adapter=await value(await req(f,'/v1/credentials',post({adapter_id:'freebuff',scopes:['artifacts:read'],projects:['tgg-world']})),201);
  assert.equal((await req(f,P+'status',{token:adapter.token})).status,403);
  let status=await value(await req(f,P+'status'));const t=status.availableTarget;
  assert.equal(status.simulationOnly,true);assert.equal(status.actualGameSession,false);assert.equal(status.state,'unselected');assertNoAuthority(status);
  assert.equal((await req(f,P+'allow',post({target:t,mode:'view_only',selectionId:'not-issued'}))).status,409);
  assert.equal((await req(f,P+'select',post({target:{...t,windowId:'real-os-window'}}))).status,400);
  assert.equal((await req(f,P+'select',post({target:{...t,hwnd:123}}))).status,400);
  status=await value(await req(f,P+'select',post({target:t})));assert.equal(status.state,'view-only');assert.deepEqual(status.target,t);
  const first=status.selectionId;assert.ok(first);
  status=await value(await req(f,P+'allow',post({target:t,mode:'view_only',selectionId:first})));
  assert.equal(status.reviewReady,true);assert.equal(status.grant.mode,'view_only');assert.ok(status.grant.expiresInMs<=MAX_LEASE_MS);assertNoAuthority(status);
  assert.equal((await req(f,P+'allow',post({target:t,mode:'game_input',selectionId:first}))).status,409);
  status=await value(await req(f,P+'take-back',post({target:t})));assert.equal(status.grant,null);assert.equal(status.state,'view-only');assertNoAuthority(status);
  assert.equal((await req(f,P+'allow',post({target:t,mode:'game_input',selectionId:first}))).status,409);
  status=await value(await req(f,P+'select',post({target:t})));const second=status.selectionId;
  status=await value(await req(f,P+'allow',post({target:t,mode:'game_input',selectionId:second})));assert.equal(status.grant.mode,'game_input');assertNoAuthority(status);
  for(const route of ['input','capture','command','receiver/ack','game/ack','register-window','shell'])assert.equal((await req(f,P+route,post({target:t,key:'w'}))).status,404);
  status=await value(await req(f,P+'simulate-loss',post({target:t,reason:'feed-lost'})));assert.equal(status.grant,null);assert.equal(status.selectionId,null);assertNoAuthority(status);
  assert.equal((await req(f,P+'allow',post({target:t,mode:'game_input',selectionId:second}))).status,409);
  await f.stop();f=await start(dir);status=await value(await req(f,P+'status'));assert.equal(status.state,'unselected');assert.equal(status.grant,null);assert.notEqual(status.availableTarget.sessionId,t.sessionId);
  assert.equal((await fs.readdir(dir)).some(x=>/control-review|capture|screen/.test(x)),false,'no review state or captures on disk');
 }finally{await f.stop();await fs.rm(dir,{recursive:true,force:true});}
});

test('review disabled by default; explicit opt-in refuses nonloopback listener',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-review-disabled-'));let f;
 try{f=await start(dir,false);assert.equal((await req(f,P+'status')).status,404);assert.equal((await req(f,'/console',{token:null})).status,200);await f.stop();f=null;
 await assert.rejects(start(dir,true,'0.0.0.0'),/requires_explicit_loopback_host/);}
 finally{if(f)await f.stop();await fs.rm(dir,{recursive:true,force:true});}
});
