/**
 * The licensed body has to fit inside the sedan, not stand through its roof.
 *
 * The generated sit clip keeps the standing hip height, so the body starts
 * ~54 cm too high for the 1.40 m sedan. The vehicle config now carries a seat
 * fit that lowers the body root; this test loads the real Casual Man GLB (not a
 * fake rig), seats it in all four seats, and measures the posed skinned mesh
 * against the actual headliner. It also proves the driver's hand and toe
 * contacts survive the lower body.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import {
  PLAYER_IDENTITY,
  loadPlayerIdentity,
  resetPlayerIdentityCache,
} from '../src/world/game/player-identity.js';

const dom = installDom();
const previousSelf = globalThis.self;
const previousImageBitmap = globalThis.createImageBitmap;
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });
after(() => {
  dom.restore();
  if (previousSelf === undefined) delete globalThis.self;
  else globalThis.self = previousSelf;
  if (previousImageBitmap === undefined) delete globalThis.createImageBitmap;
  else globalThis.createImageBitmap = previousImageBitmap;
});

async function loadedBody() {
  const url = new URL('../src/world/assets/characters/identity/casual-man-rigged.glb', import.meta.url);
  const bytes = await readFile(url);
  const array = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().parseAsync(array, '');
  resetPlayerIdentityCache();
  await loadPlayerIdentity({ loadImpl: async () => gltf });
  return gltf;
}

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Roofline Runner' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  return created.save;
}

function bodyGroup(engine) {
  let group = null;
  engine.scene.traverse((node) => {
    if (node.name === 'player-identity') group = node;
  });
  return group;
}

function bodyBox(group) {
  const box = new THREE.Box3();
  const vertex = new THREE.Vector3();
  group.updateMatrixWorld(true);
  group.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    node.updateMatrixWorld(true);
    node.skeleton.update();
    const positions = node.geometry.attributes.position;
    for (let index = 0; index < positions.count; index += 1) {
      node.getVertexPosition(index, vertex);
      vertex.applyMatrix4(node.matrixWorld);
      box.expandByPoint(vertex);
    }
  });
  return box;
}

function roofUnderside(car) {
  let headliner = null;
  car.traverse((node) => {
    if (node.name === 'sedan-headliner') headliner = node;
  });
  assert.ok(headliner, 'the sedan has a headliner');
  let panel = null;
  let widest = 0;
  headliner.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    node.geometry.computeBoundingBox();
    const bounds = node.geometry.boundingBox;
    const width = bounds.max.x - bounds.min.x;
    if (width > widest) {
      widest = width;
      panel = node;
    }
  });
  assert.ok(panel, 'the headliner has a roof panel');
  panel.updateMatrixWorld(true);
  return panel.geometry.boundingBox.clone().applyMatrix4(panel.matrixWorld).min.y;
}

function boneY(group, name) {
  let bone = null;
  group.traverse((node) => {
    if (node.isBone && node.name === name) bone = node;
  });
  return bone ? bone.getWorldPosition(new THREE.Vector3()).y : null;
}

test('the licensed body fits under the sedan roof in all four seats and keeps contact', async () => {
  await loadedBody();
  const { session, engine } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(session.playerBody, PLAYER_IDENTITY.id, 'the real Casual Man body is live');

  session.debugSetVan(0, 0, 0);
  const switched = session.debugSetVehicleType('performance-sedan');
  assert.equal(switched.ok, true);
  const car = engine.scene.getObjectByName('performance-sedan');
  assert.ok(car, 'the sedan is mounted');
  const clearance = roofUnderside(car);
  const config = vehicleConfig('performance-sedan');
  assert.equal(config.seatFit.bodyY, -0.54, 'the sedan owns the body fit');

  for (const seatId of ['driver', 'passenger', 'rear-left', 'rear-right']) {
    if (session.debugState.mode === 'vehicle') {
      session.tapInteract();
      for (let frame = 0; frame < 55; frame += 1) session.debugTick(1 / 60);
    }
    session.debugEnterVehicle(seatId);
    for (let frame = 0; frame < 55; frame += 1) session.debugTick(1 / 60);
    assert.equal(session.debugState.seat, seatId);

    const group = bodyGroup(engine);
    assert.ok(group, `${seatId}: the body is in the scene`);
    assert.equal(group.parent?.name, 'performance-sedan', `${seatId}: body is parented to the sedan`);
    const seat = config.seats.find((entry) => entry.id === seatId);
    assert.ok(Math.abs(group.position.y - (seat.y + config.seatFit.bodyY)) < 1e-6, `${seatId}: fitted body root`);

    const box = bodyBox(group);
    assert.ok(box.max.y < clearance, `${seatId}: head ${box.max.y.toFixed(3)} is under the roof ${clearance.toFixed(3)}`);
    const head = boneY(group, 'head_end') ?? box.max.y;
    const leftShoulder = boneY(group, 'LeftShoulder');
    const rightShoulder = boneY(group, 'RightShoulder');
    assert.ok(head < clearance, `${seatId}: head bone clears the headliner`);
    if (leftShoulder != null && rightShoulder != null) {
      assert.ok(Math.max(leftShoulder, rightShoulder) < clearance - 0.1, `${seatId}: shoulders clear the headliner`);
    }

    if (seatId === 'driver') {
      const fit = session.debugDriverFit();
      assert.equal(fit.kind, 'authored', 'the licensed driver animator is running');
      assert.ok(fit.left.gap < 0.02, `left hand still reaches the rim (${fit.left.gap} m)`);
      assert.ok(fit.right.gap < 0.02, `right hand still reaches the rim (${fit.right.gap} m)`);
      for (const foot of fit.feet) {
        assert.ok(foot.toeGap == null || foot.toeGap < 0.01, `${foot.side} toe still reaches the pedal (${foot.toeGap} m)`);
      }
    }
  }

  session.destroy();
  resetPlayerIdentityCache();
});
