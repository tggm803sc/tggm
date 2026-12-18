import assert from 'node:assert/strict';
import test from 'node:test';
import { DepthTexture, PerspectiveCamera } from 'three';
import {
  canUseNextgenDof, createNextgenDofPass, nextgenBloomPolicy, nextgenFocusParams,
  NEXTGEN_DOF_MAX_PIXELS, tuneNextgenBloom,
} from '../src/world/game/nextgen-cinematic.js';

const desktop = {
  profile: 'pc-ultra', optedIn: true, webgl2: true, halfFloat: true, depthReady: true,
  width: 1920, height: 1080, focusDistance: 10,
};

test('DOF is opt-in on capable stable desktop with valid scene focus and depth', () => {
  assert.equal(canUseNextgenDof(desktop), true);
  assert.equal(canUseNextgenDof({ ...desktop, profile: 'pc-high' }), false);
  assert.equal(canUseNextgenDof({ ...desktop, profile: 'pc-high', realisticLighting: true }), true);
  for (const guard of [
    { profile: 'mobile-low' }, { profile: 'mobile-balanced' }, { profile: 'performance' },
    { optedIn: false }, { webgl2: false }, { halfFloat: false }, { depthReady: false },
    { reducedMotion: true }, { constrained: true }, { qualityStep: 2 }, { focusDistance: null },
    { focusDistance: '10' }, { focusDistance: 86 }, { width: NEXTGEN_DOF_MAX_PIXELS + 1, height: 1 },
  ]) assert.equal(canUseNextgenDof({ ...desktop, ...guard }), false, JSON.stringify(guard));
});

test('lens pass reuses borrowed depth and has a capped radius and balanced focus bands', () => {
  const camera = new PerspectiveCamera(45, 1, 0.3, 125);
  const depth = new DepthTexture(128, 64);
  let depthDisposed = 0;
  depth.addEventListener('dispose', () => { depthDisposed += 1; });
  const pass = createNextgenDofPass(camera, { depthTexture: depth });
  assert.equal(pass.enabled, false);
  assert.equal(pass.uniforms.tSceneDepth.value, depth);
  assert.equal(pass.uniforms.uDepthReady.value, 1);
  pass.setSize(1920, 1080);
  assert.equal(pass.uniforms.uRadius.value, 6);
  assert.deepEqual(pass.uniforms.uTexelSize.value.toArray(), [1 / 1920, 1 / 1080]);
  pass.setSize(160, 90);
  assert.equal(pass.uniforms.uRadius.value, 2.8);
  assert.equal(pass.setFocusDistance(-1), 1.3);
  assert.equal(pass.setFocusDistance(200), 85);
  assert.equal(pass.setFocusDistance(undefined), 12);
  assert.deepEqual(nextgenFocusParams(10), { focus: 10, band: 1.1, fade: 4.4 });
  pass.setDepthTexture(null);
  assert.equal(pass.uniforms.uDepthReady.value, 0);
  pass.dispose();
  assert.equal(depthDisposed, 0);
  depth.dispose();
  assert.equal(depthDisposed, 1);
});

test('bloom instead tunes the existing pass: subtle at all authored venue cues and zero on mobile', () => {
  const settings = { id: 'pc-ultra', post: true, bloom: 0.3 };
  const pass = { highPassUniforms: { smoothWidth: { value: 0.01 } } };
  const stage = tuneNextgenBloom(pass, { settings, sceneHint: 'stage' });
  const vehicle = nextgenBloomPolicy({ settings, sceneHint: 'vehicle' });
  const studio = nextgenBloomPolicy({ settings, sceneHint: 'studio' });
  assert.equal(stage.enabled, true);
  assert.equal(pass.enabled, true);
  assert.equal(pass.highPassUniforms.smoothWidth.value, 0.09);
  assert.ok(stage.radius > vehicle.radius);
  assert.ok(studio.strength > vehicle.strength && stage.strength > studio.strength);
  assert.equal(nextgenBloomPolicy({ settings, sceneHint: '__proto__' }).radius, 0.31);
  assert.ok(nextgenBloomPolicy({ settings, sceneHint: 'stage', reducedMotion: true }).strength < stage.strength);
  assert.equal(tuneNextgenBloom(pass, { settings, sceneHint: 'stage', enabled: false }).enabled, false);
  assert.equal(pass.enabled, false);
  assert.equal(pass.strength, 0);
  for (const id of ['mobile-low', 'mobile', 'mobile-balanced', 'performance']) {
    assert.equal(nextgenBloomPolicy({ settings: { ...settings, id }, sceneHint: 'stage' }).enabled, false);
  }
});
