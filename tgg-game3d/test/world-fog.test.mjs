import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleWorldFogDensity } from '../src/world-fog.js';

test('clear daytime retains the configured baseline fog density', () => {
  assert.equal(sampleWorldFogDensity({ rainIntensity: 0, daylight: 1 }), 0.0038);
});

test('rain and nighttime gradually increase atmospheric depth', () => {
  const clearDay = sampleWorldFogDensity({ rainIntensity: 0, daylight: 1 });
  const lightRain = sampleWorldFogDensity({ rainIntensity: 0.3, daylight: 1 });
  const stormDay = sampleWorldFogDensity({ rainIntensity: 1, daylight: 1 });
  const stormNight = sampleWorldFogDensity({ rainIntensity: 1, daylight: 0 });
  assert.ok(lightRain > clearDay);
  assert.ok(stormDay > lightRain);
  assert.ok(stormNight > stormDay);
  assert.ok(stormNight <= 0.0038 * 1.6);
});

test('fog density remains finite and bounded for invalid and extreme values', () => {
  assert.equal(sampleWorldFogDensity({ baseDensity: Number.NaN, rainIntensity: Infinity, daylight: Number.NaN }), 0.0038 * 1.03);
  assert.equal(sampleWorldFogDensity({ baseDensity: 0.02, rainIntensity: 1, daylight: 0 }), 0.02);
  assert.equal(sampleWorldFogDensity({ baseDensity: 0.001, rainIntensity: 1, daylight: 0 }), 0.00159);
});

test('the live world applies weather fog to the existing FogExp2 instance', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("import { sampleWorldFogDensity } from './world-fog.js'"));
  assert.ok(main.includes('scene.fog.density = sampleWorldFogDensity({'));
  assert.ok(main.includes('rainIntensity: weatherSample.rainIntensity'));
  assert.ok(main.includes('daylight: lighting.daylight'));
});
