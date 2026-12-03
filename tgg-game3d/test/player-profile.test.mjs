import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROFILE_KEY,
  createPlayerProfile,
  loadPlayerProfile,
  parsePlayerProfile,
  savePlayerProfile,
} from '../src/player-profile.js';

const valid = {
  id: 'profile-1',
  alias: 'Duece',
  career: 'artist',
  background: 'independent',
  avatar: 'streetwear',
  createdAt: '2026-12-01T00:00:00.000Z',
};

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
}

test('creates a normalized profile for all seven career paths', () => {
  const careers = ['artist', 'producer', 'dj', 'actor-filmmaker', 'content-creator', 'entertainment-entrepreneur', 'event-promoter'];
  for (const career of careers) {
    const result = createPlayerProfile({ ...valid, career, alias: '  Player   One ' });
    assert.equal(result.ok, true);
    assert.equal(result.profile.alias, 'Player One');
    assert.equal(result.profile.career, career);
    assert.equal(result.profile.version, 1);
  }
});

test('migrates legacy career ids to the shared TGG World career identifiers', () => {
  const aliases = {
    filmmaker: 'actor-filmmaker',
    creator: 'content-creator',
    entrepreneur: 'entertainment-entrepreneur',
    promoter: 'event-promoter',
  };
  for (const [legacy, canonical] of Object.entries(aliases)) {
    const store = memoryStorage({ [PROFILE_KEY]: JSON.stringify({ ...valid, career: legacy }) });
    const loaded = loadPlayerProfile(store);
    assert.equal(loaded.status, 'ok');
    assert.equal(loaded.profile.career, canonical);
    assert.equal(JSON.parse(store.getItem(PROFILE_KEY)).career, canonical);
  }
});

test('rejects empty, oversized and unsafe aliases plus invalid selections', () => {
  assert.equal(createPlayerProfile({ ...valid, alias: '   ' }).ok, false);
  assert.equal(createPlayerProfile({ ...valid, alias: 'x'.repeat(25) }).ok, false);
  assert.equal(createPlayerProfile({ ...valid, alias: '<script>' }).ok, false);
  assert.equal(createPlayerProfile({ ...valid, career: 'unknown' }).ok, false);
});

test('round-trips a profile without touching the legacy Act I save key', () => {
  const storage = memoryStorage({ 'tgg.world.act1.v1': '{"version":2,"best":44,"runs":3}' });
  const saved = savePlayerProfile(storage, valid);
  assert.equal(saved.status, 'saved');
  assert.equal(storage.getItem(PROFILE_KEY), JSON.stringify(saved.profile));
  assert.deepEqual(loadPlayerProfile(storage), { status: 'ok', profile: saved.profile });
  assert.equal(storage.getItem('tgg.world.act1.v1'), '{"version":2,"best":44,"runs":3}');
});

test('malformed and future profiles fail closed without being overwritten', () => {
  assert.equal(parsePlayerProfile('{bad').status, 'corrupt');
  assert.equal(parsePlayerProfile(JSON.stringify({ version: 99 })).status, 'newer');
  const storage = memoryStorage({ [PROFILE_KEY]: JSON.stringify({ version: 99, alias: 'Future' }) });
  assert.equal(loadPlayerProfile(storage).status, 'newer');
  assert.equal(savePlayerProfile({ setItem() { throw new Error('blocked'); } }, valid).status, 'unavailable');
});

test('invalid profiles never reach storage', () => {
  let writes = 0;
  const storage = { setItem() { writes += 1; } };
  assert.equal(savePlayerProfile(storage, { ...valid, career: 'hacker' }).status, 'invalid');
  assert.equal(writes, 0);
});


test('all seven career options provide a clear non-story gameplay focus', () => {
  const { CAREER_OPTIONS } = requireCareerOptionsForTest;
  assert.equal(CAREER_OPTIONS.length, 7);
  for (const career of CAREER_OPTIONS) {
    assert.ok(career.focus.length > 20, career.id);
  }
});
