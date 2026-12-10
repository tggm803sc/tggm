import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshStandardMaterial } from 'three';
import { applyRoadPbr, applyWeatherLighting, shadowRefreshInterval } from '../src/world/upgrade-2027/threejs-3d-adapter.mjs';

test('weather changes original road materials without recompiling their shaders', () => {
  const material = new MeshStandardMaterial();
  applyRoadPbr([material], 0);
  const dry = material.roughness;
  const version = material.version;
  applyRoadPbr([material], 1);
  assert.ok(material.roughness < dry);
  assert.equal(material.version, version);
  applyRoadPbr([material], 0);
  assert.equal(material.roughness, dry);
  material.dispose();
});

test('storm lighting softens the existing sun and restores the clear preset', () => {
  const sun = {};
  const hemisphere = {};
  const preset = { moonIntensity: 2, hemiIntensity: 1 };
  applyWeatherLighting({ sun, hemisphere, preset, weather: { rain: 1 }, mobile: true });
  assert.ok(sun.intensity < 2);
  assert.ok(hemisphere.intensity > 1.55);
  applyWeatherLighting({ sun, hemisphere, preset, weather: null, mobile: true });
  assert.equal(sun.intensity, 2);
  assert.equal(hemisphere.intensity, 1.55);
  assert.ok(shadowRefreshInterval({ moved: true, mobile: true }) > shadowRefreshInterval({ moved: true, mobile: false }));
});
