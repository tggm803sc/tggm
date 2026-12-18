import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';

import {
  formatBytes,
  inspectObject,
  summarizeValidation,
  validateGLBHeader,
  validateGLTFDocument,
} from '../src/forge/validate.js';

function texturedBoxScene() {
  const scene = new THREE.Scene();
  const data = new Uint8Array(4 * 4 * 4).fill(160);
  const texture = new THREE.DataTexture(data, 4, 4);
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.name = 'test-box';
  scene.add(mesh);
  const joint = new THREE.Group();
  joint.name = 'root-joint';
  joint.userData.rigJoint = true;
  scene.add(joint);
  const clip = new THREE.AnimationClip('Idle', 1, [
    new THREE.QuaternionKeyframeTrack('root-joint.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
  ]);
  return { scene, clip };
}

test('a textured mesh with a rig joint and clip passes inspection', () => {
  const { scene, clip } = texturedBoxScene();
  const result = inspectObject(scene, { animations: [clip] });
  assert.equal(result.ok, true);
  assert.equal(result.stats.meshes, 1);
  assert.equal(result.stats.triangles, 12);
  assert.equal(result.stats.vertices, 24);
  assert.equal(result.stats.textures, 1);
  assert.equal(result.stats.animations[0].name, 'Idle');
  assert.equal(result.stats.joints, 1);
  assert.deepEqual(result.stats.dimensions, { x: 1, y: 1, z: 1 });
  assert.match(summarizeValidation(result), /12 tris/);
});

test('an empty scene fails and an untextured mesh only warns', () => {
  const empty = inspectObject(new THREE.Scene());
  assert.equal(empty.ok, false);
  assert.ok(empty.issues.some((issue) => /no meshes/i.test(issue)));
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
  const result = inspectObject(scene);
  assert.equal(result.ok, true);
  assert.ok(result.warnings.some((warning) => /No textures/i.test(warning)));
  assert.equal(result.stats.textures, 0);
});

test('the real licensed GLB has a valid GLB container and glTF document', async () => {
  const url = new URL('../src/world/assets/characters/identity/casual-man-rigged.glb', import.meta.url);
  const bytes = await readFile(url);
  const array = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const header = validateGLBHeader(array);
  assert.equal(header.ok, true, header.issues.join(' '));
  assert.equal(header.version, 2);
  assert.ok(header.document.meshes.length > 0);
  assert.ok(header.document.materials.length > 0);
  assert.ok(header.document.skins.length > 0);
  assert.ok(header.document.images.length > 0);
  const document = header.document;
  const docCheck = validateGLTFDocument(document);
  assert.equal(docCheck.ok, true);
  assert.ok(docCheck.textures > 0);
});

test('bad containers and invalid documents are rejected', () => {
  const bad = new Uint8Array(24);
  const result = validateGLBHeader(bad);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => /magic/i.test(issue)));
  const invalid = validateGLTFDocument({ asset: { version: '1.0' }, meshes: [], buffers: [] });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.issues.length >= 3);
});

test('formatBytes uses readable units', () => {
  assert.equal(formatBytes(12), '12 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.match(formatBytes(3 * 1024 * 1024), /3\.00 MB/);
});
