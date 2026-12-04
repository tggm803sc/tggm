import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_AVATAR_KEY,
  applyAvatarStyle,
  applyPlayerAvatar,
  capturePlayerAvatar,
  loadPlayerAvatar,
  normalizePlayerAvatar,
  savePlayerAvatar,
} from '../src/player-avatar.js';

function fakeCharacter() {
  return {
    faceWeights: { jawOpen: 0, mouthSmileLeft: 0 },
    wardrobe: { head: 'head.none', upperBody: 'upperBody.tshirt', lowerBody: 'lowerBody.jeans', feet: 'feet.sneakers' },
    options: { skinTone: [0.5, 0.4, 0.3], eyeColor: [0.2, 0.3, 0.4], hairColor: [0.1, 0.1, 0.1], facialHair: false },
    calls: { wardrobe: 0, appearance: 0, morphs: 0 },
    applyWardrobe() { this.calls.wardrobe += 1; },
    rebuildAppearance() { this.calls.appearance += 1; },
    updateMorphTargets() { this.calls.morphs += 1; },
  };
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); },
  };
}

test('avatar appearance captures face, wardrobe and identity-independent appearance options', () => {
  const character = fakeCharacter();
  character.faceWeights.jawOpen = 0.35;
  character.wardrobe.upperBody = 'upperBody.jacket';
  const captured = capturePlayerAvatar(character);
  assert.equal(captured.faceWeights.jawOpen, 0.35);
  assert.equal(captured.wardrobe.upperBody, 'upperBody.jacket');
  assert.equal(captured.options.facialHair, false);
});

test('normalization clamps known face controls and rejects unknown wardrobe categories', () => {
  const result = normalizePlayerAvatar({
    version: 1,
    faceWeights: { jawOpen: 4, notAControl: 0.8 },
    wardrobe: { upperBody: 'feet.boots', feet: 'feet.boots' },
  });
  assert.equal(result.ok, true);
  assert.equal(result.appearance.faceWeights.jawOpen, 1);
  assert.equal('notAControl' in result.appearance.faceWeights, false);
  assert.equal('upperBody' in result.appearance.wardrobe, false);
  assert.equal(result.appearance.wardrobe.feet, 'feet.boots');
});

test('avatar style presets apply valid wardrobe choices without replacing face identity', () => {
  const character = fakeCharacter();
  character.faceWeights.jawOpen = 0.22;
  const result = applyAvatarStyle(character, 'executive');
  assert.equal(result.style, 'executive');
  assert.equal(character.wardrobe.upperBody, 'upperBody.suit');
  assert.equal(character.wardrobe.lowerBody, 'lowerBody.suit-pants');
  assert.equal(character.faceWeights.jawOpen, 0.22);
  assert.equal(character.calls.wardrobe, 1);
});

test('appearance applies to the actual runtime and refreshes meshes and morphs once', () => {
  const character = fakeCharacter();
  const result = applyPlayerAvatar(character, {
    version: 1,
    faceWeights: { jawOpen: 0.7 },
    wardrobe: { upperBody: 'upperBody.hoodie' },
    options: { skinTone: [0.6, 0.4, 0.2] },
  });
  assert.equal(result.ok, true);
  assert.equal(character.faceWeights.jawOpen, 0.7);
  assert.equal(character.wardrobe.upperBody, 'upperBody.hoodie');
  assert.deepEqual(character.options.skinTone, [0.6, 0.4, 0.2]);
  assert.deepEqual(character.calls, { wardrobe: 1, appearance: 1, morphs: 1 });
});

test('player avatar persists and reloads without touching career profile storage', () => {
  const storage = memoryStorage();
  const character = fakeCharacter();
  character.faceWeights.jawOpen = 0.4;
  assert.equal(savePlayerAvatar(storage, character).status, 'saved');
  assert.ok(storage.getItem(PLAYER_AVATAR_KEY));
  const loaded = loadPlayerAvatar(storage);
  assert.equal(loaded.status, 'ok');
  const restored = fakeCharacter();
  assert.equal(applyPlayerAvatar(restored, loaded.appearance).ok, true);
  assert.equal(restored.faceWeights.jawOpen, 0.4);
});

test('invalid and future avatar versions fail closed', () => {
  assert.equal(normalizePlayerAvatar(null).ok, false);
  assert.equal(normalizePlayerAvatar({ version: 99 }).ok, false);
  assert.equal(loadPlayerAvatar(null).status, 'unavailable');
});
