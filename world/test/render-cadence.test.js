import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceRenderCadence, createRenderCadence, minimumProfileFps } from '../src/world/game/render-cadence.js';
import { adaptiveQuality } from '../src/world/game/engine.js';
import { createPerformanceBudget } from '../src/world/game/performance-budget.js';

for (const hz of [60, 90, 120]) {
  test(`30 Hz pacing preserves a full second of motion on a ${hz} Hz display`, () => {
    const state = createRenderCadence();
    let renders = 0, elapsed = 0;
    for (let i = 0; i < hz; i++) {
      const result = advanceRenderCadence(state, 1 / hz, 1 / 30);
      if (result.render) { renders++; elapsed += result.delta; }
    }
    assert.equal(renders, 30);
    assert.ok(Math.abs(elapsed - 1) < 1e-8);
  });
}

test('uncapped mode consumes every tick and stalls remain bounded', () => {
  const state = createRenderCadence();
  assert.deepEqual(advanceRenderCadence(state, 0.016), { render: true, delta: 0.016 });
  assert.deepEqual(advanceRenderCadence(state, 2, 1 / 30), { render: true, delta: 0.1 });
  assert.equal(state.pending, 0);
});

test('healthy capped mobile frames do not cause needless quality loss', () => {
  const targetFps = minimumProfileFps(30);
  assert.equal(targetFps, 27);
  assert.equal(minimumProfileFps(60), 45);
  assert.equal(adaptiveQuality({ fps: 30, targetFps }).scale, 1);
  assert.equal(adaptiveQuality({ fps: 29, targetFps }).scale, 1);
  assert.ok(adaptiveQuality({ fps: 18, targetFps }).scale < 1);
  assert.equal(createPerformanceBudget({ profile: 'mobile-balanced', fps: 30, targetFps, baseline: {} }).status, 'ok');
});

test('changing frame caps mid-route preserves pending simulation time', () => {
  const state = createRenderCadence();
  let consumed = 0;
  for (const hz of [30, 24, 60, 30]) {
    for (let i=0;i<119;i++) {
      const step = advanceRenderCadence(state, 1/120, 1/hz);
      if (step.render) consumed += step.delta;
    }
  }
  consumed += advanceRenderCadence(state, 0, 0).delta;
  assert.ok(Math.abs(consumed - 476/120) < 1e-8);
});