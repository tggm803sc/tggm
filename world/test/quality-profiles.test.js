/**
 * Quality profile budgets.
 *
 * The point of these tests is that the four profiles are actually different
 * budgets rather than four names for the same settings, that a phone gets a
 * phone budget, and that a caller cannot silently end up with `undefined` in a
 * renderer setting.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COST_DIRECTION,
  QUALITY_ORDER,
  QUALITY_PROFILES,
  detectQualityProfile,
  hintsFromEnvironment,
  isWellFormedProfile,
  resolveQualityProfile,
} from '../src/world/quality-profiles.js';

test('four profiles exist and every field is a number or a boolean', () => {
  for (const key of QUALITY_ORDER) {
    const profile = QUALITY_PROFILES[key];
    assert.ok(profile, `${key} exists`);
    assert.equal(profile.name, key);
    assert.ok(isWellFormedProfile(profile), `${key} has only finite numbers and booleans`);
    for (const [field, value] of Object.entries(profile)) {
      if (field === 'name') continue;
      assert.notEqual(value, undefined, `${key}.${field} is defined`);
    }
  }
  assert.equal(Object.keys(QUALITY_PROFILES).length, 4);
});

test('every numeric budget is strictly cheaper one step down the order', () => {
  const fields = Object.keys(COST_DIRECTION);
  for (let index = 0; index < QUALITY_ORDER.length - 1; index += 1) {
    const higher = QUALITY_PROFILES[QUALITY_ORDER[index]];
    const lower = QUALITY_PROFILES[QUALITY_ORDER[index + 1]];
    for (const field of fields) {
      const direction = COST_DIRECTION[field];
      const a = higher[field];
      const b = lower[field];
      assert.equal(typeof a, 'number', `${higher.name}.${field} is numeric`);
      assert.equal(typeof b, 'number', `${lower.name}.${field} is numeric`);
      if (direction === 'higher') {
        assert.ok(b < a, `${lower.name}.${field} (${b}) must be cheaper than ${higher.name}.${field} (${a})`);
      } else {
        assert.ok(b > a, `${lower.name}.${field} (${b}) must be cheaper than ${higher.name}.${field} (${a})`);
      }
    }
  }
});

test('every numeric profile field has a declared cost direction', () => {
  const numeric = Object.entries(QUALITY_PROFILES['pc-high'])
    .filter(([key, value]) => key !== 'name' && typeof value === 'number')
    .map(([key]) => key);
  for (const field of numeric) {
    assert.ok(COST_DIRECTION[field], `${field} declares a cost direction`);
  }
});

test('a phone-sized coarse-pointer device gets Mobile Low', () => {
  const detected = detectQualityProfile({
    renderer: 'Adreno (TM) 610',
    deviceMemory: 3,
    maxTouchPoints: 5,
    coarsePointer: true,
    viewportWidth: 390,
    viewportHeight: 844,
    hardwareConcurrency: 4,
  });
  assert.equal(detected, 'mobile-low');
});

test('a phone with a strong GPU gets Mobile Balanced, not PC', () => {
  const detected = detectQualityProfile({
    renderer: 'Apple M2',
    deviceMemory: 8,
    maxTouchPoints: 5,
    coarsePointer: true,
    viewportWidth: 430,
    viewportHeight: 932,
    hardwareConcurrency: 8,
  });
  assert.equal(detected, 'mobile-balanced');
});

test('a desktop discrete GPU gets PC Ultra and an unknown desktop gets PC High', () => {
  assert.equal(
    detectQualityProfile({
      renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11 vs_5_0 ps_5_0, D3D11)',
      deviceMemory: 16,
      maxTouchPoints: 0,
      coarsePointer: false,
      viewportWidth: 1920,
      viewportHeight: 1080,
      hardwareConcurrency: 16,
    }),
    'pc-ultra',
  );
  assert.equal(
    detectQualityProfile({ renderer: 'Mystery Adapter', viewportWidth: 1280, coarsePointer: false }),
    'pc-high',
  );
});

test('unknown or empty hints fall back safely instead of throwing', () => {
  assert.equal(detectQualityProfile(), 'pc-high');
  assert.equal(detectQualityProfile({}), 'pc-high');
  assert.equal(detectQualityProfile({ deviceMemory: 'lots', viewportWidth: 'wide' }), 'pc-high');
  assert.equal(detectQualityProfile({ renderer: null, coarsePointer: false }), 'pc-high');
  assert.equal(detectQualityProfile({ renderer: 'SwiftShader', viewportWidth: 1440 }), 'mobile-balanced');
});

test('an explicit override wins and an unknown override is ignored', () => {
  const ultra = resolveQualityProfile({ renderer: 'Adreno (TM) 610', coarsePointer: true, viewportWidth: 390 }, 'pc-ultra');
  assert.equal(ultra.profile.name, 'pc-ultra');
  assert.equal(ultra.source, 'override');

  const fallback = resolveQualityProfile({ renderer: 'Adreno (TM) 610', coarsePointer: true, viewportWidth: 390 }, 'ultra-mega');
  assert.equal(fallback.profile.name, 'mobile-low');
  assert.equal(fallback.source, 'detected');
  assert.match(fallback.reason, /unknown override/);

  const detected = resolveQualityProfile({ renderer: 'NVIDIA GeForce RTX 4070', viewportWidth: 1920 });
  assert.equal(detected.profile.name, 'pc-ultra');
  assert.equal(detected.source, 'detected');
});

test('hints can be read from a navigator-like environment', () => {
  const hints = hintsFromEnvironment({
    renderer: 'Adreno (TM) 620',
    deviceMemory: 4,
    maxTouchPoints: 5,
    hardwareConcurrency: 8,
    coarsePointer: true,
    viewportWidth: 412,
    viewportHeight: 915,
  });
  assert.equal(hints.renderer, 'Adreno (TM) 620');
  assert.equal(hints.viewportWidth, 412);
  assert.equal(detectQualityProfile(hints), 'mobile-low');
});
