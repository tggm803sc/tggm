import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAndroidRenderProfile } from '../src/world/game/android-performance.js';
import { effectivePixelRatio, PERFORMANCE_PROFILES } from '../src/world/game/engine.js';

test('weak mobile GPUs get the same active budgets in current and legacy profiles', () => {
  for (const id of ['mobile', 'mobile-balanced', 'performance', 'mobile-low']) {
    const source = PERFORMANCE_PROFILES[id];
    const applied = applyAndroidRenderProfile(source, true);
    assert.equal(applied.id, id);
    assert.equal(applied.post, false);
    assert.equal(applied.ao, false);
    assert.equal(applied.bloom, 0);
    assert.ok(applied.shadowMapSize < source.shadowMapSize);
    assert.ok(applied.drawDistance <= source.drawDistance);
    assert.ok(applied.dynamicLights <= source.dynamicLights);
    assert.ok(effectivePixelRatio({ native: 2, ...applied }) < effectivePixelRatio({ native: 2, ...source }));
    assert.equal(applyAndroidRenderProfile(source, false), source);
  }
  assert.equal(applyAndroidRenderProfile(PERFORMANCE_PROFILES['pc-high'], true), PERFORMANCE_PROFILES['pc-high']);
});
