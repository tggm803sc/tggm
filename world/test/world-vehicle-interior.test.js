import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { animateVanControls, makeVan, updateVanInstruments } from '../src/world/game/meshes.js';
import { updateVehicleLighting } from '../src/world/game/vehicle-lighting.js';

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

test('the session frame owns the brake ramp, so the lamps run outside the driver seat', () => {
  const van = makeVan();
  const lamp = van.userData.lights.brakeMaterial;

  // A frame delta makes the controls presentation skip the lamp: the session's
  // one per-frame update owns it, seated or not.
  animateVanControls(van, { brake: 1, dt: 0.016, speed: 4 });
  assert.equal(lamp.color.getHexString(), 'd8453a', 'the controls call leaves the lamp to the frame');

  updateVehicleLighting(van, { dt: 0.02, brake: 1, speed: 4, engineOn: true, shadows: true, dynamicLights: 5, detail: 'high' });
  const ramping = lamp.color.getHexString();
  assert.notEqual(ramping, 'd8453a', 'the lamp starts to light');
  assert.notEqual(ramping, 'ff7b6d', 'and does not jump straight to full');

  updateVehicleLighting(van, { dt: 1, brake: 1, speed: 4, engineOn: true, shadows: true, dynamicLights: 5, detail: 'high' });
  assert.equal(lamp.color.getHexString(), 'ff7b6d', 'a held pedal reaches full brightness');

  const lighting = van.userData.lighting;
  assert.ok(lighting.decal, 'the contact shadow decal is attached');
  assert.ok(lighting.decal.material.opacity > 0, 'and is drawn');
  updateVehicleLighting(van, { dt: 0.02, brake: 0, engineOn: false, shadows: true, dynamicLights: 5 });
  assert.equal(van.userData.headlight.intensity, 0, 'a stalled engine drops the headlight');
  assert.equal(lighting.decal.material.opacity > 0, true, 'the contact shadow stays: it is not a lamp');

  // Reverse and brake are visibly different states.
  const lights = van.userData.lights;
  assert.equal(lights.reverseLamps.length, 2, 'two reverse lamps are part of the body');
  updateVehicleLighting(van, { dt: 0.2, brake: 0, speed: -2, engineOn: true, shadows: true, dynamicLights: 5 });
  assert.ok(
    lights.reverseMaterial.color.r > 1 && lights.reverseMaterial.color.b > 1,
    'backing up drives the lamp past white, so it still reads as lit in daylight',
  );
  assert.equal(lighting.spill.material.opacity, 0, 'and leaves the road unlit red');
  updateVehicleLighting(van, { dt: 0.2, brake: 1, speed: 0, engineOn: true, shadows: true, dynamicLights: 5 });
  assert.equal(lights.reverseMaterial.color.getHexString(), '2b3038', 'stopping clears them');
  assert.ok(lighting.spill.material.opacity > 0, 'braking throws a red pool on the road');
  assert.ok(lighting.spill.material.opacity <= 0.14, 'and it stays under the bloom threshold');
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
