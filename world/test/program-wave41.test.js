/**
 * Wave 41 — W5-34 environment export manifest.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENVIRONMENT_FORMAT, ENVIRONMENT_VERSION } from '../src/vfx/environment.js';
import {
  ENVIRONMENT_MANIFEST_FORMAT,
  ENVIRONMENT_MANIFEST_VERSION,
  buildEnvironmentManifest,
} from '../src/game/environment-manifest.js';
import { buildGameExportManifest } from '../src/game/export-manifest.js';

const studioEnv = {
  format: ENVIRONMENT_FORMAT,
  version: ENVIRONMENT_VERSION,
  preset: 'studio',
  top: '#0d1219',
  horizon: '#2a3340',
  bottom: '#080a0e',
  sun: '#fff2dc',
  hemiSky: '#cfe0ff',
  hemiGround: '#241d16',
  rim: '#4fd1c5',
  ground: '#1a1f28',
  fog: '#080a0e',
  sunIntensity: 2.6,
  hemiIntensity: 1,
  rimIntensity: 0.7,
  groundRoughness: 0.82,
  fogDensity: 0.014,
  exposure: 1.05,
  stars: 0,
  clouds: 0.2,
  sunPosition: [4.5, 8, 5],
  weather: { type: 'clear', intensity: 0.6 },
  water: { level: 0 },
  probes: [{}, {}],
};

test('the environment manifest records source, palette, lighting and atmosphere', () => {
  const manifest = buildEnvironmentManifest(studioEnv);
  assert.equal(manifest.format, ENVIRONMENT_MANIFEST_FORMAT);
  assert.equal(manifest.version, ENVIRONMENT_MANIFEST_VERSION);
  assert.deepEqual(manifest.source, { format: ENVIRONMENT_FORMAT, version: ENVIRONMENT_VERSION, preset: 'studio' });
  assert.deepEqual(manifest.palette, {
    top: '#0d1219',
    horizon: '#2a3340',
    bottom: '#080a0e',
    sun: '#fff2dc',
    hemiSky: '#cfe0ff',
    hemiGround: '#241d16',
    rim: '#4fd1c5',
    ground: '#1a1f28',
    fog: '#080a0e',
  });
  assert.deepEqual(manifest.lighting, {
    sunIntensity: 2.6,
    hemiIntensity: 1,
    rimIntensity: 0.7,
    exposure: 1.05,
    sunPosition: [4.5, 8, 5],
  });
  assert.deepEqual(manifest.atmosphere, {
    fogDensity: 0.014,
    stars: 0,
    clouds: 0.2,
    weather: { type: 'clear', intensity: 0.6 },
  });
  assert.deepEqual(manifest.water, { present: true });
  assert.equal(manifest.probes, 2);
});

test('an absent environment produces explicit nulls, not guesses', () => {
  const manifest = buildEnvironmentManifest();
  assert.deepEqual(manifest.source, { format: null, version: null, preset: null });
  assert.equal(Object.values(manifest.palette).every((entry) => entry === null), true);
  assert.deepEqual(manifest.lighting, {
    sunIntensity: null,
    hemiIntensity: null,
    rimIntensity: null,
    exposure: null,
    sunPosition: null,
  });
  assert.deepEqual(manifest.atmosphere, { fogDensity: null, stars: null, clouds: null, weather: null });
  assert.deepEqual(manifest.water, { present: false });
  assert.equal(manifest.probes, 0);
});

test('malformed colours, numbers and weather are dropped', () => {
  const manifest = buildEnvironmentManifest({
    top: 'red',
    bottom: '#ABCDEF',
    sunIntensity: '2.6',
    fogDensity: Number.NaN,
    sunPosition: [1, 'x', 3],
    weather: { type: '   ', intensity: 'heavy' },
    probes: 'two',
  });
  assert.equal(manifest.palette.top, null);
  assert.equal(manifest.palette.bottom, '#ABCDEF', 'hex colours keep their case');
  assert.equal(manifest.lighting.sunIntensity, null);
  assert.equal(manifest.lighting.sunPosition, null);
  assert.equal(manifest.atmosphere.fogDensity, null);
  assert.deepEqual(manifest.atmosphere.weather, { type: null, intensity: null });
  assert.equal(manifest.probes, 0);
});

test('the game manifest carries the environment record', () => {
  const game = buildGameExportManifest({ environment: studioEnv });
  assert.equal(game.environment.format, ENVIRONMENT_MANIFEST_FORMAT);
  assert.equal(game.environment.source.preset, 'studio');
  assert.equal(game.environment.palette.bottom, '#080a0e');
  assert.equal(game.environment.atmosphere.weather.type, 'clear');
  assert.equal(game.environment.probes, 2);
});
