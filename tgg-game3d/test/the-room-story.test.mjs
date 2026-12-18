import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_KEY,
  SAVE_KEY,
  defaultProgress,
  parseProgress,
  serializeProgress,
  studioRelease,
  studioSession,
} from '../src/progress.js';
import {
  AIRPORT_CARGO_JOURNAL_EVENTS,
  MAYA_STORY_UNLOCK_ID,
} from '../src/cargo-mission-progress.js';
import { MAYA_STORY_JOURNAL_EVENTS, saveMayaStudioSession } from '../src/maya-story-progress.js';
import {
  THE_ROOM,
  THE_ROOM_BEATS,
  completeRoomBeat,
  theRoomScene,
} from '../src/the-room-story.js';
import {
  assignmentChecklist,
  createStudioSession,
  recordTake,
  releaseTake,
  reviewTake,
  setLeadTrack,
  setTempo,
  toggleStep,
} from '../src/studio-session.js';

function memoryStore(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

function cargoUnlockedProgress(extraJournal = []) {
  return {
    ...defaultProgress(),
    journal: {
      completed: [
        ...extraJournal,
        ...Object.values(AIRPORT_CARGO_JOURNAL_EVENTS),
        MAYA_STORY_UNLOCK_ID,
      ],
    },
  };
}

function storeWith(progress) {
  return memoryStore({ [SAVE_KEY]: serializeProgress(progress) });
}

function read(store) {
  return parseProgress(store.getItem(SAVE_KEY)).progress;
}

function program(session, trackId, steps) {
  let next = session;
  for (const step of steps) next = toggleStep(next, trackId, step).session;
  return next;
}

function readyTake() {
  let session = createStudioSession();
  session = setTempo(session, 92).session;
  session = program(session, 'drums', [0, 4, 8, 12]);
  session = program(session, 'bass', [0, 6, 10]);
  session = program(session, 'keys', [2, 7, 11, 14]);
  session = setLeadTrack(session, 'keys').session;
  return recordTake(session, { now: '2026-12-02T00:00:00.000Z' }).take;
}

test('the room stays locked until the full airport cargo chain is recorded', () => {
  const locked = theRoomScene(defaultProgress());
  assert.equal(locked.unlocked, false);
  assert.equal(locked.status, 'locked');
  assert.equal(locked.beat, null);
  assert.match(locked.objective, /cargo van/i);

  const store = memoryStore();
  const result = completeRoomBeat(store, 'meet-maya', { progress: defaultProgress() });
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'airport-cargo-required');
  assert.equal(store.getItem(SAVE_KEY), null, 'a locked beat must not write a save');
});

test('a saved Maya beat without the cargo chain fails closed as corrupt', () => {
  const forged = {
    ...defaultProgress(),
    journal: { completed: [MAYA_STORY_JOURNAL_EVENTS['maya-met']] },
  };
  const scene = theRoomScene(forged);
  assert.equal(scene.unlocked, false);
  assert.equal(scene.status, 'corrupt');
  const store = storeWith(forged);
  const result = completeRoomBeat(store, 'meet-maya', { progress: forged });
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'corrupt');
  assert.equal(store.getItem(BACKUP_KEY), null);
});

test('the six beats follow the approved order and each writes one journal event', () => {
  assert.deepEqual(THE_ROOM_BEATS.map((beat) => beat.journalId), Object.values(MAYA_STORY_JOURNAL_EVENTS));
  assert.equal(THE_ROOM_BEATS.length, 6);
  assert.equal(THE_ROOM.dialogueStatus, 'not-approved');
  for (const beat of THE_ROOM_BEATS) {
    assert.equal(typeof beat.objective, 'string');
    assert.equal(Object.hasOwn(beat, 'dialogue'), false, `${beat.id} must not carry character dialogue`);
    assert.equal(Object.hasOwn(beat, 'line'), false, `${beat.id} must not carry character dialogue`);
  }
});

