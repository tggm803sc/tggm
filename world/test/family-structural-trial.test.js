import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { compileFamilyConstructionTrial,createFamilyConstructionTrial,DEFAULT_TRIAL } from '../src/world/game/family-structural-trial.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { FOOT,blockedByCapsule,buildSurfaceIndex,groundAt,stepFoot } from '../src/world/game/foot-physics.js';
import { buildBuyHistory } from '../src/world/ui/build-buy-history.js';
const settings={mobile:true,detail:'low',dynamicLights:0};
const setup=streetFrame=>{
 const scene=buildConnectedChester({settings,streetFrame});
 const offsetZ=scene.familyPlotOffsetZ;
 const colliders=[...scene.colliders,...doorPanels(scene.doors)];
 return {scene,context:{offsetZ,colliders,grounds:scene.grounds,player:{x:0,z:6.6+offsetZ,y:0}}};
};
function physicalWalk(points,solids,grounds){
 const surface=buildSurfaceIndex(grounds),start=points[0];
 let p={...start,y:groundAt(surface,start.x,start.z,{feetY:0}).top,vy:0,grounded:true};
 let samples=0;
 for(const target of points.slice(1)){
  for(let n=0;Math.hypot(target.x-p.x,target.z-p.z)>.012&&n<700;n++){
   const dx=target.x-p.x,dz=target.z-p.z,gap=Math.hypot(dx,dz);
   p=stepFoot(p,{dirX:dx/gap,dirZ:dz/gap,speed:Math.min(2.3,gap*60)},{colliders:solids,surfaces:surface,floorY:0},1/60);
   assert.ok(!p.blocked&&!p.depenetrated&&p.grounded);samples++;
  }
  assert.ok(Math.hypot(target.x-p.x,target.z-p.z)<=.012);
 }
 return samples;
}
test('actual connected front lawn supports every bounded width/depth and door side, no original obstruction in house or yard',()=>{
 const {scene,context}=setup(false);
 for(const width of [2,3])for(const depth of [2,3,4])for(const door of ['north','south']){
  const plan=compileFamilyConstructionTrial({...DEFAULT_TRIAL,width,depth,door},context);
  assert.ok(plan.ok,plan.reason);
  assert.equal(plan.area,width*depth);
  assert.equal(plan.grounds.length,width*depth);
  assert.ok(plan.doorWidth>2*FOOT.radius);
  const sample=physicalWalk([plan.route.entry,plan.route.inside,plan.route.exit],[...context.colliders,...plan.colliders],[...context.grounds,...plan.grounds]);
  assert.ok(sample>40);
 }
 const plan=compileFamilyConstructionTrial(DEFAULT_TRIAL,context);
 const before=scene.batching;
 const all=[...scene.colliders,...plan.colliders];
 for(const [x,z] of [[0,6.6],[0,7.85],[-1.6,2.8],[-4.14,1.9],[-2,-8.5],[8.5,3.05],[10.24,3.03],[2.87,-8.42]]){
  assert.equal(blockedByCapsule(all,x,z,0),blockedByCapsule(scene.colliders,x,z,0));
 }
 assert.equal(before.after,185);
});
test('street-frame translation and invalid edits fail closed; exactly one preview is retained then fully disposed',()=>{
 const {scene,context}=setup(true);
 const originalSolids=JSON.stringify(scene.colliders),originalGround=JSON.stringify(scene.grounds);
 const originalChildren=scene.root.children.length;
 const trial=createFamilyConstructionTrial({root:scene.root,getContext:()=>context});
 const first=trial.stage(DEFAULT_TRIAL);assert.ok(first.ok,first.reason);
 assert.equal(first.origin.z,16+context.offsetZ);
 const group=scene.root.getObjectByName('family-construction-trial');
 assert.ok(group?.children.every(mesh=>mesh.isInstancedMesh));
 assert.ok(group.children.length<=3);
 const history=buildBuyHistory({...DEFAULT_TRIAL},20);
 const next=history.stage({...DEFAULT_TRIAL,depth:4,wall:'paint-charcoal'});
 assert.ok(trial.stage(next).ok);assert.equal(trial.staged.area,12);
 assert.equal(group.parent,null);
 assert.equal(trial.stage({...DEFAULT_TRIAL,width:99}).ok,false);assert.equal(trial.staged.area,12);
 assert.ok(trial.stage(history.undo()).ok);assert.equal(trial.staged.area,9);
 assert.ok(trial.stage(history.redo()).ok);assert.equal(trial.staged.area,12);
 assert.equal(scene.root.children.length,originalChildren+1);
 assert.ok(trial.revalidate().ok);
 // An existing asset entering the pocket between edit and walk blocks revalidation.
 context.colliders.push({minX:4.4,maxX:5.1,minZ:16+context.offsetZ,maxZ:17+context.offsetZ,tag:'placed-owner-prop'});
 assert.equal(trial.revalidate().ok,false);
 assert.equal(trial.staged.area,12);assert.equal(trial.visible,true);
 trial.dispose();trial.dispose();
 assert.equal(scene.root.children.length,originalChildren);
 assert.equal(scene.root.getObjectByName('family-construction-trial'),undefined);
 assert.equal(JSON.stringify(scene.colliders),originalSolids);
 assert.equal(JSON.stringify(scene.grounds),originalGround);
});
test('trial cannot run on an occupied or ungrounded site and refuses unsupported arbitrary inputs',()=>{
 const {context}=setup(false);
 assert.equal(compileFamilyConstructionTrial({...DEFAULT_TRIAL,origin:{x:0,z:0}},context).ok,false);
 assert.equal(compileFamilyConstructionTrial({...DEFAULT_TRIAL,wall:'unknown'},context).ok,false);
 assert.equal(compileFamilyConstructionTrial(DEFAULT_TRIAL,{...context,grounds:[]}).ok,false);
 assert.equal(compileFamilyConstructionTrial(DEFAULT_TRIAL,{...context,player:{x:4,z:16,y:0}}).ok,false);
});
