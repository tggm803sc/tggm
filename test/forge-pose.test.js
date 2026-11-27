import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { exportAndValidate } from '../src/forge/exporter.js';
import { applyRestPose, authoredRoot, captureRestPose, createRestPoseExportRoot } from '../src/forge/pose.js';

// GLTFExporter's binary path uses FileReader; Node has Blob but not this API.
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}

function riggedScene() {
  const scene = new THREE.Group();
  scene.name = 'rest-pose-test';
  const pivot = new THREE.Group();
  pivot.name = 'pivot';
  pivot.position.set(0, 1, 0);
  scene.add(pivot);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1, 2, 1),
    new THREE.MeshStandardMaterial({ color: 0x8899aa, roughness: 0.4, metalness: 0.2 }),
  );
  body.name = 'body';
  body.position.set(0, 1, 0);
  pivot.add(body);
  scene.updateMatrixWorld(true);
  return { scene, pivot };
}

function closeTo(actual, expected, epsilon = 0.002) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} should be close to ${expected}`);
}

test('a single GLTFLoader scene wrapper is replaced by the authored root', () => {
  const wrapper = new THREE.Group();
  wrapper.name = 'AuxScene';
  const authored = new THREE.Group();
  authored.name = 'AuxScene_1';
  authored.userData.name = 'AuxScene';
  wrapper.add(authored);
  assert.equal(authoredRoot(wrapper), authored);
  assert.equal(authored.name, 'AuxScene');
  assert.equal(authored.userData.name, undefined);

  const multiRoot = new THREE.Group();
  multiRoot.add(new THREE.Group(), new THREE.Group());
  assert.equal(authoredRoot(multiRoot), multiRoot);
});

test('the serialized rest pose is plain JSON and restores the hierarchy', () => {
  const { scene, pivot } = riggedScene();
  const saved = JSON.parse(JSON.stringify(captureRestPose(scene)));
  assert.equal(saved.version, 1);
  assert.equal(saved.nodeCount, 3);
  pivot.rotation.y = 1.1;
  scene.position.x = 4;
  assert.equal(applyRestPose(scene, saved), true);
  assert.equal(pivot.rotation.y, 0);
  assert.equal(scene.position.x, 0);
  assert.equal(applyRestPose(scene, { ...saved, nodes: saved.nodes.slice(0, 2) }), false);
});

test('random AnimationClip UUIDs in userData do not change exported bytes', async () => {
  const firstScene = riggedScene().scene;
  firstScene.userData.clips = [new THREE.AnimationClip('meta-only', 1, [])];
  firstScene.userData.license = { name: 'test-licence' };
  const secondScene = riggedScene().scene;
  secondScene.userData.clips = [new THREE.AnimationClip('meta-only', 1, [])];
  secondScene.userData.license = { name: 'test-licence' };
  assert.notEqual(firstScene.userData.clips[0].uuid, secondScene.userData.clips[0].uuid);
  firstScene.traverse((node) => { node.userData.name = node.name; });
  secondScene.traverse((node) => { node.userData.name = node.name; });

  const first = await exportAndValidate(createRestPoseExportRoot(firstScene, null), [], { format: 'glb', name: 'Metadata probe' });
  const second = await exportAndValidate(createRestPoseExportRoot(secondScene, null), [], { format: 'glb', name: 'Metadata probe' });

  assert.equal(first.hash, second.hash);
  assert.equal(first.document.nodes.some((node) => node.extras && 'clips' in node.extras), false);
  assert.equal(first.document.nodes.some((node) => node.extras && 'name' in node.extras), false);
});

test('different live animation poses export identical rest-pose bytes', async () => {
  const { scene, pivot } = riggedScene();
  const restPose = JSON.parse(JSON.stringify(captureRestPose(scene)));

  pivot.rotation.set(0.7, 0.9, 0.15);
  scene.position.set(4, 0, -2);
  scene.scale.setScalar(1.15);
  const firstRoot = createRestPoseExportRoot(scene, restPose);

  pivot.rotation.set(-0.5, 1.2, 0.3);
  scene.position.set(-3, 1, 5);
  const secondRoot = createRestPoseExportRoot(scene, restPose);

  const first = await exportAndValidate(firstRoot, [], { format: 'glb', name: 'Rest pose probe' });
  const second = await exportAndValidate(secondRoot, [], { format: 'glb', name: 'Rest pose probe' });

  assert.equal(first.hash, second.hash);
  assert.deepEqual(first.stats.dimensions, second.stats.dimensions);
  closeTo(first.stats.dimensions.x, 1.15);
  closeTo(first.stats.dimensions.y, 2.3);
  closeTo(first.stats.dimensions.z, 1.15);
});
