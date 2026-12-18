/**
 * Wave 51 — W3-21 particle LOD and W5-43 game lighting preset.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTICLE_LOD_MIN, applyParticleLod, particleLodFor } from '../src/vfx/particle-lod.js';
import { GAME_LIGHTING_BY_ENVIRONMENT, gameLightingPresetId, gameLightingRig } from '../src/game/game-lighting.js';
import { LIGHTING_PRESETS } from '../src/create/lighting-presets.js';

test('W3-21 LOD tiers step at 12 and 28 metres with a floor', () => {
  assert.deepEqual(particleLodFor(0, 700), { tier: 'near', factor: 1, distance: 0, count: 700 });
  assert.equal(particleLodFor(12, 700).count, 700);
  assert.equal(particleLodFor(20, 700).tier, 'mid');
  assert.equal(particleLodFor(20, 700).count, 420);
  assert.equal(particleLodFor(28, 700).tier, 'mid');
  assert.equal(particleLodFor(29, 700).tier, 'far');
  assert.equal(particleLodFor(29, 700).count, 175);
  assert.equal(particleLodFor(1e6, 40).count, PARTICLE_LOD_MIN);
  assert.equal(particleLodFor(Number.NaN, 40).tier, 'near');
});

test('W3-21 applying LOD sets the draw range and records the tier', () => {
  const calls = [];
  const points = {
    userData: { vfx: { count: 700 } },
    matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 40, 0, 0, 1] },
    geometry: { setDrawRange: (start, count) => calls.push([start, count]) },
    updateWorldMatrix: () => {},
  };
  const lod = applyParticleLod(points, { x: 0, y: 0, z: 0 });
  assert.equal(lod.tier, 'far');
  assert.deepEqual(calls, [[0, 175]]);
  assert.deepEqual(points.userData.vfx.lod, lod);
  assert.equal(applyParticleLod({}, { x: 0, y: 0, z: 0 }), null);
});

test('W5-43 each environment maps to a studio lighting rig', () => {
  assert.equal(GAME_LIGHTING_BY_ENVIRONMENT.studio, 'threePoint');
  assert.equal(gameLightingPresetId({ preset: 'cityNight' }), 'neon');
  assert.equal(gameLightingPresetId({ preset: 'saltFlats' }), 'outdoor');
  assert.equal(gameLightingPresetId({}), 'threePoint');
  assert.equal(gameLightingPresetId({ preset: 'unknown' }), 'threePoint');
});

test('W5-43 the rig preserves ids and light specs', () => {
  const rig = gameLightingRig({ preset: 'club' });
  assert.equal(rig.id, 'neon');
  assert.equal(rig.label, LIGHTING_PRESETS.neon.label);
  assert.equal(rig.lights.length, LIGHTING_PRESETS.neon.lights.length);
  assert.ok(rig.lights.every((light) => light.type && light.color));
  const outdoor = gameLightingRig({ preset: 'forest' });
  assert.equal(outdoor.id, 'outdoor');
  assert.ok(outdoor.lights.some((light) => light.type === 'hemisphere' && light.groundColor));
  assert.ok(outdoor.lights.every((light) => typeof light.name === 'string'));
});
