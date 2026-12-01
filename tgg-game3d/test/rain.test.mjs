import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Rain } from '../src/rain.js';

test('rain streak setup is repeatable for a fixed seed', () => {
  const first = new Rain(new THREE.Group(), { count: 24, seed: 861309 });
  const second = new Rain(new THREE.Group(), { count: 24, seed: 861309 });
  assert.deepEqual(Array.from(first.positions), Array.from(second.positions));
  assert.deepEqual(Array.from(first.heights), Array.from(second.heights));
  first.dispose();
  second.dispose();
});

test('rain stays bounded and follows the player anchor', () => {
  const rain = new Rain(new THREE.Group(), { count: 16, seed: 4 });
  rain.update(0.016, { x: 120, z: -80 });
  assert.equal(rain.geometry.attributes.position.count, 32);
  for (let i = 0; i < rain.count; i += 1) {
    assert.ok(rain.positions[i * 6] > 60 && rain.positions[i * 6] < 180);
    assert.ok(rain.positions[i * 6 + 2] > -140 && rain.positions[i * 6 + 2] < -20);
    assert.ok(rain.heights[i] >= 0 && rain.heights[i] < 110);
  }
  rain.dispose();
});
