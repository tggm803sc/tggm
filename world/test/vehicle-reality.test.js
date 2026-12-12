import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildDashboard, defaultInstrumentState } from '../src/world/game/vehicle-dashboard.js';
import { buildVehicleInterior } from '../src/world/game/vehicle-interior.js';
import { createDoorController } from '../src/world/game/vehicle-door-animation.js';
import { createVehicleLights, headlightIntensity, brakeGlowStep, indicatorChannel } from '../src/world/game/vehicle-headlights.js';
import { applySuspension, createSuspensionRig, SUSPENSION_DEFAULTS } from '../src/world/game/vehicle-suspension.js';

test('vehicle dashboard: buildDashboard creates group with updateInstruments', () => {
  const dash = buildDashboard({ classId: 'cargo-van' });
  assert.ok(dash, 'dashboard group created');
  assert.equal(dash.name, 'dashboard-cargo-van');
  assert.equal(typeof dash.updateInstruments, 'function', 'updateInstruments is a function');
});

test('vehicle dashboard: updateInstruments does not throw', () => {
  const dash = buildDashboard({ classId: 'motorcycle' });
  dash.updateInstruments({ speed: 45, rpm: 3000, fuel: 70, temp: 90 });
  assert.ok(true, 'update does not throw');
});

test('vehicle dashboard: defaultInstrumentState', () => {
  const state = defaultInstrumentState();
  assert.equal(state.speed, 0);
  assert.equal(state.engine, 'off');
  assert.equal(state.fuel, 100);
});

test('vehicle interior: buildVehicleInterior creates cabin', () => {
  const cabin = buildVehicleInterior({ classId: 'cargo-van' });
  assert.ok(cabin.group, 'cabin group created');
  assert.ok(cabin.dashboard, 'dashboard present');
  assert.ok(cabin.controls, 'controls present');
  assert.ok(cabin.instruments, 'instruments present');
  assert.equal(cabin.group.name, 'interior-cargo-van');
});

test('vehicle interior: update sets instrument state', () => {
  const cabin = buildVehicleInterior({ classId: 'cargo-van' });
  cabin.update({ speed: 50, rpm: 2500, fuel: 80 });
  assert.equal(cabin.instrumentState.speed, 50);
  assert.equal(cabin.instrumentState.rpm, 2500);
  assert.equal(cabin.instrumentState.fuel, 80);
});

test('vehicle door controller: open and close', () => {
  const group = new THREE.Group();
  const ctrl = createDoorController({ driver: { group, sign: 1, openAngle: 1.5 } });
  assert.equal(ctrl.amount('driver'), 0, 'door starts closed');
  ctrl.open('driver');
  // dt is clamped to 0.1s max, so several frames needed to reach open
  for (let i = 0; i < 10; i += 1) ctrl.update(0.1);
  assert.ok(ctrl.amount('driver') > 0, 'door opens over time');
  assert.ok(ctrl.isOpen('driver'), 'door reaches open');
  ctrl.close('driver');
  for (let i = 0; i < 10; i += 1) ctrl.update(0.1);
  assert.ok(ctrl.isClosed('driver'), 'door closes');
  assert.equal(ctrl.isOpen('nonexistent'), false, 'unknown door is not open');
});

test('vehicle door controller: snapshot and restore', () => {
  const group = new THREE.Group();
  const ctrl = createDoorController({ driver: { group, sign: 1, openAngle: 1.5 }, passenger: { group, sign: -1, openAngle: 1.2 } });
  ctrl.open('driver');
  ctrl.open('passenger');
  const snap = ctrl.snapshot();
  assert.ok(snap.driver > 0 || snap.driver === 0, 'snapshot has driver');
  const ctrl2 = createDoorController({ driver: { group, sign: 1, openAngle: 1.5 } });
  ctrl2.restore(snap);
});

test('vehicle headlights: headlightIntensity returns 0 when engine off', () => {
  assert.equal(headlightIntensity({ shadows: true, dynamicLights: 5 }, { engineOn: false }), 0);
});

