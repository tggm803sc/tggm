import test from 'node:test';
import assert from 'node:assert/strict';

import { createVehicleState, resolveObstacles, stepVehicle, VAN_SPEC } from '../src/world/driving.js';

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

test('torque tapers into a cruise and coasting uses engine braking', () => {
  const first = createVehicleState();
  let early = stepVehicle(first, { throttle: 1 }, 1 / 60);
  let cruise = createVehicleState();
  for (let i = 0; i < 600; i += 1) cruise = stepVehicle(cruise, { throttle: 1 }, 1 / 60);
  const atTop = stepVehicle(cruise, { throttle: 1 }, 1 / 60);
  assert.ok(early.speed > 0.15, 'the van pulls off the line');
  assert.ok(atTop.speed - cruise.speed < early.speed - first.speed, 'acceleration tapers near top speed');
  assert.ok(atTop.speed <= VAN_SPEC.maxSpeed + 0.001, 'never exceeds the speed limit');

  let coasting = { ...cruise };
  const beforeCoast = coasting.speed;
  for (let i = 0; i < 30; i += 1) coasting = stepVehicle(coasting, {}, 1 / 60);
  assert.ok(coasting.speed < beforeCoast - 1.5, `coasting sheds speed (${beforeCoast} → ${coasting.speed})`);
});

test('brakes stop without reversing and low-speed steering is nimble', () => {
  let van = createVehicleState({ speed: 12 });
  for (let i = 0; i < 180; i += 1) van = stepVehicle(van, { brake: 1 }, 1 / 60);
  assert.equal(van.speed, 0, 'the brake holds the van still');

  const slow = stepVehicle(createVehicleState({ speed: 2 }), { steer: 1 }, 1 / 60);
  const fast = stepVehicle(createVehicleState({ speed: 22 }), { steer: 1 }, 1 / 60);
  assert.ok(Math.abs(slow.steer) > Math.abs(fast.steer), 'the wheel turns further at parking speed');
});

test('collision resolution reports the speed lost as impact', () => {
  const wall = [{ minX: -2, maxX: 2, minZ: 4, maxZ: 8 }];
  const hit = resolveObstacles({ x: 0.5, z: 4.5, speed: 10 }, wall, 1.2);
  assert.ok(hit.impact > 3, `impact was ${hit.impact}`);
  const clear = resolveObstacles({ x: 20, z: 20, speed: 10 }, wall, 1.2);
  assert.equal(clear.impact, 0, 'no impact when nothing is touched');
});
