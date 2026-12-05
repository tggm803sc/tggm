import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const car = await readFile(new URL('../src/car.js', import.meta.url), 'utf8');

test('player coupe has a detailed front and rear silhouette', () => {
  assert.match(car, /const grille = add\(new THREE\.BoxGeometry/);
  assert.match(car, /Side mirrors and door handles/);
  assert.match(car, /Hood heat extractors/);
  assert.match(car, /Rear diffuser and paired exhaust outlets/);
});

test('wheel assemblies include brake hardware and higher-detail geometry', () => {
  assert.match(car, /CylinderGeometry\(0\.38, 0\.38, 0\.3, 24\)/);
  assert.match(car, /const rotorGeometry = new THREE\.CylinderGeometry/);
  assert.match(car, /const rotorMaterial = new THREE\.MeshStandardMaterial/);
  assert.match(car, /const caliperMaterial = new THREE\.MeshStandardMaterial/);
  assert.match(car, /wheel\.add\(hub, rotor, caliper\)/);
});

test('vehicle controls and collision update remain present', () => {
  assert.match(car, /update\(dt, input\)/);
  assert.match(car, /this\.canOccupy\(this\.pos\.x \+ dx, this\.pos\.z\)/);
  assert.match(car, /const braking = Boolean\(input\.brake \|\| handbrake\)/);
  assert.match(car, /this\.tailMaterial\.emissiveIntensity = braking/);
});
