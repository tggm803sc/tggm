/**
 * Rendering profiles choose a device-safe pixel ratio and toggles at runtime.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import {
  RENDER_PROFILES,
  applyRenderProfile,
  recommendedRenderProfile,
  resolveRenderProfile,
} from '../src/create/render-profiles.js';
import { setupStudio } from '../test-support/studio-harness.js';

beforeEach(() => {
  setupStudio();
});

test('mobile and desktop recommendations use width and touch capability', () => {
  assert.equal(recommendedRenderProfile(390, true), 'mobile');
  assert.equal(recommendedRenderProfile(390, false), 'mobile');
  assert.equal(recommendedRenderProfile(1440, false), 'desktop');
  assert.equal(recommendedRenderProfile(1440, true), 'mobile');
});

test('profiles expose distinct pixel ratios and post-FX choices', () => {
  assert.equal(resolveRenderProfile('desktop').pixelRatio, RENDER_PROFILES.desktop.pixelRatio);
  assert.equal(resolveRenderProfile('balanced').pixelRatio, 1.5);
  assert.equal(resolveRenderProfile('mobile').shadows, false);
  assert.equal(resolveRenderProfile('mobile').bloom, false);
  assert.equal(resolveRenderProfile('unknown').id, 'desktop');
});

test('applying a profile updates persisted settings without a renderer', () => {
  const profile = applyRenderProfile('mobile', { persist: false });
  assert.equal(profile.id, 'mobile');
  assert.equal(app.settings.renderProfile, 'mobile');
  assert.equal(app.settings.pixelRatio, 1);
  assert.equal(app.settings.shadows, false);
  assert.equal(app.settings.bloom, false);
  const desktop = applyRenderProfile('desktop', { persist: false });
  assert.equal(desktop.shadowMapSize, 2048);
  assert.equal(app.settings.pixelRatio, 2);
  assert.equal(app.settings.shadows, true);
});
