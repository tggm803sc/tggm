import test from 'node:test';
import assert from 'node:assert/strict';
import { beginHandoffPhases, observeFirstSceneRender, startHandoffPhase } from '../src/world/device-lab/handoff-phases.js';

test('off by default; aggregate known tags without leaking late phases into a later sample', () => {
  assert.equal(startHandoffPhase('load-scene'), null);
  let now = 0, reads = 0;
  const stop = beginHandoffPhases(() => { reads++; return now; });
  assert.equal(startHandoffPhase('untrusted-label'), null);
  assert.equal(reads, 0);
  const older = startHandoffPhase('attach-real-place:i77');
  for (const duration of [5, 18]) {
    const end = startHandoffPhase('load-scene');
    now += duration; end(); end();
  }
  assert.deepEqual(stop(), { 'load-scene': { count: 2, totalMs: 23, maxMs: 18 } });
  const next = beginHandoffPhases(() => now);
  older();
  assert.deepEqual(next(), {});
});

test('first scene render hook is inert outside capture and restores the original callback', () => {
  let now = 0, called = 0;
  const prior = function (x) { assert.equal(this, scene); called += x; };
  const scene = {onAfterRender: prior};
  observeFirstSceneRender(scene);
  assert.equal(scene.onAfterRender, prior);
  const stop = beginHandoffPhases(() => now);
  observeFirstSceneRender(scene);
  now = 27;
  scene.onAfterRender(3);
  assert.equal(scene.onAfterRender, prior);
  assert.equal(called, 3);
  assert.deepEqual(stop(), {'first-scene-render': {count: 1, totalMs: 27, maxMs: 27}});
});
