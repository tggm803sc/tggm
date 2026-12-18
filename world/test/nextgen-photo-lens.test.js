import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import {
  createNextgenDofPass, nextgenFocusParams, normalizePhotoLens, canUseNextgenDof,
} from '../src/world/game/nextgen-cinematic.js';
import { PHOTO_FILTERS } from '../src/world/ui/photo-mode.js';

test('the temporary photo lens clamps focus and sharp-band thickness independently', () => {
  assert.deepEqual(normalizePhotoLens({ enabled:true, focus:999, thickness:-4 }), {
    enabled:true, focus:85, thickness:.3,
  });
  assert.deepEqual(normalizePhotoLens({ enabled:1, focus:Infinity, thickness:NaN }), {
    enabled:false, focus:4, thickness:1.6,
  });
  const pass = createNextgenDofPass(new PerspectiveCamera(45,1,.1,300));
  pass.setFocusDistance(5, 3.4);
  assert.equal(pass.uniforms.uFocus.value, 5);
  assert.equal(pass.uniforms.uFocusBand.value, 1.7);
  pass.setFocusDistance(10, 1);
  assert.equal(pass.uniforms.uFocus.value, 10);
  assert.equal(pass.uniforms.uFocusBand.value, .5);
  assert.deepEqual(nextgenFocusParams(10), { focus:10, band:1.1, fade:4.4 });
  pass.dispose();
});

test('real photo blur retains desktop opt-in and never allocates for Mobile Low', () => {
  const desktop = {
    optedIn:true, realisticLighting:true, webgl2:true, halfFloat:true, depthReady:true,
    profile:'pc-high', focusDistance:4, width:1280, height:720,
  };
  assert.equal(canUseNextgenDof(desktop), true);
  assert.equal(canUseNextgenDof({ ...desktop, profile:'mobile-low' }), false);
  assert.equal(canUseNextgenDof({ ...desktop, constrained:true }), false);
  assert.equal(canUseNextgenDof({ ...desktop, depthReady:false }), false);
  assert.equal(canUseNextgenDof({ ...desktop, optedIn:false }), false);
});

test('the original four filter shortcuts stay ordered and new TGG grades append', () => {
  assert.deepEqual(PHOTO_FILTERS.map(({ id }) => id), ['natural','gold','noir','chrome','sunset','dusk']);
  assert.equal(PHOTO_FILTERS[0].css, 'none');
  assert.equal(new Set(PHOTO_FILTERS.map(({ css }) => css)).size, PHOTO_FILTERS.length);
});
