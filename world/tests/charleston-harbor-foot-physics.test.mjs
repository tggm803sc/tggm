import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCharlestonHarborReview} from '../src/world/harbor/charleston-blockout.js';
import {HARBOR,harborSurface} from '../src/world/harbor/charleston-layout.js';
import {prepareHarborFootWorld} from '../src/world/harbor/charleston-foot-physics-review.js';
import {groundAt,stepFoot,FOOT} from '../src/world/game/foot-physics.js';
function walk(state,targets,world){
 let ticks=0,metres=0,blocked=0,airborne=0,groundKinds=new Set(),dep=0;
 for(const target of targets){
  let guard=0;
  while(Math.hypot(target.x-state.x,target.z-state.z)>1e-5){
   if(++guard>20000)throw Error('route target not reached '+JSON.stringify({target,state,blocked}));
   const dx=target.x-state.x,dz=target.z-state.z,d=Math.hypot(dx,dz);
   const prior=state;state=stepFoot(state,{dirX:dx/d,dirZ:dz/d,speed:Math.min(2.2,d*60)},world,1/60);
   metres+=Math.hypot(state.x-prior.x,state.z-prior.z);ticks++;if(state.blocked)blocked++;
   if(state.depenetrated)dep++;if(!state.grounded)airborne++;
   if(state.surface)groundKinds.add(state.surface);
   assert.notEqual(harborSurface(state.x,state.z),'water');assert.notEqual(harborSurface(state.x,state.z),'outside');
   assert.ok(state.surface,'no fallback floor');
  }
 }
 return {state,ticks,metres,blocked,airborne,groundKinds:[...groundKinds],depenetrated:dep};
}
test('existing foot physics accepts actual scene descriptors and never registers a new region',()=>{
 const {root,dispose}=buildCharlestonHarborReview(),model=prepareHarborFootWorld(root);
 assert.ok(model.passed);assert.equal(model.locked,true);assert.equal(root.userData.unlock,false);
 assert.equal(model.world.radius,FOOT.radius);
 assert.ok(model.colliders.some(c=>c.tag==='harbor-water-beyond-pier'));
 assert.ok(model.grounds.some(s=>s.kind==='pier-plank'&&Math.abs(s.top-.345)<1e-6));
 assert.equal(groundAt(model.world.surfaces,0,45),null); // no manufactured floor in water
 dispose();
});
test('actual existing stepFoot solver walks the entire harbor fixture out and back continuously',()=>{
 const {root,dispose}=buildCharlestonHarborReview(),{world}=prepareHarborFootWorld(root);
 const start=HARBOR.footRoute[0],y=groundAt(world.surfaces,start.x,start.z).top;
 const initial={...start,y,vy:0,grounded:true};
 const outbound=walk(initial,HARBOR.footRoute.slice(1),world);
 assert.ok(Math.hypot(outbound.state.x-HARBOR.contact.x,outbound.state.z-HARBOR.contact.z)<.001);
 const back=walk(outbound.state,[...HARBOR.footRoute].reverse().slice(1),world);
 assert.ok(Math.hypot(back.state.x-start.x,back.state.z-start.z)<.001);
 assert.equal(outbound.blocked+back.blocked,0);assert.equal(outbound.depenetrated+back.depenetrated,0);
 assert.ok(Math.abs(outbound.metres+back.metres-222.44)<.02);
 assert.ok(outbound.groundKinds.includes('pier-plank'));
 console.log('FOOT_SOLVER_RECEIPT',JSON.stringify({outbound,back,locked:root.userData.unlock===false}));dispose();
});
test('actual solver blocks attempts to enter water at the end of the pier or outside the public gap',()=>{
 const {root,dispose}=buildCharlestonHarborReview(),{world}=prepareHarborFootWorld(root);
 for(const start of [{x:30,z:50.8,dirX:0,dirZ:1},{x:0,z:12.1,dirX:0,dirZ:1}]){
  let state={x:start.x,z:start.z,y:groundAt(world.surfaces,start.x,start.z).top,vy:0,grounded:true};
  let blocked=0;
  for(let i=0;i<120;i++){state=stepFoot(state,{dirX:start.dirX,dirZ:start.dirZ,speed:2.2},world,1/60);blocked+=Number(state.blocked)}
  assert.ok(blocked>0);assert.notEqual(harborSurface(state.x,state.z),'water');assert.ok(state.surface);
 }
 dispose();
});
test('photo foliage and paving geometry passes the same existing solver route without moving the fixtures',async()=>{
 const THREE=await import('three');
 const photoAssets={leafColor:new THREE.Texture(),leafAlpha:new THREE.Texture(),grassColor:new THREE.Texture()};
 const paverAssets={color:new THREE.Texture(),normal:new THREE.Texture(),rough:new THREE.Texture()};
 const {root,dispose}=buildCharlestonHarborReview({photoAssets,paverAssets,wallDetail:true}),{world}=prepareHarborFootWorld(root);
 const start=HARBOR.footRoute[0],y=groundAt(world.surfaces,start.x,start.z).top;
 const a=walk({...start,y,vy:0,grounded:true},HARBOR.footRoute.slice(1),world),b=walk(a.state,[...HARBOR.footRoute].reverse().slice(1),world);
 assert.equal(a.blocked+b.blocked+a.depenetrated+b.depenetrated,0);
 assert.ok(Math.abs(a.metres+b.metres-222.44)<.02);
 assert.equal(root.userData.unlock,false);dispose();
 [...Object.values(photoAssets),...Object.values(paverAssets)].forEach(t=>t.dispose());
});
test('existing solver rejects walking into building, bench and rooted trunk',()=>{
 const {root,dispose}=buildCharlestonHarborReview(),{world}=prepareHarborFootWorld(root);
 for(const start of [{x:-44,z:2,dirZ:-1},{x:-34.3,z:7,dirZ:1},{x:-55,z:2.8,dirZ:-1}]){
  let state={x:start.x,z:start.z,y:groundAt(world.surfaces,start.x,start.z).top,vy:0,grounded:true};
  let blocks=0;for(let i=0;i<120;i++){state=stepFoot(state,{dirX:0,dirZ:start.dirZ,speed:2.2},world,1/60);blocks+=Number(state.blocked)}
  assert.ok(blocks>0);assert.ok(state.surface);
 }
 dispose();
});
