import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameCapture, summarizeFrameGaps } from '../src/world/device-lab/frame-capture.js';

test('reports nearest-rank tail gaps and explicit stutter thresholds', () => {
  const report = summarizeFrameGaps([300, 16, 55, 16, 120], 507, 'manual');
  assert.deepEqual(report, { reason:'manual', elapsedMs:507, samples:5, p50Ms:55, p95Ms:300, p99Ms:300, worstMs:300, over50Ms:3, over100Ms:2, over250Ms:1 });
  assert.equal(summarizeFrameGaps([], 0, 'hidden').p95Ms, null);
});

function harness() {
  let now = 0;
  let callback;
  const reports = [];
  const camera = createFrameCapture({
    clock: () => now,
    requestFrame: next => { callback = next; return 1; },
    cancelFrame: () => { callback = null; },
    complete: result => reports.push(result),
  });
  return { camera, reports, advance(ms) { now += ms; callback?.(now); }, active: () => Boolean(callback) };
}
test('takes no samples until started and stops without carrying over a background gap', () => {
  const h = harness();
  h.advance(2000);
  assert.equal(h.active(), false);
  assert.equal(h.camera.start(), true);
  assert.equal(h.camera.start(), false);
  h.advance(16); h.advance(80);
  h.camera.stop('hidden');
  h.advance(10000);
  assert.equal(h.reports[0].over50Ms, 1);
  assert.equal(h.reports[0].samples, 1);
  assert.equal(h.reports[0].reason, 'hidden');
  h.camera.start();
  h.advance(16); h.advance(16);
  h.camera.stop();
  assert.equal(h.reports[1].worstMs, 16);
});
test('caps duration and sample volume without a later upload or timer', () => {
  const h = harness();
  h.camera.start(); h.advance(5); h.advance(15000);
  assert.equal(h.reports[0].reason, 'limit');
  assert.equal(h.reports[0].worstMs, 15000);
  assert.equal(h.active(), false);
  h.camera.start();
  for (let i=0; i<3002; i++) h.advance(1);
  assert.equal(h.reports[1].samples, 3000);
  assert.equal(h.active(), false);
});
