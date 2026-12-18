/**
 * Vehicle seating regression.
 *
 * The licensed body is parented to the cargo van while driving, not left
 * standing on the street. This runs the real session with a cached fake identity
 * (Node has no GLTF/WebGL), so it exercises the same parent/detach path the
 * browser uses and catches a stale scene parent or an unseated body.
 */
import { after, test } from 'node:test';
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
import { resetIdentityLibraryCache } from '../src/world/game/identity-library.js';

const dom = installDom();
after(() => dom.restore());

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

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Seat Runner' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  // These suites are about the cargo van's seating, so the van is selected
  // explicitly: a new life now starts in a family sedan.
  const save = created.save;
  return {
    ...save,
    world: {
      ...save.world,
      garage: {
        vehicles: [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition: 100, fuel: 82 }],
        activeVehicleId: 'cargo-van',
      },
      entry: { ...save.world.entry, vehicleId: 'cargo-van' },
    },
  };
}

test('the licensed body parents to the van, seats, and returns to the kerb on exit', async () => {
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
  await loadPlayerIdentity({ loadImpl: async () => fakeIdentity() });

  const { session, engine } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  // The cached identity resolves on a microtask; wait for the swap before
  // touching the vehicle path.
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(session.playerBody, PLAYER_IDENTITY.id, 'the cached licensed body is live');
  session.debugSetVan(-10, -96, 0);

  const entered = session.debugEnterVehicle();
  assert.deepEqual(entered, {
    mode: 'vehicle',
    body: PLAYER_IDENTITY.id,
    seated: true,
    role: 'sit',
    camera: 'chase',
  });
  assert.equal(session.debugState.bodyParent, 'cargo-van', 'the body is a child of the van');
  assert.equal(session.debugState.camera.vehicle, 'chase', 'the normal chase camera is active on entry');
  assert.equal(session.debugState.bodyVisible, true, 'the seated body is visible in chase');

  const cockpit = session.debugSetVehicleCamera('cockpit');
  assert.equal(cockpit.mode, 'cockpit');
  assert.equal(session.debugState.camera.active, true);
  assert.equal(session.debugState.bodyVisible, false, 'cockpit hides the head to avoid clipping the eye camera');
  const driver = session.debugCycleVehicleCamera();
  assert.equal(driver.mode, 'cinematic');
  assert.equal(session.debugState.bodyVisible, true);
  session.debugSetVehicleCamera('chase');
  assert.equal(session.debugState.seated, true, 'the seated role is active');
  assert.equal(session.debugState.player.x, -10, 'driving syncs the player to the van');
  assert.equal(session.debugState.player.z, -96);

  // Let the entry slide finish before asking to get out.
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  // The van is stopped, so the real interact starts the door exit. The body
  // stays parented through the slide, then detaches onto the kerb.
  session.tapInteract();
  // The interaction pass runs after the vehicle update, so the first frame
  // starts the slide and the second paints the exiting state.
  session.debugTick(1 / 60);
  session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'vehicle', 'the exit is a transition, not an instant detach');
  assert.equal(session.debugState.exiting, true);
  assert.equal(session.debugState.driver.state, 'exiting');
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'foot');
  assert.notEqual(session.debugState.bodyParent, 'cargo-van', 'the body leaves the van');
  assert.equal(session.debugState.seated, false, 'the sit role is cleared');
  assert.ok(
    Math.hypot(session.debugState.player.x - session.debugState.van.x, session.debugState.player.z - session.debugState.van.z) > 2,
    'the exit is outside the van',
  );
  assert.ok(
    session.debugState.player.x < session.debugState.van.x - 2,
    'with the van facing +z, the driver steps out on the local left (driver) side',
  );
  assert.ok(
    Math.abs(session.debugState.player.z - session.debugState.van.z) < 1,
    'the driver exit is beside the cab rather than in front of it',
  );

  // Re-entering reuses the same figure and re-seats it; disposal must not leave
  // a dangling van parent or a second copy in the scene.
  const again = session.debugEnterVehicle();
  assert.equal(again.seated, true);
  assert.equal(session.debugState.bodyParent, 'cargo-van');
  session.destroy();
  assert.equal(engine.scene.getObjectByName('player-identity'), undefined, 'destroy detaches the licensed body');
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
});

test('the procedural fallback uses the same seat instead of standing through the cab', () => {
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
  const save = careerSave();
  save.profile.avatar = { ...save.profile.avatar, bodySource: 'procedural' };
  const { session } = createHeadlessSession({ dom, save });
  session.start('free-roam');
  session.debugSetVan(-12, -96, 0);

  const entered = session.debugEnterVehicle();
  assert.equal(entered.body, 'studio-2026');
  assert.equal(entered.seated, true);
  assert.equal(session.debugState.bodyParent, 'cargo-van');

  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  session.tapInteract();
  session.debugTick(1 / 60);
  session.debugTick(1 / 60);
  assert.equal(session.debugState.exiting, true);
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'foot');
  assert.equal(session.debugState.seated, false);
  assert.notEqual(session.debugState.bodyParent, 'cargo-van');
  session.destroy();
});

