/**
 * Wave 17 — cinematic and battery profiles, frame cap and adaptive resolution.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import {
  ADAPTIVE_INTERVAL_MS,
  BASE_EXPOSURE,
  DEFAULT_BLOOM,
  RENDER_PROFILES,
  adaptivePixelRatioReport,
  applyRenderProfile,
  resolveRenderProfile,
  syncAdaptivePixelRatio,
} from '../src/create/render-profiles.js';
import { adaptivePixelRatio, clampPixelRatio, letterboxBars, shouldRenderFrame } from '../src/core/render-budget.js';

function fakeRenderer() {
  return {
    ratio: 1,
    shadowMap: { enabled: true, needsUpdate: false },
    toneMappingExposure: 1,
    setPixelRatio(value) {
      this.ratio = value;
    },
  };
}

beforeEach(() => {
  setupStudio();
  view.renderer = null;
  view.bloom = null;
});

test('cinematic profile carries exposure, bloom tuning and a 2.39:1 frame', () => {
  const profile = resolveRenderProfile('cinematic');
  assert.equal(profile.label, 'Cinematic · 2.39:1');
  assert.equal(profile.exposure, 1.18);
  assert.equal(profile.frame, 2.39);
  assert.equal(profile.adaptive, false);
  assert.deepEqual(profile.bloomSettings, { strength: 0.62, radius: 0.72, threshold: 0.82 });
  assert.equal(RENDER_PROFILES.cinematic.shadows, true);
});

test('letterbox bars follow the viewport ratio', () => {
  const wide = letterboxBars({ frame: 2.39, aspect: 16 / 9 });
  assert.equal(wide.visible, true);
  assert.ok(Math.abs(wide.fraction - (1 - (16 / 9) / 2.39) / 2) < 0.0002);
  const exact = letterboxBars({ frame: 2.39, aspect: 2.39 });
  assert.equal(exact.visible, false);
  assert.equal(exact.fraction, 0);
  const tall = letterboxBars({ frame: 2.39, aspect: 1 });
  assert.ok(tall.fraction > wide.fraction, 'a taller viewport needs taller bars');
  assert.equal(letterboxBars({ frame: 0, aspect: 1.5 }).visible, false);
});

test('battery profile caps the frame rate and drops the expensive passes', () => {
  const profile = resolveRenderProfile('battery');
  assert.equal(profile.pixelRatio, 0.75);
  assert.equal(profile.shadows, false);
  assert.equal(profile.bloom, false);
  assert.equal(profile.frameCap, 30);
  assert.equal(profile.shadowMapSize, 512);

  assert.equal(shouldRenderFrame(1000, 0, 30), true);
  assert.equal(shouldRenderFrame(1020, 1000, 30), false, '20 ms is faster than 30 fps');
  assert.equal(shouldRenderFrame(1034, 1000, 30), true);
  assert.equal(shouldRenderFrame(1001, 1000, 0), true, 'no cap always renders');
  assert.equal(shouldRenderFrame(1001, 1000, null), true);
});

test('applying the cinematic profile drives renderer exposure and settings', () => {
  const renderer = fakeRenderer();
  view.renderer = renderer;
  view.bloom = { strength: 0, radius: 0, threshold: 0 };

  const profile = applyRenderProfile('cinematic', { persist: false });
  assert.equal(profile.id, 'cinematic');
  assert.equal(renderer.toneMappingExposure, 1.18);
  assert.equal(renderer.ratio, 1, 'devicePixelRatio clamps the requested ratio in Node');
  assert.equal(renderer.shadowMap.enabled, true);
  assert.equal(app.settings.frame, 2.39);
  assert.equal(app.settings.frameCap, 0);
  assert.equal(app.settings.adaptivePixelRatio, false);
  assert.equal(view.bloom.strength, 0.62);
  assert.equal(view.bloom.radius, 0.72);
  assert.equal(view.bloom.threshold, 0.82);

  applyRenderProfile('desktop', { persist: false });
  assert.equal(renderer.toneMappingExposure, BASE_EXPOSURE);
  assert.equal(app.settings.frame, null);
  assert.equal(app.settings.frameCap, 0);
  assert.equal(app.settings.adaptivePixelRatio, true);
  assert.equal(renderer.shadowMap.enabled, true);
  assert.equal(view.bloom.strength, DEFAULT_BLOOM.strength);
  assert.equal(view.bloom.radius, DEFAULT_BLOOM.radius);
  assert.equal(view.bloom.threshold, DEFAULT_BLOOM.threshold);
});

test('battery profile applies the frame cap and low pixel ratio', () => {
  const renderer = fakeRenderer();
  view.renderer = renderer;
  applyRenderProfile('battery', { persist: false });
  assert.equal(app.settings.frameCap, 30);
  assert.equal(app.settings.pixelRatio, 0.75);
  assert.equal(renderer.shadowMap.enabled, false);
  assert.equal(app.settings.bloom, false);
  assert.equal(adaptivePixelRatioReport().frameCap, 30);
});

test('adaptivePixelRatio lowers slow frames and restores fast ones within limits', () => {
  assert.equal(adaptivePixelRatio({ current: 2, renderMs: 40, targetMs: 16.7 }), 1.9);
  assert.equal(adaptivePixelRatio({ current: 1.9, renderMs: 5, targetMs: 16.7 }), 2);
  assert.equal(adaptivePixelRatio({ current: 1.5, renderMs: 16, targetMs: 16.7 }), 1.5, 'deadband keeps the ratio');
  assert.equal(adaptivePixelRatio({ current: 0.5, renderMs: 80, targetMs: 16.7, min: 0.5 }), 0.5);
  assert.equal(adaptivePixelRatio({ current: 2, renderMs: 5, targetMs: 16.7, max: 2 }), 2);
  assert.equal(clampPixelRatio(2, 3), 2);
  assert.equal(clampPixelRatio(2, 1), 1);
  assert.equal(clampPixelRatio(0.75, undefined), 0.75);
});

test('syncAdaptivePixelRatio rate-limits renderer changes and reports state', () => {
  const renderer = fakeRenderer();
  view.renderer = renderer;
  applyRenderProfile('desktop', { persist: false });
  app.settings.pixelRatio = 2;
  assert.equal(adaptivePixelRatioReport().enabled, true);

  // Node has no devicePixelRatio, so the controller starts from a 1× clamp.
  const slow = syncAdaptivePixelRatio(40, { now: 10000 });
  assert.equal(slow.ratio, 0.9);
  assert.equal(renderer.ratio, 0.9);
  assert.equal(slow.measuredMs, 40);

  const throttled = syncAdaptivePixelRatio(5, { now: 10000 + ADAPTIVE_INTERVAL_MS - 1 });
  assert.equal(throttled.ratio, 0.9, 'changes are rate limited');

  const fast = syncAdaptivePixelRatio(5, { now: 10000 + ADAPTIVE_INTERVAL_MS });
  assert.equal(fast.ratio, 1);
  assert.equal(renderer.ratio, 1);

  app.settings.adaptivePixelRatio = false;
  const off = syncAdaptivePixelRatio(80, { now: 20000 });
  assert.equal(off.enabled, false);
  assert.equal(renderer.ratio, 1, 'a disabled controller leaves the renderer alone');
});

test('profile choice persists to preferences', () => {
  applyRenderProfile('cinematic');
  const stored = JSON.parse(localStorage.getItem('tggcu:settings:v1'));
  assert.equal(stored.renderProfile, 'cinematic');
  assert.equal(stored.frame, 2.39);
  assert.equal(stored.adaptivePixelRatio, false);
  assert.equal(stored.pixelRatio, 2);
});
