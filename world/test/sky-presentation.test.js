import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSceneSky, skyPalette } from '../src/world/game/sky-presentation.js';
import { lightingAtHour } from '../src/world/lighting.js';

test('sky binding ignores a removed district and selects the new scene dome', () => {
  let live = null;
  const scene = { getObjectByName: () => live };
  const root = { parent: scene };
  const old = { parent: root };
  live = old;
  assert.equal(resolveSceneSky(scene, null), old);
  assert.equal(resolveSceneSky(scene, old), old);
  root.parent = null;
  live = null;
  assert.equal(resolveSceneSky(scene, old), null);
  live = { parent: { parent: scene } };
  assert.equal(resolveSceneSky(scene, old), live);
});

test('clock colours affect the actual painted gradient and overcast hides stars and sun', () => {
  const day = lightingAtHour(12);
  const night = lightingAtHour(22);
  const clear = skyPalette({ ...day, sun: day.moon });
  const dark = skyPalette({ ...night, sun: night.moon });
  const storm = skyPalette({ ...day, sky: '#34404a', fog: '#48545f', sun: day.moon, cloudCover: 1 });
  assert.notEqual(clear.zenith, dark.zenith);
  assert.notEqual(clear.zenith, storm.zenith);
  assert.notEqual(clear.horizon, storm.horizon);
  assert.equal(clear.celestialVisibility, 1);
  assert.equal(storm.celestialVisibility, 0);
  assert.equal(skyPalette({ cloudCover: 2 }).celestialVisibility, 0);
  assert.equal(skyPalette({ cloudCover: -1 }).celestialVisibility, 1);
  assert.equal(clear.disc, day.moon);
});
