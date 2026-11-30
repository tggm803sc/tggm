import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_PROFILE_KEY, DEFAULT_PLAYER_PROFILE, CAREER_OPTIONS,
  validatePlayerProfile, loadPlayerProfile, savePlayerProfile,
} from '../src/lib/play/player-profile.js';

function storage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    data,
  };
}

test('default player profile is a valid artist foundation', () => {
  assert.equal(validatePlayerProfile(DEFAULT_PLAYER_PROFILE).ok, true);
  assert.equal(CAREER_OPTIONS.length, 7);
});

test('all seven career paths validate', () => {
  for (const career of CAREER_OPTIONS) {
    const result = validatePlayerProfile({ ...DEFAULT_PLAYER_PROFILE, career: career.value });
    assert.equal(result.ok, true, career.value);
  }
});

test('normalizes display names and enforces the 24 character limit', () => {
  const result = validatePlayerProfile({ ...DEFAULT_PLAYER_PROFILE, displayName: '  TGG   World  ' });
  assert.equal(result.ok, true);
  assert.equal(result.profile.displayName, 'TGG World');
  const capped = validatePlayerProfile({ ...DEFAULT_PLAYER_PROFILE, displayName: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' });
  assert.equal(capped.profile.displayName.length, 24);
});

test('rejects invalid names, career, background, and avatar style', () => {
  assert.equal(validatePlayerProfile({ ...DEFAULT_PLAYER_PROFILE, displayName: 'A' }).reason, 'name_too_short');
  assert.equal(validatePlayerProfile({ ...DEFAULT_PLAYER_PROFILE, career: 'unknown' }).reason, 'invalid_career');
  assert.equal(validatePlayerProfile({ ...DEFAULT_PLAYER_PROFILE, background: 'famous' }).reason, 'invalid_background');
  assert.equal(validatePlayerProfile({ ...DEFAULT_PLAYER_PROFILE, avatarStyle: 'robot' }).reason, 'invalid_avatar_style');
});

test('profile saves and reloads without changing mission save data', () => {
  const store = storage();
  const profile = { ...DEFAULT_PLAYER_PROFILE, displayName: 'Go Getta', career: 'producer' };
  assert.equal(savePlayerProfile(store, profile).ok, true);
  assert.deepEqual(loadPlayerProfile(store).profile, profile);
  assert.equal(store.data.has(PLAYER_PROFILE_KEY), true);
});

test('invalid profile never writes to storage', () => {
  const store = storage();
  assert.equal(savePlayerProfile(store, { ...DEFAULT_PLAYER_PROFILE, career: 'unknown' }).ok, false);
  assert.equal(store.data.size, 0);
});

test('corrupt and blocked storage degrade safely', () => {
  assert.equal(loadPlayerProfile(storage({ [PLAYER_PROFILE_KEY]: '{bad' })).status, 'invalid');
  assert.equal(loadPlayerProfile({ getItem() { throw new Error('blocked'); } }).status, 'unavailable');
  assert.equal(savePlayerProfile(null, DEFAULT_PLAYER_PROFILE).reason, 'storage_unavailable');
});

test('career briefing follows the saved career and background', async () => {
  const { getCareerBriefing } = await import('../src/lib/play/player-profile.js');
  const profile = {
    ...DEFAULT_PLAYER_PROFILE,
    career: 'actor-filmmaker',
    background: 'film-school',
    avatarStyle: 'cinematic',
  };
  const briefing = getCareerBriefing(profile);
  assert.equal(briefing.career.label, 'Actor / Filmmaker');
  assert.equal(briefing.contact, 'Maya Cross');
  assert.match(briefing.firstMove, /scene reel/i);
  assert.match(briefing.background, /craft/i);
  assert.equal(briefing.avatarStyle.label, 'Cinematic');
  assert.equal(getCareerBriefing({ ...profile, career: 'unknown' }), null);
});
