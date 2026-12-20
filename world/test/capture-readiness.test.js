import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CINEMATIC_FINAL_VIEWPORT,
  captureReadinessPlan,
  isCinematicFinalViewport,
} from '../tools/tgg-browser/src/capture-readiness.mjs';

test('1440x900 cinematic capture waits for WebGL paint frames only', () => {
  assert.equal(isCinematicFinalViewport(CINEMATIC_FINAL_VIEWPORT), true);

  const plan = captureReadinessPlan(CINEMATIC_FINAL_VIEWPORT);
  assert.equal(plan.frameCount, 3);
  assert.equal(plan.waitForFonts, false);
  assert.equal(plan.waitForNetworkIdle, false);
  assert.ok(plan.timeoutMs > 0 && plan.timeoutMs < 45000);
});

test('the cinematic final capture guard does not apply to other viewports', () => {
  assert.equal(isCinematicFinalViewport({ width: 390, height: 844 }), false);
  assert.equal(isCinematicFinalViewport({ width: 1280, height: 900 }), false);

  const plan = captureReadinessPlan({ width: 390, height: 844 });
  assert.equal(plan.frameCount, 2);
});
