import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const city = await readFile(new URL('../src/city.js', import.meta.url), 'utf8');

test('road surface details are batched into two instanced meshes', () => {
  assert.ok(city.includes('new THREE.InstancedMesh(puddleGeometry, puddleMaterial, puddleCount)'));
  assert.ok(city.includes('new THREE.InstancedMesh(manholeGeometry, manholeMaterial, manholeCount)'));
  assert.ok(city.includes('const puddleCount = ROAD_LINES.length * 2 * 14'));
  assert.ok(city.includes('const manholeCount = ROAD_LINES.length * 2 * 6'));
  assert.ok(city.includes('puddles.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('manholes.instanceMatrix.needsUpdate = true'));
});

test('wetness reveals puddles and keeps them disabled on dry roads', () => {
  assert.ok(city.includes('puddleMaterial.opacity = level * 0.28'));
  assert.ok(city.includes('puddles.visible = level > 0.02'));
  assert.ok(city.includes('clearcoat: 0.85'));
});

test('road detail placement stays on the existing road grid', () => {
  assert.ok(city.includes('for (const line of ROAD_LINES)'));
  assert.ok(city.includes('new THREE.Vector3(line + (random() - 0.5) * 5.5, 0.026, along)'));
  assert.ok(city.includes('matrix.makeTranslation(line, 0.034, along)'));
});

test('city transform matrix exists before road instances are constructed', () => {
  const declaration = city.indexOf('const matrix = new THREE.Matrix4()');
  const firstRoadUse = city.indexOf('puddles.setMatrixAt');
  assert.ok(declaration >= 0);
  assert.ok(firstRoadUse >= 0);
  assert.ok(declaration < firstRoadUse);
});

test('all intersections receive batched zebra crossings without per-prop meshes', () => {
  assert.ok(city.includes('const crosswalkCount = ROAD_LINES.length * ROAD_LINES.length * 4 * 5'));
  assert.ok(city.includes('new THREE.InstancedMesh(crosswalkGeometry, crosswalkMaterial, crosswalkCount)'));
  assert.ok(city.includes('crosswalks.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('group.add(crosswalks)'));
});
