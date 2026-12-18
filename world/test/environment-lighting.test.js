import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENE_PMREM_SIGMA } from '../src/core/environment-lighting.js';

test('scene PMREM blur stays within Three r160’s 20-sample capture budget', () => {
  const samples = sigma => 1 + Math.floor(3 * sigma / (Math.PI / (2 * (256 - 1))));
  assert.ok(SCENE_PMREM_SIGMA > 0 && SCENE_PMREM_SIGMA <= 0.04);
  assert.ok(samples(SCENE_PMREM_SIGMA) <= 20);
  assert.equal(samples(0.06), 30);
});
