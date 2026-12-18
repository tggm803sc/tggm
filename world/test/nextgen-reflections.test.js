import test from 'node:test';
import assert from 'node:assert/strict';
import { NEXTGEN_REFLECTOR_LIMIT, NextgenReflectionsPass, reflectionPlan, reflectionBufferSize } from '../src/world/game/nextgen-reflections.js';

const hotel = { settings:{id:'pc-high',detail:'high'}, optedIn:true, webgl2:true, halfFloat:true,
  constrained:false, qualityStep:0, wetness:0.8, surfaces:2 };

test('only high and opt-in Realistic settings with capable GPU and wet receivers allocate SSR', () => {
  assert.equal(reflectionPlan(hotel).enabled, true);
  for (const patch of [
    {settings:{id:'mobile-low',detail:'low',mobile:true}}, {settings:{id:'mobile-balanced',detail:'medium',mobile:true}},
    {optedIn:false}, {webgl2:false}, {halfFloat:false}, {constrained:true}, {qualityStep:1}, {surfaces:0}, {wetness:0},
  ]) assert.equal(reflectionPlan({...hotel,...patch}).enabled,false);
  assert.equal(reflectionPlan({...hotel,indoor:true,wetness:0}).enabled,true);
  assert.ok(reflectionPlan(hotel).opacity < 0.36);
});

test('SSR stays capped at a small auxiliary RT at any scene scale and orientation', () => {
  assert.equal(NEXTGEN_REFLECTOR_LIMIT,16);
  assert.deepEqual(reflectionBufferSize(3840,2160), [384,216]);
  assert.deepEqual(reflectionBufferSize(2160,3840), [216,384]);
  assert.deepEqual(reflectionBufferSize(800,600), [360,270]);
  assert.deepEqual(reflectionBufferSize(NaN,0), [1,1]);
});

test('disabled or configured pass is lazy until first live render', () => {
  const pass = new NextgenReflectionsPass(null,null,null);
  pass.configure([{}],reflectionPlan(hotel));
  assert.equal(pass.enabled,true);
  assert.equal(pass.enginePass,null);
  pass.configure([],reflectionPlan({...hotel,surfaces:0}));
  assert.equal(pass.enabled,false);
  pass.dispose();
});
