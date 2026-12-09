import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { HOUSES, STORES } from '../src/world/life/neighborhood.js';
import { readableSignMaterial, roadSignTexture } from '../src/world/game/meshes.js';
import { auditSceneSigns } from '../src/world/reality/graphics-supervisor.js';

const dom = installDom();
after(() => dom.restore());

test('Chester has authored sign textures for every house, business, bus and exit', () => {
  const { root } = buildNeighbourhood({ settings: { quality: 'low' } });
  const required = [...HOUSES, ...STORES].map(row => 'chester-sign-' + row.id);
  required.push('chester-sign-bus-stop', 'sign-sc9-east', 'chester-highway-exit-sign');
  const result = auditSceneSigns(root, { required });
  assert.deepEqual(result.issues, []);
  assert.ok(result.checked >= required.length);
});

test('I-77 guide signs have complete text, textures and geometry', () => {
  const { root } = buildCorridor({ settings: { quality: 'low' } });
  const result = auditSceneSigns(root, { required: [
    'corridor-sign-i-77-north-charlotte',
    'corridor-sign-exit-82-rock-hill',
    'corridor-sign-welcome-to-north-carolina',
    'corridor-sign-721-east-apartments',
  ] });
  assert.deepEqual(result.issues, []);
  assert.ok(result.checked >= 8);
});

test('graphics gate detects blank, missing and hidden required signs', () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), readableSignMaterial('OFFICE'));
  mesh.name = 'office';
  mesh.userData.tggSignText = 'OFFICE';
  root.add(mesh);
  assert.deepEqual(auditSceneSigns(root, { required: ['office'] }).issues, []);
  mesh.userData.tggSignText = '';
  mesh.visible = false;
  mesh.material.map = null;
  const codes = auditSceneSigns(root, { required: ['office', 'exit'] }).issues.map(issue => issue.code);
  for (const code of ['blank-sign', 'hidden-sign', 'missing-sign-texture', 'missing-required-sign']) assert.ok(codes.includes(code));
  assert.equal(roadSignTexture('   '), null);
  assert.equal(roadSignTexture('OFFICE', { width: 0 }), null);
});
