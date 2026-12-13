import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createBuilderSceneTransport } from '../src/builder/scene-review-transport.mjs';

import { createBuilderSceneSessionAuthenticator } from '../src/builder/scene-session-auth.mjs';

const ask='/builder-api/scene-review', approve='/builder-api/scene-approval';
const id='e'.repeat(32), base='a'.repeat(64), candidate='b'.repeat(64);
const review={library:{},proposal:{assetId:'bench',expectedVersion:1,edits:{}}};
const approval={reviewId:id,assetId:'bench',expectedVersion:1,baseProjectionSha256:base,candidateProjectionSha256:candidate,confirmed:true};
const receipt=(allow)=>({
  schema:allow?'tgg.ai-studio.builder-approval.v1':'tgg.ai-studio.builder-dry-review.v1',
  status:allow?'approved_for_local_builder_apply':'preview_only',
  sourceFormat:'tgg.world.builder.library.v1',reviewId:id,assetId:'bench',expectedVersion:1,
  ...(!allow?{primitive:'box'}:{}),baseProjectionSha256:base,candidateProjectionSha256:candidate,
  changes:[{field:'material.roughness',before:0.5,after:0.3}],approvalGranted:allow,filesChanged:false,modelInvoked:false,
});
async function host(fn){
  const server=createServer(fn);
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}
const close=({server})=>new Promise(r=>server.close(r));
const path=req=>new URL(req.url,'http://local').pathname;

