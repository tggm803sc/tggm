import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildVehicleMesh, meshBounds } from '../src/world/game/vehicle-builder.js';
import { listProfiles } from '../src/world/game/vehicle-geometry.js';

test('builder produces a mesh for every profile', () => {
  for (const id of listProfiles()) {
    const m = buildVehicleMesh(id);
    assert.ok(m instanceof THREE.Group);
    assert.equal(m.children.length > 0, true);
  }
});

test('motorcycle wheels are front and rear, not side by side', () => {
  const m = buildVehicleMesh('motorcycle');
  const wheels = m.children.filter((c) => c.name === 'wheel');
  assert.equal(wheels.length, 2);
  const zs = wheels.map((c) => c.position.z).sort((a, b) => a - b);
  assert.ok(zs[1] - zs[0] > 0.5, 'front and rear wheels separated longitudinally');
});

test('generated car has windshield and steering wheel', () => {
  const m = buildVehicleMesh('compact-sedan');
  let windshield = null, steering = null;
  m.traverse((c) => { if (c.name === 'windshield') windshield = c; if (c.name === 'steering') steering = c; });
  assert.ok(windshield, 'windshield exists');
  assert.ok(steering, 'steering wheel exists');
});
