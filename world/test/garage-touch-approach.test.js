import test from 'node:test';
import assert from 'node:assert/strict';
import {garageApproachReach} from '../scripts/lib/garage-touch-approach.mjs';
const hudAxis = reach => Math.max(0,(reach / .38 - .18) / .82);
test('doorway approach slows only near the target and remains above the HUD dead zone', () => {
  assert.equal(garageApproachReach(3), .28);
  assert.equal(garageApproachReach(1.1), .28);
  assert.ok(garageApproachReach(.25) < garageApproachReach(.5));
  assert.ok(garageApproachReach(.5) < garageApproachReach(1));
  assert.ok(hudAxis(garageApproachReach(.25)) >= .22);
  assert.ok(hudAxis(garageApproachReach(.25)) < hudAxis(.28) / 2);
  assert.equal(garageApproachReach(NaN),0);
});
