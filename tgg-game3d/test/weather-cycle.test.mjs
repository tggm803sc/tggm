import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleWeather, WEATHER_CYCLE_SECONDS } from '../src/weather-cycle.js';

test('weather begins in rain, clears, and builds back to a storm', () => {
  const opening = sampleWeather(0);
  const clearing = sampleWeather(120);
  const clear = sampleWeather(180);
  const building = sampleWeather(270);
  const storm = sampleWeather(405);
  assert.equal(opening.rainIntensity, 1);
  assert.equal(opening.wetness, 0.42);
  assert.equal(clearing.rainIntensity, 0.5);
  assert.equal(clear.rainIntensity, 0);
  assert.equal(clear.wetness, 0);
  assert.ok(building.rainIntensity > 0 && building.rainIntensity < 0.65);
  assert.ok(storm.rainIntensity > 0.9);
});

test('weather cycle is deterministic, periodic, and clamps invalid elapsed time', () => {
  assert.equal(WEATHER_CYCLE_SECONDS, 480);
  assert.deepEqual(sampleWeather(123), sampleWeather(123 + WEATHER_CYCLE_SECONDS));
  assert.deepEqual(sampleWeather(-10), sampleWeather(0));
  assert.deepEqual(sampleWeather(Number.NaN), sampleWeather(0));
  assert.deepEqual(sampleWeather(Infinity), sampleWeather(0));
});

test('weather transitions stay bounded and road wetness follows rainfall', () => {
  for (let second = 0; second <= WEATHER_CYCLE_SECONDS; second += 1) {
    const state = sampleWeather(second);
    assert.ok(state.rainIntensity >= 0 && state.rainIntensity <= 1);
    assert.ok(state.wetness >= 0 && state.wetness <= 0.42);
    assert.ok(Math.abs(state.wetness - state.rainIntensity * 0.42) < 1e-9);
  }
});

test('the game updates rain and asphalt from the shared weather cycle', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("import { sampleWeather } from './weather-cycle.js'"));
  assert.ok(main.includes('function updateWeather(dt)'));
  assert.ok(main.includes('rain.setIntensity(weather.rainIntensity'));
  assert.ok(main.includes('city.setWetness(weather.wetness)'));
  assert.ok(main.includes('updateWeather(dt)'));
});
