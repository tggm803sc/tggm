import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {buildFamilyHome,HOME_ROOMS} from '../src/world/game/family-home.js';
import {FAMILY_FURNISHING_DETAILS,buildFamilyFurnishingDetails} from '../src/world/game/family-house-furnishing-details.js';
const home=buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0},includeThresholdView:false});
test('actual playable Family House contains supported detail sets in all nine rooms and dining',()=>{
 const f=home.furnishingDetails;
 assert.deepEqual(f.skipped,[]);
 assert.equal(f.rows.length,FAMILY_FURNISHING_DETAILS.length);
 assert.ok(HOME_ROOMS.every(r=>f.rows.some(row=>row.room===r.id)));
 assert.ok(f.rows.some(row=>row.room==='dining'));
 for(const row of f.rows){
  const support=home.colliders.find(c=>c.tag===row.support&&row.bounds.minX>=c.minX-1e-4&&row.bounds.maxX<=c.maxX+1e-4&&row.bounds.minZ>=c.minZ-1e-4&&row.bounds.maxZ<=c.maxZ+1e-4);
  assert.ok(support,row.id);assert.ok(row.meshCount>=2,row.id);
  assert.ok(home.root.getObjectByName('family-furnish-'+row.id),row.id);
 }
 assert.ok(f.batching.after<=10,'shared static detail draw count '+f.batching.after);assert.ok(f.batching.merged>40);
 assert.ok(home.root.getObjectByName('family-lived-in-detail-batch'));
 console.log('Furnishing evidence',JSON.stringify({sets:f.rows.length,rooms:[...new Set(f.rows.map(r=>r.room))],triaged:f.skipped,batches:f.batching.after}));
});
test('furnishing fitout does not alter canonical collision or unsupported floor placement',()=>{
 const snapshot=structuredClone(home.colliders),root=new Group();
 const f=buildFamilyFurnishingDetails(root,home.colliders);
 assert.deepEqual(home.colliders,snapshot);assert.equal(f.rows.length,14);
 const empty=buildFamilyFurnishingDetails(new Group(),[]);assert.equal(empty.rows.length,0);assert.equal(empty.skipped.length,14);
});
