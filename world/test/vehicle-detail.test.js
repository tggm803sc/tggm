/**
 * Batch 3 cockpit detail: the parts a driver looks through rather than at.
 *
 * Wipers mark the glass line, the reversing display gives the driver a camera
 * feed with guide lines, and the grab handle is reachable from the passenger
 * seat. None of it may add a light to the cab budget or move a camera pose, so
 * this file also re-checks every authored camera mode.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { makeVan } from '../src/world/game/meshes.js';
import { updateVanInstruments } from '../src/world/game/van-cockpit.js';
import { updateSedanInstruments } from '../src/world/game/sedan-cockpit.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { VEHICLE_CAMERA_IDS, vehicleCameraPose } from '../src/world/game/vehicle-camera.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';

const dom = installDom();
after(() => dom.restore());

function countLights(root) {
  let lights = 0;
  root.traverse((node) => {
    if (node.isLight) lights += 1;
  });
  return lights;
}

function countMeshes(root) {
  let meshes = 0;
  root.traverse((node) => {
    if (node.isMesh) meshes += 1;
  });
  return meshes;
}

test('the van cab has wipers, a reachable grab handle and a reversing display', () => {
  const van = makeVan();
  const wipers = van.getObjectByName('van-wipers');
  assert.ok(wipers, 'the windscreen has wipers');
  assert.equal(wipers.children.length, 2, 'one arm per side');
  wipers.children.forEach((wiper) => {
    assert.ok(wiper.name.startsWith('van-wiper-'), 'each arm is named');
    assert.ok(countMeshes(wiper) >= 2, 'each arm carries a blade as well as a link');
  });
  assert.ok(van.getObjectByName('van-grab-handle'), 'the passenger grab handle is mounted');

  const screen = van.userData.instruments.reverseScreen;
  assert.ok(screen?.mesh, 'the reversing display exists');
  assert.equal(screen.mesh.name, 'van-reverse-screen');
  assert.ok(screen.mesh.material.map, 'the display is a painted canvas, not a blank panel');
  // The body owns headlights; the cab itself must stay at one cabin light.
  assert.equal(countLights(van.getObjectByName('van-cockpit')), 1, 'the cab still runs exactly one cabin light');
});

test('the van reversing display follows the drive state', () => {
  const van = makeVan();
  const instruments = van.userData.instruments;
  updateVanInstruments(van, { speed: 4, fuel: 60, brake: 0, direction: 'D', engine: 'running' });
  assert.equal(instruments.reversing, false, 'driving forward keeps the radio');
  assert.equal(instruments.backlightMaterial.color.getHexString(), 'ffb36b', 'running engine lights the gauge haloes');

  updateVanInstruments(van, { speed: -1.4, fuel: 60, brake: 0, direction: 'R', engine: 'running' });
  assert.equal(instruments.reversing, true, 'reversing switches the display to the camera');
  assert.equal(instruments.direction, 'R');

  updateVanInstruments(van, { speed: 0, fuel: 60, brake: 0, direction: 'N', engine: 'off' });
  assert.equal(instruments.reversing, false);
  assert.equal(instruments.backlightMaterial.color.getHexString(), '3a2a18', 'a stalled cab dims the haloes');
});

test('the sedan carries the same wipers, grab handle and reversing state', () => {
  const sedan = buildVehicle('performance-sedan');
  const wipers = sedan.getObjectByName('sedan-wipers');
  assert.ok(wipers, 'the sedan has wipers');
  assert.equal(wipers.children.length, 2);
  wipers.children.forEach((wiper) => assert.ok(countMeshes(wiper) >= 2, `${wiper.name} has a blade`));
  assert.ok(sedan.getObjectByName('sedan-grab-handle'), 'the sedan has a grab handle');
  assert.equal(countLights(sedan.getObjectByName('sedan-cockpit')), 1, 'no extra light was added to the sedan cab');

  const instruments = sedan.userData.instruments;
  updateSedanInstruments(sedan, { speed: 3, fuel: 50, brake: 0, direction: 'D', engine: 'running' });
  assert.equal(instruments.reversing, false);
  updateSedanInstruments(sedan, { speed: -2, fuel: 50, brake: 0, direction: 'R', engine: 'running' });
  assert.equal(instruments.reversing, true, 'the centre screen shows the camera when reversing');
  assert.equal(instruments.direction, 'R');
});

test('every authored camera mode still resolves after the cab changes', () => {
  const van = { x: 10, z: -5, heading: 0.4 };
  const seen = new Set();
  for (const mode of VEHICLE_CAMERA_IDS) {
    const pose = vehicleCameraPose({ mode, van, speed: 8 });
    assert.ok(Number.isFinite(pose.position.x) && Number.isFinite(pose.position.z), `${mode} resolves`);
    assert.ok(Number.isFinite(pose.fov) && pose.fov > 0, `${mode} keeps a lens`);
    assert.equal(pose.hideBody, mode === 'cockpit', `${mode} hides the body only from inside the cab`);
    seen.add(`${pose.position.x.toFixed(2)}|${pose.position.z.toFixed(2)}`);
  }
  assert.equal(seen.size, VEHICLE_CAMERA_IDS.length, 'no two modes collapse onto one pose');
});

test('the motorcycle is a distinct two-wheel body with a rider contract', () => {
  const bike = buildVehicle('motorcycle');
  assert.equal(bike.name, 'motorcycle');
  assert.ok(bike.getObjectByName('motorcycle-wheel-front'), 'front wheel exists');
  assert.ok(bike.getObjectByName('motorcycle-wheel-rear-spin'), 'rear wheel exists');
  assert.equal(bike.userData.motionRig.wheels.length, 2, 'the motion rig has exactly two wheels');
  assert.ok(bike.getObjectByName('motorcycle-grip-left'), 'the left hand grip is a real target');
  assert.ok(bike.getObjectByName('motorcycle-grip-right'), 'the right hand grip is a real target');
  assert.equal(bike.userData.seatCount, 2, 'rider and pillion');
  assert.equal(bike.userData.doorCount, 0, 'a motorcycle has no hinged doors');
  assert.ok(bike.userData.lights?.headlight, 'the single headlight is wired to the lighting contract');
  assert.equal(bike.userData.lights.headlightLamps.length, 1, 'one lamp, not a car pair');
  assert.ok(bike.userData.updateInstruments, 'the shared session can update the bike cluster');

  const config = bike.userData.vehicleConfig;
  assert.equal(config.id, 'motorcycle');
  assert.ok(config.collision.halfWidth < 0.6, 'the collision box is narrow');
  assert.ok(config.dimensions.length < 2.5, 'the body is shorter than a sedan');
  assert.ok(config.tuning.maxSpeed < vehicleConfig('sports-coupe').tuning.maxSpeed, 'it is not the fastest class');
  assert.ok(config.tuning.steerSpeed > vehicleConfig('family-sedan').tuning.steerSpeed, 'it turns in faster');

  bike.userData.updateInstruments(bike, { speed: 10, fuel: 50, brake: 0, dt: 0, direction: 'D', engine: 'running' });
  assert.equal(bike.userData.instruments.speedKmh, 36);
  assert.equal(bike.userData.instruments.fuel, 50);
});


test('both motorcycle wheel centres remain on their authored axles while spinning', () => {
  const bike = buildVehicle('motorcycle');
  const [front, rear] = bike.userData.motionRig.wheels;
  const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-6,
    `${label}: expected ${expected}, got ${actual}`);
  const assertAxles = () => {
    bike.updateMatrixWorld(true);
    for (const [wheel, z, label] of [[front, 0.88, 'front'], [rear, -0.72, 'rear']]) {
      const centre = wheel.spin.getWorldPosition(new THREE.Vector3());
      near(centre.x, 0, `${label} wheel centreline`);
      near(centre.y, 0.31, `${label} axle height`);
      near(centre.z, z, `${label} axle position`);
      assert.equal(wheel.spin.parent, wheel.group, `${label} spin retains its axle mount`);
    }
  };
  assertAxles();
  assert.equal(bike.getObjectByName('motorcycle-wheel-rear'), rear.group);
  assert.equal(rear.steer, null, 'the rear axle does not steer');
  bike.userData.updateInstruments(bike, { speed: 8, fuel: 50, steer: 0, dt: 0.05, direction: 'D', engine: 'running' });
  assert.notEqual(rear.spin.rotation.x, 0, 'the rear wheel rolls');
  assertAxles();
});
