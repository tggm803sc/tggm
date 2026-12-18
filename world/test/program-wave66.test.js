/** Wave 61 — W3-38 deterministic camera shake. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { view } from '../src/core/scene.js';
import { applyAt, cameraShakeState, player, setCameraShake, toggleCameraShake } from '../src/anim/timeline.js';
import { CAMERA_SHAKE_RANGES, cameraShakeOffset, normalizeCameraShake, resetCameraShake } from '../src/anim/camera-shake.js';
import { setupStudio } from '../test-support/studio-harness.js';

function cameraClip() {
  return {
    duration: 2,
    tracks: [
      { targetId: 'camera', path: 'camera:position', keys: [{ t: 0, v: [0, 0, 5] }, { t: 2, v: [0, 0, 1] }] },
      { targetId: 'camera', path: 'camera:target', keys: [{ t: 0, v: [0, 1, 0] }, { t: 2, v: [0, 1, 0] }] },
    ],
  };
}

test('W3-38 shake offsets are deterministic, bounded and silent at zero intensity', () => {
  const a = cameraShakeOffset({ time: 1.25, intensity: 0.5, frequency: 9, seed: 2 });
  const b = cameraShakeOffset({ time: 1.25, intensity: 0.5, frequency: 9, seed: 2 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, cameraShakeOffset({ time: 1.25, intensity: 0.5, frequency: 9, seed: 3 }));
  for (const entry of [...a.position, ...a.target]) assert.ok(Math.abs(entry) <= 0.5);
  assert.deepEqual(cameraShakeOffset({ time: 4, intensity: 0 }), { position: [0, 0, 0], target: [0, 0, 0] });
  const clamped = normalizeCameraShake({ enabled: true, intensity: 9, frequency: -2 });
  assert.equal(clamped.intensity, CAMERA_SHAKE_RANGES.intensity.max);
  assert.equal(clamped.frequency, CAMERA_SHAKE_RANGES.frequency.min);
});

test('W3-38 shake rides on camera tracks without drifting and clears when disabled', () => {
  setupStudio();
  resetCameraShake();
  player.clip = cameraClip();
  player.time = 1;
  const enabled = setCameraShake({ enabled: true, intensity: 0.8, frequency: 9, seed: 4 });
  assert.equal(enabled.ok, true);
  assert.equal(cameraShakeState().enabled, true);
  const first = view.camera.position.toArray();
  assert.notDeepEqual(first, [0, 0, 3]);
  applyAt(1);
  assert.deepEqual(view.camera.position.toArray(), first, 'seeking the same time must not accumulate shake');

  const off = toggleCameraShake();
  assert.equal(off.ok, true);
  assert.equal(cameraShakeState().enabled, false);
  applyAt(1);
  assert.deepEqual(view.camera.position.toArray(), [0, 0, 3]);
  assert.deepEqual(view.controls.target.toArray(), [0, 1, 0]);
});
