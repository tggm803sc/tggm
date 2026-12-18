/**
 * Wave 18 — GPU timer diagnostics and draw-call budget reporting.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import { view, gpuTimerReport } from '../src/core/scene.js';
import { createGpuTimer, gpuTimerSupport } from '../src/core/gpu-timer.js';
import {
  DRAW_CALL_BUDGETS,
  createDrawCallMeter,
  drawCallBudget,
  drawCallReport,
} from '../src/core/draw-budget.js';
import { sceneDrawReport } from '../src/create/draw-budget.js';
import { applyRenderProfile } from '../src/create/render-profiles.js';

function fakeGl2() {
  const extension = { TIME_ELAPSED_EXT: 0x88bf, GPU_DISJOINT_EXT: 0x8fbb };
  const gl = {
    QUERY_RESULT_AVAILABLE: 0x8867,
    QUERY_RESULT: 0x8866,
    queries: [],
    began: 0,
    ended: 0,
    disjoint: false,
    getExtension: (name) => (name === 'EXT_disjoint_timer_query_webgl2' ? extension : null),
    createQuery: () => {
      const query = { available: false, ns: 0, deleted: false };
      gl.queries.push(query);
      return query;
    },
    beginQuery: () => {
      gl.began += 1;
    },
    endQuery: () => {
      gl.ended += 1;
    },
    deleteQuery: (query) => {
      query.deleted = true;
    },
    getQueryParameter: (query, pname) => (pname === gl.QUERY_RESULT_AVAILABLE ? query.available : query.ns),
    getParameter: () => gl.disjoint,
  };
  return gl;
}

function fakeRenderer(gl) {
  return { getContext: () => gl };
}

beforeEach(() => {
  setupStudio();
  view.renderer = null;
  view.gpuTimer = null;
  view.drawMeter = null;
});

test('GPU timer support reports missing contexts and extensions', () => {
  assert.equal(gpuTimerSupport(null).supported, false);
  assert.equal(gpuTimerSupport({}).supported, false);
  const noExt = { getExtension: () => null };
  const missing = gpuTimerSupport(noExt);
  assert.equal(missing.supported, false);
  assert.match(missing.reason, /EXT_disjoint_timer_query/);

  const gl = fakeGl2();
  const supported = gpuTimerSupport(gl);
  assert.equal(supported.supported, true);
  assert.equal(supported.api, 'webgl2');

  const webgl1Ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2, createQueryEXT() {}, beginQueryEXT() {} };
  const webgl1Gl = { getExtension: (name) => (name === 'EXT_disjoint_timer_query' ? webgl1Ext : null), getParameter: () => false };
  assert.equal(gpuTimerSupport(webgl1Gl).api, 'webgl1');
});

test('an unsupported GPU timer reports instead of throwing', () => {
  const timer = createGpuTimer(null);
  assert.equal(timer.support.supported, false);
  assert.equal(timer.begin(), false);
  assert.equal(timer.end(), false);
  const report = timer.poll();
  assert.equal(report.supported, false);
  assert.equal(report.lastMs, 0);
  assert.equal(report.pending, 0);
  assert.ok(report.reason);
});

test('GPU timer collects finished queries and ignores disjoint batches', () => {
  const gl = fakeGl2();
  const timer = createGpuTimer(fakeRenderer(gl));
  assert.equal(timer.begin(), true);
  assert.equal(timer.end(), true);
  assert.equal(gl.began, 1);
  assert.equal(gl.ended, 1);
  assert.equal(timer.report().pending, 1);

  gl.queries[0].available = true;
  gl.queries[0].ns = 12_500_000;
  timer.poll();
  assert.equal(timer.report().lastMs, 12.5);
  assert.equal(timer.report().samples, 1);

  timer.begin();
  timer.end();
  gl.queries[1].available = true;
  gl.queries[1].ns = 8_000_000;
  timer.poll();
  const report = timer.report();
  assert.equal(report.lastMs, 8);
  assert.equal(report.peakMs, 12.5);
  assert.equal(report.averageMs, 10.25);

  timer.begin();
  timer.end();
  gl.disjoint = true;
  timer.poll();
  assert.equal(timer.report().pending, 0, 'a disjoint GPU drops pending queries');
  assert.equal(timer.report().samples, 2);
  timer.reset();
  assert.equal(timer.report().samples, 0);
  assert.equal(timer.report().peakMs, 0);
});

test('the GPU timer bounds pending queries', () => {
  const gl = fakeGl2();
  const timer = createGpuTimer(fakeRenderer(gl), { maxPending: 2 });
  for (let i = 0; i < 4; i += 1) {
    timer.begin();
    timer.end();
  }
  const report = timer.report();
  assert.equal(report.pending, 2);
  assert.equal(report.dropped, 2);
});

test('draw-call reports grade against per-profile budgets', () => {
  assert.equal(DRAW_CALL_BUDGETS.mobile, 320);
  assert.equal(drawCallBudget('mobile'), 320);
  assert.equal(drawCallBudget('unknown'), DRAW_CALL_BUDGETS.desktop);

  const ok = drawCallReport({ render: { calls: 100, triangles: 5000 } }, { profile: 'mobile' });
  assert.equal(ok.calls, 100);
  assert.equal(ok.budget, 320);
  assert.equal(ok.level, 'ok');
  assert.equal(ok.warning, null);

  const near = drawCallReport({ render: { calls: 300 } }, { profile: 'mobile' });
  assert.equal(near.level, 'near');
  assert.match(near.warning, /near the mobile budget/);

  const over = drawCallReport({ render: { calls: 400, triangles: 9000 } }, { profile: 'mobile' });
  assert.equal(over.level, 'over');
  assert.match(over.warning, /exceed/);

  const custom = drawCallReport({ render: { calls: 50 } }, { profile: 'desktop', budget: 40 });
  assert.equal(custom.budget, 40);
  assert.equal(custom.level, 'over');

  const empty = drawCallReport(null);
  assert.deepEqual({ calls: empty.calls, triangles: empty.triangles, level: empty.level }, { calls: 0, triangles: 0, level: 'ok' });
});

test('the draw-call meter keeps a rolling average and session peak', () => {
  const meter = createDrawCallMeter({ frames: 2 });
  assert.equal(meter.report().calls, 0);
  meter.sample({ render: { calls: 10, triangles: 100 } });
  meter.sample({ render: { calls: 20, triangles: 200 } });
  let report = meter.report();
  assert.equal(report.calls, 20);
  assert.equal(report.triangles, 200);
  assert.equal(report.average, 15);
  assert.equal(report.peak, 20);
  meter.sample({ render: { calls: 40 } });
  report = meter.report();
  assert.equal(report.samples, 2, 'the window drops the oldest frame');
  assert.equal(report.average, 30);
  assert.equal(report.peak, 40);
  meter.reset();
  assert.equal(meter.report().calls, 0);
  assert.equal(meter.report().samples, 0);
});

test('scene draw report merges the live renderer with the active profile budget', () => {
  view.renderer = {
    info: { render: { calls: 150, triangles: 3200 } },
    shadowMap: { enabled: true },
    toneMappingExposure: 1,
    setPixelRatio() {},
  };
  view.drawMeter = createDrawCallMeter();
  view.drawMeter.sample(view.renderer.info);
  view.drawMeter.sample({ render: { calls: 250, triangles: 4000 } });
  applyRenderProfile('mobile', { persist: false });

  const report = sceneDrawReport();
  assert.equal(report.supported, true);
  assert.equal(report.profile, 'mobile');
  assert.equal(report.budget, 320);
  assert.equal(report.calls, 150);
  assert.equal(report.average, 200);
  assert.equal(report.peak, 250);
  assert.equal(report.level, 'ok');

  view.renderer = null;
  assert.equal(sceneDrawReport().supported, false);
});

test('gpuTimerReport exposes an unsupported state before the viewport exists', () => {
  const report = gpuTimerReport();
  assert.equal(report.supported, false);
  assert.match(report.reason, /viewport is not ready/);
});
