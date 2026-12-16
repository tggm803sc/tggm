import assert from 'node:assert/strict';
import test from 'node:test';
import { engineProfileFor } from '../src/world/display.js';
import { usesReducedNightEnvironment, applyAndroidContract } from '../src/world/game/android-performance.js';

test('Performance display keeps the Mobile Low nighttime probe after Android caps', () => {
  const id = engineProfileFor('performance');
  assert.equal(id, 'performance');
  const settings = applyAndroidContract({ id, mobile: true }, true);
  assert.equal(settings.id, id);
  assert.equal(usesReducedNightEnvironment('night', settings), true);
});

test('only Mobile Low nighttime rendering selects the smaller probe', () => {
  assert.equal(usesReducedNightEnvironment('night', {id: 'mobile-low', mobile: true}), true);
  for (const id of ['mobile', 'mobile-balanced', 'pc-high', 'pc-ultra', 'tv']) {
    assert.equal(usesReducedNightEnvironment('night', {id, mobile: id.startsWith('mobile')}), false);
  }
  for (const mode of ['day', 'dusk']) {
    assert.equal(usesReducedNightEnvironment(mode, {id: 'performance', mobile: true}), false);
  }
  assert.equal(usesReducedNightEnvironment('night', {id: 'performance', mobile: false}), false);
});
