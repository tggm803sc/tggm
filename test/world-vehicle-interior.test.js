import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { animateVanControls, makeVan, updateVanInstruments } from '../src/world/game/meshes.js';

const dom = installDom();
after(() => dom.restore());

test('the cargo van has a usable cab, controls, mirrors and lights', () => {
  const van = makeVan();
  const controls = van.userData.controls;
  const lights = van.userData.lights;
  assert.ok(van.userData.dashboard, 'dashboard group is present');
  assert.ok(controls.steeringWheel, 'steering wheel is present');
  assert.ok(controls.accelerator && controls.brakePedal, 'both pedals are present');
  assert.ok(controls.gearLever, 'gear lever is present');
  assert.ok(van.userData.cockpitHands && van.userData.cockpitHands.visible === false, 'cockpit hands are hidden until the eye camera is active');
  assert.ok(lights.headlight && lights.headlightLamps.length === 2, 'headlights are present');
  assert.ok(lights.brakeLights.length === 2, 'two brake lights are present');
  assert.equal(lights.brakeLights[0].material, lights.brakeLights[1].material, 'brake lamps share one material');

  const interiorMeshes = [];
  van.traverse((node) => {
    if (node.isMesh) interiorMeshes.push(node);
  });
  assert.ok(interiorMeshes.length > 20, 'the cab is built from real interior geometry');

  animateVanControls(van, { steer: 0.5, throttle: 1, brake: 1, speed: 5 });
  assert.ok(controls.steeringWheel.rotation.z > 0, 'steering input turns the wheel');
  assert.ok(controls.accelerator.rotation.x < -0.18, 'accelerator pedal moves');
  assert.ok(controls.brakePedal.rotation.x < -0.18, 'brake pedal moves');
  assert.equal(lights.brakeMaterial.color.getHexString(), 'ff7b6d', 'brake lamps light up');
  animateVanControls(van, { steer: 0, throttle: 0, brake: 0, speed: 0 });
  assert.equal(lights.brakeMaterial.color.getHexString(), 'd8453a', 'brake lamps return to tail red');
  assert.equal(controls.gearLever.rotation.z, 0.14, 'the lever sits forward in drive');
  animateVanControls(van, { steer: 0, throttle: 0, brake: 0, speed: -1 });
  assert.equal(controls.gearLever.rotation.z, -0.28, 'the lever sits back while reversing');
});

test('the cockpit cluster reads real speed, fuel, drive direction, engine and brake state', () => {
  const van = makeVan();
  const instruments = van.userData.instruments;
  assert.ok(instruments, 'the instrument group is exposed');
  assert.ok(instruments.speedNeedle && instruments.fuelNeedle, 'both gauge needles exist');
  assert.ok(instruments.screen?.mesh, 'the digital cluster screen exists');
  assert.ok(instruments.brakeLamp && instruments.engineLamp, 'brake and engine warning lamps exist');
  const restSpeed = instruments.speedNeedle.rotation.z;
  const restFuel = instruments.fuelNeedle.rotation.z;

  updateVanInstruments(van, { speed: 16.67, fuel: 25, brake: 1, direction: 'D', engine: 'running' });
  assert.equal(instruments.speedKmh, 60, '60 km/h is derived from the simulation speed');
  assert.equal(instruments.fuel, 25, 'fuel is the garage value, not an invented tank');
  assert.equal(instruments.direction, 'D');
  assert.equal(instruments.engine, 'running');
  assert.equal(instruments.brake, true);
  assert.notEqual(instruments.speedNeedle.rotation.z, restSpeed, 'the speed needle moves');
  assert.notEqual(instruments.fuelNeedle.rotation.z, restFuel, 'the fuel needle moves');
  assert.equal(instruments.brakeLampMaterial.color.getHexString(), 'ff5a4f', 'the brake lamp lights');
  assert.equal(instruments.engineLampMaterial.color.getHexString(), '5fe0a0', 'the engine lamp shows running');

  updateVanInstruments(van, { speed: 0, fuel: 0, brake: 0, direction: 'R', engine: 'stalled' });
  assert.equal(instruments.direction, 'R');
  assert.equal(instruments.engine, 'stalled');
  assert.equal(instruments.brakeLampMaterial.color.getHexString(), '3a1312', 'the brake lamp clears');
  assert.equal(instruments.engineLampMaterial.color.getHexString(), 'ffb36b', 'the engine lamp shows a stall');
});
