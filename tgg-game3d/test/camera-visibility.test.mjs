import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { calculateChaseCameraPose } from '../src/camera-visibility.js';

test('default chase camera keeps the original low-speed framing', () => {
  const pose = calculateChaseCameraPose({ x: 0, z: 0, forwardX: 0, forwardZ: 1, speed: 0 });
  assert.deepEqual(pose.camera, { x: 0, y: 5.4, z: -11.6 });
  assert.deepEqual(pose.lookAt, { x: 0, y: 1.5, z: 10 });
  assert.equal(pose.fov, 62);
});

test('chase camera pulls back, lifts, and looks farther down the road at speed', () => {
  const stopped = calculateChaseCameraPose({ x: 12, z: -4, forwardX: 1, forwardZ: 0, speed: 0 });
  const moving = calculateChaseCameraPose({ x: 12, z: -4, forwardX: 1, forwardZ: 0, speed: 20 });
  assert.ok(Math.abs(moving.camera.x - 12) > Math.abs(stopped.camera.x - 12));
  assert.ok(moving.camera.y > stopped.camera.y);
  assert.ok(moving.lookAt.x > stopped.lookAt.x);
  assert.ok(moving.lookAt.y > stopped.lookAt.y);
  assert.ok(moving.fov > stopped.fov);
});

test('chase camera looks into the reverse travel direction when backing up', () => {
  const forward = calculateChaseCameraPose({ x: 0, z: 0, forwardX: 0, forwardZ: 1, speed: 8 });
  const reverse = calculateChaseCameraPose({ x: 0, z: 0, forwardX: 0, forwardZ: 1, speed: -8 });
  assert.ok(forward.camera.z < 0);
  assert.ok(forward.lookAt.z > 0);
  assert.ok(reverse.camera.z > 0);
  assert.ok(reverse.lookAt.z < 0);
  assert.equal(reverse.fov, forward.fov);
});

test('braking raises the chase camera and extends the look-ahead', () => {
  const cruising = calculateChaseCameraPose({ x: 0, z: 0, forwardX: 0, forwardZ: 1, speed: 12 });
  const braking = calculateChaseCameraPose({ x: 0, z: 0, forwardX: 0, forwardZ: 1, speed: 12, braking: true });
  assert.ok(braking.camera.y > cruising.camera.y);
  assert.ok(braking.lookAt.z > cruising.lookAt.z);
  assert.ok(braking.fov > cruising.fov);
});

test('chase camera caps extreme speed and handles invalid input safely', () => {
  const capped = calculateChaseCameraPose({ x: 0, z: 0, forwardX: 0, forwardZ: 1, speed: 1000 });
  const max = calculateChaseCameraPose({ x: 0, z: 0, forwardX: 0, forwardZ: 1, speed: 40 });
  assert.deepEqual(capped, max);
  const invalid = calculateChaseCameraPose({ x: Number.NaN, z: Infinity, forwardX: NaN, forwardZ: NaN, speed: NaN });
  assert.deepEqual(invalid.camera, { x: 0, y: 5.4, z: -11.6 });
  assert.deepEqual(invalid.lookAt, { x: 0, y: 1.5, z: 10 });
  assert.equal(invalid.fov, 62);
});

test('the live game uses the tested speed-aware pose for its default chase view', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("import { calculateChaseCameraPose } from './camera-visibility.js'"));
  assert.ok(main.includes('const pose = calculateChaseCameraPose({'));
  assert.ok(main.includes('speed: car.speed'));
  assert.ok(main.includes('braking: input.brake'));
  assert.ok(main.includes('desiredCameraFov = pose.fov'));
});
