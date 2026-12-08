/**
 * The licensed body has to fit inside the sedan, not stand through its roof or
 * sink through its floor and cushion.
 *
 * The generated sit clip keeps the standing hip height. The vehicle fit now
 * seats the pelvis on the lowered cushion, reclines the pelvis/spine under the
 * low roof, and solves the legs to the pedals or footwell. This test loads the
 * real Casual Man GLB (not a fake rig), seats it in all four seats, and measures
 * the posed skinned mesh against the actual headliner, seat cushions and floor
 * pan. It also proves the driver's hand and toe contacts survive the fit and
 * that every knee and foot clears the floor.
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
import { resetIdentityLibraryCache } from '../src/world/game/identity-library.js';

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
  resetIdentityLibraryCache();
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

function bonePoint(group, names) {
  let bone = null;
  group.traverse((node) => {
    if (!bone && node.isBone && names.includes(node.name)) bone = node;
  });
  return bone ? bone.getWorldPosition(new THREE.Vector3()) : null;
}

function boneY(group, name) {
  return bonePoint(group, [name])?.y ?? null;
}

function seatCushionTop(car, seatId) {
  const suffix = {
    driver: 'front-left',
    passenger: 'front-right',
    'rear-left': 'rear-left',
    'rear-right': 'rear-right',
  }[seatId];
  const seat = car.getObjectByName(`sedan-seat-${suffix}`);
  assert.ok(seat, `${seatId}: the seat group exists`);
  const cushion = seat.userData.cushion || seat.children[0];
  assert.ok(cushion, `${seatId}: the cushion exists`);
  car.updateMatrixWorld(true);
  cushion.geometry.computeBoundingBox();
  const box = cushion.geometry.boundingBox.clone().applyMatrix4(cushion.matrixWorld);
  return box.max.y;
}

function footwellFloorTop(car) {
  const footwell = car.getObjectByName('sedan-footwell');
  assert.ok(footwell, 'the sedan has a footwell');
  let pan = null;
  let deepest = 0;
  footwell.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    node.geometry.computeBoundingBox();
    const bounds = node.geometry.boundingBox;
    const depth = bounds.max.z - bounds.min.z;
    if (depth > deepest) {
      deepest = depth;
      pan = node;
    }
  });
  assert.ok(pan, 'the footwell has a floor pan');
  car.updateMatrixWorld(true);
  pan.geometry.computeBoundingBox();
  return pan.geometry.boundingBox.clone().applyMatrix4(pan.matrixWorld).max.y;
}

/** Lowest pelvis/thigh vertex over the seat, excluding the hands and feet. */
function lowestPelvisOverSeat(group) {
  const hips = bonePoint(group, ['Hips']);
  if (!hips) return Infinity;
  let low = Infinity;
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
      if (Math.abs(vertex.x - hips.x) > 0.16) continue;
      if (Math.abs(vertex.z - hips.z) > 0.16) continue;
      if (vertex.y < 0.3 || vertex.y > 0.58) continue;
      if (vertex.y < low) low = vertex.y;
    }
  });
  return low;
}

