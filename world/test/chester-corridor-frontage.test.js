import test from 'node:test';
import assert from 'node:assert/strict';
import { CHESTER_CORRIDOR_FRONTAGES, buildChesterCorridorFrontages } from '../src/world/game/chester-corridor-frontage.js';

test('Chester corridor shops, gas canopy and chapel sit on distinct lots with road-facing signs',()=>{
 const {root,colliders}=buildChesterCorridorFrontages();root.updateMatrixWorld(true);
 assert.equal(root.children.length,4);
 for(const plan of CHESTER_CORRIDOR_FRONTAGES){
   const frontage=root.getObjectByName('chester-corridor-'+plan.id);
   const sign=frontage.getObjectByName('sign-'+plan.id);
   const access=frontage.getObjectByName('access-'+plan.id);
   assert.ok(sign.position.z>.30,'sign floats clear of fascia and mesh face');
   assert.ok(access&&access.position.z>0,'building has a drive from Main Street');
   const box=colliders.find(c=>c.tag==='chester-commercial:'+plan.id);
   assert.ok(box.minZ>=28 && box.maxZ>box.minZ,'no building collider blocks Main Street');
 }
 assert.equal(colliders.filter(c=>c.tag==='chester-pump').length,2);
 assert.equal(colliders.filter(c=>c.tag==='chester-canopy-post').length,4);
});
