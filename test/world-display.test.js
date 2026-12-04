import assert from 'node:assert/strict';
import test from 'node:test';
import { DISPLAY_PROFILES, displayLabel, effectiveDisplayProfile, engineProfileFor, normalizeDisplayProfile, uiScaleFor } from '../src/world/display.js';
import { PERFORMANCE_PROFILES } from '../src/world/game/engine.js';
import { createCareerSave } from '../src/world/save.js';

test('display profiles map to renderer profiles and TV has the biggest budget', () => {
  assert.equal(engineProfileFor('tv'), 'tv');
  assert.equal(engineProfileFor('desktop'), 'pc');
  assert.equal(engineProfileFor('mobile'), 'mobile');
  assert.equal(engineProfileFor('performance'), 'performance');
  assert.equal(engineProfileFor('auto', 'mobile'), 'mobile');
  assert.equal(engineProfileFor('auto', 'pc'), 'pc');
  assert.equal(engineProfileFor('auto', 'mobile-low'), 'mobile-low');
  assert.equal(engineProfileFor('auto', 'mobile-balanced'), 'mobile-balanced');
  assert.equal(engineProfileFor('auto', 'pc-high'), 'pc-high');
  assert.equal(engineProfileFor('auto', 'pc-ultra'), 'pc-ultra');
  assert.equal(engineProfileFor('mobile', 'pc-ultra'), 'pc-ultra', 'explicit graphics quality overrides the display ceiling');
  assert.equal(effectiveDisplayProfile('auto', 3840), 'tv');
  assert.equal(effectiveDisplayProfile('auto', 1280), 'desktop');
  assert.equal(effectiveDisplayProfile('desktop', 3840), 'desktop');
  assert.ok(PERFORMANCE_PROFILES.tv.drawDistance > PERFORMANCE_PROFILES.pc.drawDistance);
  assert.ok(PERFORMANCE_PROFILES.performance.drawDistance < PERFORMANCE_PROFILES.pc.drawDistance);
  assert.equal(PERFORMANCE_PROFILES.performance.frameRate, 30);
});

test('display settings normalize, label and scale safely', () => {
  assert.equal(normalizeDisplayProfile('tv'), 'tv');
  assert.equal(normalizeDisplayProfile('unknown'), 'auto');
  assert.equal(displayLabel('performance'), 'Performance');
  assert.equal(uiScaleFor('tv'), DISPLAY_PROFILES.tv.uiScale);
  assert.equal(uiScaleFor('tv', 1.3), 1.3);
  assert.equal(uiScaleFor('tv', 9), DISPLAY_PROFILES.tv.uiScale);
  assert.equal(uiScaleFor('mobile', 1.15), 1.15);
});

test('new careers persist display defaults without changing existing settings', () => {
  const created = createCareerSave({ profile: { id: 'p1', name: 'Ari', careerId: 'engineer' } });
  assert.equal(created.ok, true);
  assert.equal(created.save.settings.displayProfile, 'auto');
  assert.equal(created.save.settings.graphicsProfile, 'auto');
  assert.equal(created.save.settings.uiScale, 0);
  assert.equal(created.save.settings.weatherFx, true);
  assert.equal(created.save.settings.profile, 'auto');
});