test('the licensed body fits the sedan seat under the roof and above the floor in all four seats', async () => {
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
  const floorTop = footwellFloorTop(car);
  const config = vehicleConfig('performance-sedan');
  // Follows the rig's resting pose: the clips are built on the walk's upright
  // frame, which sits 0.029 m higher than its mid-stride contact frame.
  assert.equal(config.seatFit.bodyY, -0.341, 'the sedan owns the seated body fit');
  assert.equal(config.seatFit.seatCushionDrop, 0.04, 'the cushion drop is part of the fit');
  const tolerances = Object.freeze({
    headLine: 1.351,
    kneeAboveFloor: 0.15,
    footAboveFloor: -0.01,
    pelvisAboveCushion: -0.02,
    handGap: 0.02,
    toeGap: 0.01,
  });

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
    assert.ok(box.max.y <= tolerances.headLine, `${seatId}: head ${box.max.y.toFixed(3)} holds the 1.349 m head line (${tolerances.headLine})`);
    const head = boneY(group, 'head_end') ?? box.max.y;
    const leftShoulder = boneY(group, 'LeftShoulder');
    const rightShoulder = boneY(group, 'RightShoulder');
    assert.ok(head < clearance, `${seatId}: head bone clears the headliner`);
    if (leftShoulder != null && rightShoulder != null) {
      assert.ok(Math.max(leftShoulder, rightShoulder) < clearance - 0.1, `${seatId}: shoulders clear the headliner`);
    }

    const cushionTop = seatCushionTop(car, seatId);
    assert.ok(box.min.y >= floorTop + tolerances.footAboveFloor, `${seatId}: lowest body vertex ${box.min.y.toFixed(3)} is above the floor ${floorTop.toFixed(3)}`);
    const hips = bonePoint(group, ['Hips']);
    assert.ok(hips, `${seatId}: the pelvis bone exists`);
    assert.ok(hips.y >= cushionTop + tolerances.pelvisAboveCushion, `${seatId}: pelvis ${hips.y.toFixed(3)} sits on the cushion ${cushionTop.toFixed(3)}`);
    const pelvisLow = lowestPelvisOverSeat(group);
    assert.ok(pelvisLow >= cushionTop + tolerances.pelvisAboveCushion, `${seatId}: lowest pelvis vertex ${pelvisLow.toFixed(3)} clears the cushion ${cushionTop.toFixed(3)}`);
    const knees = [bonePoint(group, ['LeftLeg', 'LowerLeg.L']), bonePoint(group, ['RightLeg', 'LowerLeg.R'])];
    for (const knee of knees) {
      assert.ok(knee, `${seatId}: both knee bones exist`);
      assert.ok(knee.y >= floorTop + tolerances.kneeAboveFloor, `${seatId}: knee ${knee.y.toFixed(3)} clears the floor ${floorTop.toFixed(3)}`);
      assert.ok(knee.y > cushionTop, `${seatId}: knee ${knee.y.toFixed(3)} is above the cushion ${cushionTop.toFixed(3)}`);
    }
    const toes = [bonePoint(group, ['LeftToeBase', 'Toe.L']), bonePoint(group, ['RightToeBase', 'Toe.R'])];
    if (seatId === 'driver') {
      for (const toe of toes) {
        assert.ok(toe, 'the driver has both toe joints');
        assert.ok(toe.y >= floorTop + tolerances.toeGap, `driver toe ${toe.y.toFixed(3)} is above the floor`);
      }
    } else {
      for (const toe of toes) {
        assert.ok(toe, `${seatId}: both toe joints exist`);
        assert.ok(toe.y >= floorTop + tolerances.toeGap, `${seatId}: toe ${toe.y.toFixed(3)} reaches the floor without crossing it`);
      }
    }

    if (seatId !== 'driver') {
      const fit = session.debugOccupantFit();
      assert.ok(fit, `${seatId}: the occupant fit is live`);
      for (const gap of fit.handGaps) {
        assert.ok(gap != null && gap < tolerances.handGap, `${seatId}: hand rests on the lap (${gap} m)`);
      }
      for (const gap of fit.footGaps) {
        assert.ok(gap != null && gap < tolerances.toeGap, `${seatId}: foot reaches its floor target (${gap} m)`);
      }
    }

    if (seatId === 'driver') {
      const fit = session.debugDriverFit();
      assert.equal(fit.kind, 'authored', 'the licensed driver animator is running');
      assert.ok(fit.left.gap < tolerances.handGap, `left hand still reaches the rim (${fit.left.gap} m)`);
      assert.ok(fit.right.gap < tolerances.handGap, `right hand still reaches the rim (${fit.right.gap} m)`);
      for (const foot of fit.feet) {
        assert.ok(foot.toeGap == null || foot.toeGap < tolerances.toeGap, `${foot.side} toe still reaches the pedal (${foot.toeGap} m)`);
      }
    }
  }

  session.tapInteract();
  for (let frame = 0; frame < 55; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'foot', 'the fitted body exits back to foot');
  session.destroy();
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
});
