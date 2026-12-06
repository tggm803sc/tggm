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
  assert.equal(clearing.wetness, 0.42);
  assert.equal(clear.rainIntensity, 0);
  assert.ok(clear.wetness > 0 && clear.wetness < 0.42);
  assert.ok(building.rainIntensity > 0 && building.rainIntensity < 0.65);
  assert.ok(building.wetness > 0 && building.wetness < 0.30);
  assert.ok(storm.rainIntensity > 0.9);
  assert.ok(storm.wetness > 0.4);
});

test('weather cycle is deterministic, periodic, and clamps invalid elapsed time', () => {
  assert.equal(WEATHER_CYCLE_SECONDS, 480);
  assert.deepEqual(sampleWeather(123), sampleWeather(123 + WEATHER_CYCLE_SECONDS));
  assert.deepEqual(sampleWeather(-10), sampleWeather(0));
  assert.deepEqual(sampleWeather(Number.NaN), sampleWeather(0));
  assert.deepEqual(sampleWeather(Infinity), sampleWeather(0));
});

test('rainfall and road moisture are bounded and moisture evaporates gradually', () => {
  let previousWetness = 0.42;
  for (let second = 0; second <= WEATHER_CYCLE_SECONDS; second += 1) {
    const state = sampleWeather(second);
    assert.ok(state.rainIntensity >= 0 && state.rainIntensity <= 1);
    assert.ok(state.wetness >= 0 && state.wetness <= 0.42);
    if (second >= 150 && second <= 240) {
      assert.ok(state.wetness <= previousWetness);
    }
    if (second >= 240 && second <= 300) {
      assert.ok(state.wetness >= previousWetness);
    }
    previousWetness = state.wetness;
  }
  assert.ok(sampleWeather(180).wetness > sampleWeather(230).wetness);
  assert.equal(sampleWeather(240).wetness, 0);
});

test('weather envelope is continuous at each phase boundary', () => {
  for (const boundary of [90, 150, 240, 300, 390, 420]) {
    const before = sampleWeather(boundary - 0.001);
    const after = sampleWeather(boundary);
    assert.ok(Math.abs(before.rainIntensity - after.rainIntensity) < 0.001);
    assert.ok(Math.abs(before.wetness - after.wetness) < 0.001);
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
