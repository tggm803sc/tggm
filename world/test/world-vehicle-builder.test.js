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

test('motorcycle has two wheels', () => {
  const m = buildVehicleMesh('motorcycle');
  const cylinders = m.children.filter((c) => c.geometry?.type === 'CylinderGeometry');
  assert.equal(cylinders.length, 2);
});

test('mesh bounds approximate profile dimensions', () => {
  const m = buildVehicleMesh('cargo-van');
  const b = meshBounds(m);
  assert.ok(b.y > 1.5);
  assert.ok(b.z > 4);
});
