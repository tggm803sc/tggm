import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FREIGHT_MISSION_ID } from '../src/world/cargo-freight.js';
import { MAYA_TAKE_MISSION_ID } from '../src/world/maya-story.js';
import { MAYA_CONTACT_ID, mayaPhoneScript, mayaPhoneStage, syncMayaThread } from '../src/world/maya-phone.js';
import { CHAPTER_EIGHT_ARTIST_MISSION, CHAPTER_EIGHT_PRODUCER_MISSION, recordChapterEightChoice } from '../src/world/chapter-eight.js';
import { ensurePhone, readPhone } from '../src/world/phone.js';

function saveWith(completed = [], flags = {}, world = {}) {
  return {
    format: 'tgg-world-save',
    version: 1,
    profile: { id: 'phone-qa', name: 'Phone QA' },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [] },
    world: { story: { flags: { ...flags } }, ...world },
  };
}

const intro = 'm7-01-the-room-answers';

/** The thread the phone would render: the same read the HUD does. */
const threadOf = (save) => readPhone(save).threads.find((thread) => thread.contactId === MAYA_CONTACT_ID) || null;

test('the thread stays shut until the freight run is in the saved completion list', () => {
  const cold = saveWith([]);
  assert.equal(mayaPhoneStage(cold), 'closed');
  assert.deepEqual(mayaPhoneScript(cold), []);
  const synced = syncMayaThread(cold, 1000);
  assert.equal(synced, cold, 'nothing is written before the run is done');
  assert.equal(threadOf(synced), null);
});

test('the freight run opens the thread once, with a message and an alert', () => {
  const opened = syncMayaThread(saveWith([FREIGHT_MISSION_ID]), 1000);
  const thread = threadOf(opened);
  assert.ok(thread, 'Maya has a thread');
  assert.equal(thread.contactId, MAYA_CONTACT_ID);
  assert.equal(thread.messages.length, 1);
  assert.equal(thread.messages[0].id, 'maya-phone-crate');
  assert.match(thread.messages[0].text, /crate/i);
  assert.equal(thread.unread, 1);
  const alerts = readPhone(opened).alerts.filter((alert) => alert.contactId === MAYA_CONTACT_ID);
  assert.equal(alerts.length, 1, 'one alert, not one per frame');
  assert.equal(alerts[0].read, false);
});

test('syncing again adds nothing, including unread counts and alerts', () => {
  const first = syncMayaThread(saveWith([FREIGHT_MISSION_ID]), 1000);
  const before = readPhone(first);
  const again = syncMayaThread(first, 2000);
  assert.equal(again, first, 'a second sync is not a write');
  const after = readPhone(again);
  assert.deepEqual(after.threads, before.threads);
  assert.deepEqual(after.alerts, before.alerts);
  // A reload is a JSON round-trip, not the same object.
  const reloaded = syncMayaThread(JSON.parse(JSON.stringify(first)), 3000);
  assert.equal(threadOf(reloaded).messages.length, 1);
  assert.equal(threadOf(reloaded).unread, 1, 'the unread count is not inflated by a reload');
});

test('Chapter 7 writes the agreement into the thread in Maya’s words', () => {
  const artist = syncMayaThread(saveWith([FREIGHT_MISSION_ID, intro], { 'maya-terms-artist': true }), 1000);
  const artistText = threadOf(artist).messages.map((message) => message.text).join(' ');
  assert.match(artistText, /Artist, then/i);
  assert.match(artistText, /master/i);

  const producer = syncMayaThread(saveWith([FREIGHT_MISSION_ID, intro], { 'maya-terms-producer': true }), 1000);
  const producerText = threadOf(producer).messages.map((message) => message.text).join(' ');
  assert.match(producerText, /Producer, then/i);
  assert.match(producerText, /credit is mine/i);
  assert.equal(/Artist, then/i.test(producerText), false, 'one agreement, not both');

  // The take finishes the chapter's opening thread.
  const take = syncMayaThread(saveWith([FREIGHT_MISSION_ID, intro, MAYA_TAKE_MISSION_ID], { 'maya-terms-artist': true }), 1000);
  assert.equal(mayaPhoneStage(take), 'take');
  assert.match(threadOf(take).messages.at(-1).text, /kept the take/i);
});

test('a decision in Chapter 8 gets a message of its own, once', () => {
  const base = saveWith([FREIGHT_MISSION_ID, intro, MAYA_TAKE_MISSION_ID], { 'maya-terms-artist': true });
  const decided = recordChapterEightChoice(base, 'artist-bill-headline');
  const synced = syncMayaThread(decided, 1000);
  const last = threadOf(synced).messages.at(-1);
  assert.equal(last.id, 'maya-phone-artist-bill-headline');
  assert.match(last.text, /poster/i);
  const again = syncMayaThread(synced, 4000);
  assert.equal(threadOf(again).messages.filter((message) => message.id === last.id).length, 1);

  const producer = recordChapterEightChoice(
    saveWith([FREIGHT_MISSION_ID, intro, MAYA_TAKE_MISSION_ID], { 'maya-terms-producer': true }),
    'producer-credit-shared',
  );
  const producerSynced = syncMayaThread(producer, 1000);
  assert.match(threadOf(producerSynced).messages.at(-1).text, /one line/i);
  assert.equal(
    threadOf(producerSynced).messages.some((message) => message.id.includes(CHAPTER_EIGHT_ARTIST_MISSION)),
    false,
  );
});

test('a missing or broken phone block is rebuilt instead of throwing', () => {
  const broken = saveWith([FREIGHT_MISSION_ID], {}, { phone: { threads: null, alerts: 'nope' } });
  const fixed = syncMayaThread(broken, 1000);
  const thread = threadOf(fixed);
  assert.ok(thread && thread.messages.length === 1);
  assert.ok(Array.isArray(readPhone(fixed).threads) && Array.isArray(readPhone(fixed).alerts));

  // No phone block at all: the seeded thread still lands beside the new one.
  const bare = saveWith([FREIGHT_MISSION_ID]);
  const seeded = ensurePhone(bare, 500);
  const merged = syncMayaThread(seeded, 1000);
  const phone = readPhone(merged);
  assert.ok(phone.threads.length > 1, 'the seeded conversations survive');
  assert.ok(phone.threads.some((entry) => entry.contactId === MAYA_CONTACT_ID));
  const maya = phone.threads.find((entry) => entry.contactId === MAYA_CONTACT_ID);
  assert.ok(maya.messages.some((message) => message.id === 'maya-phone-crate'));
  assert.ok(maya.messages.some((message) => message.text.includes('Room is free at 23:00')), 'the seeded line is kept');
});

test('the thread never unlocks a mission: it is not a gate', () => {
  const synced = syncMayaThread(saveWith([FREIGHT_MISSION_ID], {}), 1000);
  assert.deepEqual(synced.progress.missionsCompleted, [FREIGHT_MISSION_ID]);
  assert.equal(synced.progress.missionsUnlocked.length, 0);
  assert.deepEqual(
    threadOf(synced).messages.filter((message) => message.id === `maya-phone-${CHAPTER_EIGHT_PRODUCER_MISSION}`),
    [],
  );
});
