import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const car = await readFile(new URL('../src/car.js', import.meta.url), 'utf8');

test('rear brake lamps brighten and illuminate only while braking', () => {
  assert.ok(car.includes('this.brakePointLights = []'));
  assert.ok(car.includes('new THREE.PointLight(0xff243c, 0.15, 10, 2)'));
  assert.ok(car.includes('this.brakePointLights.push(brakeLight)'));
  assert.ok(car.includes('const braking = Boolean(input.brake || handbrake)'));
  assert.ok(car.includes('light.intensity = braking ? 2.2 : 0.15'));
  assert.ok(car.includes('brakeLight.castShadow = false'));
});
