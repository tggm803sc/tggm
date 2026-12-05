import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const city = await readFile(new URL('../src/city.js', import.meta.url), 'utf8');

test('streetlights use a capped set of real non-shadow-casting practical lights', () => {
  assert.ok(city.includes('const practicalLights = 8'));
  assert.ok(city.includes('new THREE.PointLight(0xffc58a, 2.1, 48, 2)'));
  assert.ok(city.includes('light.castShadow = false'));
  assert.ok(city.includes('group.add(light)'));
  assert.ok(city.includes('const heads = new THREE.InstancedMesh'));
  assert.ok(city.includes('const pools = new THREE.InstancedMesh'));
});
