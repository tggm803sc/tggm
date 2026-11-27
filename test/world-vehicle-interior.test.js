import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { animateVanControls, makeVan } from '../src/world/game/meshes.js';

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
});
