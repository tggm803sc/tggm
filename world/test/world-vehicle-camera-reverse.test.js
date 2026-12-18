import test from 'node:test';
import assert from 'node:assert/strict';

import { vehicleCameraPose } from '../src/world/game/vehicle-camera.js';

const van = { x: 10, z: -5, heading: 0 };

test('chase camera follows signed travel direction when reversing', () => {
  const parked = vehicleCameraPose({ mode: 'chase', van, speed: 0 });
  const reverseHalf = vehicleCameraPose({ mode: 'chase', van, speed: -13 });
  const reverseFull = vehicleCameraPose({ mode: 'chase', van, speed: -26 });

  assert.equal(reverseHalf.position.z, parked.position.z, 'reverse look-ahead does not move the camera boom');
  assert.equal(reverseFull.position.z, parked.position.z, 'full reverse keeps the authored boom position');
  assert.ok(reverseHalf.target.z < parked.target.z, 'half reverse aims behind the vehicle');
  assert.ok(reverseFull.target.z < reverseHalf.target.z, 'full reverse looks farther behind than half reverse');
  assert.ok(reverseFull.fov > parked.fov, 'reverse speed uses the road-reading follow lens');
});

test('reverse camera look-ahead is bounded and ignores invalid speed', () => {
  const maxReverse = vehicleCameraPose({ mode: 'chase', van, speed: -260 });
  const cappedReverse = vehicleCameraPose({ mode: 'chase', van, speed: -26 });
  const invalid = vehicleCameraPose({ mode: 'chase', van, speed: Number.NaN });
  const parked = vehicleCameraPose({ mode: 'chase', van, speed: 0 });

  assert.equal(maxReverse.target.z, cappedReverse.target.z, 'extreme reverse speed is capped');
  assert.equal(maxReverse.fov, cappedReverse.fov, 'extreme reverse lens is capped');
  assert.equal(invalid.target.z, parked.target.z, 'invalid speed falls back to the parked aim');
  assert.equal(invalid.fov, parked.fov, 'invalid speed does not distort the lens');
});

test('reverse look-ahead rotates with the vehicle heading', () => {
  const forward = vehicleCameraPose({ mode: 'chase', van: { ...van, heading: Math.PI / 2 }, speed: 13 });
  const reverse = vehicleCameraPose({ mode: 'chase', van: { ...van, heading: Math.PI / 2 }, speed: -13 });
  assert.ok(reverse.target.x < forward.target.x, 'reverse aim rotates behind the vehicle on a +x heading');
});
