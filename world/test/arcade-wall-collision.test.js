import test from 'node:test';
import assert from 'node:assert/strict';

import { collidersFromStreetFurniture } from '../src/world/data/district.js';
import { createVehicleState, resolveVehicleFootprint, stepVehicle, vehicleSpec } from '../src/world/driving.js';
import { VEHICLE_TYPES, vehicleConfig } from '../src/world/game/vehicle-config.js';

const RUN = { side: -1, startZ: -84, endZ: -38, seed: 0 };
const WALL = collidersFromStreetFurniture({ stalls: [], trees: [], arcadeRuns: [RUN] }).filter((box) => box.tag === 'arcade-wall');

test('the arcade back wall is a wall, not a sliver', () => {
  assert.equal(WALL.length, 1);
  // The back wall must be wide enough that no vehicle's collision radius can
  // be resolved past it: a box thinner than 2 x radius is one the solver can
  // push the body out of on the far side instead of stopping it.
  const widest = Math.min(...[VEHICLE_TYPES.CARGO_VAN, VEHICLE_TYPES.PERFORMANCE_SEDAN]
    .map((id) => vehicleConfig(id).collision)
    .flatMap((body) => [body.radius, body.halfWidth])
    .filter((value) => Number.isFinite(value)));
  const thickness = WALL[0].maxX - WALL[0].minX;
  assert.ok(thickness >= 2 * widest, `the back wall is ${thickness.toFixed(2)} m thick, against a ${widest} m collision radius`);
});

test('a car driving at the arcade back wall is stopped by it', () => {
  for (const id of [VEHICLE_TYPES.SUV, VEHICLE_TYPES.PICKUP].filter(Boolean)) {
    const config = vehicleConfig(id);
    const body = config.collision;
    // From the road, due north into the run's end face at z = -84. A body wider
    // than the gap between the kerb posts and the wall posts cannot enter the
    // arcade at all, and a body that overlaps the wall's far segment would be
    // measuring the arcade gap rather than the wall, so those poses are not a
    // test of the wall and are skipped.
    const posts = collidersFromStreetFurniture({ stalls: [], trees: [], arcadeRuns: [RUN] }).filter((box) => box.tag === 'arcade-post');
    const postEdge = posts.reduce((near, box) => Math.max(near, box.maxX), -Infinity);
    const wallNear = WALL[0].minX;
    const wallFar = WALL[0].maxX;
    const laneX = postEdge + body.radius + 0.1;
    if (2 * body.radius > wallNear - postEdge - 0.36) continue;
    if (laneX - body.radius <= wallFar) continue;
    let car = createVehicleState({ x: laneX, z: -113.5, heading: 0, speed: 0 });
    for (let i = 0; i < 600; i += 1) {
      car = resolveVehicleFootprint(stepVehicle(car, { throttle: 1 }, 1 / 60, vehicleSpec(id)), WALL, body);
    }
    const nose = car.z + body.halfLength + body.halfWidth;
    assert.ok(nose <= WALL[0].minZ, `${config.shortName} stopped short of the wall face (nose ${nose.toFixed(2)}, face ${WALL[0].minZ})`);
    assert.ok(Math.abs(car.speed) < 1, `${config.shortName} did not carry speed through the wall (${car.speed.toFixed(2)} m/s)`);
  }
});
