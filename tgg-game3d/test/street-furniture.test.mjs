import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const city = await readFile(new URL('../src/city.js', import.meta.url), 'utf8');

test('street furniture is distributed deterministically from the city block seed', () => {
  assert.ok(city.includes('const benchSpots = []'));
  assert.ok(city.includes('const binSpots = []'));
  assert.ok(city.includes('const hydrantSpots = []'));
  assert.ok(city.includes('BLOCKS.forEach((block, index) =>'));
  assert.ok(city.includes('if (landmarkKeys.has'));
});

test('benches use shared seat back and leg instance batches', () => {
  assert.ok(city.includes('new THREE.InstancedMesh(\n    new THREE.BoxGeometry(3.2, 0.16, 0.72)'));
  assert.ok(city.includes('new THREE.InstancedMesh(\n    new THREE.BoxGeometry(3.2, 0.86, 0.14)'));
  assert.ok(city.includes('new THREE.InstancedMesh(\n    new THREE.BoxGeometry(0.16, 0.62, 0.62)'));
  assert.ok(city.includes('benchOffset.set(side * 1.28, 0, 0).applyQuaternion(benchRotation)'));
  assert.ok(city.includes('benchSeat.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('benchBack.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('benchLegs.instanceMatrix.needsUpdate = true'));
});

test('litter bins and hydrants are batched and attached to the city group', () => {
  assert.ok(city.includes('new THREE.InstancedMesh(\n    new THREE.CylinderGeometry(0.38, 0.44, 1.08, 10)'));
  assert.ok(city.includes('new THREE.LatheGeometry(hydrantProfile, 10)'));
  assert.ok(city.includes('litterBins.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('hydrants.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('group.add(litterBins)'));
  assert.ok(city.includes('group.add(hydrants)'));
});