test('entering after a real pointer drag resets the orbit and the cockpit looks through the windshield', () => {
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
  const save = careerSave();
  save.profile.avatar = { ...save.profile.avatar, bodySource: 'procedural' };
  const { session, engine } = createHeadlessSession({ dom, save });
  session.start('free-roam');
  session.debugSetVan(-12, -96, 0);

  // Drive the actual canvas pointer listeners, not the orbit state directly.
  const canvas = engine.renderer.domElement;
  const fire = (type, clientX, clientY) => canvas.dispatchEvent({
    type,
    button: 0,
    clientX,
    clientY,
    pointerId: 1,
    preventDefault() {},
  });
  const beforeDrag = session.debugState.camera.orbit;
  fire('pointerdown', 120, 80);
  fire('pointermove', 240, 20);
  fire('pointerup', 240, 20);
  const dragged = session.debugState.camera.orbit;
  assert.ok(dragged.yaw < beforeDrag.yaw - 0.5, 'the pointer drag yawed the on-foot camera');
  assert.ok(dragged.pitch < beforeDrag.pitch, 'the pointer drag pitched the on-foot camera down');

  session.debugEnterVehicle();
  assert.deepEqual(
    session.debugState.camera.orbit,
    { yaw: 0, pitch: 0.22 },
    'entering restores the authored vehicle orbit',
  );

  session.debugSetVehicleCamera('cockpit');
  const cockpit = session.debugState.camera;
  assert.equal(cockpit.fov, 72);
  assert.ok(cockpit.target.z > cockpit.z + 3, 'the cockpit looks forward through the windshield');
  assert.ok(Math.abs(cockpit.target.x - (session.debugState.van.x - 0.55)) < 0.12, 'it looks down the driver line');
  assert.ok(Math.abs(cockpit.target.y - 1.44) < 0.12, 'it looks just below the eye line so the binnacle is in frame');

  session.debugSetVehicleCamera('chase');
  const chase = session.debugState.camera;
  // PR #105's chase is a centred rear-follow boom, not the old driver-side one.
  assert.ok(Math.abs(chase.x - session.debugState.van.x) < 0.35, 'chase is centred behind the van');
  assert.ok(chase.z < session.debugState.van.z - 6, 'chase sits behind the rear bumper');
  assert.ok(chase.y > 2.4 && chase.y < 3.6, 'chase rides just above the cab line');
  assert.ok(chase.target.z > session.debugState.van.z + 4, 'chase aims down the road ahead');
  assert.equal(chase.fov, 72, 'the widened chase lens survives entering the vehicle');
});

test('the driver hands reach the wheel rim with the procedural fallback', () => {
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
  const save = careerSave();
  save.profile.avatar = { ...save.profile.avatar, bodySource: 'procedural' };
  const { session } = createHeadlessSession({ dom, save });
  session.start('free-roam');
  session.debugSetVan(-12, -96, 0);
  session.debugEnterVehicle();
  // The door slide runs for 0.42 s; measure after the body is actually seated.
  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);

  const driver = session.debugState.driver;
  assert.ok(driver, 'the driving layer is running');
  assert.equal(typeof driver.handGap, 'number', 'the fit is measured, not assumed');
  assert.ok(driver.handGap < 0.02, `both hands sit on the rim (gap ${driver.handGap} m)`);
});

test('repeated scene swaps leave exactly one van and one player body', async () => {
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
  await loadPlayerIdentity({ loadImpl: async () => fakeIdentity() });
  const { session, engine } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  await new Promise((resolve) => setImmediate(resolve));

  for (let index = 0; index < 4; index += 1) {
    session.start('free-roam');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(
      engine.scene.children.filter((node) => node.name === 'cargo-van').length,
      1,
      `scene swap ${index + 1} leaves one van`,
    );
    const bodies = [];
    engine.scene.traverse((node) => {
      if (node.name === 'player-identity') bodies.push(node);
    });
    assert.equal(bodies.length, 1, `scene swap ${index + 1} leaves one player body`);
    assert.equal(bodies[0].parent?.name, '', `scene swap ${index + 1} detaches the old van parent`);
  }
  session.destroy();
  assert.equal(engine.scene.getObjectByName('player-identity'), undefined);
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
});

test('a scene swap while the identity is loading leaves one van and one attached body', async () => {
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
  let releaseLoad;
  const gate = new Promise((resolve) => { releaseLoad = resolve; });
  const pending = loadPlayerIdentity({
    loadImpl: async () => {
      await gate;
      return fakeIdentity();
    },
  });

  const { session, engine } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  // Replace the scene before the first load resolves. The old spawn's token is
  // stale; it must not attach a second figure or keep the old van alive.
  session.start('free-roam');
  releaseLoad();
  await pending;
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(session.playerBody, PLAYER_IDENTITY.id, 'the current scene receives the identity');
  assert.equal(
    engine.scene.children.filter((node) => node.name === 'cargo-van').length,
    1,
    'the superseded van is removed before the new one is added',
  );
  const body = engine.scene.getObjectByName('player-identity');
  assert.ok(body, 'one player identity is present');
  assert.equal(body.parent?.name, '', 'the body belongs to the current scene, not the old van');

  session.destroy();
  assert.equal(engine.scene.getObjectByName('player-identity'), undefined, 'destroy detaches the current body');
  resetIdentityLibraryCache();
  resetPlayerIdentityCache();
});
