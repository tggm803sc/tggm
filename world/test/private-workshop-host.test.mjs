import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes,createHash } from 'node:crypto';
import { mkdtemp,realpath,rm,stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrivateWorkshopHost } from '../src/builder/private-workshop-host.mjs';

const id='asset-bench', change={field:'material.roughness',before:0.5,after:0.3};
const sourceFormat='tgg.world.builder.library.v1';
const original={mode:'primitive',primitive:'cube',transform:{scale:1,rotateY:0,lift:0},
  material:{baseColor:'#abcdef',roughness:0.5,metalness:0}};
const ask='/builder-api/scene-review', grant='/builder-api/scene-approval';
const digest=object=>createHash('sha256').update(JSON.stringify(object)).digest('hex');

async function loopback(fn){
  const server=createServer(fn);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}
const close=host=>new Promise(resolve=>host.server.close(resolve));

test('private Workshop host: real HTTP and SQLite attest server-owned review, explicit approve/apply and durable undo',async()=>{
  const root=await realpath(await mkdtemp(join(tmpdir(),'tgg-private-workshop-host-')));
  const databasePath=join(root,'workshop.sqlite');
  const secret=randomBytes(24).toString('hex');
  const grants=new Map([
    ['operator',['scene:provision']],['owner',['scene:review','scene:approve','scene:undo']],['other',['scene:review','scene:approve']],
  ]);
  const sessions=new Map();
  function startSession(subject){
    const cookie=randomBytes(16).toString('hex');
    sessions.set(cookie,{subject,sessionId:randomBytes(16).toString('hex'),expiresAt:Date.now()+60000,active:true,revoked:false});
    return {cookie:'test-session='+cookie,record:sessions.get(cookie)};
  }
  const admin=startSession('operator'), owner=startSession('owner'), other=startSession('other'), relogin=startSession('owner');
  const requestOf=entry=>({headers:{cookie:entry.cookie}});
  const readVerifiedSession=request=>sessions.get(request.headers.cookie?.match(/^test-session=([a-f0-9]{32})$/)?.[1]);
  let host;
  const ledgers=new Map();
  let receivedApprovals=0;
  // Actual separate HTTP server; synthetic typed AI Studio protocol, not Django.
  const upstream=await loopback(async(req,res)=>{
    try{
      assert.equal(req.headers['x-tgg-token'],secret);
      assert.equal(req.headers.cookie,undefined);
      assert.equal(req.headers.origin,undefined);
      const chunks=[];
      for await(const chunk of req)chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks));
      let response;
      if(req.url==='/api/builder/scene-review/'){
        assert.equal(body.library.format,sourceFormat);
        assert.equal(body.library.assets.length,1);
        assert.deepEqual(body.library.assets[0].payload,original);
        assert.deepEqual(body.proposal,{assetId:id,expectedVersion:1,edits:{material:{roughness:0.3}}});
        const reviewId=randomBytes(16).toString('hex');
        response={schema:'tgg.ai-studio.builder-dry-review.v1',status:'preview_only',sourceFormat,
          reviewId,assetId:id,expectedVersion:1,primitive:'cube',baseProjectionSha256:digest(original),
          candidateProjectionSha256:digest({...original,material:{...original.material,roughness:0.3}}),
          changes:[change],approvalGranted:false,filesChanged:false,modelInvoked:false};
        ledgers.set(reviewId,response);
      }else{
        assert.equal(req.url,'/api/builder/scene-approval/');
        const base=ledgers.get(body.reviewId);
        assert.ok(base);
        assert.equal(body.confirmed,true);
        for(const field of ['assetId','expectedVersion','baseProjectionSha256','candidateProjectionSha256']){
          assert.equal(body[field],base[field]);
        }
        ledgers.delete(body.reviewId);
        const {primitive,...fields}=base;
        response={...fields,schema:'tgg.ai-studio.builder-approval.v1',
          status:'approved_for_local_builder_apply',approvalGranted:true};
        receivedApprovals++;
      }
      res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(response));
    }catch{
      res.writeHead(500,{'content-type':'application/json'}).end('{}');
    }
  });
  const builder=await loopback((req,res)=>{
    void (async()=>{
      const pathname=new URL(req.url,'http://localhost').pathname;
      if(!await host.transport(req,res,pathname))res.writeHead(404).end();
    })().catch(()=>res.writeHead(500).end());
  });
  const options={databasePath,aiStudioPort:upstream.server.address().port,aiStudioToken:secret,
    builderOrigin:builder.origin,readVerifiedSession,grants};
  const post=(route,body,session=owner)=>fetch(builder.origin+route,{method:'POST',
    headers:{origin:builder.origin,'sec-fetch-site':'same-origin','content-type':'application/json',cookie:session.cookie},
    body:JSON.stringify(body)});
  try{
    assert.throws(()=>createPrivateWorkshopHost({...options,readVerifiedSession:null}),/not_configured/);
    await assert.rejects(stat(databasePath),{code:'ENOENT'});
    host=createPrivateWorkshopHost(options);
    await host.provision(requestOf(admin),{ownerId:'owner',id,name:'bench',payload:original});
    const early='a'.repeat(32);
    await assert.rejects(host.applyApproved(requestOf(owner),{id,expectedVersion:1,reviewId:early}),/trusted_approval_required/);
    const proposal={library:{forged:true},proposal:{assetId:id,expectedVersion:1,edits:{material:{roughness:0.3}}}};
    assert.equal((await post(ask,proposal,other)).status,403);
    const reviewResponse=await post(ask,proposal);
    assert.equal(reviewResponse.status,200);
    const review=await reviewResponse.json();
    assert.equal(review.filesChanged,false);
    assert.equal((await host.history(requestOf(owner),{id})).version,1);
    const decision=Object.fromEntries(['reviewId','assetId','expectedVersion','baseProjectionSha256','candidateProjectionSha256'].map(k=>[k,review[k]]));
    decision.confirmed=true;
    assert.equal((await post(grant,decision,relogin)).status,409,'another login cannot approve this review');
    assert.equal(receivedApprovals,0);
    const approvedResponse=await post(grant,decision);
    assert.equal(approvedResponse.status,200);
    const approved=await approvedResponse.json();
    assert.equal(approved.filesChanged,false);
    assert.equal((await host.history(requestOf(owner),{id})).version,1,'HTTP approval does not write');
    assert.equal(receivedApprovals,1);
    assert.equal((await post(grant,decision)).status,409,'one-use HTTP receipt');
    await assert.rejects(host.applyApproved(requestOf(relogin),{id,expectedVersion:1,reviewId:review.reviewId}),/trusted_approval_required/);
    const applied=await host.applyApproved(requestOf(owner),{id,expectedVersion:1,reviewId:review.reviewId});
    assert.equal(applied.version,2);
    assert.equal(applied.eventId,review.reviewId);
    await assert.rejects(host.applyApproved(requestOf(owner),{id,expectedVersion:1,reviewId:review.reviewId}),/scene_revision_conflict/);
    const undo=await host.undoApproved(requestOf(owner),{id,eventId:applied.eventId,undoId:'c'.repeat(32),expectedVersion:2});
    assert.equal(undo.version,3);
    host.close();host=createPrivateWorkshopHost(options);
    const history=await host.history(requestOf(owner),{id});
    assert.deepEqual(history.revisions.map(r=>r.version),[3,2,1]);
    assert.equal(history.revisions[0].sha256,history.revisions[2].sha256,'undo restored original bytes under a new version');
    owner.record.revoked=true;
    await assert.rejects(host.history(requestOf(owner),{id}),/scene_authorization_required/);
  }finally{
    host?.close();
    await Promise.all([close(builder),close(upstream)]);
    await rm(root,{recursive:true,force:true});
  }
});
