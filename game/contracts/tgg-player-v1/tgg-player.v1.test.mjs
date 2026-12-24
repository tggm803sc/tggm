import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  CANONICAL_PROTAGONIST, ENTRY_FLOWS, CAREER_IDS, GAMEPLAY_MODE_IDS,
  LINKED_CONTRACTS, CARGO_JOURNAL,
  assertStoryGateAllowed, createIsolatedPlayerProfile, validateUnifiedPlayerProfile,
} from './tgg-player.v1.mjs';

const canon = JSON.parse(readFileSync(new URL('../../world/story-canon-v1.json', import.meta.url), 'utf8'));
const profile = () => createIsolatedPlayerProfile();
const gate = (p, targetGate = 'maya_story') => assertStoryGateAllowed({ playerProfile: p, targetGate });
const completeCargo = (p) => {
  p.story.completed_missions.push('deadline-at-gate-9');
  p.story.journal_events.push(...CARGO_JOURNAL);
  p.story.flags.airport_cargo_van_returned = true;
  return p;
};

test('matches canonical protagonist, five acts, seven careers and ordered cargo journal', () => {
  assert.equal(CANONICAL_PROTAGONIST, canon.protagonist);
  assert.equal(canon.acts.length, 5);
  assert.equal(CAREER_IDS.length, canon.careerPaths.length);
  assert.deepEqual(CAREER_IDS, ['artist', 'producer', 'dj', 'actor', 'creator', 'entrepreneur', 'promoter']);
  assert.deepEqual(CARGO_JOURNAL, canon.gates.find((g) => g.id === 'maya-story').requires);
});

test('creates valid profile with 7 career states, all 12 requested mode states and contract references', () => {
  const p = profile();
  assert.equal(validateUnifiedPlayerProfile(p), true);
  assert.deepEqual(Object.keys(p.careers), CAREER_IDS);
  assert.deepEqual(Object.keys(p.modes), [
    'living_city', 'life_simulator', 'basketball', 'world_collide', 'street_racing',
    'taxi_hustle', 'street_fighting', 'dj_rhythm', 'studio_808', 'hollywood', 'mystic_realms', 'tgg_online',
  ]);
  assert.equal(GAMEPLAY_MODE_IDS.length, 12);
  assert.deepEqual(p.save_meta.linked_contracts, LINKED_CONTRACTS);
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
});

test('all careers can be selected without losing their independent progression', () => {
  const p = createIsolatedPlayerProfile({ activeCareer: 'artist' });
  p.careers.artist.xp = 42;
  for (const activeCareer of CAREER_IDS) {
    p.active_career = activeCareer;
    assert.equal(validateUnifiedPlayerProfile(p), true);
    assert.equal(p.careers.artist.xp, 42);
  }
});

test('requires cargo mission, true return flag and ordered journal before both Maya and The Room', () => {
  const p = profile();
  assert.throws(() => gate(p), /Deadline at Gate 9/);
  p.story.completed_missions.push('deadline_at_gate_9');
  assert.throws(() => gate(p, 'the_room'), /return the cargo van/);
  p.story.flags.airport_cargo_van_returned = true;
  assert.throws(() => gate(p), /canonical journal order/);
  p.story.journal_events.push(...CARGO_JOURNAL);
  for (const name of ['maya_story', 'maya-story', 'the_room', 'the-room']) {
    assert.equal(gate(p, name), true);
  }
});

test('rejects missing, out-of-order, duplicated and unknown cargo journal events', () => {
  for (const events of [
    CARGO_JOURNAL.slice(1),
    [CARGO_JOURNAL[1], CARGO_JOURNAL[0], ...CARGO_JOURNAL.slice(2)],
    [...CARGO_JOURNAL, CARGO_JOURNAL[3]],
    [...CARGO_JOURNAL, 'airport-cargo:unknown'],
  ]) {
    const p = completeCargo(profile());
    p.story.journal_events = events;
    assert.throws(() => gate(p), /canonical journal order/);
  }
});

