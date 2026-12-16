import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRPORT_CARGO_JOURNAL_EVENTS,
  MAYA_STORY_UNLOCK_ID,
  isMayaStoryUnlocked,
  parseCargoMissionProgress,
  serializeCargoMissionProgress,
} from '../src/cargo-mission-progress.js';
import { defaultProgress, parseProgress, SAVE_KEY, serializeProgress } from '../src/progress.js';
import { saveMayaStoryEvent } from '../src/maya-story-progress.js';
import { theRoomScene } from '../src/the-room-story.js';

const [collect, load, deliver, returnVan] = Object.values(AIRPORT_CARGO_JOURNAL_EVENTS);
const validChain = [collect, load, deliver, returnVan];
const unrelated = 'act-one:studio';

function progressWith(completed) {
  return { ...defaultProgress(), journal: { completed } };
}

function storeWith(progress) {
  const entries = new Map([[SAVE_KEY, serializeProgress(progress)]]);
  return {
    getItem(key) { return entries.get(key) ?? null; },
    setItem(key, value) { entries.set(key, String(value)); },
    removeItem(key) { entries.delete(key); },
  };
}

test('a marker recorded before the van return cannot open The Room after a reload', () => {
  const progress = progressWith([unrelated, collect, load, deliver, MAYA_STORY_UNLOCK_ID, returnVan]);
  const raw = serializeProgress(progress);
  const storage = storeWith(progress);
  const parsed = parseCargoMissionProgress(raw);
  assert.equal(parsed.status, 'corrupt');
  assert.deepEqual(parsed.progress.journal.completed, [unrelated]);
  assert.equal(isMayaStoryUnlocked(progress), false);
  const valid = parseCargoMissionProgress(serializeProgress(progressWith(validChain)));
  assert.throws(() => serializeCargoMissionProgress(progress, valid.state), /out-of-order/);
  assert.equal(theRoomScene(parseProgress(raw).progress).unlocked, false);
  assert.equal(saveMayaStoryEvent(storage, 'maya-met').changed, false);
  assert.equal(storage.getItem(SAVE_KEY), raw, 'the refusal must not alter the original save');
});

test('a complete legacy journal without the derived marker preserves The Room and appends the marker on normal cargo serialization', () => {
  const progress = progressWith([unrelated, ...validChain]);
  const loaded = parseCargoMissionProgress(serializeProgress(progress));
  assert.equal(loaded.status, 'ok');
  assert.equal(isMayaStoryUnlocked(loaded.progress), true);
  assert.equal(theRoomScene(loaded.progress).unlocked, true);

  const roundTrip = parseCargoMissionProgress(serializeCargoMissionProgress(loaded.progress, loaded.state));
  assert.equal(roundTrip.status, 'ok');
  assert.deepEqual(roundTrip.progress.journal.completed, [unrelated, ...validChain, MAYA_STORY_UNLOCK_ID]);
  const storage = storeWith(roundTrip.progress);
  assert.equal(saveMayaStoryEvent(storage, 'maya-met').status, 'saved');

  const stale = parseCargoMissionProgress(serializeProgress(progressWith(validChain.slice(0, -1))));
  assert.throws(() => serializeCargoMissionProgress(roundTrip.progress, stale.state), /early Maya unlock marker/);
});

test('drop-off without the return never opens The Room, with or without a forged marker', () => {
  for (const completed of [[collect, load, deliver], [collect, load, deliver, MAYA_STORY_UNLOCK_ID]]) {
    const progress = progressWith(completed);
    const storage = storeWith(progress);
    const raw = storage.getItem(SAVE_KEY);
    assert.equal(isMayaStoryUnlocked(progress), false);
    assert.equal(theRoomScene(progress).unlocked, false);
    assert.equal(saveMayaStoryEvent(storage, 'maya-met').changed, false);
    assert.equal(storage.getItem(SAVE_KEY), raw);
  }
});
