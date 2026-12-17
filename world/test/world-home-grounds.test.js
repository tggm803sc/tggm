/**
 * The yard is dressed, and the dressing does not block the verified routes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { HOME_SHED } from '../src/world/game/home-grounds.js';
import { moveCapsule } from '../src/world/game/foot-physics.js';

test('the backyard has a shed, a garden bed and a clear patio route', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const tags = h.colliders.map((entry) => entry.tag);
  assert.ok(tags.includes('yard-shed'), 'the shed is solid');
  assert.ok(tags.includes('garden-bed'), 'the garden bed is solid');

  const toPatio = moveCapsule({ x: 0, y: 0.02, z: -8.2 }, 0.6, -1.4, h.colliders);
  assert.equal(toPatio.blocked, false, 'the back step leads onto the patio');
  assert.ok(toPatio.z < -9.4, `the walker reaches the patio (${toPatio.z})`);

  // The old shed footprint now belongs to the roofed ensuite. Reach the
  // relocated, west-facing shed without cutting through the suite or tree.
  let player = { x: -2.2, y: 0.02, z: -8.8 };
  for (const [x, z] of [[-6.35, -8.8], [-6.35, -10.68], [-6.12, -10.68]]) {
    const step = moveCapsule(player, x - player.x, z - player.z, h.colliders);
    assert.equal(step.blocked, false, `clear patio to shed door at ${x},${z}`);
    player = { ...player, x: step.x, z: step.z };
  }
  const ensuite = h.rooms.find(room => room.id === 'parents-ensuite');
  assert.ok(HOME_SHED.maxX < ensuite.minX, 'the shed and ensuite never overlap');

  const intoShed = moveCapsule({ x: (HOME_SHED.minX + HOME_SHED.maxX) / 2, y: 0.02, z: HOME_SHED.maxZ + 1.2 }, 0, -2.2, h.colliders);
  assert.equal(intoShed.blocked, true, 'the shed wall stops the player');

  const bed = h.colliders.find((entry) => entry.tag === 'garden-bed');
  assert.ok(bed.maxX < -8, 'the bed stays against the fence');
  assert.ok(bed.minZ < -8.3 && bed.maxZ < -8.2);
});

test('the yard dressing keeps the mobile mesh budget', () => {
  const { batching } = buildFamilyHome({ settings: { dynamicLights: 0 } });
  assert.ok(batching.after <= 185, `keep mobile static scene below 185 meshes (${batching.after})`);
  assert.ok(batching.merged > 0);
});
