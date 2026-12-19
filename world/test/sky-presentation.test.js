import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegionalSky, resolveSceneSky, skyPalette } from '../src/world/game/sky-presentation.js';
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

test('opt-in realistic horizon matches the supplied fog colour without changing default painting', () => {
  const dome=buildRegionalSky();
  const preset={mode:'day',sky:'#97accc',fog:'#a8b6c6'};
  const horizon=()=> '#'+dome.material.uniforms.horizon.value.getHexString();
  dome.userData.paint(preset);
  const defaultHorizon=horizon();
  assert.notEqual(defaultHorizon,preset.fog);
  dome.userData.paint({...preset,matchFogHorizon:true});
  assert.equal(horizon(),preset.fog);
  dome.userData.paint({...preset,fog:'#48545f',cloudCover:1,matchFogHorizon:true});
  assert.equal(horizon(),'#48545f');
  dome.userData.paint(preset);
  assert.equal(horizon(),defaultHorizon);
  dome.geometry.dispose();
  dome.material.dispose();
});
