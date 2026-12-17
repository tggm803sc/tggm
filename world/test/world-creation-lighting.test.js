import assert from 'node:assert/strict';
import test from 'node:test';
import { DirectionalLight, HemisphereLight, ShadowMaterial } from 'three';
import {
  applyCreationLighting, CREATION_LIGHTING_OPTIONS, paintCreationLightingBackdrop,
} from '../src/world/ui/creation-lighting.js';

function rig() {
  return {
    renderer: { toneMappingExposure: 1 },
    fill: new HemisphereLight(),
    key: new DirectionalLight(),
    rim: new DirectionalLight(),
    floor: new ShadowMaterial(),
  };
}

function snapshot({ renderer, fill, key, rim, floor }) {
  return {
    exposure: renderer.toneMappingExposure,
    fill: [fill.color.getHexString(), fill.groundColor.getHexString(), fill.intensity],
    key: [key.color.getHexString(), key.intensity, key.position.toArray()],
    rim: [rim.color.getHexString(), rim.intensity, rim.position.toArray()],
    shadow: floor.opacity,
  };
}

test('creator lighting exposes exactly the three preview choices in order', () => {
  assert.deepEqual(CREATION_LIGHTING_OPTIONS, [
    { id: 'sunlight', label: 'Sunlight' },
    { id: 'neon-city', label: 'Neon City' },
    { id: 'studio-dark-alley', label: 'Studio / Dark Alley' },
  ]);
});

test('switching updates the same preview lamps and restores the original Sunlight rig', () => {
  const lightRig = rig();
  assert.equal(applyCreationLighting(lightRig, 'sunlight'), true);
  const sunlight = snapshot(lightRig);
  assert.deepEqual(sunlight, {
    exposure: 1.15,
    fill: ['e7f0df', '88908b', 1.5],
    key: ['fff1de', 2.1, [2, 4, 3]],
    rim: ['b6d9fc', 1.65, [-2, 3, -2]],
    shadow: 0.43,
  });
  const originalLamps = [lightRig.fill, lightRig.key, lightRig.rim, lightRig.floor];
  assert.equal(applyCreationLighting(lightRig, 'neon-city'), true);
  const neon = snapshot(lightRig);
  assert.deepEqual([neon.key[0], neon.rim[0]], ['ff6dcf', '46d8ff']);
  assert.equal(applyCreationLighting(lightRig, 'studio-dark-alley'), true);
  const studio = snapshot(lightRig);
  assert.ok(studio.fill[2] > 0 && studio.fill[2] < neon.fill[2]);
  assert.ok(studio.key[1] > neon.key[1], 'the studio key keeps the face visible with less fill');
  [lightRig.fill, lightRig.key, lightRig.rim, lightRig.floor].forEach((resource, index) => {
    assert.equal(resource, originalLamps[index]);
  });
  assert.equal(applyCreationLighting(lightRig, 'sunlight'), true);
  assert.deepEqual(snapshot(lightRig), sunlight);
});

test('invalid modes cannot touch the rig and CSS changes stay inside the supplied stage', () => {
  const lightRig = rig();
  const before = snapshot(lightRig);
  assert.equal(applyCreationLighting(lightRig, '__proto__'), false);
  assert.equal(applyCreationLighting(lightRig, 'elsewhere'), false);
  assert.deepEqual(snapshot(lightRig), before);
  const values = new Map();
  const stage = { dataset: {}, style: { setProperty: (key, value) => values.set(key, value) } };
  assert.equal(paintCreationLightingBackdrop(stage, 'neon-city'), true);
  assert.equal(stage.dataset.lighting, 'neon-city');
  const neon = values.get('--creation-light-halo');
  assert.equal(paintCreationLightingBackdrop(stage, 'studio-dark-alley'), true);
  assert.equal(stage.dataset.lighting, 'studio-dark-alley');
  assert.notEqual(values.get('--creation-light-halo'), neon);
  assert.equal(paintCreationLightingBackdrop(stage, 'outside'), false);
  assert.equal(stage.dataset.lighting, 'studio-dark-alley');
  assert.deepEqual([...values.keys()], ['--creation-light-halo', '--creation-light-spill']);
});
