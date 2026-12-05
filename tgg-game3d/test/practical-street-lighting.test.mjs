import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const city = await readFile(new URL('../src/city.js', import.meta.url), 'utf8');

test('streetlights use a capped set of real non-shadow-casting practical lights', () => {
  assert.match(city, /const practicalLights = 8/);
  assert.match(city, /new THREE\\.PointLight\\(0xffc58a, 2\\.1, 48, 2\\)/);
  assert.match(city, /light\\.castShadow = false/);
  assert.match(city, /group\\.add\\(light\\)/);
  assert.match(city, /const heads = new THREE\\.InstancedMesh/);
  assert.match(city, /const pools = new THREE\\.InstancedMesh/);
});
