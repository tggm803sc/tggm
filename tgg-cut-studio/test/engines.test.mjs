import test from 'node:test';
import assert from 'node:assert/strict';
import * as QE from '../quick-edit-engine.mjs';
import * as ME from '../music-engine.mjs';
import * as VE from '../video-effects.mjs';
import * as AC from '../action-camera.mjs';
import * as EX from '../export-engine.mjs';

test('quick edit analyze + assemble', () => {
  const clips = [{ id: 'c1', duration: 20, sceneChanges: [2, 5, 9], aspect: '16:9' }];
  const m = QE.assembleMontage(clips, { length: 'short', aspect: '9:16' });
  assert.equal(m.aspect, '9:16');
  assert.ok(m.segments.length > 0);
  assert.ok(m.actualDuration <= m.targetDuration);
});

test('music detect beats', () => {
  const env = [0.1, 0.7, 0.2, 0.8, 0.3];
  const beats = ME.detectBeats(env, { fps: 1, threshold: 0.5, minGap: 0.5 });
  assert.ok(beats.length >= 1);
});

test('video effects keyframe', () => {
  const k = new VE.KeyframeTrack();
  k.add(0, 0); k.add(10, 10);
  assert.equal(k.valueAt(5), 5);
  assert.equal(VE.colorAdjust({ brightness: 5 }).brightness, 3);
});

test('action camera', () => {
  const v = AC.importGoPro({ id: 'g1', codec: 'h264', fps: 120, is360: true, gps: true, speed: true });
  assert.ok(v.highFrameRate);
  assert.ok(AC.reframingPlan(v));
  assert.equal(AC.telemetryOverlays(v).length, 2);
});

test('export no false success', async () => {
  const job = EX.createExportJob({ segments: [] });
  await EX.runExport(job, async () => ({ size: 0 }));
  assert.equal(EX.isSuccess(job), false);
  const job2 = EX.createExportJob({ segments: [] });
  await EX.runExport(job2, async () => ({ size: 10 }));
  assert.equal(EX.isSuccess(job2), true);
});
