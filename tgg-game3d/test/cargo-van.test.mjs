import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CargoVan } from '../src/cargo-van.js';

test('cargo van builds a separate delivery-vehicle mesh with four wheels', () => {
  const van = new CargoVan(() => true);
  assert.ok(van.group instanceof THREE.Group);
  assert.equal(van.wheels.length, 4);
  assert.equal(van.frontPivots.length, 2);
  assert.ok(van.group.children.length >= 20);
  assert.ok(van.tailMaterial instanceof THREE.MeshStandardMaterial);
  assert.ok(van.group.children.some((child) => child instanceof THREE.SpotLight));
  assert.ok(van.turnSignalMaterials.left instanceof THREE.MeshStandardMaterial);
  assert.ok(van.turnSignalMaterials.right instanceof THREE.MeshStandardMaterial);
});

test('cargo van uses the shared driving, steering and collision contract', () => {
  let allowed = true;
  const van = new CargoVan(() => allowed);
  van.reset(12, 18, Math.PI);
  assert.deepEqual(van.pos.toArray(), [12, 0, 18]);

  van.update(0.25, { throttle: true, left: true });
  assert.ok(van.speed > 0);
  assert.ok(van.pos.z < 18);
  assert.ok(van.heading > Math.PI);

  const before = van.pos.clone();
  allowed = false;
  van.update(0.25, { throttle: true });
  assert.ok(van.impact > 0);
  assert.ok(van.pos.distanceTo(before) < 0.001);
});

test('vehicle update remains safe when an optional variant has no turn-signal materials', () => {
  const van = new CargoVan(() => true);
  van.turnSignalMaterials = {};
  assert.doesNotThrow(() => van.update(0.1, { throttle: false, left: true }));
});

test('van can be reset and reused without leaking wheel state', () => {
  const van = new CargoVan(() => true);
  van.reset(-8, 26, 0.4);
  van.update(0.2, { throttle: true });
  van.reset(4, 6, 1.2);
  assert.deepEqual(van.pos.toArray(), [4, 0, 6]);
  assert.equal(van.speed, 0);
  assert.equal(van.frontPivots.length, 2);
  assert.equal(van.wheels.length, 4);
});
