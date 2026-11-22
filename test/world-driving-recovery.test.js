import test from 'node:test';
import assert from 'node:assert/strict';

import { createVehicleState, resolveObstacles, stepVehicle } from '../src/world/driving.js';

/** A wall east of the van, as the district buildings are. */
const WALL = [{ minX: 23, maxX: 57, minZ: -84, maxZ: -38, tag: 'neon-room' }];

test('a van pressed into a wall can reverse back out', () => {
  // Nose against the west face of the building, facing east.
  let van = createVehicleState({ x: 22.2, z: -50, heading: Math.PI / 2, speed: 0 });
  for (let i = 0; i < 20; i += 1) {
    van = resolveObstacles(stepVehicle(van, { throttle: 1 }, 1 / 60), WALL, 1.45);
  }
  const wedged = { ...van };
  assert.ok(wedged.x < 23, 'the van never enters the wall');
  assert.ok(Math.abs(wedged.speed) < 1, 'driving into the wall does not build speed');

  // Reverse for two seconds: the van must pull away from the wall.
  for (let i = 0; i < 120; i += 1) {
    van = resolveObstacles(stepVehicle(van, { throttle: -1 }, 1 / 60), WALL, 1.45);
  }
  assert.ok(van.x < wedged.x - 1.5, `reversing moved the van clear (x ${wedged.x.toFixed(2)} → ${van.x.toFixed(2)})`);
});

test('motion parallel to a wall is still damped by contact', () => {
  // Sliding along the wall face: contact slows the van but never reverses it.
  let van = createVehicleState({ x: 21.7, z: -50, heading: 0, speed: 8 });
  for (let i = 0; i < 30; i += 1) {
    van = resolveObstacles(stepVehicle(van, { throttle: 1 }, 1 / 60), WALL, 1.45);
  }
  assert.ok(van.x < 23, 'stays outside the wall');
  assert.ok(van.z > -60 && van.z < -40, 'still moving along the wall');
});
