/**
 * Vehicle architecture 2.5 regression.
 *
 * Proves that the cargo van and the performance sedan are two real vehicles on
 * one shared contract: configuration, factory, cockpit, cameras, instruments,
 * seating, driving, exit, switching and cleanup. The van values are asserted
 * against the 2.4 numbers so the migration cannot silently retune it.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { VAN_SPEC } from '../src/world/driving.js';
import {
  VEHICLE_IDS,
  VEHICLE_TYPES,
  vehicleConfig,
} from '../src/world/game/vehicle-config.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { vehicleCameraPose } from '../src/world/game/vehicle-camera.js';


const dom = installDom();
after(() => dom.restore());

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Architecture Runner' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  // The van's seating and camera numbers are the subject here; the van is
  // selected explicitly because a new life now starts in a family sedan.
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

function namedCount(engine, name) {
  let count = 0;
  engine.scene.traverse((node) => {
    if (node.name === name) count += 1;
  });
  return count;
}

test('the shared config keeps every 2.4 van value and gives the sedan its own', () => {
  assert.deepEqual(VEHICLE_IDS.slice(0, 2), [VEHICLE_TYPES.CARGO_VAN, VEHICLE_TYPES.PERFORMANCE_SEDAN]);
  assert.equal(VEHICLE_IDS.length, 11, 'three procedural bodies carry ten drivable classes');
  const van = vehicleConfig('cargo-van');
  const sedan = vehicleConfig('performance-sedan');

  assert.deepEqual(van.tuning, VAN_SPEC, 'van tuning is the verified 2.4 spec');
  assert.deepEqual(van.driverSeat, { x: -0.55, y: 0.14, z: 1.18 });
  assert.equal(van.collision.radius, 1.45);
  assert.equal(van.entry.fromX, -2.15);
  assert.equal(van.exit.x, -2.6);
  assert.deepEqual(van.camera.cockpit.eye, { x: -0.55, y: 1.64, z: 1.22 });
  assert.equal(van.camera.cockpit.fov, 72);
  // PR #105 replaced the driver-side boom with a centred rear-follow camera;
  // the authored 2.4 numbers live here so they cannot drift silently.
  assert.equal(van.camera.chase.fov, 72);
  assert.equal(van.camera.chase.position.x, 0, 'the default chase is centred behind the van');

  assert.equal(sedan.seats.length, 4, 'the sedan has four usable seats');
  assert.equal(sedan.driverSeat.z, 0.26);
  assert.ok(sedan.dimensions.height < van.dimensions.height, 'the sedan is lower than the van');
  assert.notEqual(sedan.paint, van.paint);
  assert.notEqual(sedan.camera.cockpit.fov, van.camera.cockpit.fov);
  assert.notEqual(
    sedan.camera.chase.position.y,
    van.camera.chase.position.y,
    'the lower GT gets its own chase height even though both sit the same distance back',
  );
  assert.ok(sedan.tuning.maxSpeed > van.tuning.maxSpeed, 'the sedan is quicker');
  assert.ok(sedan.collision.radius < van.collision.radius, 'the sedan is a smaller collision body');
  assert.throws(() => buildVehicle('panel-van'), /Unknown vehicle type/);
});

test('the factory stamps the same contract on both vehicles', () => {
  const van = buildVehicle('cargo-van');
  const sedan = buildVehicle('performance-sedan');

  assert.equal(van.name, 'cargo-van');
  assert.equal(sedan.name, 'performance-sedan');
  assert.equal(van.userData.vehicleId, 'cargo-van');
  assert.equal(sedan.userData.vehicleId, 'performance-sedan');
  assert.equal(van.userData.seatCount, 2);
  assert.equal(sedan.userData.seatCount, 4);
  assert.equal(sedan.userData.doorCount, 4);
  assert.deepEqual(sedan.userData.driverSeat, vehicleConfig('performance-sedan').driverSeat);
  assert.equal(typeof sedan.userData.updateInstruments, 'function');

  for (const key of ['controls', 'instruments', 'cockpitHands', 'wheelGrips', 'pedalContacts', 'lights', 'paint']) {
    assert.ok(sedan.userData[key], `sedan exposes ${key}`);
  }
  assert.ok(sedan.userData.controls.steeringWheel, 'steering wheel');
  assert.ok(sedan.userData.controls.accelerator, 'accelerator pedal');
  assert.ok(sedan.userData.controls.brakePedal, 'brake pedal');
  assert.ok(sedan.userData.wheelGrips.left && sedan.userData.wheelGrips.right, 'two rim grips');
  assert.ok(sedan.userData.pedalContacts.brake && sedan.userData.pedalContacts.accelerator, 'two toe contacts');
  assert.ok(sedan.userData.lights.headlight, 'sedan headlight');
  assert.ok(sedan.userData.lights.brakeMaterial, 'sedan brake light material');

  // The contact anchors sit on the driver-facing side of each pad, not on its
  // hub, so the ankle cannot satisfy the contact by standing behind the pedal.
  assert.ok(sedan.userData.pedalContacts.brake.position.z < 0);
  assert.ok(sedan.userData.pedalContacts.accelerator.position.z < 0);
  assert.equal(sedan.userData.pedalContacts.brake.parent.name, 'sedan-brake-pedal');
  assert.equal(sedan.userData.pedalContacts.accelerator.parent.name, 'sedan-accelerator-pedal');

  for (const name of [
    'sedan-cockpit',
    'sedan-dashboard',
    'sedan-cluster-screen',
    'sedan-centre-screen',
    'sedan-steering-wheel',
    'sedan-wheel-grip-left',
    'sedan-wheel-grip-right',
    'sedan-seat-front-left',
    'sedan-seat-front-right',
    'sedan-seat-rear-left',
    'sedan-seat-rear-right',
    'sedan-seatbelt-driver',
    'sedan-seatbelt-rear-right',
    'sedan-door-card-left-front',
    'sedan-door-card-right-rear',
    'sedan-rearview-mirror',
  ]) {
    assert.ok(sedan.getObjectByName(name), `sedan contains ${name}`);
  }
  assert.equal(sedan.getObjectByName('van-cockpit'), undefined);
  assert.ok(sedan.getObjectByName('sedan-cockpit').children.length > 4);
});

test('the sedan interior instruments and brake light follow live state', () => {
  const sedan = buildVehicle('performance-sedan');
  const instruments = sedan.userData.instruments;

  const updated = sedan.userData.updateInstruments(sedan, {
    speed: 32,
    fuel: 61.6,
    direction: 'D',
    engine: 'running',
    brake: 1,
  });
  assert.equal(updated, true);
  assert.equal(instruments.speedKmh, 115);
  assert.equal(instruments.fuel, 62);
  assert.equal(instruments.direction, 'D');
  assert.equal(instruments.engine, 'running');
  assert.equal(instruments.brake, true);
  assert.equal(`#${sedan.userData.lights.brakeMaterial.color.getHexString()}`, '#ff5a4f');

  sedan.userData.updateInstruments(sedan, {
    speed: 0,
    fuel: 61.6,
    direction: 'N',
    engine: 'running',
    brake: 0,
  });
  assert.equal(instruments.brake, false);
  assert.equal(`#${sedan.userData.lights.brakeMaterial.color.getHexString()}`, '#c4242c');
});

test('the sedan has its own camera profile, not the van poses', () => {
  const sedan = vehicleConfig('performance-sedan');
  const van = vehicleConfig('cargo-van');
  const parked = { x: 10, z: -5, heading: 0 };

  const chase = vehicleCameraPose({ mode: 'chase', van: parked, profile: sedan.camera, distance: 7.2 });
  assert.equal(chase.fov, 72, 'the GT shares the wide road-reading chase lens');
  assert.ok(chase.position.z < parked.z - 6, 'the sedan chase sits directly behind the car');
  assert.ok(Math.abs(chase.position.x - parked.x) < 0.01, 'the sedan chase is centred');
  assert.ok(chase.target.z > parked.z + 4, 'it looks down the road past the car');
  assert.ok(
    chase.position.y < van.camera.chase.position.y,
    'the GT chase rides lower than the van chase because the car is lower',
  );

  const cockpit = vehicleCameraPose({ mode: 'cockpit', van: parked, profile: sedan.camera });
  assert.equal(cockpit.fov, 70);
  assert.ok(Math.abs(cockpit.position.x - (parked.x - 0.38)) < 1e-6);
  assert.ok(cockpit.position.y < van.camera.cockpit.eye.y, 'the sedan eye is lower than the van eye');
  assert.ok(cockpit.position.z > parked.z && cockpit.position.z < parked.z + 0.5);
  assert.equal(cockpit.hideBody, true);

  const vanChase = vehicleCameraPose({ mode: 'chase', van: parked });
  assert.equal(vanChase.fov, 72);
  assert.ok(Math.abs(vanChase.position.x - parked.x) < 0.01, 'the default camera is still the van profile');
  assert.ok(vanChase.position.y > chase.position.y, 'and it still sits higher than the GT');
});

test('the sedan drives, brakes, reverses and exits through the shared session', () => {
  const { session, hud, engine, live } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  session.debugSetVan(-38, -96.5, Math.PI / 2);
  assert.equal(session.debugVehicle().id, 'cargo-van');

  const switched = session.debugSetVehicleType('performance-sedan');
  assert.equal(switched.ok, true);
  assert.equal(switched.changed, true);
  assert.equal(switched.id, 'performance-sedan');
  assert.ok(switched.vehicle.meshCount > 60, `sedan has real geometry (${switched.vehicle.meshCount} meshes)`);
  assert.equal(namedCount(engine, 'performance-sedan'), 1);
  assert.equal(namedCount(engine, 'cargo-van'), 0);
  assert.equal(live().world.garage.activeVehicleId, 'performance-sedan');
  assert.equal(live().world.garage.vehicles.filter((entry) => entry.id === 'performance-sedan').length, 1);
  assert.equal(session.debugState.vehicleSeats, 4);
  assert.equal(session.debugState.vehicleName, 'Meridian GT');

  const entered = session.debugEnterVehicle();
  assert.equal(entered.mode, 'vehicle');
  assert.equal(entered.seated, true);
  for (let frame = 0; frame < 32; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.driver.state, 'seated-idle');
  assert.equal(session.debugState.bodyParent, 'performance-sedan');
  assert.equal(session.debugState.instruments.fuel, 82);
  assert.equal(session.debugState.instruments.speedKmh, 0);

  // Touch stick up is negative in the HUD contract.
  hud.touchState.y = -1;
  for (let frame = 0; frame < 45; frame += 1) session.debugTick(1 / 60);
  assert.ok(session.debugState.van.speed > 0.5, 'the shared driving system moves the sedan');
  assert.ok(session.debugState.instruments.speedKmh > 0);
  assert.equal(session.debugState.instruments.direction, 'D');
  assert.ok(session.debugState.van.steering <= 0);
  const fit = session.debugDriverFit();
  assert.equal(fit.kind, 'procedural');
  assert.ok(fit.left.gap < 0.02, `left hand on the sedan rim (${fit.left.gap} m)`);
  assert.ok(fit.right.gap < 0.02, `right hand on the sedan rim (${fit.right.gap} m)`);
  for (const foot of fit.feet) {
    assert.ok(foot.toeGap === null || foot.toeGap < 0.01, `${foot.side} toe on the sedan pedal (${foot.toeGap})`);
  }

  hud.touchState.y = 0;
  hud.touchState.brake = true;
  for (let frame = 0; frame < 20; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.instruments.brake, true);
  assert.equal(session.debugState.van.brakeLight, '#ff5a4f');
  assert.ok(['braking', 'stopping'].includes(session.debugState.driver.state));
  assert.ok(Math.abs(session.debugState.van.speed) < 5);

  hud.touchState.brake = false;
  hud.touchState.y = 0;
  for (let frame = 0; frame < 50; frame += 1) session.debugTick(1 / 60);
  hud.touchState.y = 1;
  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.instruments.direction, 'R');
  assert.ok(session.debugState.van.speed < 0, 'reverse is supported');
  hud.touchState.y = 0;
  hud.touchState.brake = true;
  for (let frame = 0; frame < 55; frame += 1) session.debugTick(1 / 60);
  hud.touchState.brake = false;

  session.debugSetVehicleCamera('cockpit');
  assert.equal(session.debugState.camera.fov, 70, 'cockpit uses the sedan eye');
  assert.equal(session.debugState.van.cockpitHands, true, 'the sedan cockpit hands appear');
  session.debugSetVehicleCamera('chase');

  hud.touchState.interact = true;
  session.debugTick(1 / 60);
  hud.touchState.interact = false;
  session.debugTick(1 / 60);
  assert.equal(session.debugState.exiting, true);
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'foot');
  assert.notEqual(session.debugState.bodyParent, 'performance-sedan');
  assert.equal(namedCount(engine, 'performance-sedan'), 1);
  session.destroy();
  assert.equal(namedCount(engine, 'performance-sedan'), 0);
});

test('switching while seated stands the body on the kerb and leaves one vehicle', () => {
  const { session, engine, live } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  session.debugSetVan(-12, -96, 0.4);
  session.debugEnterVehicle();
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'vehicle');

  const switched = session.debugSetVehicleType('performance-sedan');
  assert.equal(switched.changed, true);
  assert.equal(session.debugState.mode, 'foot', 'a seated switch exits first');
  assert.equal(session.debugState.seated, false);
  assert.notEqual(session.debugState.bodyParent, 'cargo-van');
  assert.equal(namedCount(engine, 'cargo-van'), 0);
  assert.equal(namedCount(engine, 'performance-sedan'), 1);

  for (const id of ['cargo-van', 'performance-sedan', 'cargo-van']) {
    const result = session.debugSetVehicleType(id);
    assert.equal(result.ok, true);
    assert.equal(result.vehicle.id, id);
    assert.equal(namedCount(engine, 'cargo-van'), id === 'cargo-van' ? 1 : 0);
    assert.equal(namedCount(engine, 'performance-sedan'), id === 'performance-sedan' ? 1 : 0);
  }
  assert.equal(live().world.garage.activeVehicleId, 'cargo-van');
  assert.equal(live().world.garage.vehicles.length, 2, 'both vehicles persist in one garage');
  assert.ok(session.debugVehicle().meshCount > 60);
  session.destroy();
});

// Every class the collection offers, so the verified drive contract is the one
// the player's own car runs. The motorcycle is not in this list: it has no
// cockpit, no pedals and no reverse, and its own acceptance path covers it.
const DRIVE_CONTRACT_CLASSES = [
  VEHICLE_TYPES.COMPACT_SEDAN,
  VEHICLE_TYPES.FAMILY_SEDAN,
  VEHICLE_TYPES.SPORTS_COUPE,
  VEHICLE_TYPES.MUSCLE_CAR,
  VEHICLE_TYPES.LUXURY_SEDAN,
  VEHICLE_TYPES.ELECTRIC_SEDAN,
  VEHICLE_TYPES.SUV,
  VEHICLE_TYPES.PICKUP,
];

for (const id of DRIVE_CONTRACT_CLASSES) {
  test(`${id}: independently selected vehicle drives, brakes and reverses`, () => {
    const { session, hud, live } = createHeadlessSession({ dom, save: careerSave() });
    try {
      session.start('free-roam');
      session.debugSetVan(-38, -96.5, Math.PI / 2);
      const switched = session.debugSetVehicleType(id);
      assert.equal(switched.ok, true);
      assert.equal(session.debugVehicle().id, id);
      assert.equal(live().world.garage.activeVehicleId, id);
      assert.equal(session.debugEnterVehicle().mode, 'vehicle');
      for (let frame = 0; frame < 40; frame++) session.debugTick(1 / 60);
      hud.touchState.y = -1;
      for (let frame = 0; frame < 45; frame++) session.debugTick(1 / 60);
      assert.ok(session.debugState.van.speed > 0.5, 'forward movement');
      const fit = session.debugDriverFit();
      assert.ok(fit, 'driver fit telemetry');
      assert.equal(fit.feet.length, 2);
      hud.touchState.y = 0;
      hud.touchState.brake = true;
      for (let frame = 0; frame < 60; frame++) session.debugTick(1 / 60);
      hud.touchState.brake = false;
      for (let frame = 0; frame < 50; frame++) session.debugTick(1 / 60);
      hud.touchState.y = 1;
      for (let frame = 0; frame < 45; frame++) session.debugTick(1 / 60);
      assert.ok(session.debugState.van.speed < 0, 'reverse after brake release');
      assert.equal(session.debugState.instruments.direction, 'R');
      assert.equal(session.debugVehicle().id, id, 'selected class remains unchanged');
    } finally {
      hud.touchState.y = 0;
      hud.touchState.brake = false;
      session.destroy();
    }
  });
}
