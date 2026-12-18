import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CHAIN_PRESETS,
  MAX_IMPORT_BYTES,
  clampChain,
  dbToGain,
  decodePeaks,
  encodeWav,
  formatClock,
  gainToDb,
  importLine,
  peakSignature,
  presetById,
  sessionNotes,
  selfTestSummary,
  sessionTitle,
  studioSessionRecord,
} from '../src/world/studio-console.js';

test('the envelope of a signal is bounded and keeps its shape', () => {
  const samples = new Float32Array(1000);
  samples.fill(0.5);
  for (let index = 0; index < 100; index += 1) samples[index] = 1;
  const peaks = decodePeaks(samples, 50);
  assert.equal(peaks.length, 50);
  assert.ok(peaks.every((peak) => peak >= 0 && peak <= 1));
  assert.ok(peaks[0] >= 0.99, 'the loud section is at the top of the envelope');
  assert.ok(peaks[49] >= 0.49 && peaks[49] <= 0.51, 'the quiet section keeps its level');
  // Silence and junk draw a flat line instead of NaN.
  assert.deepEqual(decodePeaks(new Float32Array(0), 4), [0, 0, 0, 0]);
  assert.deepEqual(decodePeaks(null, 3), [0, 0, 0]);
  assert.ok(decodePeaks([NaN, 2, -2], 2).every((peak) => Number.isFinite(peak) && peak <= 1));
});

test('the peak signature is stable and changes with the take', () => {
  const a = decodePeaks([0.1, 0.4, 0.9, 0.2], 4);
  assert.equal(peakSignature(a), peakSignature([...a]));
  assert.notEqual(peakSignature(a), peakSignature(decodePeaks([0.1, 0.4, 0.2, 0.9], 4)));
  assert.match(peakSignature(a), /^[0-9a-z]{8}$/);
});

test('the transport clock reads like a studio clock', () => {
  assert.equal(formatClock(0), '0:00.0');
  assert.equal(formatClock(9.42), '0:09.4');
  assert.equal(formatClock(61.9), '1:01.9');
  assert.equal(formatClock(-3), '0:00.0');
});

test('gain staging converts both ways and refuses nonsense', () => {
  assert.ok(Math.abs(dbToGain(6) - 1.9953) < 0.001);
  assert.equal(dbToGain(0), 1);
  assert.equal(gainToDb(1), 0);
  assert.equal(gainToDb(0), -60);
  assert.equal(dbToGain('nope'), 1);
});

test('a chain is clamped to the sliders and preset lookup falls back', () => {
  const chain = clampChain({ gainDb: 200, lowDb: -200, highDb: 3, comp: -6, verb: 4 });
  assert.deepEqual(chain, { gainDb: 24, lowDb: -18, highDb: 3, comp: -6, verb: 1 });
  assert.equal(presetById('warm').id, 'warm');
  assert.equal(presetById('does-not-exist').id, CHAIN_PRESETS[0].id);
  // Every preset is already inside the limits, so a preset round-trips.
  for (const preset of CHAIN_PRESETS) {
    const clamped = clampChain(preset);
    assert.equal(clamped.gainDb, preset.gainDb);
    assert.equal(clamped.verb, preset.verb);
  }
});

test('the bounce is a real 16-bit WAV', () => {
  const left = new Float32Array([0, 0.5, -0.5, 1]);
  const right = new Float32Array([0, -0.25, 0.25, -1]);
  const buffer = encodeWav({ channels: [left, right], sampleRate: 44100 });
  const view = new DataView(buffer);
  const text = (offset, length) => String.fromCharCode(...new Uint8Array(buffer, offset, length));
  assert.equal(text(0, 4), 'RIFF');
  assert.equal(text(8, 4), 'WAVE');
  assert.equal(text(12, 4), 'fmt ');
  assert.equal(view.getUint16(20, true), 1, 'PCM');
  assert.equal(view.getUint16(22, true), 2, 'stereo');
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint16(34, true), 16, '16-bit');
  assert.equal(view.getUint32(40, true), 4 * 2 * 2);
  assert.equal(buffer.byteLength, 44 + 16);
  assert.equal(view.getInt16(44, true), 0, 'first frame left');
  assert.equal(view.getInt16(44 + 4, true), Math.trunc(0.5 * 0x7fff), 'second frame left');
  assert.equal(view.getInt16(44 + 8, true), -0x4000, 'third frame left is -0.5 in two’s complement');
  assert.equal(view.getInt16(44 + 12, true), 0x7fff, 'full-scale positive stays at full scale');
  assert.equal(view.getInt16(44 + 14, true), -0x8000, 'full-scale negative stays at full scale');
  // Mono and an empty bounce still produce a header a player can open.
  assert.equal(encodeWav({ channels: [left], sampleRate: 8000 }).byteLength, 44 + 8);
  assert.equal(encodeWav({ channels: [], sampleRate: 44100 }).byteLength, 44);
});

