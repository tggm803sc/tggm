import test from 'node:test';
import assert from 'node:assert/strict';

test('css filter string', async () => {
  const m = await import('../effects-preview.mjs');
  const s = m.cssFilterString({ brightness: 1.2, filter: 'sepia' });
  assert.ok(s.includes('sepia'));
});

test('export integration module loads', async () => {
  const m = await import('../export-integration.mjs');
  assert.equal(typeof m.hasMediaRecorder, 'function');
});

test('audio analyze buffer', async () => {
  const m = await import('../audio-beat-detection.mjs');
  const sr = 8000;
  const len = sr;
  const buf = { sampleRate: sr, getChannelData: () => new Float32Array(len).map((_, i) => (i % 1000 === 0 ? 1 : 0)) };
  const r = m.analyzeBuffer(buf);
  assert.ok(Array.isArray(r.beats));
});

test('browser media analysis module loads', async () => {
  const m = await import('../browser-media-analysis.mjs');
  assert.equal(typeof m.analyzeVideoElement, 'function');
});
