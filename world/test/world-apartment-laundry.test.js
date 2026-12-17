import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { moveCapsule, blockedByCapsule } from '../src/world/game/foot-physics.js';
import { availableFurnitureSeat, beginFurnitureSeat, advanceFurnitureSeat, requestFurnitureStand } from '../src/world/game/furniture-seating.js';

const scene = buildApartments({ settings: { dynamicLights: 0 } });
const door = scene.doors.find(({ id }) => id === 'laundry-entrance');
const passage = { x: 3.15, y: 0, z: 7.1 };

test('courtyard connects to laundry through one walkable, solid-door-controlled threshold', () => {
  assert.ok(door?.group.isGroup);
  assert.ok(scene.root.getObjectByName('laundry-courtyard-path'));
  assert.ok(scene.root.getObjectByName('apartment-laundry-entrance-sign'));
  const shut = moveCapsule(passage, 0, 2.3, [...scene.colliders, ...doorPanels([{ ...door, open: 0 }])]);
  assert.ok(shut.blockedZ && shut.z < 8, 'closed rendered leaf blocks entry');
  const open = moveCapsule(passage, 0, 2.3, [...scene.colliders, ...doorPanels([{ ...door, open: 1 }])]);
  assert.ok(!open.blocked && open.z > 9, 'open leaf passes through the original floor');
  assert.ok(!moveCapsule({ x: open.x, y: 0, z: open.z }, 0, -2.3, scene.colliders).blocked, 'return to courtyard');
  const wall = moveCapsule({ ...passage, x: 0.3 }, 0, 2.3, scene.colliders);
  assert.ok(wall.blockedZ && wall.z < 8, 'wall next to the doorway is not walk-through');
});

test('the shared laundry has equipment and two usable solid-constrained seats', () => {
  assert.ok(scene.root.getObjectByName('apartment-laundry-washer-0-glass'));
  assert.ok(scene.root.getObjectByName('apartment-laundry-dryer-3-glass'));
  const seats = scene.furnitureSeats.filter(({ id }) => id.startsWith('laundry-bench-'));
  assert.equal(seats.length, 2);
  for (const seat of seats) {
    const player = { x: seat.approachX, y: 0, z: seat.approachZ, heading: 0 };
    assert.equal(blockedByCapsule(scene.colliders, seat.x, seat.z, 0)?.tag, 'laundry-bench');
    assert.equal(availableFurnitureSeat(seats, player, scene.colliders)?.id, seat.id);
    const seated = advanceFurnitureSeat(beginFurnitureSeat(seat, player), 1);
    assert.equal(seated.phase, 'seated');
    assert.equal(advanceFurnitureSeat(requestFurnitureStand(seated), 1), null);
  }
  const anchor = scene.homeAnchors.find(({ id }) => id === 'laundry');
  assert.ok(anchor && !blockedByCapsule(scene.colliders, anchor.x, anchor.z, 0));
});

