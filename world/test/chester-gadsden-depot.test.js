import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildSurfaceIndex,stepFoot } from '../src/world/game/foot-physics.js';
import { buildGadsdenFreightDepot,GADSDEN_DEPOT as D } from '../src/world/game/chester-gadsden-depot.js';

function walk(world,start,targets){
 let s={...start,vy:0,grounded:true};
 for(const target of targets){
   let i=0;
   while(Math.hypot(s.x-target.x,s.z-target.z)>.055&&i++<2200){
     const d=Math.hypot(target.x-s.x,target.z-s.z);
     s=stepFoot(s,{dirX:(target.x-s.x)/d,dirZ:(target.z-s.z)/d,speed:2.5},world);
     assert.equal(s.grounded,true,'step-free depot route');
   }
   assert.ok(i<2200,'walk stuck near '+JSON.stringify({target,s}));
 }
 return s;
}
test('actual walking physics reaches the historic depot interior, its track overlook and returns',()=>{
 const built=buildGadsdenFreightDepot({mobile:true});
 const world={colliders:built.colliders,surfaces:buildSurfaceIndex(built.grounds)};
 const way=[D.entry,{x:-225,z:43.4},D.overlook];
 const there=walk(world,D.approach,way);
 const home=walk(world,there,[...way.slice(0,2).reverse(),D.approach]);
 assert.ok(Math.abs(home.x-D.approach.x)<.075);
 let blocked=there;
 for(let i=0;i<180;i++)blocked=stepFoot(blocked,{dirX:0,dirZ:-1,speed:2},world);
 assert.ok(blocked.z>36.7,'cannot walk through the overlook fence onto the rail');
});
test('rendered geometry stays clear of Walnut track and of the road crossover',()=>{
 const {root,grounds,colliders}=buildGadsdenFreightDepot();
 root.updateMatrixWorld(true);
 const objects=new THREE.Box3().setFromObject(root);
 assert.ok(objects.min.z>35.85,'nothing is built directly above the Walnut right of way');
 assert.ok(objects.max.x<=-174.999,'nothing enters existing West End roadway');
 assert.ok([...colliders,...grounds].every(b=>b.minZ>35.85&&b.maxX<=-174.999));
 assert.equal(root.getObjectByName('walnut-double-steel-rails'),undefined);
});
test('the freight shed keeps its gables, signage, visible rafters and bounded Mobile Low draw calls',()=>{
 const small=buildGadsdenFreightDepot({mobile:true}).root;
 const detailed=buildGadsdenFreightDepot().root;
 assert.ok(small.getObjectByName('gadsden-freight-depot-east-sign'));
 assert.ok(small.getObjectByName('gadsden-freight-history-board'));
 assert.ok(small.getObjectByName('gadsden-depot-timber-gable'));
 assert.ok(small.getObjectByName('gadsden-depot-rafter-instances').count>=32);
 assert.ok(small.children.filter(x=>x.isMesh).length<=23);
 assert.ok(small.getObjectByName('gadsden-depot-seams-instances').count<detailed.getObjectByName('gadsden-depot-seams-instances').count);
 assert.equal(small.children.filter(x=>x.isLight).length,0);
});

test('mounted depot shares one Walnut railroad and preserves the connected Saluda walk',async()=>{
 const {buildConnectedChester}=await import('../src/world/game/connected-chester.js');
 const info=buildConnectedChester({settings:{mobile:true,detail:'low'},streetFrame:true});
 const built=buildGadsdenFreightDepot({mobile:true});
 let railCount=0, depotCount=0;
 info.root.traverse(p=>{if(p.name==='walnut-street-railroad')railCount++;if(p.name===D.id)depotCount++;});
 assert.equal(railCount,1);assert.equal(depotCount,1);
 assert.ok(info.eastChesterPlaces.find(place=>place.id===D.id),'the placed exhibit is interactive');
 const obstacle=info.colliders.filter(c=>!c.tag?.startsWith('gadsden-depot-'));
 for(const box of built.colliders)assert.ok(!obstacle.some(c=>c.minX<box.maxX&&c.maxX>box.minX&&c.minZ<box.maxZ&&c.maxZ>box.minZ),box.tag);
 const step={colliders:info.colliders,surfaces:buildSurfaceIndex(info.grounds)};
 const there=walk(step,D.approach,[D.entry,{x:-225,z:43.4},D.overlook]);
 assert.ok(Math.abs(there.z-D.overlook.z)<.1);
});
