import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { exportAndValidate } from '../src/forge/exporter.js';
import { applyRestPose, authoredRoot, captureRestPose, createRestPoseExportRoot } from '../src/forge/pose.js';
import { installDom } from './fixtures/headless-dom.js';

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

test('the real CC0 Casual Man skinned rig exports a deterministic rest pose', async (t) => {
  const dom = installDom();
  const previousSelf = globalThis.self;
  const previousImageBitmap = globalThis.createImageBitmap;
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });
  const createElement = document.createElement.bind(document);
  const tinyPng = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lY1PAAAAAElFTkSuQmCC',
    'base64',
  ));
  document.createElement = (tag) => {
    const element = createElement(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      element.toBlob = (callback) => callback(new Blob([tinyPng], { type: 'image/png' }));
    }
    return element;
  };
  t.after(() => {
    dom.restore();
    if (previousSelf === undefined) delete globalThis.self;
    else globalThis.self = previousSelf;
    if (previousImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = previousImageBitmap;
  });

  const url = new URL('../src/world/assets/characters/identity/casual-man-rigged.glb', import.meta.url);
  const bytes = await readFile(url);
  const array = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().parseAsync(array, '');
  const root = authoredRoot(gltf.scene);

  let skin = null;
  let bones = 0;
  root.traverse((node) => {
    if (node.isBone) bones += 1;
    if (node.isSkinnedMesh && !skin) skin = node;
  });
  assert.ok(skin, 'the real CC0 asset should contain a SkinnedMesh');
  assert.equal(bones, 54);
  assert.equal(skin.skeleton.bones.length, 54);
  const weights = skin.geometry.attributes.skinWeight;
  assert.ok(weights, 'the SkinnedMesh should contain real skin weights');
  const stride = Math.max(1, Math.floor(weights.count / 500));
  for (let index = 0; index < weights.count; index += stride) {
    const sum = weights.getX(index) + weights.getY(index) + weights.getZ(index) + weights.getW(index);
    assert.ok(sum >= 0.98 && sum <= 1.02, `skin weights at vertex ${index} sum to ${sum}`);
  }
  assert.deepEqual(gltf.animations.map((clip) => clip.name), ['walk', 'run']);

  const restPose = JSON.parse(JSON.stringify(captureRestPose(root)));
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(gltf.animations[0]).play();
  const exportAt = async (seconds) => {
    mixer.setTime(seconds);
    root.updateMatrixWorld(true);
    return exportAndValidate(createRestPoseExportRoot(root, restPose), gltf.animations, {
      format: 'glb',
      name: 'Casual Man CC0',
    });
  };

  const first = await exportAt(0.12);
  const second = await exportAt(0.5);
  assert.equal(first.hash, second.hash);
  assert.equal(first.sizeBytes, second.sizeBytes);
  assert.deepEqual(first.stats.dimensions, second.stats.dimensions);
  assert.equal(first.stats.skinnedMeshes, 1);
  assert.equal(first.stats.joints, 54);
  assert.equal(first.stats.hasSkin, true);
  assert.equal(first.document.skins.length, 1);
  assert.equal(first.document.animations.length, 2);
  let reopenedSkins = 0;
  first.parsed.scene.traverse((node) => { if (node.isSkinnedMesh) reopenedSkins += 1; });
  assert.equal(reopenedSkins, 1);

  const reopenedRoot = authoredRoot(first.parsed.scene);
  const reexport = await exportAndValidate(
    createRestPoseExportRoot(reopenedRoot, captureRestPose(reopenedRoot)),
    first.parsed.animations,
    { format: 'glb', name: 'Casual Man CC0' },
  );
  assert.equal(reexport.hash, first.hash);
  assert.equal(reexport.stats.skinnedMeshes, 1);
  assert.equal(reexport.stats.joints, 54);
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
