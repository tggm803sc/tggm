import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_KEY, SAVE_KEY, SAVE_VERSION, defaultProgress, parseProgress, serializeProgress } from '../src/progress.js';
import { PENDING_KEY } from '../src/save-status.js';
import { AIRPORT_CARGO_JOURNAL_EVENTS, MAYA_STORY_UNLOCK_ID } from '../src/cargo-mission-progress.js';
import {
  MAYA_STORY_JOURNAL_EVENTS,
  advanceMayaStory,
  parseMayaStoryProgress,
  saveMayaStoryEvent,
} from '../src/maya-story-progress.js';

function unlockedProgress() {
  return {
    ...defaultProgress(),
    journal: { completed: [...Object.values(AIRPORT_CARGO_JOURNAL_EVENTS), MAYA_STORY_UNLOCK_ID] },
  };
}

test('Maya and The Room remain locked until the airport cargo prerequisite is recorded', () => {
  const locked = defaultProgress();
  assert.equal(parseMayaStoryProgress(locked).status, 'locked');
  const attempt = advanceMayaStory(locked, 'maya-met');
  assert.equal(attempt.changed, false);
  assert.equal(attempt.reason, 'airport-cargo-required');
  assert.deepEqual(attempt.progress, locked);
});

test('Maya progression follows conversation, assignments, Dante, recording, review, release', () => {
  let progress = unlockedProgress();
  const expected = [
    ['maya-met', 'maya-assignments'],
    ['maya-assignments-complete', 'meet-dante'],
    ['dante-met', 'record-session'],
    ['recording-complete', 'review'],
    ['review-approved', 'release'],
    ['release-complete', 'complete'],
  ];
  for (const [event, stage] of expected) {
    const result = advanceMayaStory(progress, event);
    assert.equal(result.changed, true, event);
    progress = result.progress;
    assert.equal(result.state.stage, stage);
  }
  assert.deepEqual(
    progress.journal.completed.filter((id) => id.startsWith('maya:')),
    [MAYA_STORY_UNLOCK_ID, ...Object.values(MAYA_STORY_JOURNAL_EVENTS)],
  );
});

test('Maya progression rejects out-of-order events without changing save data', () => {
  const progress = unlockedProgress();
  const result = advanceMayaStory(progress, 'dante-met');
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'out-of-order');
  assert.deepEqual(result.progress, progress);
});

test('corrupt Maya journal order fails closed instead of skipping story beats', () => {
  const progress = {
    ...unlockedProgress(),
    journal: {
      completed: [
        ...Object.values(AIRPORT_CARGO_JOURNAL_EVENTS),
        MAYA_STORY_UNLOCK_ID,
        MAYA_STORY_JOURNAL_EVENTS['maya-met'],
        MAYA_STORY_JOURNAL_EVENTS['dante-met'],
      ],
    },
  };
  assert.equal(parseMayaStoryProgress(progress).status, 'corrupt');
  const result = advanceMayaStory(progress, 'recording-complete');
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'invalid-story-order');
});

test('Maya story progression does not force a career choice or drop unrelated journal entries', () => {
  const progress = {
    ...unlockedProgress(),
    career: 'DJ',
    journal: {
      completed: ['act-one:studio', ...Object.values(AIRPORT_CARGO_JOURNAL_EVENTS), MAYA_STORY_UNLOCK_ID],
    },
  };
  const result = advanceMayaStory(progress, 'maya-met');
  assert.equal(result.progress.career, 'DJ');
  assert.deepEqual(result.progress.journal.completed, [
    'act-one:studio',
    ...Object.values(AIRPORT_CARGO_JOURNAL_EVENTS),
    MAYA_STORY_UNLOCK_ID,
    MAYA_STORY_JOURNAL_EVENTS['maya-met'],
  ]);
});

function memoryStore(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

test('Maya story event persists through the verified save-v3 writer and retry is idempotent', () => {
  const store = memoryStore({
    [SAVE_KEY]: serializeProgress({
      ...unlockedProgress(),
      journal: { completed: ['act-one:studio', ...Object.values(AIRPORT_CARGO_JOURNAL_EVENTS), MAYA_STORY_UNLOCK_ID] },
    }),
  });
  const first = saveMayaStoryEvent(store, 'maya-met');
  assert.equal(first.status, 'saved');
  assert.equal(first.changed, true);
  const saved = parseProgress(store.getItem(SAVE_KEY)).progress;
  assert.deepEqual(saved.journal.completed, [
    'act-one:studio',
    ...Object.values(AIRPORT_CARGO_JOURNAL_EVENTS),
    MAYA_STORY_UNLOCK_ID,
    MAYA_STORY_JOURNAL_EVENTS['maya-met'],
  ]);
  assert.equal(store.getItem(PENDING_KEY), null);
  const retry = saveMayaStoryEvent(store, 'maya-met');
  assert.equal(retry.status, 'already-complete');
  assert.equal(retry.changed, false);
});

test('Maya story writer leaves newer save schemas untouched', () => {
  const raw = JSON.stringify({ version: SAVE_VERSION + 1, best: 12, runs: 4, lastRun: 12 });
  const store = memoryStore({ [SAVE_KEY]: raw });
  assert.equal(saveMayaStoryEvent(store, 'maya-met').status, 'newer');
  assert.equal(store.getItem(SAVE_KEY), raw);
});

test('Maya story writer backs up a corrupt save but does not overwrite it', () => {
  const raw = '{broken-save';
  const store = memoryStore({ [SAVE_KEY]: raw });
  assert.equal(saveMayaStoryEvent(store, 'maya-met').status, 'corrupt');
  assert.equal(store.getItem(BACKUP_KEY), raw);
  assert.equal(store.getItem(SAVE_KEY), raw);
});

test('Maya story writer reports unavailable storage honestly', () => {
  assert.equal(saveMayaStoryEvent(null, 'maya-met').status, 'unavailable');
});

test('a forged Maya unlock marker without the completed airport chain fails closed', () => {
  const forged = {
    ...defaultProgress(),
    journal: { completed: [MAYA_STORY_UNLOCK_ID] },
  };
  assert.equal(parseMayaStoryProgress(forged).status, 'corrupt');
  const raw = serializeProgress(forged);
  const store = memoryStore({ [SAVE_KEY]: raw });
  assert.equal(saveMayaStoryEvent(store, 'maya-met').status, 'corrupt');
  assert.equal(store.getItem(SAVE_KEY), raw);
  assert.equal(store.getItem(BACKUP_KEY), raw);
});
