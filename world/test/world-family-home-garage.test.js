import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, HOME_GARAGE_BAY, homeRoomAt } from '../src/world/game/family-home.js';
import { overheadBarrier } from '../src/world/game/garage-overhead.mjs';
import { doorPanels } from '../src/world/game/door-collision.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt, moveCapsule } from '../src/world/game/foot-physics.js';

test('kitchen door opens to a usable garage floor and closes against the foot capsule', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const door = h.doors.find(d => d.id === 'chester-family-garage');
  const kitchen = { x: 7.7, z: 3.25, y: 0 };
  const closed = moveCapsule(kitchen, 3.2, 0, [...h.colliders, ...doorPanels([door])]);
  assert.ok(closed.blocked && closed.x < 9.15);
  const open = [...h.colliders, ...doorPanels([{ ...door, open: 1 }])];
  const inside = moveCapsule(kitchen, 3.2, 0, open);
  assert.ok(!inside.blocked && inside.x > 10.85);
  assert.equal(homeRoomAt(inside.x, inside.z)?.id, 'garage');
  assert.ok(moveCapsule({ ...inside, y: 0 }, -3.2, 0, open).x < 7.75);
  assert.equal(h.doorExit.to, 'scene-neighborhood');
  assert.ok(h.doors.some(d => d.id === 'chester-backyard'));
  assert.ok(h.doors.some(d => d.id === 'chester-parents-bedroom'));
});

test('a full parking rectangle is empty, grounded and bounded by solid storage and carriage doors', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const ground = buildSurfaceIndex(h.grounds);
  const b = HOME_GARAGE_BAY;
  assert.ok(b.maxX - b.minX >= 3.19 && b.maxZ - b.minZ >= 5.09);
  for (const box of h.colliders) {
    assert.ok(box.maxX <= b.minX || box.minX >= b.maxX || box.maxZ <= b.minZ || box.minZ >= b.maxZ, box.tag);
  }
  for (const x of [b.minX, b.maxX]) for (const z of [b.minZ, b.maxZ]) {
    assert.equal(groundAt(ground, x, z, { feetY: 0 })?.top, 0);
  }
  assert.equal(blockedByCapsule(h.colliders, 11.4, -2.0, 0)?.tag, 'garage-workbench');
  assert.equal(blockedByCapsule(h.colliders, 13.7, -2.0, 0)?.tag, 'garage-tool-chest');
  assert.ok(h.doors.some(d => d.id === 'chester-garage-overhead'));
  assert.ok(moveCapsule({ x: 12, y: 0, z: 4.5 }, 0, 2, [...h.colliders, overheadBarrier(0, 1.7)]).blocked);
});