test('the full Maya and Dante beat chain records through the shared save writer', () => {
  const store = storeWith(cargoUnlockedProgress(['act-one:studio']));
  const take = readyTake();
  const review = reviewTake(take);
  const release = releaseTake(take, { title: 'Room mix' });

  let progress = read(store);

  // The assignment beat must be refused while the console checks are unmet.
  const early = completeRoomBeat(store, 'assignments', { progress });
  assert.equal(early.changed, false);
  assert.equal(early.reason, 'out-of-order');

  let result = completeRoomBeat(store, 'meet-maya', { progress });
  assert.equal(result.changed, true);
  assert.equal(result.scene.stage, 'maya-assignments');
  progress = read(store);

  result = completeRoomBeat(store, 'assignments', { progress });
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'assignment-incomplete');

  result = completeRoomBeat(store, 'assignments', {
    progress,
    assignment: { complete: true, items: [] },
  });
  assert.equal(result.changed, true);
  assert.equal(result.scene.stage, 'meet-dante');
  progress = read(store);

  result = completeRoomBeat(store, 'meet-dante', { progress });
  assert.equal(result.changed, true);
  assert.equal(result.scene.stage, 'record-session');
  progress = read(store);

  result = completeRoomBeat(store, 'record', { progress });
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'take-required');

  result = completeRoomBeat(store, 'record', { progress, take: { ...take, score: 30 } });
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'take-below-pass-score');

  result = completeRoomBeat(store, 'record', { progress, take });
  assert.equal(result.changed, true);
  assert.equal(result.scene.stage, 'review');
  progress = read(store);

  result = completeRoomBeat(store, 'review', { progress, take, review: { approved: false } });
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'review-not-approved');

  result = completeRoomBeat(store, 'review', { progress, take, review });
  assert.equal(result.changed, true);
  assert.equal(result.scene.stage, 'release');
  progress = read(store);

  result = completeRoomBeat(store, 'release', { progress, release: { ok: false } });
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'release-required');

  result = completeRoomBeat(store, 'release', { progress, release });
  assert.equal(result.changed, true);
  assert.equal(result.scene.stage, 'complete');
  assert.equal(result.scene.status, 'complete');
  assert.equal(result.scene.beat, null);

  const saved = read(store);
  assert.deepEqual(
    saved.journal.completed.filter((id) => String(id).startsWith('maya:')),
    [MAYA_STORY_UNLOCK_ID, ...Object.values(MAYA_STORY_JOURNAL_EVENTS)],
  );
  assert.ok(saved.journal.completed.includes('act-one:studio'), 'unrelated journal entries survive');
  assert.equal(saved.runs, 0, 'story progress does not touch run records');

  // The released take is stored with the release beat, not after it.
  assert.deepEqual(saved.studio, {
    title: 'Room mix',
    tempo: take.tempo,
    leadTrack: 'keys',
    score: release.release.score,
    tracksUsed: take.tracksUsed,
    totalSteps: take.totalSteps,
    releasedAt: null,
  });
});

test('beats cannot be skipped or repeated once their event is saved', () => {
  const store = storeWith(cargoUnlockedProgress());
  const progress = read(store);
  const skipped = completeRoomBeat(store, 'meet-dante', { progress });
  assert.equal(skipped.changed, false);
  assert.equal(skipped.reason, 'out-of-order');

  const first = completeRoomBeat(store, 'meet-maya', { progress });
  assert.equal(first.changed, true);
  const repeat = completeRoomBeat(store, 'meet-maya', { progress: read(store) });
  assert.equal(repeat.changed, false);
  assert.equal(repeat.reason, 'already-complete');
});

test('a scene read at the complete stage reports completion instead of a beat', () => {
  const progress = cargoUnlockedProgress();
  progress.journal.completed.push(...Object.values(MAYA_STORY_JOURNAL_EVENTS));
  const scene = theRoomScene(progress);
  assert.equal(scene.unlocked, true);
  assert.equal(scene.status, 'complete');
  assert.equal(scene.beat, null);
  assert.match(scene.objective, /complete/i);
});

