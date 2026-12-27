import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildChesterDowntownShoppers, CHESTER_DOWNTOWN_SHOPPER_ROUTES,sampleChesterDowntownShopper } from '../src/world/game/chester-downtown-shoppers.js';
import { COURTHOUSE_VISITOR_RANGE,createCourthouseVisitor } from '../src/world/game/courthouse-visitor.js';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const near={player:{x:-199,z:-175.9}},far={player:{x:-184,z:-176.5}};
const fixture=()=>{
 let loads=0,disposals=0,updates=0,resolve;
 const loaded=new Promise(r=>resolve=r);
 const c=buildChesterDowntownShoppers({settings:{mobile:true},loadVisitor:()=>{loads++;return loaded;},
 createVisitor:()=>{const model=new THREE.Group();return {model,update(){updates++;},snapshot:()=>({role:'walk',triangles:100,meshes:1}),dispose(){disposals++;model.removeFromParent();}};}});
 return {c,resolve,counts:()=>({loads,disposals,updates})};
};
test('near licensed visitor replaces exactly one original proxy and restores it beyond range',async()=>{
 const {c,resolve,counts}=fixture();
 c.update(.2,far);assert.equal(c.snapshot().proxyCount,1);assert.equal(counts().loads,0);
 c.update(.2,near);assert.equal(c.snapshot().proxyCount,1);assert.equal(c.snapshot().visitorVisual.state,'loading');
 await settle();assert.equal(counts().loads,1);resolve({});await settle();
 c.update(.2,near);const a=c.snapshot();assert.equal(a.budget,1);assert.equal(a.people.length,1);
 assert.equal(a.proxyCount,0);assert.ok(a.visitorVisual.active);
 const p=a.people[0],original=sampleChesterDowntownShopper(CHESTER_DOWNTOWN_SHOPPER_ROUTES[1],a.time);
 assert.equal(p.x,original.x);assert.equal(p.z,original.z);assert.equal(p.heading,original.heading);
 c.update(.2,far);assert.equal(c.snapshot().proxyCount,1);assert.equal(c.snapshot().visitorVisual.active,false);
 c.update(.2,near);await settle();c.update(.2,near);assert.equal(c.snapshot().proxyCount,0);assert.equal(counts().loads,2);
 c.dispose();c.dispose();assert.equal(counts().disposals,2);
});
test('removed Chester root disposes clone once; fresh root independently creates it',async()=>{
 const scene=new THREE.Group();
 for(let i=0;i<2;i++){
 const {c,resolve,counts}=fixture();const region=new THREE.Group();scene.add(region);region.add(c.root);
 c.update(.2,near);await settle();resolve({});await settle();c.update(.2,near);
 assert.ok(c.snapshot().visitorVisual.active);scene.remove(region);
 assert.equal(counts().disposals,1);assert.equal(c.snapshot().visitorVisual.active,false);
 c.update(.2,near);assert.equal(counts().disposals,1);
 }
});
test('late load after scene removal cannot attach an actor',async()=>{
 const {c,resolve,counts}=fixture(),scene=new THREE.Group(),region=new THREE.Group();
 scene.add(region);region.add(c.root);c.update(.2,near);await settle();scene.remove(region);
 resolve({});await settle();assert.equal(counts().disposals,0);assert.equal(c.snapshot().visitorVisual.active,false);
});
test('missing asset holds proxy without repeated request or full model fallback',async()=>{
 let calls=0;const c=buildChesterDowntownShoppers({settings:{mobile:true},loadVisitor:()=>{calls++;throw Error('missing');}});
 c.update(.2,near);await settle();for(let i=0;i<4;i++)c.update(.2,near);
 assert.equal(calls,1);assert.equal(c.snapshot().proxyCount,1);assert.equal(c.snapshot().visitorVisual.state,'unavailable');
 assert.equal(COURTHOUSE_VISITOR_RANGE,8);
 assert.throws(()=>createCourthouseVisitor({entry:{file:'identity/casual-man-rigged.glb'}}),/mobile visitor/);
});
