import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_DAY_SECONDS,
  WORLD_START_HOUR,
  sampleWorldLighting,
  worldHourAt,
} from '../src/world-lighting.js';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('world clock completes a deterministic 24-hour cycle in twenty minutes', () => {
  assert.equal(WORLD_DAY_SECONDS, 1200);
  assert.equal(worldHourAt(0), WORLD_START_HOUR);
  assert.ok(Math.abs(worldHourAt(WORLD_DAY_SECONDS / 2) - 9.25) < 1e-9);
  assert.ok(Math.abs(worldHourAt(WORLD_DAY_SECONDS) - WORLD_START_HOUR) < 1e-9);
  assert.ok(Math.abs(worldHourAt(-10) - WORLD_START_HOUR) < 1e-9);
});

test('daylight, twilight, moon and stars blend across the full clock', () => {
  const midnight = sampleWorldLighting(0);
  const dawn = sampleWorldLighting(6.8);
  const noon = sampleWorldLighting(12);
  const dusk = sampleWorldLighting(18.25);
  assert.ok(midnight.moonIntensity > midnight.sunIntensity);
  assert.ok(noon.sunIntensity > noon.moonIntensity);
  assert.ok(noon.starOpacity < 0.01);
  assert.ok(midnight.starOpacity > noon.starOpacity);
  assert.ok(dawn.twilight > 0.8);
  assert.ok(dusk.twilight > 0.8);
  for (const state of [midnight, dawn, noon, dusk]) {
    for (const key of ['daylight', 'twilight', 'sunIntensity', 'moonIntensity', 'hemisphereIntensity', 'starOpacity', 'exposure']) {
      assert.ok(Number.isFinite(state[key]), key);
      assert.ok(state[key] >= 0, key);
    }
  }
});

test('the live renderer updates sky fog sun moon hemisphere and stars from world time', () => {
  assert.ok(main.includes("import { sampleWorldLighting, worldHourAt } from './world-lighting.js'"));
  assert.ok(main.includes('function applyWorldLighting(hour, lightningFlash = 0)'));
  assert.ok(main.includes('scene.background.copy(nightSky)'));
  assert.ok(main.includes('scene.fog.color.copy(nightFog)'));
  assert.ok(main.includes('sun.intensity = state.sunIntensity + flash * 1.8'));
  assert.ok(main.includes('moon.intensity = state.moonIntensity + flash * 1.4'));
  assert.ok(main.includes('starMaterial.opacity = state.starOpacity'));
  assert.ok(main.includes('const worldHour = worldHourAt(elapsed)'));
  assert.ok(main.includes('applyWorldLighting(worldHour, lightningFlash)'));
});
