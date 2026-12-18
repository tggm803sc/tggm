import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const city = await readFile(new URL('../src/city.js', import.meta.url), 'utf8');

test('city ground uses deterministic procedural asphalt microtexture', () => {
  assert.ok(city.includes('function makeAsphaltDetailTexture(random)'));
  assert.ok(city.includes('bumpMap: makeAsphaltDetailTexture(random)'));
  assert.ok(city.includes('bumpScale: 0.035'));
  assert.ok(city.includes('for (let i = 0; i < 18000; i += 1)'));
});

test('wetness changes road roughness, reflectivity and surface relief', () => {
  assert.ok(city.includes('THREE.MathUtils.lerp(1, 0.24, level)'));
  assert.ok(city.includes('THREE.MathUtils.lerp(0, 0.18, level)'));
  assert.ok(city.includes('THREE.MathUtils.lerp(0.035, 0.012, level)'));
});
