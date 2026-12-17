import test from 'node:test';
import assert from 'node:assert/strict';
import { poseToClip } from '../../src/character/rig.js';
import { motionTakeReceipt, parseMotionTakeReceipt } from '../../src/anim/motion-take-receipt.mjs';

const fixtureFrames = [
  { t: 0, quat: { Hips: [0, 0, 0, 1] }, hipsPos: [0, 0.9, 0], expr: { smile: 0.1 } },
  { t: 0.5, quat: { Hips: [0, 0, 0, 1] }, hipsPos: [0, 1, 0], expr: { smile: 0.3 } },
];
const baked = Object.assign(poseToClip({ id: 'private-rig-target' }, fixtureFrames, { fps: 30, name: 'private actor label' }), {
  id: 'clip_receipt_fixture', source: 'imported-video', sourceFileName: 'private-take.mp4', sampledFrames: 2,
});

test('reduces a synthetic existing rig-baked clip to skeletal metadata without private data', () => {
  const receipt = motionTakeReceipt(baked);
  assert.deepEqual(receipt, {
    format: 'tgg-motion-take-receipt', version: 1, clipId: baked.id, source: 'imported-video', rig: 'tgg',
    durationSeconds: 0.5, fps: 30, skeletalTracks: 2, skeletalKeys: 4, loop: false,
  });
  const json = JSON.stringify(receipt);
  assert.doesNotMatch(json, /private|smile|quat|videoBytes|targetId/);
  assert.deepEqual(parseMotionTakeReceipt(json), receipt);
});

test('rejects media, extra keys, malformed and oversized records, and clips with no skeletal takes', () => {
  const receipt = motionTakeReceipt(baked);
  assert.throws(() => parseMotionTakeReceipt('{broken'), /complete JSON/);
  assert.throws(() => parseMotionTakeReceipt(' '.repeat(2049)), /small metadata/);
  assert.throws(() => parseMotionTakeReceipt(JSON.stringify({ ...receipt, rawVideo: 'data:video/mp4' })), /metadata receipt/);
  assert.throws(() => parseMotionTakeReceipt(JSON.stringify({ ...receipt, clipId: '<b>clip</b>' })), /invalid/);
  assert.throws(() => parseMotionTakeReceipt(JSON.stringify({ ...receipt, fps: '30' })), /invalid/);
  assert.throws(() => parseMotionTakeReceipt(JSON.stringify({ ...receipt, durationSeconds: 0 })), /invalid/);
  assert.throws(() => parseMotionTakeReceipt(JSON.stringify({ ...receipt, source: 'manual' })), /invalid/);
  assert.throws(() => motionTakeReceipt({ ...baked, source: 'manual' }), /baked motion/);
  assert.throws(() => motionTakeReceipt({ ...baked, tracks: [{ path: 'expr:smile', keys: [{ t: 0, v: 0.1 }] }] }), /invalid/);
});
