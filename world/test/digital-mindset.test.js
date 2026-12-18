import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceMindset, missionState, studioInviteDoorActive, PRODUCER, STUDIO_DESK, TRACK_HASHES } from '../src/world/digital-mindset.js';
import { createCareerSave, writeSave, readSaveSlots } from '../src/world/save.js';
import { FREIGHT_MISSION_ID } from '../src/world/cargo-freight.js';
import { readPhone, threadFor } from '../src/world/phone.js';

const fresh = () => createCareerSave({ profile: { id: 'disposable', name: 'Disposable', careerId: 'producer' } }).save;
const home = { inChester: true, onFoot: true };
const studio = { atDesk: true, onFoot: true };
const accept = s => advanceMindset(s, { action: 'accept' }, home, 10);
const arrive = s => advanceMindset(s, { action: 'arrive' }, studio, 20);
const answer = s => advanceMindset(s, { action: 'answer', choice: 'play', heard: true }, studio, 30);
const mix = { track: [...TRACK_HASHES][0], cue: 23, lowDb: 4, highDb: -2 };

test('start is optional, only in Chester on foot; invite appears once', () => {
  const original = fresh();
  assert.equal(advanceMindset(original, { action: 'accept' }, { ...home, inMission: true }), null);
  assert.equal(advanceMindset(original, { action: 'accept' }, { ...home, onFoot: false }), null);
  const invited = accept(original);
  assert.equal(missionState(original).step, 'invite');
  assert.equal(missionState(invited).step, 'drive');
  assert.equal(accept(invited), null);
  assert.equal(threadFor(readPhone(invited),PRODUCER),null);
  assert.equal(readPhone(invited).alerts.filter(a=>a.title==='Studio 808 practice desk').length,1);
  const earned={...original,progress:{...original.progress,missionsCompleted:[FREIGHT_MISSION_ID]}};
  assert.equal(threadFor(readPhone(accept(earned)),PRODUCER).messages.length,1);
});
test('no desk access from the street and no dialogue without playback', () => {
  const invited = accept(fresh());
  assert.equal(advanceMindset(invited, { action: 'arrive' }, home), null);
  const listening = arrive(invited);
  assert.equal(advanceMindset(listening, { action: 'answer', choice: 'play' }, studio), null);
  assert.equal(missionState(answer(listening)).step, 'mix');
});
test('unapproved audio and invalid EQ fail closed', () => {
  const session = answer(arrive(accept(fresh())));
  for (const invalid of [{ track: 'other' }, { cue: -1 }, { lowDb: NaN }, { highDb: 10 }]) {
    assert.equal(advanceMindset(session, { action: 'save', mix: { ...mix, ...invalid }, heard: true }, studio), null);
  }
});
test('the real career save serializer keeps the cue, choice and producer exactly once', () => {
  const before = answer(arrive(accept(fresh())));
  const action = { action: 'save', mix, heard: true };
  const complete = advanceMindset(before, action, studio, 40);
  assert.equal(advanceMindset(complete, action, studio, 41), null);
  const data = new Map();
  const storage = { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v) };
  assert.equal(writeSave(complete, storage).ok, true);
  const [resumed] = readSaveSlots(storage).saves;
  assert.deepEqual(missionState(resumed), { step: 'complete', choice: 'play', mix, producer: STUDIO_DESK });
  assert.equal(threadFor(readPhone(resumed),PRODUCER),null);
  assert.equal(readPhone(resumed).alerts.filter(a=>a.title==='Studio 808 practice desk').length,2);
  assert.deepEqual(resumed.world.entry, before.world.entry);
});

test('the silent story saves under the player name and preserves original artist credit', () => {
  const before = arrive(accept(fresh()));
  assert.equal(advanceMindset(before, { action: 'story-answer', choice: 'tell' }, home), null);
  for (const choice of ['tell', 'keep']) {
    const draft = advanceMindset(before, { action: 'story-answer', choice }, studio, 30);
    const action = { action: 'save-session', mix: { direction: 'raw', cue: 36 } };
    assert.equal(advanceMindset(draft, action, home), null);
    assert.equal(advanceMindset(draft, { ...action, mix: { ...action.mix, cue: 198 } }, studio), null);
    const completed = advanceMindset(draft, action, studio, 40);
    assert.equal(advanceMindset(completed, action, studio, 41), null);
    const rows = new Map();
    const storage = { getItem: key => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value) };
    assert.equal(writeSave(completed, storage).ok, true);
    const [resumed] = readSaveSlots(storage).saves;
    assert.deepEqual(missionState(resumed).session, {
      title: 'Disposable · Digital Mindset', artist: 'Yung Superstar', direction: 'raw', cue: 36,
    });
    assert.equal(threadFor(readPhone(resumed),PRODUCER),null);
  assert.equal(readPhone(resumed).alerts.filter(a=>a.title==='Studio 808 practice desk').length,2);
  }
});

test('only Maya’s accepted appointment overrides the ordinary Studio 808 door', () => {
  const uninvited = fresh();
  const invited = accept(uninvited);
  const door = { venueId: 'studio-808', onFoot: true, inMission: false };
  assert.equal(studioInviteDoorActive(invited, door), true);
  assert.equal(studioInviteDoorActive(uninvited, door), false);
  assert.equal(studioInviteDoorActive(arrive(invited), door), false);
  assert.equal(studioInviteDoorActive(invited, { ...door, venueId: 'the-vault' }), false);
  assert.equal(studioInviteDoorActive(invited, { ...door, onFoot: false }), false);
  assert.equal(studioInviteDoorActive(invited, { ...door, inMission: true }), false);
  assert.equal(studioInviteDoorActive(null, door), false);
  assert.equal(missionState(invited).step, 'drive');
});
