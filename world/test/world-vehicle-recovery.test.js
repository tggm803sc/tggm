import test from 'node:test';
import assert from 'node:assert/strict';
import { findVehicleRecovery } from '../src/world/game/vehicle-recovery.js';
const roads = [{ from: { x: 25, z: 86 }, to: { x: 25, z: 900 }, width: 13 }];
const bounds = { minX: -90, maxX: 120, minZ: 12, maxZ: 908 };

test('recover the actual vehicle from the verge onto the nearest authored road', () => {
  const state = { x: 66, z: 116, heading: Math.PI, speed: 0.3 };
  const spot = findVehicleRecovery(state, { roads, bounds });
  // Middle of the lane, keeping the direction it was facing, on the same row.
  assert.ok(Math.abs(spot.x - 25) <= 1.2, `x ${spot.x}`);
  assert.equal(spot.z, 116);
  assert.equal(spot.heading, Math.PI);
  assert.ok(spot.moved >= 39);
  assert.equal(state.x, 66);
});

test('a car already in the lane does not move, whatever the heading', () => {
  for (const heading of [0, Math.PI, Math.PI / 2, -1.2]) {
    const spot = findVehicleRecovery({ x: 25, z: 300, heading }, { roads, bounds });
    assert.equal(spot.moved, 0, `heading ${heading}`);
    assert.equal(spot.x, 25);
    assert.equal(spot.z, 300);
    // Keeps facing the way it was pointing: along the road either way, and the
    // same way when it is already pointing across it.
    assert.ok(Math.abs(spot.heading % Math.PI) < 1e-9, `heading ${spot.heading}`);
  }
});

test('recovery searches past a blocked road point with the full body clearance', () => {
  const state = { x: 30, z: 116, heading: 0 };
  const colliders = [{ minX: 24, maxX: 26, minZ: 118, maxZ: 120 }];
  const spot = findVehicleRecovery(state, { roads, bounds, colliders });
  assert.ok(spot);
  assert.notEqual(spot.x, 25);
});

test('recovery refuses invalid input and reports nothing without roads', () => {
  const state = { x: 66, z: 116, heading: 0 };
  assert.equal(findVehicleRecovery(state), null);
  assert.equal(findVehicleRecovery({ ...state, x: NaN }, { roads, bounds }), null);
});

test('recovery keeps the entire body inside bounds', () => {
  const state = { x: 25, z: 0, heading: 0 };
  const approach = [{ from: { x: 25, z: 0 }, to: { x: 25, z: 120 }, width: 13 }];
  const spot = findVehicleRecovery(state, { roads: approach, bounds });
  // The body is kept inside the leg, where the old job demanded the full
  // clearance radius and gave up on a gate a car-length from the edge.
  assert.ok(spot.z - 1.3 >= bounds.minZ && spot.z + 1.3 <= bounds.maxZ, `z ${spot.z}`);
});

test('a car inside a parked body is moved to clear floor instead of being refused', () => {
  // Traffic always reports every car as an obstacle, so a wedge *into* traffic
  // used to mean every candidate point on the road was refused.
  const state = { x: 25, z: 200, heading: 0 };
  const colliders = [{ minX: 23, maxX: 27, minZ: 196, maxZ: 204, tag: 'traffic' }];
  const spot = findVehicleRecovery(state, { roads, bounds, colliders });
  assert.ok(spot);
  assert.ok(spot.moved > 0);
});

test('a long road really has cleared ground behind it, so recovery is not capped at 80 m', () => {
  // The browser wedge was 70 m off the lane with the nearest clear row behind it.
  const state = { x: 70, z: 700, heading: Math.PI };
  const spot = findVehicleRecovery(state, { roads, bounds, maxDistance: 120 });
  assert.ok(spot);
  assert.ok(spot.moved <= 50);
});

test('grass with no authored road still finds clear floor from the surface list', () => {
  const surfaces = [{ minX: -100, maxX: 140, minZ: -20, maxZ: 1000, top: 0, y: 0 }];
  const spot = findVehicleRecovery({ x: 60, z: 400, heading: 1 }, { surfaces, bounds });
  assert.ok(spot);
  assert.ok(spot.moved > 0);
});

test('recovery never lands the body inside scenery it cannot leave', () => {
  // A car nose-first into a wall inside a four-metre bay: nothing inside the
  // bay fits, and the rest of the leg is out of reach.
  const surface = { minX: 0, maxX: 100, minZ: 0, maxZ: 400, top: 0, y: 0 };
  const walls = [
    { minX: 40, maxX: 60, minZ: 199, maxZ: 219 },
    { minX: 40, maxX: 60, minZ: 179, maxZ: 199 },
    { minX: 40, maxX: 60, minZ: 219, maxZ: 400 },
    { minX: 40, maxX: 60, minZ: 0, maxZ: 179 },
    ...Array.from({ length: 36 }, (_, i) => ({ minX: 34 + i, maxX: 35 + i, minZ: 200, maxZ: 402 })),
  ];
  const spot = findVehicleRecovery({ x: 50, z: 200, heading: Math.PI / 2 }, { surfaces: [surface], colliders: walls, bounds, maxDistance: 40 });
  // Whatever it lands on has to be a floor the car can then leave.
  assert.ok(spot);
  for (const offset of [1.3, 0, -1.3]) {
    const px = spot.x + Math.sin(spot.heading) * offset;
    const pz = spot.z + Math.cos(spot.heading) * offset;
    for (const box of walls) {
      const nx = Math.max(box.minX, Math.min(px, box.maxX));
      const nz = Math.max(box.minZ, Math.min(pz, box.maxZ));
      assert.ok(Math.hypot(px - nx, pz - nz) >= 1.15 - 1e-6, `body touches ${JSON.stringify(box)}`);
    }
  }
});
