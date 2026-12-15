import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { moveCapsule } from '../src/world/game/foot-physics.js';

test('laundry fixtures are visible without closing the kitchen connection', () => {
  const { root, colliders, batching, homeAnchors, doorExit } = buildFamilyHome({ settings: { dynamicLights: 0 } });
  for (const id of ['washer', 'dryer']) {
    const drum = root.getObjectByName(`laundry-${id}-window`);
    const body = colliders.find(({ tag }) => tag === id);
    assert.ok(drum?.isMesh && body, `${id} retains a visible front and collision`);
    assert.ok(drum.position.z <= body.maxZ, `${id} front fits inside its collision`);
  }
  const crossing = moveCapsule({ x: 6.6, y: 0, z: 0.9 }, 0, -1.8, colliders);
  assert.ok(crossing.z < -0.85 && !crossing.blocked, 'walk from the kitchen into the laundry');
  assert.ok(homeAnchors.some(({ id }) => id === 'breakfast'), 'Moving Day interaction remains');
  assert.equal(doorExit.to, 'scene-neighborhood');
  assert.ok(batching.merged > 0 && batching.after <= 185, `keep mobile static scene below 185 meshes (${batching.after})`);
});

test('Chester bedroom has a close-fit diffuser and practical lights can still be disabled', () => {
  const low = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const lit = buildFamilyHome({ settings: { dynamicLights: 4 } });
  for (const home of [low, lit]) {
    const lens = home.root.getObjectByName('chester-bedroom-opal-diffuser');
    assert.ok(lens?.isMesh, 'original diffuser is in the actual room');
    assert.ok(lens.position.y < home.ceiling && home.ceiling-lens.position.y < .12);
    assert.ok(home.root.getObjectByName('chester-bedroom-flush-plate')?.isMesh);
    assert.ok(home.batching.after <= 185, 'keeps the mobile mesh budget');
  }
  assert.equal(low.root.getObjectByName('chester-bedroom-soft-pool'), undefined);
  assert.equal(lit.root.getObjectByName('chester-bedroom-soft-pool')?.intensity, 2.75);
  assert.deepEqual(low.colliders, lit.colliders);
  assert.deepEqual(low.homeAnchors, lit.homeAnchors);
});
