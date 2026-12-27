import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createNyceNearVisual,createNyceDetail,NYCE_VISUAL_ID} from '../src/world/game/chester-nyce-visual.js';
import {createNearHumanReservation} from '../src/world/game/near-human-reservation.js';
import {getAuthoredCastNpc} from '../src/world/game/carolinas-authored-cast.js';
const npc=getAuthoredCastNpc(NYCE_VISUAL_ID);
const settle=()=>new Promise(r=>setImmediate(r));
function fake({load=async()=>({}),reservation=createNearHumanReservation(),bad=false}={}){
 let made=0,removed=0,proxyDisposed=0;
 const fallback=new THREE.Group(),actor=createNyceNearVisual({npc,fallback,reservation,load,disposeFallback:()=>proxyDisposed++,
   create:()=>{made++;if(bad)throw Error('asset guard fail');const model=new THREE.Group();return {model,snapshot:()=>({meshes:8,triangles:6418,actualMixers:1}),update(){},dispose(){removed++;model.removeFromParent();}};}});
 return {actor,fallback,reservation,counts:()=>[made,removed,proxyDisposed]};
}
test('original Nyce identity/cue and floor unchanged',()=>{
 assert.equal(npc.sceneId,'scene-chester-second-spin');
 assert.equal(npc.appearance.bodyPreset,'male-hoodie');assert.equal(npc.appearance.accent,'#ae9483');
 assert.throws(()=>createNyceDetail({id:'female-suit'},npc),/exact original pilot/);
});
test('near-only, one lease, synchronous replacement/revoke, fallback and re-entry',async()=>{
 const {actor,fallback,reservation:r,counts}=fake();
 assert.equal(actor.update(.1,false,9),false);assert.equal(fallback.visible,true);
 assert.equal(actor.update(.1,false,5),false);await settle();assert.equal(actor.update(.1,false,5),true);
 assert.deepEqual(r.snapshot(),{owner:NYCE_VISUAL_ID,pending:false,actors:1,triangles:6418,meshes:8,mixers:1});
 assert.equal(actor.root.children.length,2);assert.equal(fallback.visible,false);
 const other=r.claim('nearer',4,()=>{});assert.ok(other);assert.equal(fallback.visible,true);assert.equal(actor.root.children.length,1);assert.deepEqual(counts(),[1,1,0]);
 assert.equal(actor.update(.1,true,5),false);r.release(other);
 actor.update(.1,false,5);await settle();assert.equal(actor.update(.1,false,5),true);
 actor.update(.1,false,9);assert.equal(r.snapshot().owner,null);assert.equal(fallback.visible,true);assert.equal(actor.root.children.length,1);
 actor.dispose();actor.dispose();assert.deepEqual(counts(),[2,2,1]);
});
test('pending stale resource and rejected exact rig fail closed, without destroying original fallback',async()=>{
 let resolve;const x=fake({load:()=>new Promise(r=>resolve=r)});
 x.actor.update(.1,false,5);await settle();x.reservation.clear();x.actor.dispose();resolve({});await settle();assert.deepEqual(x.counts(),[0,0,1]);assert.equal(x.actor.root.children.length,0);
 const y=fake({bad:true});y.actor.update(.1,false,4);await settle();assert.equal(y.actor.update(.1,false,4),false);
 assert.equal(y.actor.snapshot().failure,'asset guard fail');assert.equal(y.fallback.visible,true);assert.equal(y.reservation.snapshot().owner,null);y.actor.dispose();
});
