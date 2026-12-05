import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addHeadlights } from '../src/headlights.js';

test('headlight beams are lightweight, parented visual meshes with a shared data-texture road pool', () => {
  const first = new THREE.Group();
  const second = new THREE.Group();
  const a = addHeadlights(first, { reach: 48 });
  const b = addHeadlights(second, { reach: 42 });
  assert.equal(first.children.length, 2);
  assert.equal(second.children.length, 2);
  assert.ok(a.cone instanceof THREE.Mesh);
  assert.ok(a.pool instanceof THREE.Mesh);
  assert.ok(a.pool.material.map instanceof THREE.DataTexture);
  assert.equal(a.pool.material.map, b.pool.material.map);
  assert.equal(a.cone.material.depthWrite, false);
  assert.equal(a.pool.material.blending, THREE.AdditiveBlending);
  assert.equal(a.reach, 48);
  assert.equal(b.reach, 42);
});
