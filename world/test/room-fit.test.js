import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { emptyRoom } from '../src/world/life/furniture-room.js';
import { reviewRoomFit, suggestRoomFit } from '../src/world/life/room-fit.mjs';

const scene=buildApartments({settings:{detail:'low',dynamicLights:0}});
test('Room Fit uses real 2B geometry and proposes only valid existing stock',()=>{
  const original=JSON.stringify(scene.colliders);
  const r=suggestRoomFit('side-table',{colliders:scene.colliders,max:3});
  assert.equal(r.ok,true);
  assert.equal(r.checked,252);
  assert.ok(r.fitCount>=r.matches.length&&r.matches.length===3);
  for(const placement of r.matches) {
    const proposed={...emptyRoom(),items:[{id:'test',catalogId:'side-table',...placement}]};
    const checked=reviewRoomFit(proposed,scene.colliders);
    assert.equal(checked.ok,true);
    assert.equal(checked.probes.length,7);
    assert.deepEqual(checked.newlyBlocked,[]);
  }
  assert.equal(JSON.stringify(scene.colliders),original);
});
test('invalid stock, the real door footprint and excessive suggestions fail closed',()=>{
  assert.equal(suggestRoomFit('untrusted',{colliders:scene.colliders}).ok,false);
  const blocked=reviewRoomFit({...emptyRoom(),items:[{id:'door',catalogId:'side-table',x:6.5,z:-.5,rotation:0}]},scene.colliders);
  assert.equal(blocked.ok,false);
  assert.match(blocked.reason,/furnishing zone/);
  assert.throws(()=>suggestRoomFit('side-table',{max:100}),/result limit/);
});
