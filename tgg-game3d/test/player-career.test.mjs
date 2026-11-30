import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_PROFILE_KEY, defaultPlayerCareer, validatePlayerCareer,
  loadPlayerCareer, savePlayerCareer,
} from '../src/player-career.js';

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    data,
  };
}

test('default profile starts with an editable artist career', () => {
  assert.deepEqual(defaultPlayerCareer(), {
    version: 1, displayName: 'New Player', career: 'artist',
    background: 'independent', avatarStyle: 'streetwear',
  });
});

test('validates and normalizes a player identity', () => {
  const result = validatePlayerCareer({
    displayName: '  TGG   Star  ', career: 'producer',
    background: 'local-scene', avatarStyle: 'studio',
  });
  assert.equal(result.ok, true);
  assert.equal(result.profile.displayName, 'TGG Star');
});

test('rejects short names and unsupported career/background/style values', () => {
  assert.equal(validatePlayerCareer({ ...defaultPlayerCareer(), displayName: 'A' }).reason, 'name_too_short');
  assert.equal(validatePlayerCareer({ ...defaultPlayerCareer(), career: 'hacker' }).reason, 'invalid_career');
  assert.equal(validatePlayerCareer({ ...defaultPlayerCareer(), background: 'famous' }).reason, 'invalid_background');
  assert.equal(validatePlayerCareer({ ...defaultPlayerCareer(), avatarStyle: 'robot' }).reason, 'invalid_avatar_style');
});

test('caps names at 24 characters', () => {
  const result = validatePlayerCareer({ ...defaultPlayerCareer(), displayName: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' });
  assert.equal(result.profile.displayName.length, 24);
});

test('saves and reloads a profile from device storage', () => {
  const storage = memoryStorage();
  const profile = { ...defaultPlayerCareer(), displayName: 'Go Getta', career: 'event-promoter' };
  assert.equal(savePlayerCareer(storage, profile).ok, true);
  assert.deepEqual(loadPlayerCareer(storage).profile, { ...profile, version: 1 });
  assert.equal(storage.data.has(PLAYER_PROFILE_KEY), true);
});

test('refuses to overwrite storage when the profile is invalid', () => {
  const storage = memoryStorage();
  const result = savePlayerCareer(storage, { ...defaultPlayerCareer(), career: 'unknown' });
  assert.equal(result.ok, false);
  assert.equal(storage.data.has(PLAYER_PROFILE_KEY), false);
});

test('corrupt and inaccessible saves fall back safely', () => {
  assert.equal(loadPlayerCareer(memoryStorage({ [PLAYER_PROFILE_KEY]: '{bad' })).status, 'invalid');
  assert.equal(loadPlayerCareer({ getItem() { throw new Error('blocked'); } }).status, 'unavailable');
});