test('fixed private scene routes enforce real fixture sessions, exact origin, bounded schema and no proxy fallback',async()=>{
  const token=randomBytes(24).toString('hex');
  const reviews=randomBytes(18).toString('hex'), approver=randomBytes(18).toString('hex');
  let now=100000;
  const sessions=new Map([
    [reviews,{subject:'fixture-reviewer',sessionId:'session-two',active:true,revoked:false,expiresAt:200000,scopes:['scene:approve']}],
    [approver,{subject:'fixture-operator',sessionId:'session-one',active:true,revoked:false,expiresAt:300000}],
  ]);
  const authenticateBuilder=createBuilderSceneSessionAuthenticator({
    now:()=>now,
    grants:new Map([['fixture-reviewer',['scene:review']],['fixture-operator',['scene:review','scene:approve']]]),
    readVerifiedSession:req=>sessions.get(req.headers.cookie?.split('fixture-session=')[1]),
  });
  const reached=[];
  let upstreamMode='normal';
  let sceneVersion=1;
  const library={fromTrustedStore:true};
  const upstream=await host(async(req,res)=>{
    const data=[];
    for await(const value of req)data.push(value);
    reached.push({url:req.url,headers:req.headers,body:JSON.parse(Buffer.concat(data))});
    if(upstreamMode==='redirect'){
      res.writeHead(302,{location:'/should-not-follow'});res.end();return;
    }
    if(upstreamMode==='error'){
      res.writeHead(500,{'content-type':'application/json'});
      res.end(JSON.stringify({error:'private diagnostic must stay private',token}));return;
    }
    const value=receipt(req.url.endsWith('scene-approval/'));
    if(upstreamMode==='overshare')value.unexpected=token;
    res.writeHead(200,{'content-type':'application/json'});
    res.end(JSON.stringify(value));
  });
  const deny=createBuilderSceneTransport();
  const closed=await host((req,res)=>deny(req,res,path(req)));
  let handle;
  const builder=await host((req,res)=>void handle(req,res,path(req)));
  handle=createBuilderSceneTransport({
    builderOrigin:builder.origin,aiStudioPort:upstream.server.address().port,aiStudioToken:token,
    authenticateBuilder,
    resolveOwnedScene:({assetId})=>assetId==='bench'?{ownerId:'fixture-operator',version:sceneVersion,library}:null,
  });
  const post=(which,data,session,opts={})=>fetch(builder.origin+which,{
    method:'POST',headers:{origin:builder.origin,'sec-fetch-site':'same-origin','content-type':'application/json',
      ...(session?{cookie:'fixture-session='+session}:{}),...opts},
    body:JSON.stringify(data),
  });
  try{
    const unmatched=await fetch(closed.origin+ask,{method:'POST',body:'{}'});
    assert.equal(unmatched.status,503);
    assert.equal(unmatched.headers.get('access-control-allow-origin'),null);
    assert.equal((await fetch(builder.origin+ask,{method:'OPTIONS'})).status,405);
    assert.equal((await post(ask,review,null,{'x-user-id':'forged','x-role':'operator'})).status,401);
    assert.equal((await post(ask,review,approver,{origin:'https://different.example'})).status,403);
    assert.equal((await post(ask,review,approver,{'sec-fetch-site':'cross-site'})).status,403);
    assert.equal((await post(approve,approval,reviews)).status,403);
    assert.equal((await post(ask,{...review,library:{over:'x'.repeat(33000)}},approver)).status,413);
    assert.equal((await post(approve,{...approval,confirmed:false},approver)).status,400);
    assert.equal(reached.length,0);
    assert.equal((await post(ask,review,reviews)).status,403,'another authenticated user cannot review this owner scene');
    assert.equal((await post(approve,approval,approver)).status,409,'cannot approve before a bound review');
    const dry=await post(ask,review,approver);
    assert.equal(dry.status,200);assert.deepEqual(await dry.json(),receipt(false));
    sceneVersion=2;
    assert.equal((await post(approve,approval,approver)).status,409,'stale authoritative revision');
    sceneVersion=1;
    sessions.get(approver).sessionId='new-operator-session';
    assert.equal((await post(approve,approval,approver)).status,409,'old review cannot survive new login');
    sessions.get(approver).sessionId='session-one';
    const allowed=await post(approve,approval,approver,{'x-tgg-token':'spoof','x-private-header':'not forwarded'});
    assert.equal(allowed.status,200);assert.deepEqual(await allowed.json(),receipt(true));
    assert.deepEqual(reached.map(item=>item.url),['/api/builder/scene-review/','/api/builder/scene-approval/']);
    assert.deepEqual(reached.map(item=>item.body),[{...review,library},approval]);
    assert.equal((await post(approve,approval,approver)).status,409,'same bound receipt cannot replay');
    for(const {headers} of reached){
      assert.equal(headers['x-tgg-token'],token);
      for(const name of ['cookie','origin','authorization','x-private-header'])assert.equal(headers[name],undefined);
    }
    for(const [mode,error] of [['redirect','scene_upstream_unavailable'],['error','scene_upstream_unavailable'],['overshare','scene_upstream_receipt_invalid']]){
      upstreamMode=mode;
      const response=await post(ask,review,approver);
      assert.equal(response.status,502);
      assert.deepEqual(await response.json(),{ok:false,error});
    }
    assert.equal(reached.length,5,'redirect is never followed');
    now=200000;
    assert.equal((await post(ask,review,reviews)).status,401,'exact expiry is not accepted');
    sessions.get(approver).revoked=true;
    assert.equal((await post(approve,approval,approver)).status,401,'revoked session cannot approve again');
    sessions.delete(approver);
    assert.equal((await post(ask,review,approver)).status,401,'logout invalidates existing cookie');
    assert.equal(reached.length,5,'expired and logged-out sessions never reached AI Studio');
  }finally{await Promise.all([close(builder),close(closed),close(upstream)]);}
});


test('Builder scope policy defaults closed and ignores caller or session roles',async()=>{
  const noProvider=createBuilderSceneSessionAuthenticator();
  assert.equal(await noProvider({headers:{'x-user-id':'fixture-operator'}}),null);
  const role=createBuilderSceneSessionAuthenticator({
    grants:new Map(),now:()=>100000,
    readVerifiedSession:async()=>({subject:'not-allowlisted',sessionId:'fixture-not-allowed',active:true,revoked:false,expiresAt:200000,scopes:['scene:approve']}),
  });
  assert.deepEqual(await role({headers:{'x-role':'superadmin'}}),{userId:'not-allowlisted',sessionId:'fixture-not-allowed',scopes:[]});
});
