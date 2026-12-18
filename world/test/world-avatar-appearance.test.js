/**
 * TGG Avatar Studio appearance schema.
 *
 * The creator UI renders from this schema, the save layer stores what it
 * produces, and old saves are read through it. The guarantees tested here are
 * the ones a player would notice if they broke: a reported face does not move
 * on reload (idempotent normalise), an old character is not replaced by a
 * default one (migration keeps identityId and values), and a randomiser seed
 * reproduces the same person.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  APPEARANCE_SCHEMA_VERSION,
  LOOK_PRESETS,
  LOOK_PRESET_NAMES,
  appearanceKey,
  appearanceSchema,
  applyPreset,
  defaultAppearance,
  migrateAppearance,
  normaliseAppearance,
  randomAppearance,
} from '../src/world/avatar/appearance.js';
import { FACE_RIG_CONTROLS, validateAvatarConfig } from '../src/world/avatar-config.js';

test('schema describes every face-rig control, plus the picks a creator needs', () => {
  const schema = appearanceSchema();
  const ids = new Set(schema.map((field) => field.id));
  for (const key of Object.keys(FACE_RIG_CONTROLS)) {
    assert.ok(ids.has(`faceRig.${key}`), `schema is missing faceRig.${key}`);
  }
  for (const id of ['identityId', 'castOutfit', 'bodyType', 'face', 'brow', 'skin', 'hair', 'facialHair', 'outfit', 'accessory', 'accent', 'faceExpression']) {
    assert.ok(ids.has(id), `schema is missing ${id}`);
  }
  const groups = new Set(schema.map((field) => field.group));
  for (const group of ['identity', 'body', 'structure', 'eyes', 'nose', 'mouth', 'ears', 'complexion', 'grooming', 'style']) {
    assert.ok(groups.has(group), `schema has no ${group} group`);
  }
  // Controls must carry the range the runtime clamps to, or the slider lies.
  const jaw = schema.find((field) => field.id === 'faceRig.jawWidth');
  assert.equal(jaw.type, 'range');
  assert.equal(jaw.min, FACE_RIG_CONTROLS.jawWidth.min);
  assert.equal(jaw.max, FACE_RIG_CONTROLS.jawWidth.max);
  assert.equal(jaw.path.join('.'), 'faceRig.jawWidth');
});

test('normalise is complete, in range and idempotent', () => {
  const once = normaliseAppearance({ heightScale: 9, accent: 'red', hair: 'no-such-cut' });
  assert.equal(once.heightScale, 1.15, 'height was not clamped');
  assert.equal(once.accent, defaultAppearance().accent, 'invalid colour was kept');
  assert.equal(once.hair, defaultAppearance().hair, 'unknown style was kept');
  assert.equal(once.schemaVersion, APPEARANCE_SCHEMA_VERSION);

  const twice = normaliseAppearance(once);
  assert.deepEqual(twice, once, 'normalise is not round-trip stable');
  assert.equal(appearanceKey(twice), appearanceKey(once));
});

test('normalise clamps every face control and drops unknown keys', () => {
  const look = normaliseAppearance({
    faceRig: { jawWidth: 'wide', cheek: 0.1, noseWidth: 99 },
    extra: 'ignore me',
  });
  assert.equal(look.faceRig.jawWidth, FACE_RIG_CONTROLS.jawWidth.default, 'a non-number became a look');
  assert.equal(look.faceRig.cheek, FACE_RIG_CONTROLS.cheek.min);
  assert.equal(look.faceRig.noseWidth, FACE_RIG_CONTROLS.noseWidth.max);
  assert.equal('extra' in look, false);
  assert.equal(Object.keys(look).filter((key) => key === 'extra').length, 0);
});

test('normalise keeps identity fields and never throws on junk', () => {
  const look = normaliseAppearance({ name: '  Ade  ', identityId: 'studio-2026' });
  assert.equal(look.name, 'Ade');
  assert.equal(look.identityId, 'studio-2026');
  assert.equal(normaliseAppearance({ name: '' }).name, defaultAppearance().name);
  assert.equal(normaliseAppearance({ name: 'x'.repeat(60) }).name.length, 24);
  for (const junk of [null, undefined, 'nope', 42, [], { name: null }]) {
    assert.doesNotThrow(() => normaliseAppearance(junk));
  }
  // An identity written by a newer build is preserved, not replaced.
  assert.equal(normaliseAppearance({ identityId: 'future-identity' }).identityId, 'future-identity');
});

test('migration keeps an old save\'s identity and every value it recognises', () => {
  const v1 = {
    name: 'Ade',
    identityId: 'studio-2026',
    bodyType: 'broad',
    skin: 'umber',
    hair: 'locs',
    hairColor: 'auburn',
    outfit: 'stage',
    accessory: 'chain',
    face: 'angular',
    eyes: 'hazel',
    brow: 'thick',
    facialHair: 'goatee',
    skinFinish: 'matte',
    heightScale: 1.08,
    buildScale: 0.94,
    castOutfit: 'male-hoodie',
    faceRig: { jawWidth: 1.14, eyeSpacing: 0.92 },
    faceExpression: 'confident',
    legacyField: true,
  };
  const { appearance, schemaVersion, migrated } = migrateAppearance(v1);
  assert.equal(migrated, true);
  assert.equal(schemaVersion, APPEARANCE_SCHEMA_VERSION);
  assert.equal(appearance.identityId, 'studio-2026');
  assert.equal(appearance.name, 'Ade');
  for (const key of ['bodyType', 'skin', 'hair', 'hairColor', 'outfit', 'accessory', 'face', 'eyes', 'brow', 'facialHair', 'skinFinish', 'castOutfit', 'faceExpression']) {
    assert.equal(appearance[key], v1[key], `migration lost ${key}`);
  }
  assert.equal(appearance.heightScale, 1.08);
  assert.equal(appearance.buildScale, 0.94);
  assert.equal(appearance.faceRig.jawWidth, 1.14);
  assert.equal(appearance.faceRig.eyeSpacing, 0.92);
  // Controls the save never set still resolve to the runtime default.
  assert.equal(appearance.faceRig.chinWidth, FACE_RIG_CONTROLS.chinWidth.default);

  const current = migrateAppearance({ ...appearance, schemaVersion: APPEARANCE_SCHEMA_VERSION });
  assert.equal(current.migrated, false, 'a current save was reported as migrated');
});

test('randomAppearance is deterministic per seed and changes between seeds', () => {
  const a = randomAppearance(1337);
  const b = randomAppearance(1337);
  const c = randomAppearance(1338);
  assert.equal(appearanceKey(a), appearanceKey(b), 'same seed produced a different character');
  assert.notEqual(appearanceKey(a), appearanceKey(c), 'different seeds produced the same character');
  assert.deepEqual(normaliseAppearance(a), a);
  assert.equal(validateAvatarConfig(a).ok, true, validateAvatarConfig(a).errors.join(' | '));
  // A random look must not quietly change who the player is.
  assert.equal(a.name, defaultAppearance().name);
  assert.equal(a.identityId, defaultAppearance().identityId);
});

test('appearanceKey ignores key order and follows real edits', () => {
  const one = { hair: 'fade', skin: 'umber', faceRig: { jawWidth: 1.05, cheek: 1.1 } };
  const reordered = { faceRig: { cheek: 1.1, jawWidth: 1.05 }, skin: 'umber', hair: 'fade' };
  assert.equal(appearanceKey(one), appearanceKey(reordered));
  assert.notEqual(appearanceKey(one), appearanceKey({ ...one, hair: 'buzz' }));
  assert.notEqual(
    appearanceKey(one),
    appearanceKey({ ...one, faceRig: { ...one.faceRig, jawWidth: 1.06 } }),
    'a face edit did not change the key',
  );
});

test('every look preset resolves to a saveable appearance', () => {
  assert.ok(LOOK_PRESET_NAMES.length >= 6, 'fewer than six presets');
  for (const name of ['Default', 'Studio Executive', 'Rising Artist', 'Radio Host', 'Nightlife', 'Session Player']) {
    assert.ok(LOOK_PRESETS[name], `missing preset ${name}`);
    const look = applyPreset(name);
    assert.deepEqual(normaliseAppearance(look), look, `${name} is not normalised`);
    const check = validateAvatarConfig(look);
    assert.equal(check.ok, true, `${name}: ${check.errors.join(' | ')}`);
  }
  // Presets are genuinely different looks, not six copies of the default.
  const keys = new Set(LOOK_PRESET_NAMES.map((name) => appearanceKey(applyPreset(name))));
  assert.equal(keys.size, LOOK_PRESET_NAMES.length);
  assert.equal(appearanceKey(applyPreset('not-a-preset')), appearanceKey(applyPreset('Default')));
});
