import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, ShaderLib } from 'three';
import { bindOpeningSurface, OPENING_DETAIL } from '../src/world/game/opening-character-pbr.js';

test('opening detail is figure-local and keeps the original wardrobe compile hook', () => {
  const shared = new MeshStandardMaterial();
  const own = shared.clone();
  own.onBeforeCompile = shader => { shader.uniforms.wardrobe = { value: 1 }; };
  const look = bindOpeningSurface(own,'bespoke',false);
  const testShader = { ...ShaderLib.standard, uniforms:{} };
  own.onBeforeCompile(testShader);
  assert.equal(testShader.uniforms.wardrobe.value,1);
  assert.equal(testShader.uniforms.tggOpeningDetail.value,0);
  look.setEnabled(true);
  assert.equal(testShader.uniforms.tggOpeningDetail.value,OPENING_DETAIL.bespoke);
  look.setEnabled(false);
  assert.equal(testShader.uniforms.tggOpeningDetail.value,0);
  assert.match(own.customProgramCacheKey(), /chester-opening-pbr/);
  assert.doesNotMatch(shared.customProgramCacheKey(), /chester-opening-pbr/);
  assert.match(testShader.fragmentShader,/tggOpeningWeave/);
  assert.match(testShader.fragmentShader,/roughnessFactor = mix/);
  assert.match(testShader.vertexShader,/tggOpeningBind = position/);
});
