// Tests for TGG Character Studio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Character } from '../src/character.js';

import {
  FACE_CONTROLS,
  FACE_CONTROL_GROUPS,
  EXPRESSIONS,
  WARDROBE_CATEGORIES,
  WARDROBE_ITEMS,
  CHARACTER_PRESETS,
  CHARACTER_GLB_LIMITS,
  validateFaceWeight,
  blendExpressions,
  getWardrobeItemsByCategory,
  getWardrobeItem,
} from '../src/character-data.js';

// --- Face Controls -----------------------------------------------------------

test('24 face controls are defined with correct structure', () => {
  assert.equal(FACE_CONTROLS.length, 24);
  for (const control of FACE_CONTROLS) {
    assert.ok(control.id, 'control has id');
    assert.ok(control.label, 'control has label');
    assert.ok(control.group, 'control has group');
    assert.ok(typeof control.default === 'number', 'control has numeric default');
    assert.ok(typeof control.min === 'number', 'control has numeric min');
    assert.ok(typeof control.max === 'number', 'control has numeric max');
    assert.ok(control.min <= control.default && control.default <= control.max, `control ${control.id} default within range`);
  }
});

test('face control groups partition the 24 controls', () => {
  const allGrouped = [
    ...FACE_CONTROL_GROUPS.eyes,
    ...FACE_CONTROL_GROUPS.brows,
    ...FACE_CONTROL_GROUPS.mouth,
    ...FACE_CONTROL_GROUPS.jaw,
  ];
  assert.equal(allGrouped.length, 24);
  const ids = new Set(allGrouped.map(c => c.id));
  assert.equal(ids.size, 24);
});

test('eye group has 6 controls', () => {
  assert.equal(FACE_CONTROL_GROUPS.eyes.length, 6);
});

test('brow group has 4 controls', () => {
  assert.equal(FACE_CONTROL_GROUPS.brows.length, 4);
});

test('mouth group has 10 controls', () => {
  assert.equal(FACE_CONTROL_GROUPS.mouth.length, 10);
});

test('jaw group has 4 controls', () => {
  assert.equal(FACE_CONTROL_GROUPS.jaw.length, 4);
});

// --- Expressions -------------------------------------------------------------

test('expressions include neutral and 11 emotional states', () => {
  const expected = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'disgusted', 'fearful', 'contempt', 'confused', 'sleepy', 'excited', 'skeptical'];
  for (const name of expected) {
    assert.ok(EXPRESSIONS[name], `expression ${name} exists`);
    assert.ok(EXPRESSIONS[name].name, `expression ${name} has display name`);
    assert.ok(typeof EXPRESSIONS[name].weights === 'object', `expression ${name} has weights object`);
  }
});

test('neutral expression has empty weights', () => {
  assert.deepEqual(EXPRESSIONS.neutral.weights, {});
});

test('expression weights reference valid face control IDs', () => {
  const validIds = new Set(FACE_CONTROLS.map(c => c.id));
  for (const [name, expr] of Object.entries(EXPRESSIONS)) {
    for (const controlId of Object.keys(expr.weights)) {
      assert.ok(validIds.has(controlId), `expression ${name} references unknown control ${controlId}`);
    }
  }
});

// --- Wardrobe ----------------------------------------------------------------

test('8 wardrobe categories defined', () => {
  assert.equal(WARDROBE_CATEGORIES.length, 8);
  const expected = ['head', 'face', 'upperBody', 'lowerBody', 'feet', 'hands', 'accessories', 'outerwear'];
  for (const cat of expected) assert.ok(WARDROBE_CATEGORIES.includes(cat));
});

test('wardrobe items have required fields', () => {
  for (const [id, item] of Object.entries(WARDROBE_ITEMS)) {
    assert.equal(item.id, id);
    assert.ok(item.label, `${id} has label`);
    assert.ok(WARDROBE_CATEGORIES.includes(item.category), `${id} has valid category`);
    assert.ok(typeof item.colorable === 'boolean', `${id} has colorable flag`);
    if (item.colorable) assert.ok(typeof item.defaultColor === 'number', `${id} has defaultColor`);
  }
});

