import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { moveCapsule } from '../src/world/game/foot-physics.js';

const { root, colliders } = buildApartments({ settings: { dynamicLights: 0 } });
root.updateMatrixWorld(true);

function bounds(id) {
  const prop = root.getObjectByName(id);
  assert.ok(prop, 'missing ' + id);
  const saved = prop.userData.mergedBounds;
  if (saved) return { lo: [saved.minX, saved.minY, saved.minZ], hi: [saved.maxX, saved.maxY, saved.maxZ] };
  const box = new Box3().setFromObject(prop);
  assert.ok(!box.isEmpty(), id + ' has no rendered bounds');
  return { lo: box.min.toArray(), hi: box.max.toArray() };
}
function restsOn(upperId, lowerId, tolerance = 0.032) {
  const a = bounds(upperId), b = bounds(lowerId);
  assert.ok(Math.abs(a.lo[1] - b.hi[1]) <= tolerance, upperId + ' is not supported by ' + lowerId);
  for (const axis of [0, 2]) assert.ok(a.lo[axis] < b.hi[axis] && b.lo[axis] < a.hi[axis]);
}

test('2B furniture stays supported after named static batching', () => {
  restsOn('apartment-bed-mattress', 'apartment-bed-base');
  restsOn('apartment-bed-sheet', 'apartment-bed-mattress');
  restsOn('apartment-bed-duvet', 'apartment-bed-sheet');
  restsOn('apartment-bed-pillow-left', 'apartment-bed-sheet');
  const cover = bounds('apartment-bed-duvet');
  assert.ok(cover.hi[1] - cover.lo[1] > 0.18, 'cover has a shaped top instead of a thin plane');
  restsOn('apartment-television-foot-4.16', 'apartment-media-console');
  restsOn('apartment-television', 'apartment-television-foot-4.16');
  assert.ok(bounds('apartment-television-screen').lo[0] >= bounds('apartment-television').hi[0]);
  restsOn('apartment-studio-lamp-base', 'apartment-studio-worktop');
  restsOn('apartment-studio-lamp-stem', 'apartment-studio-lamp-base');
  restsOn('apartment-studio-lamp', 'apartment-studio-lamp-stem');
});

test('2B bath side wall blocks the player while both entrances remain clear', () => {
  const entry = moveCapsule({ x: 6.5, y: 0, z: -0.5 }, 0.9, 0, colliders);
  assert.ok(!entry.blocked && entry.x > 7.35, 'old west doorway lane remains open');
  const bathroom = moveCapsule({ x: 8.24, y: 0, z: -0.75 }, 0, 1.1, colliders);
  assert.ok(!bathroom.blocked && bathroom.z > 0.30, 'walk from dry aisle into tile bathroom');
  const wall = moveCapsule({ x: 11.25, y: 0, z: 0.7 }, -1.4, 0, colliders);
  assert.ok(wall.blockedX && wall.x > 10.9, 'cannot walk through the bathroom side wall');
  const ceilingLights = [];
  root.traverse((node) => { if (node.isPointLight) ceilingLights.push(node); });
  assert.equal(ceilingLights.length, 0, 'no new dynamic light in Mobile Low');
});


test('record crate sits inside the studio desk footprint below the worktop', () => {
  const desk=bounds('apartment-studio-worktop');
  for (const name of ['crate',...Array.from({length:7},(_,i)=>'vinyl-'+i)]) {
    const b=bounds('apartment-studio-'+name);
    assert.ok(b.hi[1]<desk.lo[1] && b.lo[1]>=0);
    for (const k of [0,2]) assert.ok(b.lo[k]>=desk.lo[k] && b.hi[k]<=desk.hi[k]);
  }
});