test('a session record names the work and pays nothing', () => {
  const peaks = decodePeaks([0.2, 0.6, 0.9, 0.1], 4);
  const record = studioSessionRecord({
    title: '  Room 808   take three ',
    bpm: 300,
    peaks,
    chain: { presetId: 'glue', verb: 2 },
    recorded: true,
    durationSeconds: 41.66,
    at: 1000,
  });
  assert.equal(record.title, 'Room 808 take three');
  assert.equal(record.bpm, 220, 'tempo is clamped to the console range');
  assert.equal(record.status, 'session');
  assert.equal(record.recorded, true);
  assert.equal(record.durationSeconds, 41.7);
  assert.equal(record.chain.presetId, 'glue');
  assert.equal(record.chain.verb, 1, 'the saved chain is clamped');
  assert.equal(record.signature, peakSignature(peaks));
  assert.match(record.notes, /Glue chain · vocal take recorded · 42s/);
  assert.equal('cash' in record || 'reputation' in record || 'xp' in record, false, 'a session is not a payout');
  assert.equal(sessionTitle('   '), 'Studio 808 — Session');
  assert.equal(sessionTitle('x'.repeat(80)).length, 48);
  assert.match(sessionNotes({ chain: { presetId: 'dry' }, recorded: false, durationSeconds: 12 }), /beat only/);
});

test('the import line says what the file actually is', () => {
  assert.equal(importLine({ name: 'beat.wav', durationSeconds: 92.5, sampleRate: 44100, channels: 2 }), 'beat.wav · 1:32.5 · 44.1 kHz · stereo');
  assert.equal(importLine({ name: 'vox.m4a', durationSeconds: 3, sampleRate: 48000, channels: 1 }), 'vox.m4a · 0:03.0 · 48 kHz · mono');
  assert.equal(MAX_IMPORT_BYTES, 41943040);
});

test('every preset does what its name promises through the real chain', () => {
  // Compression is a threshold: a positive preset would clamp to 0 dB and do
  // nothing, which is exactly the bug the browser run caught.
  for (const preset of CHAIN_PRESETS) {
    const chain = clampChain(preset);
    assert.equal(chain.comp, preset.comp, `${preset.id} keeps its threshold`);
    assert.ok(preset.comp <= 0, `${preset.id} compresses downward, not upward`);
  }
  assert.ok(clampChain(presetById('glue')).comp < clampChain(presetById('air')).comp, 'Glue squeezes harder than Air');
  assert.equal(clampChain(presetById('dry')).comp, 0, 'Dry does not move the threshold');
});

test('the self-test verdict only passes when every stage did', () => {
  const all = [{ ok: true, label: 'capture' }, { ok: true, label: 'decode' }];
  assert.deepEqual(selfTestSummary(all), { ok: true, passed: 2, total: 2, text: 'Self-test passed · 2/2 stages · synthetic mic, real MediaRecorder' });
  const partial = [{ ok: true, label: 'capture' }, { ok: false, label: 'decode' }];
  assert.equal(selfTestSummary(partial).ok, false);
  assert.equal(selfTestSummary(partial).text, 'Self-test failed at decode');
  assert.equal(selfTestSummary([]).ok, false, 'an empty run is not a pass');
});
