import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleAtmosphereState } from '../src/world-atmosphere.js';

test('atmosphere adapts cloud cover and horizon color to weather and daylight', () => {
  const clearDay = sampleAtmosphereState({ weather: 0, daylight: 1, quality: 'high' });
  const stormNight = sampleAtmosphereState({ weather: 0.95, daylight: 0.05, quality: 'high' });
  assert.equal(clearDay.cloudVisible, true);
  assert.equal(clearDay.cloudOpacity, 0.055);
  assert.equal(clearDay.cloudColor, 0xdbe7f0);
  assert.equal(clearDay.terrainColor, 0x485348);
  assert.equal(stormNight.cloudColor, 0x87919b);
  assert.equal(stormNight.terrainColor, 0x26312a);
  assert.ok(stormNight.cloudOpacity > clearDay.cloudOpacity);
});

test('low and balanced profiles reduce cloud rendering while retaining horizon depth', () => {
  for (const quality of ['low', 'balanced', 'very-low']) {
    const state = sampleAtmosphereState({ weather: 0.5, daylight: 0.5, quality });
    assert.equal(state.cloudVisible, false);
    assert.equal(state.terrainVisible, true);
  }
  assert.equal(sampleAtmosphereState({ quality: 'ultra' }).cloudVisible, true);
});

test('atmosphere state safely handles invalid sensor values', () => {
  const state = sampleAtmosphereState({ weather: Number.NaN, daylight: Infinity, quality: 'high' });
  assert.equal(state.cloudOpacity, 0.055);
  assert.equal(state.cloudColor, 0xdbe7f0);
});

test('native atmosphere uses instancing and has an explicit disposable lifecycle', async () => {
  const module = await readFile(new URL('../src/world-atmosphere.js', import.meta.url), 'utf8');
  assert.ok(module.includes('new THREE.InstancedMesh'));
  assert.ok(module.includes('function apply(state = {})'));
  assert.ok(module.includes('function update(timeSeconds, focus'));
  assert.ok(module.includes('function dispose()'));
  assert.ok(module.includes('scene.remove(cloudGroup, terrainGroup)'));
  assert.ok(!module.includes('requestAnimationFrame'));
  assert.ok(!module.includes('scene.traverse'));
});

test('the active game applies and updates atmosphere from the world lifecycle', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("import { createWorldAtmosphere } from './world-atmosphere.js'"));
  assert.ok(main.includes('const atmosphere = createWorldAtmosphere(THREE, scene, { smallScreen })'));
  assert.ok(main.includes('atmosphere.apply({'));
  assert.ok(main.includes('atmosphere.update(elapsed, car.pos)'));
  assert.ok(main.includes("window.addEventListener('pagehide', (event) =>"));
  assert.ok(main.includes('if (!event.persisted) atmosphere.dispose()'));
  assert.ok(!main.includes("}, { once: true });"));
});
