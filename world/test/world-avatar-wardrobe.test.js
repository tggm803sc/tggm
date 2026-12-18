/**
 * TGG Avatar Studio — wardrobe slots.
 *
 * A look is appearance only. These tests pin the two properties that matter for
 * a live career: saving a look can never alter progression, and putting a look
 * back on a save can never alter any key it does not own.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  APPEARANCE_FIELDS,
  WARDROBE_FORMAT,
  WARDROBE_SLOTS,
  activeSlot,
  captureAppearance,
  clearLook,
  defaultWardrobe,
  loadLook,
  normaliseWardrobe,
  saveLook,
  setActiveSlot,
  wardrobeFromSave,
  wardrobeToSave,
} from '../src/world/avatar/wardrobe.js';

const appearance = (overrides = {}) => ({
  name: 'Buffy',
  identityId: 'studio-2026',
  bodyType: 'athletic',
  skin: 'umber',
  hair: 'fade',
  hairColor: 'black',
  outfit: 'street',
  accessory: 'none',
  face: 'oval',
  eyes: 'brown',
  brow: 'straight',
  facialHair: 'clean',
  skinFinish: 'satin',
  faceRig: { jawWidth: 1.05, noseWidth: 0.94 },
  heightScale: 1.02,
  buildScale: 0.98,
  ...overrides,
});

const careerSave = () => ({
  format: 'tgg-world-save',
  version: 1,
  slot: 'slot-1',
  profile: { id: 'profile-1', name: 'Buffy', avatar: appearance(), careerId: 'producer' },
  progress: { level: 4, xp: 910, missionsCompleted: ['m6-01-airport-freight'] },
  world: { day: 3, hour: 22, career: { careerId: 'producer', gigs: 12 } },
  modified: 1700000000000,
});

test('a fresh wardrobe has three empty, stably identified slots', () => {
  const wardrobe = defaultWardrobe();
  assert.equal(wardrobe.format, WARDROBE_FORMAT);
  assert.equal(wardrobe.slots.length, WARDROBE_SLOTS);
  assert.deepEqual(
    wardrobe.slots.map((slot) => slot.id),
    ['look-1', 'look-2', 'look-3'],
  );
  wardrobe.slots.forEach((slot) => {
    assert.equal(slot.empty, true);
    assert.equal(slot.appearance, null);
    assert.equal(slot.updatedAt, null);
  });
});

test('save then load round-trips the appearance', () => {
  const saved = saveLook(defaultWardrobe(), 'look-2', appearance(), { label: 'Vault night', now: 5 });
  const loaded = loadLook(saved, 'look-2');
  assert.ok(loaded);
  assert.equal(loaded.label, 'Vault night');
  assert.deepEqual(loaded.appearance, appearance());
  assert.equal(activeSlot(saved).id, 'look-2');
});

test('saving and clearing never mutate the wardrobe passed in', () => {
  const before = defaultWardrobe();
  const snapshot = JSON.stringify(before);
  const saved = saveLook(before, 'look-1', appearance());
  assert.equal(JSON.stringify(before), snapshot, 'saveLook mutated its input');
  assert.notEqual(saved, before);

  const savedSnapshot = JSON.stringify(saved);
  const cleared = clearLook(saved, 'look-1');
  assert.equal(JSON.stringify(saved), savedSnapshot, 'clearLook mutated its input');
  assert.equal(loadLook(cleared, 'look-1'), null);
  assert.notEqual(loadLook(saved, 'look-1'), null);
});

test('captureAppearance keeps appearance fields and drops progression data', () => {
  const dirty = {
    ...appearance(),
    cash: 1100,
    level: 1,
    xp: 0,
    reputation: 12,
    missionsCompleted: ['m6-01-airport-freight'],
    garage: { vehicles: [] },
  };
  const captured = captureAppearance(dirty);
  assert.deepEqual(Object.keys(captured).sort(), APPEARANCE_FIELDS.filter((key) => key in dirty).sort());
  assert.equal('cash' in captured, false);
  assert.equal('level' in captured, false);
  assert.equal('missionsCompleted' in captured, false);
  assert.deepEqual(captured.faceRig, { jawWidth: 1.05, noseWidth: 0.94 });
});

test('captureAppearance never shares a faceRig reference with the caller', () => {
  const avatar = appearance();
  const captured = captureAppearance(avatar);
  captured.faceRig.jawWidth = 1.2;
  assert.equal(avatar.faceRig.jawWidth, 1.05);
});

test('garbage in, three valid slots out', () => {
  const shapes = [undefined, null, 42, 'not json', '{bad', [], {}, { slots: 'nope' }, { slots: [null, 'x', { appearance: null }] }];
  for (const shape of shapes) {
    const wardrobe = normaliseWardrobe(shape);
    assert.equal(wardrobe.format, WARDROBE_FORMAT);
    assert.equal(wardrobe.slots.length, WARDROBE_SLOTS);
    assert.deepEqual(
      wardrobe.slots.map((slot) => slot.id),
      ['look-1', 'look-2', 'look-3'],
    );
    assert.ok(wardrobe.slots.every((slot) => slot.empty === true || typeof slot.appearance === 'object'));
  }
});

test('normaliseWardrobe keeps ids unique and drops overlong labels', () => {
  // Slots are positional: whatever id an old save used, the slot keeps the
  // studio's own id, so a duplicate or invented id cannot create two look-3s.
  const wardrobe = normaliseWardrobe({
    active: 'look-7',
    slots: [
      { id: 'look-2', label: 'A'.repeat(80), appearance: appearance() },
      { id: 'look-2', label: 'dupe', appearance: appearance() },
    ],
  });
  const ids = wardrobe.slots.map((slot) => slot.id);
  assert.deepEqual(ids, ['look-1', 'look-2', 'look-3']);
  assert.equal(new Set(ids).size, WARDROBE_SLOTS);
  assert.equal(wardrobe.slots[0].label, 'A'.repeat(24));
  assert.equal(wardrobe.slots[2].empty, true);
  // An active id that does not exist falls back to the first filled slot.
  assert.equal(wardrobe.active, 'look-1');
});

test('setActiveSlot refuses an unknown slot and keeps a valid one', () => {
  const wardrobe = defaultWardrobe();
  assert.equal(setActiveSlot(wardrobe, 'look-9').active, 'look-1');
  assert.equal(setActiveSlot(wardrobe, 'look-3').active, 'look-3');
});

test('wardrobeToSave preserves every other key, including version', () => {
  const save = careerSave();
  const before = JSON.stringify(save);
  const saved = saveLook(wardrobeFromSave(save), 'look-1', appearance(), { label: 'First', now: 9 });
  const next = wardrobeToSave(save, saved);

  assert.equal(JSON.stringify(save), before, 'wardrobeToSave mutated the save');
  assert.equal(next.version, save.version);
  assert.equal(next.modified, save.modified);
  assert.deepEqual(next.progress, save.progress);
  assert.deepEqual(next.world, save.world);
  assert.equal(next.profile.careerId, save.profile.careerId);
  assert.deepEqual(next.profile.avatar, save.profile.avatar);
  assert.notDeepEqual(next.profile.wardrobe, save.profile.wardrobe);
});

test('a save with no wardrobe reads as three empty slots', () => {
  const wardrobe = wardrobeFromSave(careerSave());
  assert.equal(wardrobe.slots.length, WARDROBE_SLOTS);
  assert.ok(wardrobe.slots.every((slot) => slot.empty));
  assert.equal(wardrobeFromSave(null).slots.length, WARDROBE_SLOTS);
});

test('the whole cycle survives a reload without losing the look', () => {
  const save = careerSave();
  const original = save.profile.avatar;

  let wardrobe = wardrobeFromSave(save);
  wardrobe = saveLook(wardrobe, 'look-3', original, { label: 'Studio', now: 10 });
  const written = wardrobeToSave(save, wardrobe);

  // What a reload sees: plain JSON, nothing else.
  const reloaded = JSON.parse(JSON.stringify(written));
  const readBack = loadLook(wardrobeFromSave(reloaded), 'look-3');

  assert.ok(readBack);
  assert.deepEqual(readBack.appearance, captureAppearance(original));
  assert.equal(readBack.label, 'Studio');
  assert.equal(wardrobeFromSave(reloaded).slots.filter((slot) => !slot.empty).length, 1);
  assert.deepEqual(reloaded.profile.avatar, original);
  assert.equal(reloaded.version, 1);
});

test('an empty slot cannot be saved over and stays empty', () => {
  const wardrobe = defaultWardrobe();
  const attempted = saveLook(wardrobe, 'look-1', { cash: 999, level: 3 });
  assert.equal(loadLook(attempted, 'look-1'), null);
  assert.ok(attempted.slots.every((slot) => slot.empty));
});
