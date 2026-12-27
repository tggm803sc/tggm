import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createChesterRowanVisual,createRowanDetail,ROWAN_ID,ROWAN_LOOK } from '../src/world/game/chester-rowan-visual.js';
import { createNearHumanReservation } from '../src/world/game/near-human-reservation.js';
import { NEIGHBOURS } from '../src/world/life/neighborhood.js';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('original adult Ms. Rowan identity, anchor and bark remain authoritative',()=>{
 const row=NEIGHBOURS.find(x=>x.id===ROWAN_ID);
 assert.deepEqual([row.name,row.role,row.x,row.z,row.heading],['Ms. Rowan','Neighbour, two doors down',-48.4,4.3,1.6]);
 assert.equal(row.lines.near,'Drive safe. Everybody drives too fast on Main.');
 assert.deepEqual(ROWAN_LOOK,{skin:'sand',hair:'bun',hairColor:'auburn',outfit:'stage',accent:'#d94f8a'});
 assert.throws(()=>createRowanDetail({id:'male-suit'},{targetHeight:1.78,config:ROWAN_LOOK}),/adult female outfit/);
});
test('one leased original adult replaces proxy only near; synchronous revoke restores fallback',async()=>{
 const r=createNearHumanReservation(),fallback=new THREE.Group(),m=new THREE.Mesh(new THREE.BoxGeometry(.4,1.78,.3),new THREE.MeshBasicMaterial());m.position.y=.89;fallback.add(m);
 let made=0,disposed=0,fallbackDisposed=0,role='idle';
 const actor=createChesterRowanVisual({fallback,config:ROWAN_LOOK,reservation:r,disposeFallback:()=>fallbackDisposed++,load:async()=>({}),
 create:()=>{made++;const model=new THREE.Group();return {model,snapshot:()=>({meshes:8,triangles:7600,role}),
   update(dt,pose){role=pose.talking?'talk':'idle';},dispose(){disposed++;model.removeFromParent();}};}});
 assert.equal(actor.update(.1,false,12),false);assert.ok(fallback.visible);assert.equal(made,0);
 actor.update(.1,false,5);await settle();assert.ok(actor.update(.1,false,5));assert.equal(fallback.visible,false);
 assert.equal(r.snapshot().actors,1);assert.ok(actor.update(.1,true,4));assert.equal(actor.snapshot().role,'talk');
 const token=r.claim('other',3,()=>{});assert.ok(token);assert.ok(fallback.visible);assert.equal(disposed,1);
 assert.equal(actor.snapshot().active,false);r.release(token);
 actor.dispose();actor.dispose();assert.equal(fallbackDisposed,1);
 m.geometry.dispose();m.material.dispose();
});
