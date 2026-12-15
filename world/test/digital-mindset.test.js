import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceMindset, missionState, PRODUCER, TRACK_HASHES, studioEntranceMusicAllowed } from '../src/world/digital-mindset.js';
import { createCareerSave, writeSave, readSaveSlots } from '../src/world/save.js';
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
  assert.equal(threadFor(readPhone(invited), PRODUCER).messages.length, 1);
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
  assert.deepEqual(missionState(resumed), { step: 'complete', choice: 'play', mix, producer: PRODUCER });
  assert.equal(threadFor(readPhone(resumed), PRODUCER).messages.length, 2);
  assert.deepEqual(resumed.world.entry, before.world.entry);
});

test('entrance music gate allows an opted-in cue in Studio 808 before the desk, never outside it', () => {
  const entrance = { insideStudio: true, onFoot: true, atDesk: false };
  for (const step of ['drive', 'listen', 'mix']) assert.equal(studioEntranceMusicAllowed(step, entrance), true);
  for (const step of ['invite', 'complete']) assert.equal(studioEntranceMusicAllowed(step, entrance), false);
  assert.equal(studioEntranceMusicAllowed('drive', { ...entrance, insideStudio: false }), false);
  assert.equal(studioEntranceMusicAllowed('drive', { ...entrance, onFoot: false }), false);
  assert.equal(studioEntranceMusicAllowed('drive', { ...entrance, inMission: true }), false);
  assert.equal(studioEntranceMusicAllowed('drive'), false);
});
