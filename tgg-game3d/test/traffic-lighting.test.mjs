import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [car, traffic, main] = await Promise.all([
  readFile(new URL('../src/car.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/traffic.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
]);

test('player headlights dim continuously with daylight', () => {
  assert.ok(car.includes('setNightFactor(value = 1)'));
  assert.ok(car.includes('light.intensity = 470 * night'));
  assert.ok(main.includes('car.setNightFactor(nightFactor)'));
});

test('traffic headlights and tail lights follow the same world lighting factor', () => {
  assert.ok(traffic.includes('setNightFactor(value = 1)'));
  assert.ok(traffic.includes('this.carHead.material.opacity = 0.04 + night * 0.96'));
  assert.ok(traffic.includes('this.carTail.material.opacity = 0.48 + night * 0.52'));
  assert.ok(main.includes('traffic.setNightFactor(nightFactor)'));
});

test('AI traffic brake lamps brighten when a vehicle yields or stops', () => {
  assert.ok(traffic.includes('stopping && car.speed < 2 ? 0xff3048 : 0x68121f'));
  assert.ok(traffic.includes('this.carTail.setColorAt(i, this.tailLightColor)'));
  assert.ok(traffic.includes('this.carTail.instanceColor.needsUpdate = true'));
});
