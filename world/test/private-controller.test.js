import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createPrivateControllerRelay } from '../server/lib/private-controller-relay.mjs';

test('private controller pairing joins once, consumes input and revokes without OS device access',async()=>{
  let clock=100000, active=true, handler;
  const browser={host:['owner','host-session'],pad:['owner','pad-session'],other:['other','other-session'],off:['owner','wide']};
  const server=createServer((req,res)=>void handler(req,res,new URL(req.url,'http://local').pathname));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  const provider=(req,{scope})=>{
    const alias=String(req.headers.cookie||'').replace('opaque-fixture=','');
    const value=browser[alias];
    if(!value)return null;
    return {privateIngress:alias!=='off',active:alias!=='pad'||active,revoked:false,subject:value[0],
      sessionId:value[1],expiresAt:clock+1000000,scopes:alias==='host'?['controller:host','controller:pad']:['controller:pad']};
  };
  const request=(action,body,session,headers={})=>fetch(origin+'/__tgg/controller/'+action,{method:'POST',
    headers:{origin,'sec-fetch-site':'same-origin','content-type':'application/json',cookie:'opaque-fixture='+session,...headers},body:JSON.stringify(body)});
  handler=createPrivateControllerRelay();
  try{
    assert.equal((await request('start',{},'host')).status,404);
    handler=createPrivateControllerRelay({appOrigin:'https://public.example',authenticate:provider});
    assert.equal((await request('start',{},'host')).status,404);
    handler=createPrivateControllerRelay({appOrigin:origin,authenticate:provider,now:()=>clock});
    assert.equal((await request('start',{},'none',{'x-user-id':'owner','x-role':'host'})).status,401);
    assert.equal((await request('start',{},'host',{origin:'https://incorrect.example'})).status,403);
    assert.equal((await request('start',{},'host',{'tailscale-funnel-request':'?1'})).status,403);
    const result=await request('start',{},'host');assert.equal(result.status,200);
    assert.equal(result.headers.get('cache-control'),'no-store');
    assert.equal(result.headers.get('access-control-allow-origin'),null);
    const {code,pairId}=await result.json();
    assert.equal((await request('join',{code},'off')).status,401);
    assert.equal((await request('join',{code},'other')).status,409);
    assert.equal((await request('join',{code},'host')).status,409);
    assert.equal((await request('join',{code},'pad')).status,200);
    assert.equal((await request('join',{code},'pad')).status,409,'code used once');
    const signal={pairId,seq:1,direction:'north',interact:true};
    assert.equal((await request('input',{...signal,command:'not accepted'},'pad')).status,400);
    assert.equal((await request('input',signal,'other')).status,409);
    assert.equal((await request('input',signal,'pad')).status,200);
    assert.equal((await request('input',signal,'pad')).status,409);
    assert.deepEqual(await(await request('poll',{pairId},'host')).json(),{ok:true,paired:true,direction:'north',interact:true});
    assert.equal((await(await request('poll',{pairId},'host')).json()).interact,false);
    clock+=351;
    assert.equal((await(await request('poll',{pairId},'host')).json()).direction,'neutral');
    active=false;
    assert.equal((await request('input',{...signal,seq:2},'pad')).status,401);
    active=true;
    for(let i=2;i<18;i++)await request('input',{...signal,seq:i},'pad');
    assert.equal((await request('input',{...signal,seq:18},'pad')).status,429);
    assert.equal((await request('stop',{pairId},'host')).status,200);
    assert.equal((await request('input',{...signal,seq:30},'pad')).status,409);
    clock+=61000;
    const next=await(await request('start',{},'host')).json();
    clock+=61000;
    assert.equal((await request('join',{code:next.code},'pad')).status,409,'code expires');
  }finally{await new Promise(r=>server.close(r));}
});
