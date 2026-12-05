/** Wave 59 — shader-graph uniforms bound to the animation timeline. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import { player, applyAt, keyShaderTrack } from '../src/anim/timeline.js';
import {
  SHADER_TRACK_PARAMS,
  SHADER_TRACK_UNIFORMS,
  applyShaderTrackValue,
  upsertShaderTrackKey,
} from '../src/anim/shader-track.js';
import { blendEnvironment } from '../src/vfx/environment.js';
import { setupStudio } from '../test-support/studio-harness.js';

function shaderMesh() {
  return {
    material: {
      isShaderMaterial: true,
      userData: { shaderGraph: { id: 'graph-test' } },
      uniforms: { uOpacity: { value: 1 }, uTime: { value: 0 } },
    },
  };
}

test('W3-29 shader paths drive live graph uniforms', () => {
  assert.deepEqual(SHADER_TRACK_PARAMS, ['opacity', 'time']);
  assert.equal(SHADER_TRACK_UNIFORMS.opacity, 'uOpacity');
  assert.equal(SHADER_TRACK_UNIFORMS.time, 'uTime');
  const mesh = shaderMesh();
  assert.equal(applyShaderTrackValue(mesh, 'shader:opacity', 0.35), true);
  assert.equal(mesh.material.uniforms.uOpacity.value, 0.35);
  assert.equal(applyShaderTrackValue(mesh, 'shader:time', 2.5), true);
  assert.equal(mesh.material.uniforms.uTime.value, 2.5);
  assert.equal(applyShaderTrackValue({}, 'shader:opacity', 0.5), false);
  assert.equal(applyShaderTrackValue(mesh, 'shader:missing', 1), false);
});

test('W3-31 environment transitions blend colours, numbers and sun positions', () => {
  const mixed = blendEnvironment(
    { preset: 'studio', top: '#000000', sunIntensity: 1, sunPosition: [0, 0, 0] },
    { preset: 'studio', top: '#ffffff', sunIntensity: 3, sunPosition: [2, 4, 6] },
    0.5,
  );
  assert.equal(mixed.top, '#bcbcbc');
  assert.equal(mixed.sunIntensity, 2);
  assert.deepEqual(mixed.sunPosition, [1, 2, 3]);
  assert.equal(blendEnvironment('studio', 'cityNight', 0).preset, 'cityNight');
});

test('W3-29 shader key control clamps, creates and removes tracks', () => {
  const tracks = [];
  assert.equal(upsertShaderTrackKey(tracks, { targetId: 'shader', param: 'opacity', value: 2, time: 0.5 }).clamped, 1);
  assert.equal(upsertShaderTrackKey(tracks, { targetId: 'shader', param: 'time', value: 80, time: 0.5 }).clamped, 60);
  assert.equal(tracks.length, 2);
  const removed = upsertShaderTrackKey(tracks, { targetId: 'shader', param: 'opacity', time: 0.5, remove: true });
  assert.equal(removed.removed, 1);
  assert.equal(tracks.length, 1);
});

test('W3-29 keyShaderTrack writes a UI-created track', () => {
  setupStudio();
  const mesh = shaderMesh();
  mesh.userData = { id: 'shader-ui' };
  app.registry.set('shader-ui', mesh);
  player.clip = { duration: 2, tracks: [] };
  player.time = 1.2;
  const keyed = keyShaderTrack({ target: mesh, param: 'time', value: 7 });
  assert.equal(keyed.ok, true);
  assert.equal(player.clip.tracks[0].path, 'shader:time');
  assert.equal(player.clip.tracks[0].keys[0].t, 1.2);
  assert.ok(player.clip.duration >= 1.2);
  const removed = keyShaderTrack({ target: mesh, param: 'time', remove: true });
  assert.equal(removed.ok, true);
  assert.equal(player.clip.tracks.length, 0);
});

test('W3-29 timeline playback samples shader uniforms', () => {
  setupStudio();
  const mesh = shaderMesh();
  app.registry.set('shader-playback', mesh);
  player.clip = {
    duration: 2,
    tracks: [
      { targetId: 'shader-playback', path: 'shader:opacity', keys: [{ t: 0, v: 1 }, { t: 2, v: 0.2 }] },
      { targetId: 'shader-playback', path: 'shader:time', keys: [{ t: 0, v: 0 }, { t: 2, v: 4 }] },
    ],
  };
  applyAt(1);
  assert.ok(Math.abs(mesh.material.uniforms.uOpacity.value - 0.6) < 1e-6);
  assert.ok(Math.abs(mesh.material.uniforms.uTime.value - 2) < 1e-6);
});
