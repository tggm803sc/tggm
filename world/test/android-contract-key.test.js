/**
 * The Android contract is keyed by quality-profile id (`mobile-low`,
 * `mobile-balanced`). A shipped profile also carries a display `label`, and an
 * older caller carried a `name`. When the lookup used `name` first, any such
 * profile missed every key, so a weak phone kept the desktop cost after a
 * profile switch: the caps were never applied.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANDROID_CONTRACT, applyAndroidContract } from '../src/world/game/android-performance.js';

const shipped = (extra = {}) => ({
  id: 'mobile-low',
  label: 'Mobile · Performance',
  name: 'Mobile · Performance',
  pixelRatio: 2,
  renderScale: 0.7,
  shadowMapSize: 1024,
  shadowExtent: 58,
  drawDistance: 220,
  dynamicLights: 4,
  anisotropy: 8,
  post: true,
  reflections: true,
  ao: true,
  bloom: 0.4,
  ...extra,
});

test('a shipped profile with a display name still gets the id contract', () => {
  const capped = applyAndroidContract(shipped(), true);
  const contract = ANDROID_CONTRACT['mobile-low'];
  assert.equal(capped.pixelRatio, contract.pixelRatioCap);
  assert.equal(capped.post, contract.postProcessing);
  assert.equal(capped.drawDistance, Math.min(220, contract.drawDistance));
  assert.equal(capped.dynamicLights, contract.maxDynamicLights);
  assert.equal(capped.name, 'Mobile · Performance', 'the display name is left alone');
});

test('a legacy profile with only a name keeps working', () => {
  const capped = applyAndroidContract({ name: 'mobile-low', pixelRatio: 3, drawDistance: 300 }, true);
  // A profile with no id returns the raw contract fields under its own name.
  assert.equal(capped.pixelRatioCap, ANDROID_CONTRACT['mobile-low'].pixelRatioCap);
  assert.equal(capped.name, 'mobile-low-android');
});

test('a strong device is returned untouched', () => {
  const profile = shipped();
  assert.equal(applyAndroidContract(profile, false), profile);
});

test('a profile with no known contract is returned untouched', () => {
  const profile = shipped({ id: 'pc-high', name: 'pc-high', label: 'PC · High' });
  assert.equal(applyAndroidContract(profile, true), profile);
});
