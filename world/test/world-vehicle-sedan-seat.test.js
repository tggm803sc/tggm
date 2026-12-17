/**
 * The licensed body must seat in the sedan through the same parent path as the
 * van. This lives in its own file so the global identity cache that the other
 * vehicle tests touch cannot race the authored-rig swap.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import {
  PLAYER_IDENTITY,
  loadPlayerIdentity,
  resetPlayerIdentityCache,
} from '../src/world/game/player-identity.js';

const dom = installDom();
after(() => dom.restore());

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Sedan Seat Runner' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  return created.save;
}

function fakeIdentity() {
  const scene = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  scene.add(hips);
  const track = new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 0, 0, 0, 0, 0]);
  return {
    scene,
    animations: [
      new THREE.AnimationClip('walk', 1, [track]),
      new THREE.AnimationClip('sit', 1, [track]),
    ],
  };
}

function namedCount(engine, name) {
  let count = 0;
  engine.scene.traverse((node) => {
    if (node.name === name) count += 1;
  });
  return count;
}

test('the licensed body parents to the sedan, seats, and exits to the kerb', async () => {
  resetPlayerIdentityCache();
  await loadPlayerIdentity({ loadImpl: async () => fakeIdentity() });

  const { session, engine, hud } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(session.playerBody, PLAYER_IDENTITY.id, 'the cached licensed body is live');

  session.debugSetVan(-20, -96, Math.PI / 2);
  const switched = session.debugSetVehicleType('performance-sedan');
  assert.equal(switched.ok, true);
  assert.equal(namedCount(engine, 'performance-sedan'), 1);
  assert.equal(namedCount(engine, 'cargo-van'), 0);

  const entered = session.debugEnterVehicle();
  assert.equal(entered.mode, 'vehicle');
  assert.equal(entered.body, PLAYER_IDENTITY.id);
  assert.equal(entered.seated, true);
  assert.equal(session.debugState.bodyParent, 'performance-sedan');
  for (let frame = 0; frame < 32; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.driver.state, 'seated-idle');
  assert.equal(session.debugState.camera.vehicle, 'chase');

  session.debugSetVehicleCamera('cockpit');
  assert.equal(session.debugState.bodyVisible, false, 'cockpit hides the head');
  assert.equal(session.debugState.van.cockpitHands, true);

  session.debugSetVehicleCamera('chase');
  hud.touchState.interact = true;
  session.debugTick(1 / 60);
  hud.touchState.interact = false;
  session.debugTick(1 / 60);
  assert.equal(session.debugState.exiting, true);
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'foot');
  assert.notEqual(session.debugState.bodyParent, 'performance-sedan');

  session.enterScene('scene-apartments');
  session.debugSetVan(5.5, 24, -Math.PI / 2);
  session.debugSetVehicleType('family-sedan');
  session.debugEnterVehicle();
  for (let frame = 0; frame < 32; frame += 1) session.debugTick(1 / 60);
  const parked = session.debugDriveState();
  session.debugExitVehicle();
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  const exit = session.debugPose();
  assert.equal(exit.mode, 'foot');
  assert.ok(exit.player.z < parked.z - 1.5, 'exits west-facing car onto the south side of the parking aisle');

  session.destroy();
  resetPlayerIdentityCache();
  assert.equal(namedCount(engine, 'performance-sedan') + namedCount(engine, 'cargo-van'), 0);
});
