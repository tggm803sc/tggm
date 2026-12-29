import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {blockedByCapsule,moveCapsule} from '../src/world/game/foot-physics.js';
const h=buildFamilyHome({settings:{mobile:true,dynamicLights:0,detail:'low'},includeThresholdView:false});
h.root.updateMatrixWorld(true);
test('gallery is actual wall-mounted original atlas geometry and the hall runner is a thin floor cover',()=>{
 for(const [x,y,z,dir] of [[0,1.67,-5.42,-1],[0,1.64,-.52,-1],[0,1.71,-.78,1]]){
  const hit=new Raycaster(new Vector3(x,y,z),new Vector3(dir,0,0),0,3).intersectObject(h.root,true)
    .find(v=>v.object.material?.name==='residential-atlas-picture');
  assert.ok(hit,'actual atlas portrait in hallway');
  assert.ok(Math.abs(hit.point.x)>2.70&&Math.abs(hit.point.x)<2.85,'picture stays flush on wall, never spanning corridor');
 }
 const hit=new Raycaster(new Vector3(.45,.18,-2.45),new Vector3(0,-1,0),0,.3).intersectObject(h.root,true)
  .find(v=>v.object.material?.name==='residential-atlas-textile');
 assert.ok(hit,'original textile runner rendered');
 assert.ok(Math.abs(hit.point.y-.038)<1e-5);
});
test('decor does not obstruct normal central hallway with original capsule, floor or draw budget',()=>{
 let a={x:0,y:.03,z:-6.4};
 for(const z of [-5.45,-3.15,-1.2,1.8,2.8,-1.2,-3.15,-6.4]){
  assert.equal(blockedByCapsule(h.colliders,0,z,.03),null);
  const b=moveCapsule(a,0,z-a.z,h.colliders);assert.equal(b.blocked,false);assert.ok(Math.abs(b.z-z)<1e-6);a={x:0,y:.03,z};
 }
 assert.equal(h.batching.after,185);assert.equal(h.batching.batches,66);
});
