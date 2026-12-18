/**
 * Wave 16 — camera lens presets, orthographic framing and safe-frame guides.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app, on } from '../src/core/state.js';
import { activeCameraConfig, applyCameraLensPreset, CAMERA_LENS_PRESETS, cameraLensReport, focalLengthToFov, frameOrthoCamera, lensPreset, orthoFrameSize } from '../src/core/cameras.js';
import { loadLocal, saveLocal } from '../src/core/project.js';
import { view } from '../src/core/scene.js';
import {
  SAFE_FRAME_LIMITS,
  safeFrameGeometry,
  safeFrameReport,
  safeFrameSettings,
  setSafeFrame,
  validateSafeFrameSettings,
} from '../src/core/safe-frame.js';

beforeEach(() => {
  setupStudio();
});

test('lens presets resolve by id and millimetres with full-frame facts', () => {
  assert.equal(CAMERA_LENS_PRESETS.length, 6);
  assert.deepEqual(CAMERA_LENS_PRESETS.map((preset) => preset.focalLength), [14, 24, 35, 50, 85, 135]);
  assert.equal(lensPreset('normal').focalLength, 50);
  assert.equal(lensPreset('85').focalLength, 85);
  assert.equal(lensPreset(90).id, 'portrait', 'nearest preset wins');
  assert.equal(lensPreset('macro'), null);

  const report = cameraLensReport({ focalLength: 50, fov: focalLengthToFov(50) });
  assert.equal(report.focalLength, 50);
  assert.equal(report.preset, 'normal');
  assert.equal(report.sensorWidthMm, 36);
  assert.ok(Math.abs(report.fov - focalLengthToFov(50)) < 0.01);
  const wide = cameraLensReport({ focalLength: 14 });
  assert.ok(wide.fov > report.fov, 'a wider lens has a wider field of view');
});

test('applying a lens preset updates the active camera and survives save/load', () => {
  const before = activeCameraConfig();
  const result = applyCameraLensPreset(before.id, 'portrait');
  assert.equal(result.ok, true, result.message);
  const after = activeCameraConfig();
  assert.equal(after.focalLength, 85);
  assert.ok(Math.abs(after.fov - focalLengthToFov(85)) < 0.01);
  assert.equal(cameraLensReport(after).preset, 'portrait');

  assert.equal(saveLocal().ok, true);
  assert.equal(loadLocal().ok, true);
  assert.equal(activeCameraConfig().focalLength, 85);
  assert.equal(applyCameraLensPreset(before.id, 'nope').ok, false);
});

test('orthographic framing fits the box inside the padded safe area', () => {
  assert.equal(orthoFrameSize({ x: 2, y: 1, z: 1 }, { aspect: 1 }), 2.489);
  assert.equal(orthoFrameSize({ x: 2, y: 1, z: 1 }, { aspect: 16 / 9 }), 1.4);
  assert.equal(orthoFrameSize({ x: 1, y: 4, z: 1 }, { aspect: 1 }), 4.978);
  const loose = orthoFrameSize({ x: 0, y: 0, z: 0 });
  assert.equal(loose, 0.124, 'degenerate bounds keep a minimum frame');
  assert.ok(
    orthoFrameSize({ x: 2, y: 2, z: 2 }, { safe: 0.5 }) > orthoFrameSize({ x: 2, y: 2, z: 2 }, { safe: 1 }),
    'a smaller safe area needs a larger frame',
  );
});

test('frameOrthoCamera frames the selection and installs an orthographic camera', () => {
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), new THREE.MeshBasicMaterial());
  box.position.set(5, 1, 0);
  box.updateMatrixWorld(true);
  view.world.add(box);
  assert.equal(frameOrthoCamera(undefined, box).ok, true);

  const config = activeCameraConfig();
  assert.equal(config.type, 'orthographic');
  assert.equal(config.zoom, 1);
  assert.ok(Math.abs(config.orthoSize - 2.489) < 1e-6, 'passed ' + config.orthoSize);
  assert.ok(Math.abs(config.target[0] - 5) < 1e-6);
  assert.equal(view.camera.isOrthographicCamera, true);
  assert.ok(Math.abs(view.camera.top - view.camera.bottom - 2.489) < 1e-6);
  assert.ok(view.camera.position.distanceTo(new THREE.Vector3(5, 1, 0)) > 2);
  assert.equal(frameOrthoCamera(config.id, null).ok, false, 'needs a selection');
});

test('safe-frame geometry nests action and title insets with optional guides', () => {
  const geometry = safeFrameGeometry({ action: 0.9, title: 0.8 });
  assert.ok(Math.abs(geometry.action.left - 0.05) < 1e-9);
  assert.ok(Math.abs(geometry.action.width - 0.9) < 1e-9);
  assert.ok(Math.abs(geometry.title.left - 0.1) < 1e-9);
  assert.ok(Math.abs(geometry.title.height - 0.8) < 1e-9);
  assert.deepEqual(geometry.thirds.x, [1 / 3, 2 / 3]);
  assert.deepEqual(geometry.center, { x: 0.5, y: 0.5 });
  assert.equal(geometry.show.thirds, true);
  assert.equal(geometry.show.center, true);
  const bare = safeFrameGeometry({ action: 0.9, title: 0.8, thirds: false, center: false });
  assert.equal(bare.show.thirds, false);
  assert.equal(bare.show.center, false);
  const clamped = safeFrameGeometry({ action: 2, title: 0.99 });
  assert.equal(clamped.action.width, SAFE_FRAME_LIMITS.action[1]);
  assert.ok(clamped.title.width <= clamped.action.width);
});

test('safe-frame settings validate and reject impossible insets', () => {
  assert.equal(validateSafeFrameSettings({}).ok, true);
  assert.equal(validateSafeFrameSettings(null).ok, false);
  const invalid = validateSafeFrameSettings({ action: 0.4, title: 0.95, thirds: 'yes' });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.length >= 3, invalid.errors.join(' '));
  assert.match(invalid.errors.join(' '), /Title-safe cannot be larger/);
  assert.equal(validateSafeFrameSettings({ action: 0.9, title: 0.8 }).ok, true);
});

test('setSafeFrame toggles and persists the guides preference', () => {
  const seen = [];
  const off = on('safeframe:changed', (report) => seen.push(report.enabled));
  assert.equal(safeFrameSettings().enabled, false);
  const enabled = setSafeFrame({ enabled: true, action: 0.92, title: 0.82 });
  assert.equal(enabled.ok, true);
  assert.equal(safeFrameSettings().enabled, true);
  assert.equal(safeFrameSettings().action, 0.92);
  assert.equal(safeFrameReport(safeFrameSettings()).geometry.action.width, 0.92);
  assert.deepEqual(seen, [true]);
  const stored = JSON.parse(localStorage.getItem('tggcu:settings:v1'));
  assert.equal(stored.safeFrame.enabled, true);
  assert.equal(stored.safeFrame.action, 0.92);

  const rejected = setSafeFrame({ title: 0.95 });
  assert.equal(rejected.ok, false);
  assert.equal(safeFrameSettings().title, 0.82, 'a rejected edit leaves the saved preference alone');
  off();
  assert.equal(app.settings.safeFrame.enabled, true);
});
