import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { BUILD_ZONE } from '../src/world/life/furniture-room.js';

const scene=buildApartments({ settings:{dynamicLights:0,detail:'low'} });
scene.root.updateMatrixWorld(true);
const box=(name)=>{
 const node=scene.root.getObjectByName(name);
 assert.ok(node,'missing '+name);
 const bounds=node.userData.mergedBounds;
 return bounds
  ? {min:{x:bounds.minX,y:bounds.minY,z:bounds.minZ},max:{x:bounds.maxX,y:bounds.maxY,z:bounds.maxZ}}
  : new Box3().setFromObject(node);
};
const close=(a,b,epsilon=0.014)=>assert.ok(Math.abs(a-b)<epsilon,`${a} should meet ${b}`);

test('lease, kit entrance, furnished seat, and recording aisle retain real walkable paths',()=>{
 for (const [x,z] of [[5.9,-9.2],[5.9,-7.1],[11.1,-5.8],[11.1,-4],[11.1,-3.7],[11.1,-.65],
  [11.15,1.12],[11.35,2.7],[12.5,5.2],[12.25,6.105],[14.8,-5.8],[14.8,-4],
  [14.8,-3.2],[16.7,-2.6],[16.4,-.4],[15.2,-.4]]) {
  assert.equal(blockedByCapsule(scene.colliders,x,z,0),null,`arrival obstructed at ${x}, ${z}`);
 }
 assert.equal(scene.homeAnchors.find(a=>a.id==='unit').x,15.4);
 assert.equal(scene.homeAnchors.find(a=>a.id==='studio').x,14.8);
 assert.equal(scene.root.children.filter(n=>n.isLight).length,0);
});

test('the actual thresholds carry the 2B signs and do not add low overhangs or floor overlaps',()=>{
 const entrance=box('apartment-door-number-2B');
 assert.ok(entrance.min.z>-4.17 && entrance.max.z<-4.0);
 const second=box('apartment-2b-kitchen-approach');
 assert.ok(second.min.x>10 && second.max.x<12);
 for(const id of ['studio','kitchen']){
  const valance=box('apartment-public-hall-2b-'+id+'-valance');
  assert.ok(valance.min.y>2.4,'valance must clear the standing capsule');
  close(valance.max.y,2.7);
  const threshold=box('apartment-public-hall-2b-'+id+'-threshold');
  assert.ok(threshold.max.y<.06,'threshold is flush, not a step');
 }
 close(box('unit-hall').max.z,box('unit-2b').min.z);
});

test('nook curtains and wall print stay outside saved furnishing bounds, and displays touch their supports',()=>{
 for(const name of ['apartment-bedroom-curtain-left','apartment-bedroom-curtain-right',
  'apartment-studio-curtain-left','apartment-studio-curtain-right','apartment-2b-nook-wall-print-frame']){
  const b=box(name);
  assert.ok(b.min.z>BUILD_ZONE.maxZ && b.max.z<7.90,`${name} intrudes into the furnishing space`);
 }
 const top=box('apartment-studio-worktop');
 for(const [i,name] of ['apartment-studio-monitor','apartment-studio-monitor-right'].entries()){
  const foot=box('apartment-studio-monitor-foot-'+i);
  const neck=box('apartment-studio-monitor-neck-'+i);
  close(top.max.y,foot.min.y);
  close(foot.max.y,neck.min.y);
  close(neck.max.y,box(name).min.y);
 }
 assert.ok(box('apartment-studio-monitor').max.x<box('apartment-studio-monitor-right').min.x);
 for(let i=0;i<3;i++)close(box('apartment-acoustic-panel-'+i).min.x,12.72);
});
