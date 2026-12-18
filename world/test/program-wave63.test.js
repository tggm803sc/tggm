/** Wave 58 — VFX opacity/emission keyframes and playback sync. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import { player, applyAt } from '../src/anim/timeline.js';
import {
  VFX_TRACK_PARAMS,
  VFX_UNIFORMS,
  applyVfxTrackValue,
  createVfxTrack,
  upsertVfxTrackKey,
} from '../src/anim/vfx-track.js';
import { validateParticleParams } from '../src/vfx/particles.js';
import { setupStudio } from '../test-support/studio-harness.js';

function vfxPoint() {
  return {
    isPoints: true,
    material: {
      uniforms: {
        uOpacity: { value: 1 },
        uEmission: { value: 1 },
      },
    },
    userData: { vfx: { params: {} } },
  };
}

test('W3-26 opacity keys clamp to the editable range', () => {
  assert.equal(VFX_TRACK_PARAMS.includes('opacity'), true);
  assert.equal(VFX_UNIFORMS.opacity, 'uOpacity');
  const tracks = [];
  assert.equal(upsertVfxTrackKey(tracks, { targetId: 'vfx', param: 'opacity', value: 1.4, time: 0.5 }).clamped, 1);
  assert.equal(upsertVfxTrackKey(tracks, { targetId: 'vfx', param: 'opacity', value: -0.2, time: 0.8 }).clamped, 0);
  assert.equal(tracks[0].keys.length, 2);
  assert.equal(applyVfxTrackValue(vfxPoint(), 'vfx:opacity', 0.35), true);
});

test('W3-27 emission is a validated, keyable VFX channel', () => {
  assert.equal(VFX_TRACK_PARAMS.includes('emission'), true);
  assert.equal(VFX_UNIFORMS.emission, 'uEmission');
  assert.equal(validateParticleParams({ emission: 2 }).ok, true);
  assert.equal(validateParticleParams({ emission: 'loud' }).ok, false);
  const made = createVfxTrack({ targetId: 'vfx', param: 'emission', keys: [{ t: 0, v: 0.5 }] });
  assert.equal(made.ok, true);
  const point = vfxPoint();
  assert.equal(applyVfxTrackValue(point, 'vfx:emission', 2.4), true);
  assert.equal(point.material.uniforms.uEmission.value, 2.4);
  assert.equal(point.userData.vfx.params.emission, 2.4);
});

test('W3-28 playback applies opacity and emission together', () => {
  setupStudio();
  const point = vfxPoint();
  app.registry.set('vfx-playback', point);
  const clip = {
    duration: 2,
    tracks: [
      createVfxTrack({ targetId: 'vfx-playback', param: 'opacity', keys: [{ t: 0, v: 1 }, { t: 2, v: 0.2 }] }).track,
      createVfxTrack({ targetId: 'vfx-playback', param: 'emission', keys: [{ t: 0, v: 0 }, { t: 2, v: 3 }] }).track,
    ],
  };
  player.clip = clip;
  player.time = 1;
  applyAt(1);
  assert.ok(Math.abs(point.material.uniforms.uOpacity.value - 0.6) < 1e-6);
  assert.ok(Math.abs(point.material.uniforms.uEmission.value - 1.5) < 1e-6);
  assert.equal(point.userData.vfx.params.opacity, 0.6);
  assert.equal(point.userData.vfx.params.emission, 1.5);
});