test('vehicle headlights: headlightIntensity returns 0 when no dynamic lights', () => {
  assert.equal(headlightIntensity({ shadows: true, dynamicLights: 0 }), 0);
});

test('vehicle headlights: createVehicleLights creates light group', () => {
  const config = { dimensions: { width: 2.0, height: 1.5, length: 4.5 } };
  const lights = createVehicleLights({ config, dynamicLights: 5 });
  assert.ok(lights.group, 'light group created');
  assert.equal(lights.group.name, 'vehicle-lights');
  assert.ok(Array.isArray(lights.headlights), 'headlights array');
  assert.ok(Array.isArray(lights.taillights), 'taillights array');
  assert.equal(lights.headlights.length, 2, 'two headlights');
  assert.equal(lights.taillights.length, 2, 'two taillights');
});

test('vehicle headlights: update sets engine state', () => {
  const config = { dimensions: { width: 2.0, height: 1.5, length: 4.5 } };
  const lights = createVehicleLights({ config, dynamicLights: 5 });
  lights.update({ engineOn: false });
  for (const hl of lights.headlights) {
    assert.equal(hl.intensity, 0, 'headlight off when engine off');
  }
  lights.update({ engineOn: true, braking: false });
  for (const hl of lights.headlights) {
    assert.ok(hl.intensity > 0, 'headlight on when engine on');
  }
});

test('vehicle brake glow: brakeGlowStep ramps up and down', () => {
  let g = 0;
  g = brakeGlowStep(g, 1, 0.1);
  assert.ok(g > 0, 'brake glow rises');
  g = brakeGlowStep(g, 0, 1.0);
  assert.ok(g < 1, 'brake glow falls');
});

test('vehicle indicator: indicatorChannel flashes', () => {
  const state = { elapsed: 0, side: 0, straightFor: 0 };
  const ch = indicatorChannel(state, { dt: 0.4, signal: 1, hazard: false, steer: 0, speed: 0 });
  assert.ok(typeof ch.on === 'boolean', 'indicator returns on flag');
  assert.ok(ch.side === 1, 'indicator side set to signal');
});

test('vehicle suspension: applySuspension returns body pose', () => {
  const hits = [
    { x: -1, z: 1.5, groundY: 0, contact: true },
    { x: 1, z: 1.5, groundY: 0, contact: true },
    { x: -1, z: -1.5, groundY: 0, contact: true },
    { x: 1, z: -1.5, groundY: 0, contact: true },
  ];
  const result = applySuspension(hits, { dt: 0.016 });
  assert.ok(result.wheels, 'wheels in result');
  assert.ok(result.body, 'body pose in result');
  assert.equal(result.wheels.length, 4, 'four wheels');
  assert.ok(typeof result.body.pitch === 'number', 'pitch is a number');
  assert.ok(typeof result.body.roll === 'number', 'roll is a number');
  assert.ok(typeof result.body.heave === 'number', 'heave is a number');
});

test('vehicle suspension: compression on uneven ground', () => {
  const hits = [
    { x: -1, z: 1.5, groundY: 0.1, contact: true },  // front-left on kerb
    { x: 1, z: 1.5, groundY: 0, contact: true },
    { x: -1, z: -1.5, groundY: 0, contact: true },
    { x: 1, z: -1.5, groundY: 0, contact: true },
  ];
  const result = applySuspension(hits, { dt: 0.1 });
  const fl = result.wheels[0];
  assert.ok(fl.compression > 0, 'front-left compressed on kerb');
});

test('vehicle suspension: createSuspensionRig', () => {
  const rig = createSuspensionRig(4);
  assert.equal(rig.wheels.length, 4, 'four wheels in rig');
  assert.equal(typeof rig.apply, 'function', 'apply is a function');
});

test('vehicle suspension: SUSPENSION_DEFAULTS has expected fields', () => {
  assert.ok(SUSPENSION_DEFAULTS.stiffness > 0);
  assert.ok(SUSPENSION_DEFAULTS.damping > 0);
  assert.ok(SUSPENSION_DEFAULTS.maxCompression > 0);
});
