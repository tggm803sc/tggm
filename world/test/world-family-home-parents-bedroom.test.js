import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, homeRoomAt } from '../src/world/game/family-home.js';
import { FAMILY_FINISHED_FLOOR_Y } from '../src/world/life/chester-property-layout.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { buildSurfaceIndex, groundAt, moveCapsule } from '../src/world/game/foot-physics.js';

test('parent bedroom is reachable from the existing hall, with a solid bed and separate laundry', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const d = h.doors.find(door => door.id === 'chester-parents-bedroom');
  assert.equal(d.open, 0);
  const hall = { x: 1.8, y: 0, z: -5.4 };
  assert.ok(moveCapsule(hall, 2.65, 0, [...h.colliders, ...doorPanels([d])]).blocked);
  const open = [...h.colliders, ...doorPanels([{ ...d, open: 1 }])];
  const room = moveCapsule(hall, 2.65, 0, open);
  assert.ok(room.x > 4.4 && !room.blocked);
  assert.equal(homeRoomAt(room.x, room.z).id, 'parents-bedroom');
  assert.ok(moveCapsule({ ...room, y: 0 }, 2.0, 0, open).blocked, 'the bed is solid');
  assert.ok(moveCapsule({ ...room, y: 0 }, -2.65, 0, open).x < 1.85, 'return to the hall');
  assert.equal(groundAt(buildSurfaceIndex(h.grounds), room.x, room.z, { feetY: 0 }).top, FAMILY_FINISHED_FLOOR_Y);
  assert.ok(h.root.getObjectByName('parents-bedroom-bed')?.isMesh);
  assert.ok(h.doors.some(door => door.id === 'chester-backyard'));
  assert.ok(!moveCapsule({ x: 6.6, y: 0, z: 0.9 }, 0, -1.8, h.colliders).blocked, 'existing laundry access');
  assert.ok(!moveCapsule({ x: -4.1, y: 0, z: -3 }, 2.2, 0, h.colliders).blocked, 'existing Moving Day bedroom exit');
  assert.equal(h.doorExit.to, 'scene-neighborhood');
});
