import test from 'node:test';
import assert from 'node:assert/strict';

test('exportViaMediaRecorder invalid returns controller? throws without MediaRecorder', async () => {
  const m = await import('../export-integration.mjs');
  // In Node, hasMediaRecorder false, so calling throws
  assert.throws(() => m.exportViaMediaRecorder({}, {}), /MediaRecorder not supported/);
});

test('analyzeVideoElement invalid input', async () => {
  const m = await import('../browser-media-analysis.mjs');
  const r = await m.analyzeVideoElement(null);
  assert.equal(r.method, 'none');
  assert.ok(r.error);
  const r2 = await m.analyzeVideoElement({ duration: NaN });
  assert.equal(r2.method, 'none');
});

test('index exports new modules', async () => {
  const m = await import('../index.mjs');
  assert.equal(typeof m.analyzeVideoElement, 'function');
  assert.equal(typeof m.exportViaMediaRecorder, 'function');
  assert.equal(typeof m.cssFilterString, 'function');
});
