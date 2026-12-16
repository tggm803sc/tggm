import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { tashaCourtyardRoutine as pose } from '../src/world/game/apartment-neighbor-routine.js';
import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';

test('one established neighbor takes a continuous west courtyard round trip on the city clock', () => {
  const night = pose(6);
  const day = pose(12);
  assert.equal(pose(7).z, night.z);
  assert.equal(pose(7.125).z, day.z);
  assert.equal(pose(17).z, day.z);
  assert.equal(pose(17.125).z, night.z);
  assert.equal(pose(7.0625).z, pose(17.0625).z);
  assert.equal(pose(7.0625).heading, Math.PI);
  assert.equal(pose(17.0625).heading, 0);
  assert.equal(night.speed, 0);
  assert.ok(pose(7.0625).speed > 0.8 && pose(7.0625).speed < 1.2);
  assert.deepEqual(pose(12), pose(36));
  assert.deepEqual(pose(0), pose(24));
});

test('both directions clear shipped courtyard geometry without entering a door or objective zone', () => {
  const scene = buildApartments({ settings: { dynamicLights: 0 } });
  const cast = scene.npcs;
  assert.equal(cast.length, 5);
  assert.deepEqual(cast.filter(npc => npc.routine).map(npc => npc.id), ['tasha-monroe']);
  assert.equal(cast.find(npc => npc.id === 'tasha-monroe').name, 'Tasha Monroe');
  for (const start of [7, 17]) {
    let current = { ...pose(start), y: 0 };
    for (let i = 0; i <= 20; i++) {
      const next = pose(start + i * 0.125 / 20);
      assert.equal(blockedByCapsule(scene.colliders, next.x, next.z, 0), null);
      assert.ok(scene.homeAnchors.every(anchor => Math.hypot(next.x - anchor.x, next.z - anchor.z) > anchor.radius + 0.42));
      assert.ok(cast.filter(npc => npc.id !== 'tasha-monroe').every(npc =>
        Math.hypot(npc.position.x - next.x, npc.position.z - next.z) > 0.84));
      const moved = moveCapsule(current, next.x - current.x, next.z - current.z, scene.colliders);
      assert.ok(!moved.blocked && Math.hypot(moved.x - next.x, moved.z - next.z) < 0.01);
      current = { ...next, y: 0 };
    }
  }
});
