/** Wave 63 — W3-22/23, W3-39/41/42/43/44. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNeutralGrade, normalizeGrade, parseCubeLUT } from '../src/vfx/lut.js';
import { RENDER_LAYERS, captureRenderLayerSet, classifyRenderNode } from '../src/vfx/render-layers.js';
import { normalizeParticleExtras, validateParticleParams } from '../src/vfx/particles.js';
import { needsComposer } from '../src/core/post-fx-settings.js';

const cube = [
  'TITLE "Test LUT"',
  'LUT_3D_SIZE 2',
  '0 0 0', '1 0 0', '0 1 0', '1 1 0',
  '0 0 1', '1 0 1', '0 1 1', '1 1 1',
].join('\n');

test('W3-44 .cube parser accepts a 3D LUT and rejects malformed data', () => {
  const parsed = parseCubeLUT(cube);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.size, 2);
  assert.equal(parsed.data.length, 24);
  assert.equal(parsed.title, 'Test LUT');
  assert.equal(parseCubeLUT('LUT_1D_SIZE 16\n0 0 0').ok, false);
  assert.equal(parseCubeLUT('LUT_3D_SIZE 2\n0 0 0').ok, false);
});

test('W3-43 grade normalisation clamps and detects neutral values', () => {
  assert.equal(isNeutralGrade({}), true);
  const warm = normalizeGrade({ temperature: 4, saturation: -2, gain: [2, 1, 0.5] });
  assert.equal(warm.temperature, 1);
  assert.equal(warm.saturation, 0);
  assert.deepEqual(warm.gain, [2, 1, 0.5]);
});

test('W3-41/W3-42 render layers isolate roots and restore visibility', () => {
  const environment = { name: 'Environment', visible: true, userData: {}, isGroup: true };
  const character = { name: 'Nova', visible: true, userData: { characterInstance: {} } };
  const vfx = { name: 'Sparks', visible: true, userData: { vfx: {} }, isPoints: true };
  const captured = [];
  const result = captureRenderLayerSet({
    objects: [environment, character, vfx],
    capture: ({ transparent }) => {
      captured.push({ transparent, visible: [environment.visible, character.visible, vfx.visible] });
      return 'data:image/png;base64,AA==';
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.layers.length, RENDER_LAYERS.length);
  assert.equal(captured.length, RENDER_LAYERS.length);
  assert.deepEqual(captured[1].visible, [true, false, false]);
  assert.deepEqual(captured[2].visible, [false, true, false]);
  assert.deepEqual(captured[3].visible, [false, false, true]);
  assert.equal(captured.at(-1).transparent, true);
  assert.deepEqual([environment.visible, character.visible, vfx.visible], [true, true, true]);
  assert.equal(classifyRenderNode(character), 'character');
  assert.equal(classifyRenderNode(vfx), 'vfx');
});

test('W3-22/W3-23 particle collision and sprite sheet options validate', () => {
  const extras = normalizeParticleExtras({ collision: 1, collisionBounce: 5, spriteSheet: 1, sheetFrames: 8 });
  assert.equal(extras.collision, true);
  assert.equal(extras.collisionBounce, 1);
  assert.equal(extras.spriteSheet, true);
  assert.equal(extras.sheetFrames, 8);
  assert.equal(validateParticleParams({ collisionBounce: 0.4, sheetFrames: 4 }).ok, true);
  assert.equal(validateParticleParams({ sheetFrames: 3 }).ok, false);
});

test('W3-39/W3-43 DOF and grading require the composer', () => {
  assert.equal(needsComposer({ bloom: false, motionBlur: false, dof: true }), true);
  assert.equal(needsComposer({ bloom: false, motionBlur: false, colorGrade: true }), true);
  assert.equal(needsComposer({ bloom: false, motionBlur: false }), false);
});
