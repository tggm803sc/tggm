/**
 * W5-07 — the follow camera must not sit behind a roof, deck or wall.
 *
 * The exported standalone game embeds its own copy of the solver, so both the
 * live module and the embedded source are run against the same geometry.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CAMERA_OCCLUSION_SOURCE, occludeCamera } from '../src/game/camera-occlusion.js';

const embedded = new Function('THREE', `${CAMERA_OCCLUSION_SOURCE}\nreturn occludeCamera;`)(THREE);

function close(a, b, epsilon = 1e-6) {
  return Math.abs(a - b) <= epsilon;
}

function bridgeScene() {
  const root = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 20), new THREE.MeshStandardMaterial());
  ground.position.y = -1; // top at 0
  const deck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 8), new THREE.MeshStandardMaterial());
  deck.position.y = 3.95; // underside 3.7, top 4.2
  root.add(ground, deck);
  return { root, ground, deck };
}

test('an open scene keeps the desired follow-camera position', () => {
  const target = new THREE.Vector3(0, 1.15, 0);
  const desired = new THREE.Vector3(0, 3.1, 4.4);
  const result = occludeCamera(THREE, [], target, desired);
  assert.deepEqual(result.toArray(), desired.toArray());
  assert.notEqual(result, desired, 'the solver returns a new vector');
  assert.deepEqual(embedded(THREE, [], target, desired).toArray(), result.toArray());
});

test('a deck between the avatar and the camera pulls the camera in front of it', () => {
  const { root } = bridgeScene();
  const target = new THREE.Vector3(0, 1.15, 0);
  const desired = new THREE.Vector3(0, 5.4, 0);
  const result = occludeCamera(THREE, root, target, desired);
  assert.ok(result.y < 3.7, `camera should sit below the deck underside, got ${result.y}`);
  assert.ok(result.y > 1.15, 'camera stays above the avatar');
  assert.ok(close(result.x, 0) && close(result.z, 0), 'the pull-in stays on the target line');
  assert.deepEqual(embedded(THREE, root, target, desired).toArray(), result.toArray());
});

test('a clear side angle is not shortened', () => {
  const { root } = bridgeScene();
  const target = new THREE.Vector3(0, 1.15, 0);
  const desired = new THREE.Vector3(5, 1.4, 0);
  const result = occludeCamera(THREE, root, target, desired);
  assert.deepEqual(result.toArray(), desired.toArray());
  assert.deepEqual(embedded(THREE, root, target, desired).toArray(), result.toArray());
});

test('skinned characters and helper meshes never occlude the camera', () => {
  const target = new THREE.Vector3(0, 1.15, 0);
  const desired = new THREE.Vector3(0, 5.4, 0);
  const skinned = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 10), new THREE.MeshStandardMaterial());
  skinned.isSkinnedMesh = true;
  skinned.position.y = 3.95;
  const helper = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 10), new THREE.MeshStandardMaterial());
  helper.position.y = 3.95;
  helper.userData.helper = true;
  const root = new THREE.Group();
  root.add(skinned, helper);
  const result = occludeCamera(THREE, root, target, desired);
  assert.deepEqual(result.toArray(), desired.toArray());
});

test('a wall very close to the avatar keeps the minimum camera distance', () => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 6, 6), new THREE.MeshStandardMaterial());
  wall.position.set(1, 3, 0);
  const target = new THREE.Vector3(0, 1.15, 0);
  const desired = new THREE.Vector3(4, 1.15, 0);
  const result = occludeCamera(THREE, [wall], target, desired);
  assert.ok(result.x < 1, `camera stops before the wall, got ${result.x}`);
  assert.ok(result.distanceTo(target) >= 0.9 - 1e-6, 'the camera keeps its minimum distance');
  assert.deepEqual(embedded(THREE, [wall], target, desired).toArray(), result.toArray());
});
