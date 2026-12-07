import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { auditScene, sceneIsClean } from '../src/world/game/spatial-audit.js';

test('auditScene reports a floating prop above ground', () => {
  const meshes = [
    new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()),
  ];
  meshes[0].name = 'floating-box';
  meshes[0].position.set(0, 5, 0);
  meshes[0].userData.tag = 'prop';

  const colliders = [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1, top: 0, tag: 'ground' }];
  const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };

  const result = auditScene({ meshes, colliders, bounds, groundY: 0 });
  assert.ok(result.defects.some((d) => d.type === 'floating' && d.id === 'floating-box'));
  assert.equal(result.summary.floating, 1);
});

test('auditScene does not flag a supported object as floating', () => {
  const meshes = [
    new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()),
  ];
  meshes[0].name = 'table';
  meshes[0].position.set(0, 0.5, 0);
  meshes[0].userData.tag = 'furniture';

  const colliders = [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1, top: 1.0, tag: 'ground' }];
  const result = auditScene({ meshes, colliders, groundY: 0 });
  assert.equal(result.summary.floating, 0);
});

test('auditScene reports a misplaced object outside bounds', () => {
  const meshes = [
    new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()),
  ];
  meshes[0].name = 'out-of-bounds';
  meshes[0].position.set(50, 0, 50);
  meshes[0].userData.tag = 'wall';

  const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const result = auditScene({ meshes, colliders: [], bounds, groundY: 0 });
  assert.ok(result.defects.some((d) => d.type === 'misplaced'));
  assert.equal(result.summary.misplaced, 1);
});

test('auditScene reports overlapping colliders', () => {
  const meshes = [];
  const colliders = [
    { minX: 0, maxX: 2, minZ: 0, maxZ: 2, top: 1, y: 0, tag: 'prop' },
    { minX: 1, maxX: 3, minZ: 1, maxZ: 3, top: 1, y: 0, tag: 'prop' },
  ];
  const result = auditScene({ meshes, colliders, groundY: 0 });
  assert.ok(result.defects.some((d) => d.type === 'overlapping'));
  assert.equal(result.summary.overlapping, 1);
});

test('sceneIsClean is true when there are no defects', () => {
  const result = { defects: [], summary: { total: 0, floating: 0, misplaced: 0, overlapping: 0 } };
  assert.equal(sceneIsClean(result), true);
});

test('sceneIsClean is false when defects exist', () => {
  const result = { defects: [{ type: 'floating' }], summary: { total: 1, floating: 1, misplaced: 0, overlapping: 0 } };
  assert.equal(sceneIsClean(result), false);
});
