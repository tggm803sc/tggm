/**
 * Sedan cabin close-out: the driver door, the rear seats and the cluster.
 *
 * The 2.5 limitation list said the sedan's doors were static, its rear seats
 * were modelled but unreachable, and its digital cluster sat partly behind the
 * wheel. These tests hold the fixes to observable behaviour: hinge openness
 * through the shared door controller, a real rear-seat entry/exit through the
 * rear door, and a line-of-sight check from the authored cockpit eye.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';

const dom = installDom();
after(() => dom.restore());

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Cabin Runner' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  return created.save;
}

function sedanSession() {
  const handle = createHeadlessSession({ dom, save: careerSave() });
  handle.session.start('free-roam');
  handle.session.debugSetVan(-38, -96.5, 0);
  const switched = handle.session.debugSetVehicleType('performance-sedan');
  assert.equal(switched.ok, true);
  return handle;
}

function playerBody(engine) {
  let body = null;
  engine.scene.traverse((node) => {
    if (node.userData?.rig) body = node;
  });
  return body;
}

test('the sedan driver door opens for entry, closes behind the driver, and reopens for exit', () => {
  const { session, engine } = sedanSession();
  const doors = session.debugDoors();
  assert.deepEqual(Object.keys(doors).sort(), ['front-left', 'front-right', 'hood', 'rear-left', 'rear-right', 'trunk']);
  for (const [id, door] of Object.entries(doors)) {
    assert.equal(door.open, 0, `${id} starts closed`);
  }

  session.debugEnterVehicle();
  assert.equal(session.debugState.seat, 'driver');
  session.debugTick(1 / 60);
  assert.ok(session.debugDoors()['front-left'].open > 0, 'the hinge starts moving immediately');
  assert.ok(session.debugDoors()['front-left'].target === 1, 'entry targets the open state');

  for (let frame = 0; frame < 11; frame += 1) session.debugTick(1 / 60);
  const opening = session.debugDoors()['front-left'];
  assert.ok(opening.open > 0.4 && opening.open < 1, `the door is visibly open mid-entry (${opening.open})`);
  assert.equal(session.debugDoors()['rear-left'].open, 0, 'only the driver door opens');

  for (let frame = 0; frame < 20; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.entering, false, 'the seat slide finished');
  assert.equal(session.debugState.bodyParent, 'performance-sedan');
  assert.equal(session.debugDoors()['front-left'].target, 0, 'the door closes after the body is seated');

  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugDoors()['front-left'].open, 0, 'the driver door is shut');
  const hinge = engine.scene.getObjectByName('sedan-door-front-left');
  assert.ok(hinge, 'the driver door is a real hinge group');
  assert.equal(hinge.rotation.y, 0, 'a closed door has no hinge rotation');

  session.tapInteract();
  session.debugTick(1 / 60);
  session.debugTick(1 / 60);
  assert.equal(session.debugState.exiting, true);
  for (let frame = 0; frame < 8; frame += 1) session.debugTick(1 / 60);
  assert.ok(session.debugDoors()['front-left'].open > 0.2, 'the door opens for the exit slide');

  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'foot');
  assert.notEqual(session.debugState.bodyParent, 'performance-sedan');
  for (let frame = 0; frame < 60; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugDoors()['front-left'].open, 0, 'the door closes after the exit');

  session.destroy();
});

test('the rear-left seat is entered and left through the rear door, and cannot drive', () => {
  const { session, engine, hud, prompts } = sedanSession();
  // Stand by the rear-left door: local (-2.0, -0.72) at heading 0.
  session.debugTeleport(-40, -97.22, 0);
  for (let frame = 0; frame < 3; frame += 1) session.debugTick(1 / 60);
  assert.match(prompts.at(-1) || '', /rear left seat/i, 'the prompt offers the seat the player is standing by');

  hud.touchState.interact = true;
  session.debugTick(1 / 60);
  hud.touchState.interact = false;
  session.debugTick(1 / 60);

  assert.equal(session.debugState.seat, 'rear-left');
  assert.equal(session.debugState.bodyParent, 'performance-sedan');

  for (let frame = 0; frame < 10; frame += 1) session.debugTick(1 / 60);
  assert.ok(session.debugDoors()['rear-left'].open > 0.3, 'the rear door opens for the rear seat');
  assert.equal(session.debugDoors()['front-left'].open, 0, 'the driver door stays shut');

  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.entering, false);
  assert.equal(session.debugDoors()['rear-left'].target, 0, 'the rear door closes behind the passenger');
  const body = playerBody(engine);
  assert.ok(body, 'the seated body is in the scene');
  assert.equal(body.parent?.name, 'performance-sedan');
  assert.ok(Math.abs(body.position.x - -0.4) < 1e-6, 'the body sits on the rear-left cushion');
  assert.ok(Math.abs(body.position.z - -0.72) < 1e-6, 'the body sits in the rear row');

  // A rear passenger is not the driver: throttle must not move the car and the
  // shared driving layer must not claim a driver state.
  session.debugSetVehicleCamera('cockpit');
  const camera = session.debugState.camera;
  assert.equal(camera.fov, 66, 'the rear eye uses the rear cockpit profile');
  assert.ok(Math.abs(camera.x - (-38.1)) < 0.02, 'rear-left eye x');
  assert.ok(Math.abs(camera.z - (-97)) < 0.02, 'rear-left eye z');
  assert.equal(session.debugState.van.cockpitHands, false, 'no driver hands on the wheel from the rear seat');

  hud.touchState.y = -1;
  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);
  hud.touchState.y = 0;
  assert.ok(Math.abs(session.debugState.van.speed) < 0.01, 'the rear passenger cannot drive');
  assert.equal(session.debugState.driver, null, 'no driving animator runs from the rear seat');

  session.tapInteract();
  session.debugTick(1 / 60);
  session.debugTick(1 / 60);
  assert.equal(session.debugState.exiting, true);
  for (let frame = 0; frame < 8; frame += 1) session.debugTick(1 / 60);
  assert.ok(session.debugDoors()['rear-left'].open > 0.2, 'the rear door reopens for the exit');

  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'foot');
  assert.equal(session.debugState.seat, 'driver', 'the seat state resets on foot');
  assert.ok(session.debugState.player.x < -40, 'the rear passenger steps out on the kerb side');
  for (let frame = 0; frame < 60; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugDoors()['rear-left'].open, 0, 'the rear door closes after the exit');

  session.destroy();
});

test('the digital cluster is unoccluded and readable from the cockpit eye', () => {
  const sedan = buildVehicle('performance-sedan');
  sedan.updateMatrixWorld(true);
  const config = vehicleConfig('performance-sedan');
  const eye = new THREE.Vector3(
    config.camera.cockpit.eye.x,
    config.camera.cockpit.eye.y,
    config.camera.cockpit.eye.z,
  );
  const screen = sedan.userData.instruments.screen.mesh;
  const { width, height } = screen.geometry.parameters;

  const raycaster = new THREE.Raycaster();
  const isOpaque = (hit) => {
    const material = Array.isArray(hit.object.material) ? hit.object.material[0] : hit.object.material;
    return hit.object.visible !== false && !material?.transparent;
  };
  // Sample the readable middle and four points near the screen edges. The
  // outer pixel row is a geometric edge, not a readable glyph, so the points
  // are inset by 15% of each half-dimension.
  const samples = [
    [0, 0],
    [-0.35, 0.35],
    [0.35, 0.35],
    [-0.35, -0.35],
    [0.35, -0.35],
  ];
  samples.forEach(([u, v]) => {
    const target = new THREE.Vector3(u * width, v * height, 0);
    screen.localToWorld(target);
    const direction = target.clone().sub(eye).normalize();
    raycaster.set(eye, direction);
    const first = raycaster.intersectObject(sedan, true).filter(isOpaque)[0];
    assert.equal(first?.object, screen, `cluster pixel (${u}, ${v}) is the first opaque surface`);
  });

  const centre = screen.getWorldPosition(new THREE.Vector3());
  const angularHeight = 2 * Math.atan((height / 2) / eye.distanceTo(centre)) * (180 / Math.PI);
  assert.ok(angularHeight > 15, `the cluster reads large enough from the eye (${angularHeight.toFixed(1)} deg)`);
  assert.ok(angularHeight < 30, `the cluster does not fill the windscreen (${angularHeight.toFixed(1)} deg)`);
  assert.ok(centre.y > config.camera.cockpit.eye.y, 'the display sits above the eye line, clear of the wheel rim');

  // The wheel still has to be reachable by the same arm IK: its rim centre is
  // below the display, not moved up into it.
  const wheel = sedan.userData.controls.steeringWheel;
  const wheelWorld = wheel.getWorldPosition(new THREE.Vector3());
  assert.ok(wheelWorld.y < centre.y - 0.1, 'the wheel stays below the cluster pod');
});