test('fails closed for unknown gates, forged Maya state and later act bypass', () => {
  assert.throws(() => gate(completeCargo(profile()), 'maya_stroy'), /Unknown/);
  for (const mutate of [
    (p) => { p.story.flags.maya_unlocked = true; },
    (p) => { p.story.act = 3; },
    (p) => { p.story.completed_missions.push('the-room'); },
    (p) => { p.story.journal_events.push('maya:met'); },
  ]) {
    const p = profile();
    mutate(p);
    assert.throws(() => validateUnifiedPlayerProfile(p), /Story Bible Gate Blocked/);
  }
});

test('rejects string booleans instead of coercing false to true', () => {
  const p = completeCargo(profile());
  p.story.flags.airport_cargo_van_returned = 'false';
  assert.throws(() => gate(p), /Invalid story state/);
});

test('Moving Day and Lost Heir cannot carry main campaign progress or enter its gates', () => {
  for (const entryFlow of ENTRY_FLOWS.slice(1)) {
    const p = createIsolatedPlayerProfile({ entryFlow });
    assert.throws(() => gate(p), /Story Isolation Blocked/);
    for (const mutate of [
      (q) => { q.story.completed_missions.push('deadline-at-gate-9'); },
      (q) => { q.story.flags.airport_cargo_van_returned = true; },
      (q) => { q.story.flags.maya_unlocked = true; },
      (q) => { q.story.act = 2; },
      (q) => { q.story.journal_events.push(CARGO_JOURNAL[0]); },
    ]) {
      const q = structuredClone(p);
      mutate(q);
      assert.throws(() => validateUnifiedPlayerProfile(q), /Story Isolation Violation/);
    }
  }
});

test('isolated QA slot namespaces separate entry flows and reject retagged live slots', () => {
  const keys = ENTRY_FLOWS.map((entryFlow) => createIsolatedPlayerProfile({ entryFlow }).save_meta.slot_key);
  assert.equal(new Set(keys).size, 3);
  const p = profile();
  p.save_meta.slot_type = 'career_live';
  assert.throws(() => validateUnifiedPlayerProfile(p), /isolated_qa/);
  const moved = profile();
  moved.entry_flow = 'moving_day';
  assert.throws(() => validateUnifiedPlayerProfile(moved), /slot key/);
  assert.throws(() => createIsolatedPlayerProfile({ characterId: '../career_live' }), /identity/);
});

test('rejects negative, infinite, NaN and nonnumeric economy values', () => {
  for (const field of ['cr', 'rep', 'xp']) {
    for (const invalid of [-1, Infinity, NaN, '100']) {
      const p = profile();
      p.economy[field] = invalid;
      assert.throws(() => validateUnifiedPlayerProfile(p), /Invalid economy/);
    }
  }
});

test('rejects malformed career, gameplay, and linked contract states', () => {
  for (const mutate of [
    (p) => { delete p.careers.artist; },
    (p) => { p.careers.dj.rank = 0.5; },
    (p) => { p.careers.producer.xp = NaN; },
    (p) => { delete p.modes.world_collide; },
    (p) => { p.modes.tgg_online.unlocked = 'yes'; },
    (p) => { p.modes.basketball.rank = Infinity; },
    (p) => { p.save_meta.linked_contracts[2] = 'unknown'; },
  ]) {
    const p = profile();
    mutate(p);
    assert.throws(() => validateUnifiedPlayerProfile(p), /Invalid/);
  }
});

test('factory creates separate mutable state without touching other profiles', () => {
  const a = profile();
  const b = profile();
  a.careers.dj.xp = 7;
  a.modes.world_collide.rank = 3;
  a.inventory.push('qa_item');
  completeCargo(a);
  assert.equal(b.careers.dj.xp, 0);
  assert.equal(b.modes.world_collide.rank, 0);
  assert.deepEqual(b.inventory, []);
  assert.throws(() => gate(b), /Deadline at Gate 9/);
});
