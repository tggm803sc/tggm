/**
 * Wave 23 — scene complexity budget presets (W2-50).
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { addPrimitive } from '../src/create/primitives.js';
import { addLight } from '../src/create/lights.js';
import { drawCallBudget } from '../src/core/draw-budget.js';
import { sceneDrawReport } from '../src/create/draw-budget.js';
import {
  COMPLEXITY_PRESETS,
  COMPLEXITY_PROFILE_PRESETS,
  gradeComplexity,
  resolveComplexityPreset,
  sceneComplexity,
  setComplexityPreset,
} from '../src/create/complexity.js';

beforeEach(() => {
  setupStudio();
});

test('presets are frozen named content budgets covering every render profile', () => {
  assert.equal(Object.isFrozen(COMPLEXITY_PRESETS), true);
  assert.deepEqual(Object.keys(COMPLEXITY_PRESETS), ['showcase', 'production', 'mobile', 'draft']);
  assert.deepEqual(COMPLEXITY_PROFILE_PRESETS, {
    desktop: 'showcase',
    balanced: 'production',
    mobile: 'mobile',
    cinematic: 'showcase',
    battery: 'draft',
  });
  const limits = Object.values(COMPLEXITY_PRESETS).map((preset) => preset.limits);
  limits.forEach((entry) => {
    assert.deepEqual(Object.keys(entry), ['triangles', 'meshes', 'lights', 'textures']);
    Object.values(entry).forEach((value) => assert.ok(value > 0));
  });
  assert.ok(limits[0].triangles > limits[1].triangles, 'showcase is looser than production');
  assert.ok(limits[1].triangles > limits[2].triangles, 'production is looser than mobile');
  assert.ok(limits[2].triangles > limits[3].triangles, 'mobile is looser than draft');
});

test('auto follows the render profile and explicit names win', () => {
  assert.equal(resolveComplexityPreset('auto', 'mobile').id, 'mobile');
  assert.equal(resolveComplexityPreset('auto', 'battery').id, 'draft');
  assert.equal(resolveComplexityPreset('auto', 'cinematic').id, 'showcase');
  assert.equal(resolveComplexityPreset('production', 'mobile').id, 'production');
  assert.equal(resolveComplexityPreset('nonsense', 'desktop').id, 'showcase');
  assert.equal(resolveComplexityPreset('auto', 'unknown').id, 'showcase');
});

test('grading reports every metric and grades the worst one', () => {
  const report = gradeComplexity(
    { triangles: 240_000, meshes: 10, lights: 2, textures: 5, drawCalls: 100 },
    { preset: 'mobile', profile: 'mobile' },
  );
  assert.equal(report.preset, 'mobile');
  assert.equal(report.presetLabel, 'Mobile');
  assert.deepEqual(Object.keys(report.metrics), ['triangles', 'meshes', 'lights', 'textures', 'drawCalls']);
  assert.equal(report.metrics.triangles.level, 'over');
  assert.equal(report.metrics.meshes.level, 'ok');
  assert.equal(report.metrics.meshes.ratio, 0.03);
  assert.equal(report.metrics.drawCalls.limit, 320);
  assert.equal(report.level, 'over');
  assert.equal(report.ratio, 1.09);
  assert.equal(report.warnings.length, 1);
  assert.equal(report.warnings[0], 'Triangles exceed the Mobile budget (240,000/220,000).');
});

test('near and ok levels use the documented thresholds', () => {
  const near = gradeComplexity({ triangles: 176_000 }, { preset: 'mobile' });
  assert.equal(near.metrics.triangles.ratio, 0.8);
  assert.equal(near.metrics.triangles.level, 'near');
  assert.equal(near.level, 'near');
  assert.equal(near.warnings[0], 'Triangles are near the Mobile budget (176,000/220,000).');

  const ok = gradeComplexity({ triangles: 1000, meshes: 2 }, { preset: 'showcase' });
  assert.equal(ok.level, 'ok');
  assert.deepEqual(ok.warnings, []);
});

test('the draw-call limit comes only from the render profile, including cinematic', () => {
  assert.equal(drawCallBudget('cinematic'), 1500);
  const graded = gradeComplexity({ drawCalls: 900 }, { preset: 'draft', profile: 'cinematic' });
  assert.equal(graded.limits.drawCalls, 1500, 'the preset does not override the profile budget');
  assert.equal(graded.metrics.drawCalls.limit, 1500);
  assert.equal(graded.metrics.drawCalls.level, 'ok');

  app.settings.renderProfile = 'cinematic';
  view.renderer = { info: { render: { calls: 900, triangles: 1000 } } };
  view.drawMeter = { report: () => ({ calls: 900, average: 900, peak: 900, samples: 1 }) };
  const live = sceneComplexity();
  assert.equal(live.preset, 'showcase');
  assert.equal(live.metrics.drawCalls.limit, 1500);
  assert.equal(live.metrics.drawCalls.limit, sceneDrawReport().budget, 'the panel and the draw meter share one ceiling');
  assert.equal(live.metrics.drawCalls.limit, live.limits.drawCalls);
});

test('sceneComplexity counts the live graph and honours a preset argument', () => {
  app.settings.renderProfile = 'desktop';
  addPrimitive('sphere', { name: 'Budget Sphere' });
  addLight('point', { name: 'Budget Light' });

  const auto = sceneComplexity();
  assert.equal(auto.preset, 'showcase');
  assert.ok(auto.meshes >= 1);
  assert.ok(auto.triangles > 0);
  assert.ok(auto.lights >= 1);
  assert.equal(typeof auto.textures, 'number');
  assert.equal(auto.metrics.drawCalls, undefined, 'no draw-call metric without a renderer');

  const draft = sceneComplexity({ preset: 'draft' });
  assert.equal(draft.preset, 'draft');
  assert.equal(draft.metrics.triangles.value, draft.triangles);
  assert.ok(draft.limits.triangles < auto.limits.triangles);
});

test('setComplexityPreset persists the choice and auto still follows the profile', () => {
  const resolved = setComplexityPreset('mobile');
  assert.equal(resolved.id, 'mobile');
  assert.equal(app.settings.complexityPreset, 'mobile');
  assert.equal(sceneComplexity().preset, 'mobile');

  app.settings.renderProfile = 'battery';
  setComplexityPreset('auto');
  assert.equal(app.settings.complexityPreset, 'auto');
  assert.equal(sceneComplexity().preset, 'draft');

  setComplexityPreset('bogus');
  assert.equal(app.settings.complexityPreset, 'auto');
  assert.equal(sceneComplexity().preset, 'draft');
});

test('draw calls are graded against the active profile budget', () => {
  app.settings.renderProfile = 'mobile';
  view.renderer = { info: { render: { calls: 900, triangles: 1000 } } };
  view.drawMeter = { report: () => ({ calls: 900, average: 880, peak: 940, samples: 12 }) };

  const report = sceneComplexity({ preset: 'mobile' });
  assert.equal(report.metrics.drawCalls.value, 900);
  assert.equal(report.metrics.drawCalls.limit, 320);
  assert.equal(report.metrics.drawCalls.level, 'over');
  assert.equal(report.level, 'over');
  assert.ok(report.warnings.some((warning) => warning.includes('Draw calls exceed the mobile draw budget (900/320).')));
});
