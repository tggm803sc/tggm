/**
 * Android frame-loop policies.
 *
 * These tests cover the contract the engine and session rely on: the exports
 * exist, the draw-call budget uses the scene that is actually attached, each
 * lever changes a value the renderer reads, and the rain overlay has
 * hysteresis instead of a single flickering threshold.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DRAW_CALL_BUDGETS,
  DRAW_CALL_LEVERS,
  MEMORY_BUDGETS,
  drawCallBudgetFor,
  drawCallPolicy,
  weatherOverlayPolicy,
  memoryPolicy,
  memoryBudgetFor,
  estimateTextureBytes,
  WEATHER_OVERLAY_POLICY,
} from '../src/world/game/android-performance.js';

const MOBILE = { id: 'mobile', name: 'mobile-balanced', mobile: true };
const DESKTOP = { id: 'pc', name: 'pc-high', mobile: false };

test('the frame loop can import both policies by name', () => {
  assert.equal(typeof drawCallPolicy, 'function');
  assert.equal(typeof weatherOverlayPolicy, 'function');
});

test('the budget follows the scene that is attached', () => {
  assert.equal(drawCallBudgetFor('scene-district', MOBILE), DRAW_CALL_BUDGETS['scene-district'].mobile);
  assert.equal(drawCallBudgetFor('scene-district', DESKTOP), DRAW_CALL_BUDGETS['scene-district'].desktop);
  assert.equal(drawCallBudgetFor('scene-corridor', MOBILE), DRAW_CALL_BUDGETS['scene-corridor'].mobile);
  assert.equal(drawCallBudgetFor('unknown-scene', MOBILE), DRAW_CALL_BUDGETS.default.mobile);
  // The district is the expensive scene, so its cap is the highest one.
  assert.ok(DRAW_CALL_BUDGETS['scene-district'].mobile > DRAW_CALL_BUDGETS['scene-corridor'].mobile);
});

test('an unknown profile is treated as a desktop so a phone never inherits the loose cap', () => {
  assert.equal(drawCallBudgetFor('scene-district', {}), DRAW_CALL_BUDGETS['scene-district'].desktop);
  assert.equal(drawCallBudgetFor('scene-district', MOBILE), DRAW_CALL_BUDGETS['scene-district'].mobile);
});

test('a scene inside its budget spends nothing', () => {
  const next = drawCallPolicy({ sceneId: 'scene-corridor', calls: 100, profile: MOBILE });
  assert.equal(next.over, false);
  assert.equal(next.lever, null);
  assert.equal(next.exhausted, false);
});

test('the levers are spent in order and only once each', () => {
  const spent = [];
  const seen = [];
  for (let i = 0; i < 6; i += 1) {
    const next = drawCallPolicy({ sceneId: 'scene-corridor', calls: 400, profile: MOBILE, spent });
    if (!next.lever) break;
    seen.push(next.lever);
    spent.push(next.lever);
  }
  assert.deepEqual(seen, [...DRAW_CALL_LEVERS]);
  const end = drawCallPolicy({ sceneId: 'scene-corridor', calls: 400, profile: MOBILE, spent });
  assert.equal(end.lever, null);
  assert.equal(end.exhausted, true);
});

test('every lever changes the value the renderer reads for it', () => {
  const shadow = drawCallPolicy({ sceneId: 'scene-corridor', calls: 400, profile: MOBILE, shadowMapSize: 1024 });
  assert.equal(shadow.lever, 'shadowMapSize');
  assert.equal(shadow.shadowMapSize, 512);

  const post = drawCallPolicy({ sceneId: 'scene-corridor', calls: 400, profile: MOBILE, spent: ['shadowMapSize'], post: true });
  assert.equal(post.lever, 'post');
  assert.equal(post.post, false);

  const distance = drawCallPolicy({ sceneId: 'scene-corridor', calls: 400, profile: MOBILE, spent: ['shadowMapSize', 'post'] });
  assert.equal(distance.lever, 'drawDistance');
  assert.equal(distance.distanceScale, 0.8);

  const scale = drawCallPolicy({ sceneId: 'scene-corridor', calls: 400, profile: MOBILE, spent: ['shadowMapSize', 'post', 'drawDistance'] });
  assert.equal(scale.lever, 'renderScale');
  assert.equal(scale.renderScale, 0.9);
});

test('no lever takes a phone below its floor', () => {
  const distance = drawCallPolicy({
    sceneId: 'scene-corridor', calls: 400, profile: MOBILE,
    spent: ['shadowMapSize', 'post'], distanceScale: 0.65,
  });
  assert.equal(distance.distanceScale, 0.6);

  const scale = drawCallPolicy({
    sceneId: 'scene-corridor', calls: 400, profile: MOBILE,
    spent: ['shadowMapSize', 'post', 'drawDistance'], renderScale: 0.75,
  });
  assert.equal(scale.renderScale, 0.75);

  const shadow = drawCallPolicy({ sceneId: 'scene-corridor', calls: 400, profile: MOBILE, shadowMapSize: 256 });
  assert.equal(shadow.shadowMapSize, 256);
});

test('the prop density lever is gone, because builders read it before a frame exists', () => {
  assert.equal(DRAW_CALL_LEVERS.includes('propDensity'), false);
  const next = drawCallPolicy({ sceneId: 'scene-corridor', calls: 400, profile: MOBILE, spent: DRAW_CALL_LEVERS });
  assert.equal(Object.hasOwn(next, 'propDensity'), false);
});

test('the rain overlay needs a frame time before it decides', () => {
  const idle = weatherOverlayPolicy({ frameMs: 0, mobile: true, visible: true });
  assert.equal(idle.visible, true);
  assert.equal(idle.reason, 'no sample');
});

test('the rain overlay has hysteresis on a phone', () => {
  const limits = WEATHER_OVERLAY_POLICY.mobile;
  const off = weatherOverlayPolicy({ frameMs: limits.offAboveMs + 2, mobile: true, visible: true });
  assert.equal(off.visible, false);
  // Just under the off line, and above the on line: hold the current state.
  const hold = weatherOverlayPolicy({ frameMs: limits.offAboveMs - 1, mobile: true, visible: false });
  assert.equal(hold.visible, false);
  assert.equal(hold.reason, 'hold');
  const back = weatherOverlayPolicy({ frameMs: limits.onBelowMs - 1, mobile: true, visible: false });
  assert.equal(back.visible, true);
});

test('the desktop overlay tolerates slower frames than the phone', () => {
  const ms = 32;
  assert.equal(weatherOverlayPolicy({ frameMs: ms, mobile: true, visible: true }).visible, false);
  assert.equal(weatherOverlayPolicy({ frameMs: ms, mobile: false, visible: true }).visible, true);
});

test('memory ceilings name the lever that is over', () => {
  const budget = memoryBudgetFor(MOBILE);
  assert.equal(budget, MEMORY_BUDGETS['mobile-balanced']);
  const over = memoryPolicy({ profile: MOBILE, textures: budget.maxTextures + 1 });
  assert.equal(over.lever, 'textureTier');
  assert.equal(over.over, true);
  const fine = memoryPolicy({ profile: MOBILE, textures: 4, geometries: 8 });
  assert.equal(fine.lever, null);
  assert.equal(estimateTextureBytes(256), Math.round(256 * 256 * 4 * (4 / 3)));
});

test('a spent Android road-distance rung is actual I-77-only visibility, not a new profile default',async()=>{
 const {corridorDrawDistanceScale,drawCallPolicy}=await import('../src/world/game/android-performance.js');
 const mobile={mobile:true};
 const below=drawCallPolicy({sceneId:'scene-corridor',profile:mobile,calls:170,spent:['shadowMapSize','post']});
 const above=drawCallPolicy({sceneId:'scene-corridor',profile:mobile,calls:171,spent:['shadowMapSize','post']});
 assert.equal(below.lever,null);
 assert.equal(above.lever,'drawDistance');
 assert.equal(corridorDrawDistanceScale('scene-corridor',true,below.distanceScale),1);
 assert.equal(corridorDrawDistanceScale('scene-corridor',true,above.distanceScale),0.8);
 assert.equal(corridorDrawDistanceScale('scene-corridor',false,above.distanceScale),1);
 for(const scene of ['scene-family-home','scene-apartments','scene-neighborhood']) assert.equal(corridorDrawDistanceScale(scene,true,above.distanceScale),1);
});
