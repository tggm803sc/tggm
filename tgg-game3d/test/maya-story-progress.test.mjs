import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProgress } from '../src/progress.js';
import { MAYA_STORY_UNLOCK_ID } from '../src/cargo-mission-progress.js';
import {
  MAYA_STORY_JOURNAL_EVENTS,
  advanceMayaStory,
  parseMayaStoryProgress,
} from '../src/maya-story-progress.js';

function unlockedProgress() {
  return {
    ...defaultProgress(),
    journal: { completed: [MAYA_STORY_UNLOCK_ID] },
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

test('Maya story progression preserves the player career and unrelated journal entries', () => {
  const progress = {
    ...unlockedProgress(),
    career: 'DJ',
    journal: {
      completed: [MAYA_STORY_UNLOCK_ID, 'act-one:studio'],
    },
  };
  const result = advanceMayaStory(progress, 'maya-met');
  assert.equal(result.progress.career, 'DJ');
  assert.deepEqual(result.progress.journal.completed, [
    MAYA_STORY_UNLOCK_ID,
    'act-one:studio',
    MAYA_STORY_JOURNAL_EVENTS['maya-met'],
  ]);
});
