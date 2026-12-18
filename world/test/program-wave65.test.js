/** Wave 60 — camera animation tracks and the camera key control. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { view } from '../src/core/scene.js';
import { player, applyAt, keyCameraTrack } from '../src/anim/timeline.js';
import {
  CAMERA_TRACK_PATHS,
  applyCameraTrackValue,
  cameraTrackValue,
  upsertCameraTrackKey,
} from '../src/anim/camera-track.js';
import { setupStudio } from '../test-support/studio-harness.js';

function cameraRig() {
  return {
    camera: { position: { fromArray(values) { this.value = values; } }, lookAt() {} },
    controls: { target: { fromArray(values) { this.value = values; } } },
  };
}

test('W3-37 camera position and target keys clamp, replace and remove', () => {
  const tracks = [];
  assert.equal(CAMERA_TRACK_PATHS.position, 'camera:position');
  const made = upsertCameraTrackKey(tracks, { which: 'position', value: [1, 2, 3], time: 1 });
  assert.equal(made.ok, true);
  assert.deepEqual(tracks[0].keys[0].v, [1, 2, 3]);
  const replaced = upsertCameraTrackKey(tracks, { which: 'position', value: [4, 5, 6], time: 1.01 });
  assert.equal(replaced.replaced, true);
  assert.equal(tracks[0].keys.length, 1);
  upsertCameraTrackKey(tracks, { which: 'target', value: [7, 8, 9], time: 2 });
  const removed = upsertCameraTrackKey(tracks, { which: 'position', time: 1, remove: true });
  assert.equal(removed.removed, 1);
  assert.equal(tracks.length, 1);
  assert.equal(upsertCameraTrackKey(tracks, { which: 'position', value: [1, 2], time: 0 }).ok, false);
});

test('W3-37 camera tracks apply on seek and expose current values', () => {
  setupStudio();
  const rig = cameraRig();
  assert.equal(applyCameraTrackValue('camera:position', [1, 2, 3], rig), true);
  assert.deepEqual(rig.camera.position.value, [1, 2, 3]);
  assert.equal(applyCameraTrackValue('camera:target', [4, 5, 6], rig), true);
  assert.deepEqual(rig.controls.target.value, [4, 5, 6]);
  assert.deepEqual(cameraTrackValue('position'), [
    Number(view.camera.position.x.toFixed(3)),
    Number(view.camera.position.y.toFixed(3)),
    Number(view.camera.position.z.toFixed(3)),
  ]);

  player.clip = {
    duration: 2,
    tracks: [
      { targetId: 'camera', path: 'camera:position', keys: [{ t: 0, v: [0, 0, 0] }, { t: 2, v: [8, 4, 2] }] },
      { targetId: 'camera', path: 'camera:target', keys: [{ t: 0, v: [0, 1, 0] }, { t: 2, v: [2, 3, 4] }] },
    ],
  };
  applyAt(1);
  assert.deepEqual(view.camera.position.toArray(), [4, 2, 1]);
  assert.deepEqual(view.controls.target.toArray(), [1, 2, 2]);
});

test('W3-37 the camera key control writes a track at the playhead', () => {
  setupStudio();
  player.clip = { duration: 2, tracks: [] };
  player.time = 1.5;
  const keyed = keyCameraTrack({ which: 'target', value: [2, 3, 4] });
  assert.equal(keyed.ok, true);
  assert.equal(player.clip.tracks[0].path, 'camera:target');
  assert.deepEqual(player.clip.tracks[0].keys[0], { t: 1.5, v: [2, 3, 4] });
  const removed = keyCameraTrack({ which: 'target', remove: true });
  assert.equal(removed.ok, true);
  assert.equal(player.clip.tracks.length, 0);
});