test('each category has a "none" option', () => {
  for (const category of WARDROBE_CATEGORIES) {
    const noneId = `${category}.none`;
    assert.ok(WARDROBE_ITEMS[noneId], `category ${category} has none option`);
    assert.equal(WARDROBE_ITEMS[noneId].meshName, null);
    assert.equal(WARDROBE_ITEMS[noneId].colorable, false);
  }
});

// --- Character Presets -------------------------------------------------------

test('character presets exist for main cast', () => {
  for (const name of ['local', 'maya', 'dante', 'tariq']) {
    assert.ok(CHARACTER_PRESETS[name], `preset ${name} exists`);
    const p = CHARACTER_PRESETS[name];
    assert.ok(p.name, `${name} has name`);
    assert.ok(Array.isArray(p.skinTone) && p.skinTone.length === 3, `${name} has skinTone`);
    assert.ok(Array.isArray(p.eyeColor) && p.eyeColor.length === 3, `${name} has eyeColor`);
    assert.ok(Array.isArray(p.hairColor) && p.hairColor.length === 3, `${name} has hairColor`);
    assert.ok(typeof p.facialHair === 'boolean', `${name} has facialHair`);
  }
});

// --- GLB Validation Limits ---------------------------------------------------

test('character GLB limits are character-specific', () => {
  assert.equal(CHARACTER_GLB_LIMITS.triangles, 50000);
  assert.equal(CHARACTER_GLB_LIMITS.materials, 12);
  assert.equal(CHARACTER_GLB_LIMITS.drawCalls, 20);
  assert.equal(CHARACTER_GLB_LIMITS.bytes, 8 * 1024 * 1024);
});

// --- Utility Functions -------------------------------------------------------

test('validateFaceWeight clamps to control range', () => {
  const result = validateFaceWeight('eyeBlinkLeft', 1.5);
  assert.equal(result.valid, true);
  assert.equal(result.clamped, 1);
  assert.equal(result.control.id, 'eyeBlinkLeft');

  const invalid = validateFaceWeight('nonexistent', 0.5);
  assert.equal(invalid.valid, false);
});

test('blendExpressions produces valid weights', () => {
  const base = {};
  for (const c of FACE_CONTROLS) base[c.id] = c.default;

  const happy = blendExpressions(base, 'happy', 1);
  assert.equal(happy.valid, true);
  assert.ok(happy.weights.mouthSmileLeft > 0.5);
  assert.ok(happy.weights.mouthSmileRight > 0.5);

  const neutral = blendExpressions(base, 'neutral', 1);
  assert.equal(neutral.valid, true);
  for (const c of FACE_CONTROLS) {
    assert.equal(neutral.weights[c.id], c.default);
  }

  const partial = blendExpressions(base, 'happy', 0.5);
  assert.equal(partial.valid, true);
  assert.ok(partial.weights.mouthSmileLeft > base.mouthSmileLeft);
  assert.ok(partial.weights.mouthSmileLeft < happy.weights.mouthSmileLeft);
});

test('getWardrobeItemsByCategory returns correct items', () => {
  const headItems = getWardrobeItemsByCategory('head');
  assert.ok(headItems.length >= 4);
  for (const item of headItems) assert.equal(item.category, 'head');

  const faceItems = getWardrobeItemsByCategory('face');
  assert.ok(faceItems.length >= 3);
});

test('getWardrobeItem returns item or null', () => {
  const item = getWardrobeItem('head.baseball-cap');
  assert.ok(item);
  assert.equal(item.id, 'head.baseball-cap');

  const missing = getWardrobeItem('nonexistent');
  assert.equal(missing, null);
});

test('Character.build is idempotent when the factory awaits constructor startup', async () => {
  const originalBuildProcedural = Character.prototype.buildProcedural;
  const originalApplyWardrobe = Character.prototype.applyWardrobe;
  const originalUpdateMorphTargets = Character.prototype.updateMorphTargets;
  let buildCount = 0;
  Character.prototype.buildProcedural = function () { buildCount += 1; };
  Character.prototype.applyWardrobe = function () {};
  Character.prototype.updateMorphTargets = function () {};
  try {
    const character = new Character();
    await character.build();
    await character.build();
    assert.equal(buildCount, 1);
    character.dispose();
  } finally {
    Character.prototype.buildProcedural = originalBuildProcedural;
    Character.prototype.applyWardrobe = originalApplyWardrobe;
    Character.prototype.updateMorphTargets = originalUpdateMorphTargets;
  }
});
