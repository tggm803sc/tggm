import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNearHumanReservation,createNearHumanVisual,NEAR_HUMAN_LIMITS } from '../src/world/game/near-human-reservation.js';
import { buildChesterStatePark,sampleChesterParkTrail } from '../src/world/game/chester-state-park.js';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('single session lease chooses nearest, revokes before granting, and rejects stale/oversize proof',()=>{
 const r=createNearHumanReservation(),events=[];
 const a=r.claim('visitor',5,()=>events.push('visitor-revoked'));assert.ok(a);
 assert.equal(r.snapshot().pending,true);assert.equal(r.snapshot().actors,0);
 assert.equal(r.publish(a,{triangles:39080,meshes:1}),true);
 assert.equal(r.claim('jogger',6,()=>{}),null);
 const b=r.claim('jogger',4,()=>events.push('jogger-revoked'));assert.ok(b);
 assert.deepEqual(events,['visitor-revoked']);assert.equal(r.snapshot().actors,0);
 assert.equal(r.publish(a,{triangles:39080,meshes:1}),false);
 assert.equal(r.publish(b,{triangles:NEAR_HUMAN_LIMITS.triangles+1,meshes:1}),false);
 assert.deepEqual(events,['visitor-revoked','jogger-revoked']);assert.equal(r.snapshot().owner,null);
 const c=r.claim('z',3,()=>events.push('z'));const d=r.claim('a',3,()=>events.push('a'));
 assert.ok(c&&d);assert.equal(r.snapshot().owner,'a');r.clear();r.clear();
 assert.deepEqual(events,['visitor-revoked','jogger-revoked','z','a']);
});
test('pending load cannot attach after lease lost or nested scene teardown; fresh lease can reuse source',async()=>{
 const r=createNearHumanReservation(),outer=new THREE.Group(),street=new THREE.Group(),park=new THREE.Group();
 outer.add(street);let resolve,created=0,disposed=0;
 const load=()=>new Promise(x=>resolve=x);
 const create=()=>{created++;const model=new THREE.Group();return {model,snapshot:()=>({triangles:39080,meshes:1}),update(){},dispose(){disposed++;model.removeFromParent();}};};
 const a=createNearHumanVisual({root:street,id:'visitor',reservation:r,load,create});
 a.update(.1,{x:0,z:0},0,5,true);await settle();r.clear();a.dispose();
 resolve({});await settle();assert.equal(created,0);assert.equal(street.children.length,0);
 const b=createNearHumanVisual({root:park,id:'park-jogger-1',reservation:r,load:async()=>({}),create});
 b.update(.1,{x:0,z:0},0,4,true);await settle();assert.ok(b.update(.1,{x:0,z:0},0,4,true));
 assert.deepEqual(r.snapshot(),{owner:'park-jogger-1',pending:false,actors:1,triangles:39080,meshes:1,mixers:1});
 r.clear();b.dispose();assert.equal(disposed,1);assert.equal(park.children.length,0);assert.equal(r.snapshot().owner,null);
});
test('park retains original safe-hide, route, cap, and fallback while detailed jogger moves',async()=>{
 const r=createNearHumanReservation();let created=0,disposed=0;
 const p=buildChesterStatePark({settings:{mobile:true},nearHumanReservation:r,loadJogger:async()=>({}),
  createJogger:()=>{created++;const model=new THREE.Group();return {model,
    snapshot:()=>({triangles:39080,meshes:1,role:'jog',clip:'run'}),
    update(dt,pose){model.position.set(pose.x,.035,pose.z);},dispose(){disposed++;model.removeFromParent();}};}});
 const row=p.parkJoggerDetail.snapshot(),near=sampleChesterParkTrail(row.distance+5);
 p.update(.1,{player:near});await settle();p.update(.1,{player:near});
 assert.equal(p.stats.joggers,1);assert.equal(p.parkJoggerDetail.snapshot().active,true);assert.equal(p.parkJoggerDetail.snapshot().visible,false);
 const close=sampleChesterParkTrail(p.parkJoggerDetail.snapshot().distance);
 p.update(0,{player:close});assert.equal(p.parkJoggerDetail.snapshot().active,false);assert.equal(p.parkJoggerDetail.snapshot().visible,false);
 p.update(0,{player:p.spawn});assert.equal(p.parkJoggerDetail.snapshot().visible,true);
 assert.equal(r.snapshot().actors,0);assert.equal(created,1);assert.equal(disposed,1);
 assert.equal(p.colliders.some(c=>c.tag.includes('jogger')),false);p.parkJoggerDetail.dispose();
});
