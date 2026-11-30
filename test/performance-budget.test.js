import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BUDGET_FIELDS,
  BUDGET_TOLERANCE,
  budgetPressure,
  createPerformanceBudget,
} from '../src/world/game/performance-budget.js';

const baseline = { drawCalls: 400, triangles: 900_000, textures: 120, mixers: 10, actors: 40 };
const atBaseline = { ...baseline };

test('the budget carries every measured counter', () => {
  const budget = createPerformanceBudget({ profile: 'pc-high', measured: atBaseline, baseline, fps: 60 });
  assert.deepEqual(Object.keys(budget.measured), BUDGET_FIELDS);
  assert.equal(budget.status, 'ok');
  assert.deepEqual(budget.over, []);
  assert.equal(budget.measured.drawCalls, 400);
  assert.equal(budget.measured.mixers, 10);
  assert.equal(budget.measured.actors, 40);
  assert.equal(budget.fps, 60);
});

test('the first window warms up instead of claiming a verdict', () => {
  const budget = createPerformanceBudget({ measured: atBaseline, fps: 60 });
  assert.equal(budget.status, 'warming');
  assert.equal(budget.baseline, null);
  assert.deepEqual(budget.ratios, {});
});

test('draw calls above the tolerance trip the budget', () => {
  const budget = createPerformanceBudget({
    measured: { ...atBaseline, drawCalls: 600 },
    baseline,
    fps: 60,
  });
  assert.equal(budget.status, 'over');
  assert.deepEqual(budget.over, ['drawCalls']);
  assert.equal(budget.ratios.drawCalls, 1.5);
  assert.equal(budgetPressure(budget).field, 'drawCalls');
});

test('a drift inside the tolerance is allowed', () => {
  const inside = Math.floor(baseline.drawCalls * (BUDGET_TOLERANCE - 0.01));
  const budget = createPerformanceBudget({ measured: { ...atBaseline, drawCalls: inside }, baseline, fps: 60 });
  assert.equal(budget.status, 'ok');
  assert.deepEqual(budget.over, []);
});

test('triangles trip it too, but actors and textures never do on their own', () => {
  const triangles = createPerformanceBudget({
    measured: { ...atBaseline, triangles: 2_000_000 },
    baseline,
    fps: 60,
  });
  assert.deepEqual(triangles.over, ['triangles']);

  const cast = createPerformanceBudget({
    measured: { ...atBaseline, actors: 400, mixers: 300, textures: 900 },
    baseline,
    fps: 60,
  });
  assert.equal(cast.status, 'ok', 'a bigger cast is reported, not treated as a regression');
  assert.equal(cast.ratios.actors, 10);
});

test('a low frame rate is over budget even with clean counters', () => {
  const budget = createPerformanceBudget({ measured: atBaseline, baseline, fps: 22 });
  assert.equal(budget.status, 'over');
  assert.deepEqual(budget.over, []);
  assert.equal(budgetPressure(budget).field, 'fps');
});

test('missing and non-finite counters read as zero rather than NaN', () => {
  const budget = createPerformanceBudget({
    measured: { drawCalls: undefined, triangles: null, textures: 'nope', mixers: NaN },
    baseline: { drawCalls: 100 },
    fps: null,
  });
  assert.deepEqual(budget.measured, { drawCalls: 0, triangles: 0, textures: 0, mixers: 0, actors: 0 });
  assert.equal(budget.status, 'ok');
  assert.equal(budget.fps, null);
});

test('a zero baseline field is left out of the ratios instead of dividing by zero', () => {
  const budget = createPerformanceBudget({
    measured: { drawCalls: 5, textures: 3 },
    baseline: { drawCalls: 0, textures: 10 },
    fps: 60,
  });
  assert.equal(budget.ratios.drawCalls, undefined);
  assert.equal(budget.ratios.textures, 0.3);
  assert.equal(budgetPressure(budget), null);
});
