import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, HOME_GARAGE_BAY } from '../src/world/game/family-home.js';

import { blockedByCapsule } from '../src/world/game/foot-physics.js';
test('garage material details are light-budgeted and leave the parking envelope open', () => {
  const h = buildFamilyHome({settings:{dynamicLights:0}});
  const board = h.root.getObjectByName('garage-perforated-pegboard');
  assert.ok(board?.isMesh && board.material.map?.isDataTexture);
  const { width, height, data } = board.material.map.image;
  assert.deepEqual([width,height,data.length],[128,64,32768]);
  assert.ok(data[0] > data[(4 * width + 4) * 4] + 100, 'visible repeated perforations');
  let lights = 0;
  h.root.traverse(n => { if(n.isLight) lights += 1; });
  assert.equal(lights,0,'no new Mobile Low light/shadow pass');
  const high = buildFamilyHome({settings:{dynamicLights:4}});
  const task = high.root.getObjectByName('garage-bench-task-light');
  assert.ok(task?.isPointLight && !task.castShadow,'higher tiers get a local task light without another shadow map');
  assert.ok(h.batching.after <= 185, 'garage detail stays within the existing mobile scene mesh budget');
  const b = HOME_GARAGE_BAY;
  assert.ok(h.colliders.every(c => c.maxX <= b.minX || c.minX >= b.maxX || c.maxZ <= b.minZ || c.minZ >= b.maxZ));
});

test('the workbench switch changes only its existing diffuser and allowed task light', () => {
  for (const dynamicLights of [0, 4]) {
    const home = buildFamilyHome({ settings: { dynamicLights } });
    const fixture = home.root.getObjectByName('garage-bench-diffuser');
    const light = home.root.getObjectByName('garage-bench-task-light');
    const control = home.garageTaskLight;
    assert.ok(fixture?.isMesh && control.on);
    assert.ok(blockedByCapsule(home.colliders, control.x, control.z, 0) == null,
      'the switch is reachable with the full walking capsule');
    assert.ok(Math.hypot(control.x - 12.2, control.z - 2.2) > 3, 'away from the starter-car prompt');
    assert.equal(Boolean(light), dynamicLights > 0);
    assert.equal(fixture.material.color.getHexString(), 'ffdbac');
    assert.equal(control.toggle(), false);
    assert.equal(fixture.material.color.getHexString(), '454139');
    if (light) assert.equal(light.intensity, 0);
    assert.equal(control.toggle(), true);
    if (light) assert.equal(light.intensity, 1.8);
    assert.equal(fixture.material.color.getHexString(), 'ffdbac');
    assert.equal(buildFamilyHome({ settings: { dynamicLights } }).garageTaskLight.on, true,
      'another scene instance does not inherit the temporary switch');
  }
});
