import test from 'node:test';
import assert from 'node:assert/strict';
import { touchWalkVector } from '../src/world/game/touch-walking.js';

test('on-foot touchscreen stick moves sideways without turning the camera', () => {
  const north = touchWalkVector(0, 1, 0);
  assert.equal(north.x, 0);
  assert.equal(north.z, 1);
  const right = touchWalkVector(0.35, 0, 0);
  assert.equal(right.x, -0.35);
  assert.equal(right.z, 0);
  const east = touchWalkVector(0, 0.5, Math.PI / 2);
  assert.ok(Math.abs(east.x - 0.5) < 1e-8);
  assert.ok(Math.abs(east.z) < 1e-8);
  const diagonal = touchWalkVector(0.4, 0.3, Math.PI / 4);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 0.5) < 1e-8);
});
