import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleLightningFlash } from '../src/world-lightning.js';

test('lightning is disabled outside storm intensity', () => {
  for (const rain of [0, 0.3, 0.71, 0.72]) {
    assert.equal(sampleLightningFlash(15, rain), 0);
  }
});

test('storm lightning produces brief deterministic flashes', () => {
  const samples = Array.from({ length: 3800 }, (_, index) => sampleLightningFlash(index / 10, 1));
  assert.ok(samples.some(value => value > 0.95));
  assert.ok(samples.some(value => value > 0 && value < 0.95));
  assert.ok(samples.some(value => value === 0));
  assert.deepEqual(samples, Array.from({ length: 3800 }, (_, index) => sampleLightningFlash(index / 10, 1)));
});

test('lightning responds smoothly to storm intensity and stays bounded', () => {
  const times = Array.from({ length: 3800 }, (_, index) => index / 10);
  for (const time of times) {
    const value = sampleLightningFlash(time, 1);
    assert.ok(value >= 0 && value <= 1);
  }
  const peakTime = times.find(time => sampleLightningFlash(time, 1) > 0.95);
  assert.ok(peakTime !== undefined);
  assert.ok(sampleLightningFlash(peakTime, 0.82) > 0);
  assert.ok(sampleLightningFlash(peakTime, 0.8) < sampleLightningFlash(peakTime, 1));
});

test('the active world applies lightning to sky, fog, and ambient lighting', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const city = await readFile(new URL('../src/city.js', import.meta.url), 'utf8');
  assert.ok(main.includes("import { sampleLightningFlash } from './world-lightning.js'"));
  assert.ok(main.includes('function applyWorldLighting(hour, lightningFlash = 0)'));
  assert.ok(main.includes('lerp(lightningFog, flash * 0.72)'));
  assert.ok(main.includes('hemisphere.intensity = state.hemisphereIntensity + flash * 0.9'));
  assert.ok(main.includes('sun.intensity = state.sunIntensity + flash * 1.8'));
  assert.ok(main.includes('const lightningFlash = sampleLightningFlash(elapsed, weatherSample.rainIntensity)'));
  assert.ok(main.includes('applyWorldLighting(worldHour, lightningFlash)'));
  assert.ok(main.includes('city.setLightning(lightningFlash)'));
  assert.ok(city.includes('emissiveIntensity: 0'));
  assert.ok(city.includes('puddleMaterial.emissiveIntensity = level * 0.9'));
  assert.ok(city.includes('setWetness, setLightning'));
});
