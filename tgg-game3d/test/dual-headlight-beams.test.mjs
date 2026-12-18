import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const car = await readFile(new URL('../src/car.js', import.meta.url), 'utf8');

test('player coupe uses a pair of independently aimed forward headlight beams', () => {
  assert.match(car, /this\.headlightSpots = \[\]/);
  assert.match(car, /new THREE\.SpotLight\(0xfff2d6, 470, 105, 0\.34, 0\.58, 2\)/);
  assert.match(car, /target\.position\.set\(side \* 1\.8, 0\.08, 52\)/);
  assert.match(car, /spot\.target = target/);
  assert.match(car, /this\.headlightSpots\.push\(spot\)/);
});
