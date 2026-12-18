import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { moveCapsule, blockedByCapsule } from '../src/world/game/foot-physics.js';
import { availableFurnitureSeat, beginFurnitureSeat, advanceFurnitureSeat, requestFurnitureStand } from '../src/world/game/furniture-seating.js';

const scene = buildApartments({ settings: { dynamicLights: 0 } });

test('721 East public areas retain real lobby and leasing fixtures through batching', () => {
  const names = ['entry-runner', 'mailbox-door-1', 'mailbox-door-16', 'lobby-bench-seat', 'lobby-light-diffuser', 'leasing-desk-counter', 'leasing-lease-paper', 'leasing-monitor', 'leasing-sideboard'];
  for (const name of names) {
    const item = scene.root.getObjectByName('apartment-public-' + name);
    assert.ok(item?.isMesh || item?.userData.mergedBounds, name);
  }
  assert.ok(scene.root.getObjectByName('apartment-public-leasing-logo'));
  assert.ok(scene.root.getObjectByName('apartment-lobby-directory'));
});

test('the front door to leasing route stays bidirectionally walkable and the desk collides', () => {
  const route = [[-12,-3],[-12,-8],[-12,-12],[-0.8,-12],[2.4,-12],[2.4,-9.9],[5.2,-9.9]];
  for (const points of [route, [...route].reverse()]) {
    let [x,z] = points[0];
    for (const [nextX,nextZ] of points.slice(1)) {
      const next = moveCapsule({ x,y:0,z }, nextX-x, nextZ-z, scene.colliders);
      assert.ok(!next.blocked && Math.hypot(next.x-nextX,next.z-nextZ) < 0.01, 'clear walking segment to ' + [nextX,nextZ]);
      ({x,z} = next);
    }
  }
  const office = scene.homeAnchors.find(({ id }) => id === 'office');
  assert.deepEqual([office.x, office.z], route.at(-1));
  assert.equal(blockedByCapsule(scene.colliders, 5.2, -11, 0)?.tag, 'lease-desk');
});

test('both public lobby seats support the existing sit and stand flow', () => {
  const seats = scene.furnitureSeats.filter(({ id }) => id.startsWith('lobby-bench-'));
  assert.equal(seats.length, 2);
  for (const seat of seats) {
    const player = { x: seat.approachX, y: 0, z: seat.approachZ, heading: 0 };
    assert.equal(blockedByCapsule(scene.colliders, seat.x, seat.z, 0)?.tag, 'lobby-bench');
    assert.equal(availableFurnitureSeat(seats, player, scene.colliders)?.id, seat.id);
    const seated = advanceFurnitureSeat(beginFurnitureSeat(seat, player), 1);
    assert.equal(seated.phase, 'seated');
    assert.equal(advanceFurnitureSeat(requestFurnitureStand(seated), 1), null);
  }
});
