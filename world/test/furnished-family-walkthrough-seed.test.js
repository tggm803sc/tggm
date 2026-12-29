import test from 'node:test';
import assert from 'node:assert/strict';
import {QA_PLAN,SEGMENT_STARTS,makeFurnishedWalkthroughSeed,segmentWaypoints} from '../scripts/furnished-family-walkthrough-seed.mjs';

test('exact actual #1435 QA plan, eight owned catalog items and v4 fixture reproduced through native save helpers',()=>{
 assert.equal(QA_PLAN.sourceRevision,'f196164259e7986d64117ee7337aa2994ceace71');
 assert.equal(QA_PLAN.sourceReceiptSha256,'bcb0afea98e4aa7f15de6ecdfb7fc3f67a1c48ad3a26cccdb4c655272458de76');
 assert.equal(QA_PLAN.room.items.length,8);
 assert.deepEqual(QA_PLAN.fixtures,{version:4,mirror:'original',coffeeTable:'south',sectional:'wall',livingPreset:'wide'});
 const snapshots=['upper','lower'].map(segment=>({segment,...makeFurnishedWalkthroughSeed(segment)}));
 for(const {segment,serialized,profile,start,routeReceipt} of snapshots){
  const {slots}=JSON.parse(serialized);assert.equal(slots.length,1);assert.equal(slots[0].profile.id,'furnished-walk-'+segment+'-qa');
  assert.equal(profile.cash,3313);assert.equal(slots[0].profile.cash,3313);
  assert.deepEqual(slots[0].world.life.familyFixtures,QA_PLAN.fixtures);assert.deepEqual(slots[0].world.life.familyFurniture.room,QA_PLAN.room);
  assert.deepEqual(slots[0].world.position.player,SEGMENT_STARTS[segment]);assert.deepEqual(start,SEGMENT_STARTS[segment]);
  assert.equal(routeReceipt.length,segmentWaypoints(segment).length);
  assert.ok(routeReceipt.every(r=>!r.blocked&&!r.targetBlocker&&r.error<.001),JSON.stringify(routeReceipt.filter(r=>r.blocked||r.targetBlocker)));
 }
 assert.notEqual(snapshots[0].profile.id,snapshots[1].profile.id);assert.notEqual(snapshots[0].serialized,snapshots[1].serialized);
 assert.throws(()=>makeFurnishedWalkthroughSeed('combined'),/independent/);
});
