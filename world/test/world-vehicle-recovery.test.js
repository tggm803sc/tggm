import test from 'node:test';
import assert from 'node:assert/strict';
import { findVehicleRecovery } from '../src/world/game/vehicle-recovery.js';
const roads = [{ from: { x: 25, z: 86 }, to: { x: 25, z: 900 }, width: 13 }];
const bounds = { minX: -90, maxX: 120, minZ: 12, maxZ: 908 };

test('recover the actual vehicle from the verge onto the nearest authored road', () => {
  const state = { x: 66, z: 116, heading: Math.PI, speed: 0.3 };
  const spot = findVehicleRecovery(state, { roads, bounds });
  assert.equal(spot.x, 25);
  assert.equal(spot.z, 116);
  assert.equal(spot.heading, Math.PI);
  assert.equal(spot.moved, 41);
  assert.equal(state.x, 66);
});

test('recovery searches past a blocked road point with the full body clearance', () => {
  const state = { x: 30, z: 116, heading: 0 };
  const colliders = [{ minX: 24, maxX: 26, minZ: 118, maxZ: 120 }];
  const spot = findVehicleRecovery(state, { roads, bounds, colliders });
  assert.ok(spot);
  assert.notEqual(spot.z, 116);
});

test('recovery refuses missing roads, distant roads and fully obstructed roads', () => {
  const state = { x: 66, z: 116, heading: 0 };
  assert.equal(findVehicleRecovery(state), null);
  assert.equal(findVehicleRecovery(state, { roads, bounds, maxDistance: 10 }), null);
  assert.equal(findVehicleRecovery(state, { roads, bounds,
    colliders: [{ minX: 20, maxX: 30, minZ: 80, maxZ: 905 }] }), null);
});

test('recovery keeps the entire body inside bounds and refuses invalid positions', () => {
  const state = { x: 25, z: 0, heading: 0 };
  const approach = [{ from: { x: 25, z: 0 }, to: { x: 25, z: 120 }, width: 13 }];
  const spot = findVehicleRecovery(state, { roads: approach, bounds });
  assert.ok(spot.z >= bounds.minZ + 2.45);
  assert.equal(findVehicleRecovery({ ...state, x: NaN }, { roads, bounds }), null);
});