test('the assignment view reflects the live studio session', () => {
  assert.equal(assignmentChecklist(createStudioSession()).complete, false);
  assert.equal(assignmentChecklist(createStudioSession()).items.length, 3);
  let session = createStudioSession();
  session = setTempo(session, 96).session;
  session = program(session, 'drums', [0, 2, 4, 6, 8, 10]);
  session = program(session, 'bass', [0, 4, 8]);
  session = program(session, 'keys', [2, 6, 10]);
  session = setLeadTrack(session, 'drums').session;
  assert.equal(assignmentChecklist(session).complete, true);
});

test('the released take survives a reload and is written only with the release beat', () => {
  const take = readyTake();
  const release = releaseTake(take, { title: 'Room mix', now: '2026-12-02T12:00:00.000Z' });
  const atRelease = cargoUnlockedProgress(Object.values(MAYA_STORY_JOURNAL_EVENTS).slice(0, 5));
  const store = storeWith(atRelease);
  const progress = read(store);
  assert.equal(theRoomScene(progress).stage, 'release');

  // A refused release writes neither the journal event nor the take.
  const refused = completeRoomBeat(store, 'release', { progress, release: { ok: false } });
  assert.equal(refused.changed, false);
  assert.equal(studioRelease(read(store)), null);

  const done = completeRoomBeat(store, 'release', { progress, release });
  assert.equal(done.changed, true);
  assert.ok(studioRelease(done.progress), 'the take lands in the same write as the beat');

  // A fresh boot parses the stored payload; the take is still there.
  const reloaded = read(store);
  assert.deepEqual(studioRelease(reloaded), {
    title: 'Room mix',
    tempo: take.tempo,
    leadTrack: 'keys',
    score: release.release.score,
    tracksUsed: take.tracksUsed,
    totalSteps: take.totalSteps,
    releasedAt: '2026-12-02T12:00:00.000Z',
  });
  assert.equal(theRoomScene(reloaded).status, 'complete');
  assert.equal(studioRelease(defaultProgress()), null);
});


test('Studio 808 arrangement autosave is gated and resumes from the shared campaign save', () => {
  const lockedStore = memoryStore();
  const arrangement = {
    tempo: 96,
    leadTrack: 'keys',
    steps: {
      drums: Array.from({ length: 16 }, (_, index) => index % 4 === 0),
      bass: Array.from({ length: 16 }, (_, index) => index % 3 === 0),
      keys: Array.from({ length: 16 }, (_, index) => index % 5 === 0),
      vocal: Array.from({ length: 16 }, () => false),
    },
    updatedAt: '2026-12-03T04:00:00.000Z',
  };

  const refused = saveMayaStudioSession(lockedStore, arrangement);
  assert.equal(refused.status, 'locked');
  assert.equal(lockedStore.getItem(SAVE_KEY), null, 'locked story cannot write a studio snapshot');

  const unlockedStore = storeWith(cargoUnlockedProgress(['act-one:studio']));
  const saved = saveMayaStudioSession(unlockedStore, arrangement);
  assert.equal(saved.status, 'saved');
  assert.equal(saved.changed, true);
  assert.deepEqual(studioSession(read(unlockedStore)), arrangement);
  assert.ok(read(unlockedStore).journal.completed.includes('act-one:studio'));

  // Reloading the save is enough to rebuild the arrangement; no second key is used.
  const rebooted = parseProgress(unlockedStore.getItem(SAVE_KEY)).progress;
  assert.deepEqual(studioSession(rebooted), arrangement);

  const newerStore = memoryStore({
    [SAVE_KEY]: JSON.stringify({ version: 999, studioSession: arrangement }),
  });
  assert.equal(saveMayaStudioSession(newerStore, arrangement).status, 'newer');
  assert.equal(JSON.parse(newerStore.getItem(SAVE_KEY)).version, 999);
});
