import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APPEARANCE } from '../src/world/avatar-config.js';
import {
  CHARACTER_PACKAGE_FORMAT,
  changeCharacterWardrobe,
  createCharacterCandidate,
  generateCharacterBatch,
  validateCharacterPackage,
} from '../src/world/game/character-factory.js';

test('the same seed recreates the same stable character specification', () => {
  const first = createCharacterCandidate({ seed: 'green-coat-reference:001', name: 'Jordan' });
  const second = createCharacterCandidate({ seed: 'green-coat-reference:001', name: 'Jordan' });
  assert.deepEqual(first, second);
  assert.equal(first.format, CHARACTER_PACKAGE_FORMAT);
  assert.equal(first.displayName, 'Jordan');
  assert.equal(first.reference.referenceId, 'green-coat-master');
  assert.equal(validateCharacterPackage(first).ok, true);
});

test('a batch has distinct stable identities and records its reference', () => {
  const batch = generateCharacterBatch({ seed: 'meridian-residents', count: 6 });
  assert.equal(batch.length, 6);
  assert.equal(new Set(batch.map((entry) => entry.characterId)).size, 6);
  assert.equal(new Set(batch.map((entry) => entry.seed)).size, 6);
  assert.ok(batch.every((entry) => entry.reference.referenceId === 'green-coat-master'));
  assert.ok(batch.every((entry) => entry.validation.status === 'specification-only'));
});

test('wardrobe changes do not mutate the character identity', () => {
  const original = createCharacterCandidate({ seed: 'wardrobe-check' });
  const faceAndBody = {
    name: original.identity.avatar.name,
    bodyType: original.identity.avatar.bodyType,
    skin: original.identity.avatar.skin,
    hair: original.identity.avatar.hair,
    hairColor: original.identity.avatar.hairColor,
    face: original.identity.avatar.face,
    eyes: original.identity.avatar.eyes,
    faceRig: original.identity.avatar.faceRig,
  };
  // Target an outfit the candidate is not already wearing, so the assertions
  // below prove a real wardrobe change instead of a no-op.
  const targetOutfit = APPEARANCE.outfits.find((entry) => entry.id !== original.wardrobe.outfitId).id;
  const changed = changeCharacterWardrobe(original, targetOutfit);
  assert.equal(changed.ok, true);
  assert.equal(changed.character.characterId, original.characterId);
  assert.deepEqual({
    name: changed.character.identity.avatar.name,
    bodyType: changed.character.identity.avatar.bodyType,
    skin: changed.character.identity.avatar.skin,
    hair: changed.character.identity.avatar.hair,
    hairColor: changed.character.identity.avatar.hairColor,
    face: changed.character.identity.avatar.face,
    eyes: changed.character.identity.avatar.eyes,
    faceRig: changed.character.identity.avatar.faceRig,
  }, faceAndBody);
  assert.equal(changed.character.identity.avatar.outfit, targetOutfit);
  assert.equal(changed.character.wardrobe.outfitId, targetOutfit);
  assert.equal(changed.character.version, original.version + 1);
  assert.notEqual(original.wardrobe.outfitId, targetOutfit);
  assert.notEqual(original.identity.avatar.outfit, targetOutfit);
});

test('unknown clothing and malformed character packages are refused', () => {
  const original = createCharacterCandidate({ seed: 'validation-check' });
  assert.equal(changeCharacterWardrobe(original, 'not-a-real-outfit').error, 'unknown_outfit');
  // A valid outfit id is passed here on purpose: the character itself must be
  // reported as invalid before the outfit is ever consulted.
  assert.equal(changeCharacterWardrobe(null, 'street').error, 'invalid_character');
  assert.equal(changeCharacterWardrobe(null, 'male-suit').error, 'invalid_character');

  const malformed = {
    ...original,
    provenance: { kind: 'unknown', license: '' },
    wardrobe: { outfitId: 'not-a-real-outfit' },
  };
  const result = validateCharacterPackage(malformed);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /Wardrobe outfit/);
  assert.match(result.errors.join(' '), /provenance/);
});

test('batch size and missing seed are rejected', () => {
  assert.throws(() => generateCharacterBatch({ seed: 'x', count: 0 }), /Batch size/);
  assert.throws(() => generateCharacterBatch({ seed: 'x', count: 13 }), /Batch size/);
  assert.throws(() => generateCharacterBatch({ seed: '', count: 2 }), /seed/);
  assert.throws(() => createCharacterCandidate({ seed: ' ' }), /seed/);
});
