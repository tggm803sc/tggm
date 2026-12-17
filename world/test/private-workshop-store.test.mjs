import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { openPrivateWorkshopStore } from '../src/builder/private-workshop-store.mjs';

const scene={mode:'primitive',primitive:'cube',transform:{lift:0,scale:1,rotateY:0},
  material:{baseColor:'#abfac0',roughness:0.5,metalness:0,emissive:'#000000',opacity:1}};
const handle='a'.repeat(32), second='b'.repeat(32), undo='c'.repeat(32);
const input={credential:'owner-session',id:'asset-bench',expectedVersion:1,approvalHandle:handle};
function configure(databasePath){
  const revoked=new Set();
  const approve=new Map([[handle,0.25],[second,0.75]]);
  const options={
    databasePath,
    authorizeActor:async credential=>{
      if(revoked.has(credential))return null;
      const scopes=credential==='admin-session'?['scene:provision']:
        credential==='owner-session'||credential==='other-session'?['scene:approve','scene:review','scene:undo']:[];
      return {subject:credential,sessionId:'opaque-'+credential,active:true,revoked:false,expiresAt:Date.now()+60000,scopes};
    },
    redeemApproval:async (id,proof)=>approve.has(id)&&proof.subject==='owner-session'&&proof.sessionId==='opaque-owner-session'?
      {schema:'tgg.ai-studio.builder-approval.v1',status:'approved_for_local_builder_apply',sourceFormat:'tgg.world.builder.library.v1',
        reviewId:id,assetId:proof.id,expectedVersion:proof.expectedVersion,baseProjectionSha256:'a'.repeat(64),
        candidateProjectionSha256:'b'.repeat(64),approvalGranted:true,modelInvoked:false,filesChanged:false,
        changes:[{field:'material.roughness',before:0.5,after:approve.get(id)}]}:null,
  };
  return {options,revoked};
}
const provision=store=>store.provision({credential:'admin-session',ownerId:'owner-session',name:'Workbench',id:'asset-bench',payload:scene});
const loadScene=(store,credential='owner-session')=>store.resolveOwnedScene({credential,id:'asset-bench'});
const history=(store,credential='owner-session')=>store.history({credential,id:'asset-bench'});
function race(databasePath,approvalHandle,gate){
  return new Promise((resolve,reject)=>{
    const child=new Worker(new URL(import.meta.url),{workerData:{databasePath,approvalHandle,gate}});
    let result;
    child.once('message',r=>{result=r;});
    child.once('error',reject);
    child.once('exit',code=>code===0&&result?resolve(result):reject(new Error('storage worker exited '+code)));
  });
}

if(!isMainThread){
  const store=openPrivateWorkshopStore(configure(workerData.databasePath).options);
  try{
    const gate=new Int32Array(workerData.gate);
    Atomics.add(gate,0,1);
    Atomics.notify(gate,0);
    const count=Atomics.load(gate,0);
    if(count<2&&Atomics.wait(gate,0,count,3000)==='timed-out')throw Error('writer_barrier_timed_out');
    parentPort.postMessage({ok:true,...await store.applyApproved({...input,approvalHandle:workerData.approvalHandle})});
  }catch(error){parentPort.postMessage({ok:false,error:error.code||error.message});}
  finally{store.close();}
}else{
  test('private Workshop service authorizes every action, persists exact CAS and rolls back failed writes',async()=>{
    const root=await realpath(await mkdtemp(join(tmpdir(),'tgg-private-workshop-')));
    const databasePath=join(root,'workshop.sqlite');
    const {options,revoked}=configure(databasePath);
    let store;
    try{
      assert.throws(()=>openPrivateWorkshopStore({databasePath}),/private_authority_not_configured/);
      store=openPrivateWorkshopStore(options);
      await assert.rejects(store.provision({credential:'other-session',ownerId:'other-session',name:'Claimed',id:'asset-bench',payload:scene}),/scene_authorization_required/);
      assert.deepEqual(await provision(store),{id:'asset-bench',version:1});
      await assert.rejects(provision(store),/scene_already_provisioned/);
      await assert.rejects(loadScene(store,'other-session'),/scene_unavailable/);
      await assert.rejects(history(store,'other-session'),/scene_unavailable/);
      await assert.rejects(store.applyApproved({...input,credential:'other-session'}),/scene_unavailable/);
      await assert.rejects(store.applyApproved({...input,approvalHandle:{...input}}),/invalid_approval_target/);
      await assert.rejects(store.applyApproved({...input,approvalHandle:'d'.repeat(32)}),/trusted_approval_required/);
      revoked.add('owner-session');
      await assert.rejects(loadScene(store),/scene_authorization_required/);
      revoked.delete('owner-session');

      // Force a real SQLite error after guarded UPDATE and revision INSERT.
      const fault=new DatabaseSync(databasePath);
      try{
        fault.exec("CREATE TRIGGER fixture_fail BEFORE INSERT ON workshop_events BEGIN SELECT RAISE(ABORT,'fixture write aborted'); END");
        await assert.rejects(store.applyApproved(input),/fixture write aborted/);
        assert.equal((await loadScene(store)).version,1);
        assert.deepEqual((await loadScene(store)).library.assets[0].payload,scene);
        assert.equal((await history(store)).events.length,0);
        assert.equal((await history(store)).revisions.length,1);
        fault.exec('DROP TRIGGER fixture_fail');
      }finally{fault.close();}
      store.close();store=null;

      const gate=new SharedArrayBuffer(4);
      const writers=await Promise.all([race(databasePath,handle,gate),race(databasePath,second,gate)]);
      assert.equal(writers.filter(r=>r.ok).length,1);
      assert.deepEqual(writers.filter(r=>!r.ok),[{ok:false,error:'scene_revision_conflict'}]);
      const winner=writers.find(r=>r.ok);
      store=openPrivateWorkshopStore(options);
      const saved=await loadScene(store);
      assert.equal(saved.version,2);
      assert.equal(saved.library.assets[0].payload.material.roughness,winner.eventId===handle?0.25:0.75);
      assert.equal(saved.library.assets[0].payload.material.emissive,'#000000');
      assert.equal((await history(store)).events.length,1);
      await assert.rejects(store.undoApproved({credential:'other-session',id:input.id,eventId:winner.eventId,undoId:undo,expectedVersion:2}),/scene_unavailable/);
      assert.deepEqual(await store.undoApproved({credential:'owner-session',id:input.id,eventId:winner.eventId,undoId:undo,expectedVersion:2}),{id:input.id,version:3,eventId:undo});
      await assert.rejects(store.applyApproved(input),/scene_revision_conflict/);
      store.close();store=null;
      store=openPrivateWorkshopStore(options);
      assert.equal((await loadScene(store)).version,3);
      assert.deepEqual((await loadScene(store)).library.assets[0].payload,scene);
      const evidence=await history(store);
      assert.deepEqual(evidence.revisions.map(r=>r.version),[3,2,1]);
      assert.deepEqual(evidence.events.map(e=>e.action),['undo','apply']);
    }finally{store?.close();await rm(root,{recursive:true,force:true});}
  });
}
