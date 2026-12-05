import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const car = await readFile(new URL('../src/car.js', import.meta.url), 'utf8');
const van = await readFile(new URL('../src/cargo-van.js', import.meta.url), 'utf8');

test('coupe initializes shared lighting arrays before its vehicle build', () => {
  assert.ok(car.includes('this.brakePointLights = [];'));
  assert.ok(car.includes('this.reversePointLights = [];'));
});

test('coupe reverse lamps activate only when rolling backward', () => {
  assert.ok(car.includes('const reversing = this.speed < -0.4'));
  assert.ok(car.includes('light.intensity = reversing ? 1.35 : 0'));
  assert.ok(car.includes('this.reversePointLights.push(reverseLight)'));
  assert.ok(car.includes('reverseLight.castShadow = false'));
});

test('cargo van owns reverse lamps and shares the safe inherited update path', () => {
  assert.ok(van.includes('this.brakePointLights = [];'));
  assert.ok(van.includes('this.reversePointLights = [];'));
  assert.ok(van.includes('this.reversePointLights.push(reverseLight)'));
});
