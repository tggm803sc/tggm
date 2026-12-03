import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_KEY,
  SAVE_VERSION,
  BACKUP_KEY,
  defaultProgress,
  parseProgress,
} from '../src/progress.js';
import {
  AIRPORT_CARGO_JOURNAL_EVENTS,
  MAYA_STORY_UNLOCK_ID,
  loadCargoMissionProgress,
  parseCargoMissionProgress,
  saveCargoMissionProgress,
  serializeCargoMissionProgress,
  isMayaStoryUnlocked,
} from '../src/cargo-mission-progress.js';
import { advanceCargoMission, createCargoMissionState } from '../src/cargo-mission.js';
import { PENDING_KEY } from '../src/save-status.js';

function store(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    values,
  };
}

function completedState() {
  let state = createCargoMissionState();
  for (const event of ['van-collected', 'cargo-loaded', 'cargo-delivered', 'van-returned']) {
    state = advanceCargoMission(state, event).state;
  }
  return state;
}

test('cargo mission milestones are stored in the existing save-v3 journal key', () => {
  const existing = {
    ...defaultProgress(),
    best: 31.5,
    runs: 4,
    lastRun: 35,
    ui: { lastScreen: 6 },
    journal: { completed: ['studio-808:mastered'] },
  };
  const storage = store({ [SAVE_KEY]: JSON.stringify(existing) });
  const loaded = loadCargoMissionProgress(storage);
  assert.equal(loaded.status, 'ok');
  let state = advanceCargoMission(loaded.state, 'van-collected').state;
  const saved = saveCargoMissionProgress(storage, loaded.progress, state);
  assert.equal(saved.status, 'saved');
  const raw = storage.getItem(SAVE_KEY);
  const parsed = parseProgress(raw).progress;
  assert.equal(parsed.best, 31.5);
  assert.equal(parsed.runs, 4);
  assert.equal(parsed.lastRun, 35);
  assert.equal(storage.getItem(PENDING_KEY), null);
  assert.equal(parsed.ui.lastScreen, 6);
  assert.deepEqual(parsed.journal.completed, [
    'studio-808:mastered',
    AIRPORT_CARGO_JOURNAL_EVENTS['van-collected'],
  ]);
  assert.equal(storage.values.has('tgg.world.aircargo.v1'), false);
});

test('the existing journal reconstructs cargo stage and Maya unlock from ordered entries', () => {
  const progress = {
    ...defaultProgress(),
    journal: {
      completed: Object.values(AIRPORT_CARGO_JOURNAL_EVENTS),
    },
  };
  const raw = serializeCargoMissionProgress(defaultProgress(), completedState());
  const parsed = parseCargoMissionProgress(raw);
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.state.stage, 'complete');
  assert.equal(parsed.state.mayaUnlocked, true);
  assert.deepEqual(parsed.progress.journal.completed, [
    ...Object.values(AIRPORT_CARGO_JOURNAL_EVENTS),
    MAYA_STORY_UNLOCK_ID,
  ]);
});

test('forged unlocks and out-of-order journal entries fail closed and preserve unrelated history', () => {
  const forged = {
    ...defaultProgress(),
    journal: { completed: ['airport-cargo:van-returned'] },
  };
  const parsed = parseCargoMissionProgress(JSON.stringify(forged));
  assert.equal(parsed.status, 'corrupt');
  assert.equal(parsed.state.stage, 'collect-van');
  assert.deepEqual(parsed.progress.journal.completed, []);

  const unrelated = {
    ...defaultProgress(),
    journal: { completed: ['act-one:studio', 'airport-cargo:cargo-delivered'] },
  };
  const skipped = parseCargoMissionProgress(JSON.stringify(unrelated));
  assert.equal(skipped.status, 'corrupt');
  assert.deepEqual(skipped.progress.journal.completed, ['act-one:studio']);
});

test('corrupt save-v3 payload is backed up through the existing recovery key', () => {
  const storage = store({ [SAVE_KEY]: '{broken' });
  const loaded = loadCargoMissionProgress(storage);
  assert.equal(loaded.status, 'corrupt');
  assert.equal(loaded.state.stage, 'collect-van');
  assert.equal(storage.getItem(BACKUP_KEY), '{broken');
});

test('newer save-v3 data remains read-only and is never overwritten', () => {
  const raw = JSON.stringify({ version: SAVE_VERSION + 1, best: 20, runs: 2, journal: { completed: [] } });
  const storage = store({ [SAVE_KEY]: raw });
  const loaded = loadCargoMissionProgress(storage);
  assert.equal(loaded.status, 'newer');
  const result = saveCargoMissionProgress(storage, loaded.progress, loaded.state, { writable: false });
  assert.equal(result.status, 'newer');
  assert.equal(storage.getItem(SAVE_KEY), raw);
});

test('invalid cargo state cannot be serialized and blocked storage is non-fatal', () => {
  assert.throws(() => serializeCargoMissionProgress(defaultProgress(), {
    stage: 'complete', completedEvents: [], mayaUnlocked: true,
  }), /invalid/);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(loadCargoMissionProgress(blocked).status, 'unavailable');
  assert.equal(saveCargoMissionProgress(blocked, defaultProgress(), createCargoMissionState()).status, 'unavailable');
});

test('repairing a corrupt cargo journal does not reintroduce its invalid events on save', () => {
  const raw = JSON.stringify({
    ...defaultProgress(),
    best: 28,
    runs: 3,
    journal: { completed: ['act-one:studio', 'airport-cargo:van-returned'] },
  });
  const storage = store({ [SAVE_KEY]: raw });
  const loaded = loadCargoMissionProgress(storage);
  assert.equal(loaded.status, 'corrupt');
  const state = advanceCargoMission(loaded.state, 'van-collected').state;
  const saved = saveCargoMissionProgress(storage, loaded.progress, state);
  assert.equal(saved.status, 'saved');
  const roundTrip = loadCargoMissionProgress(storage);
  assert.equal(roundTrip.status, 'ok');
  assert.equal(roundTrip.state.stage, 'load-cargo');
  assert.equal(roundTrip.progress.best, 28);
  assert.deepEqual(roundTrip.progress.journal.completed, [
    'act-one:studio',
    'airport-cargo:van-collected',
  ]);
});

test('Maya unlock marker cannot exist before the full airport return chain', () => {
  const forged = {
    ...defaultProgress(),
    journal: { completed: [MAYA_STORY_UNLOCK_ID] },
  };
  const parsed = parseCargoMissionProgress(JSON.stringify(forged));
  assert.equal(parsed.status, 'corrupt');
  assert.equal(parsed.state.mayaUnlocked, false);
  assert.equal(isMayaStoryUnlocked(forged), false);
});

test('the shared journal gate exposes Maya only after a valid completed cargo chain', () => {
  const locked = defaultProgress();
  assert.equal(isMayaStoryUnlocked(locked), false);
  const unlocked = parseCargoMissionProgress(
    serializeCargoMissionProgress(defaultProgress(), completedState()),
  );
  assert.equal(isMayaStoryUnlocked(unlocked.progress), true);
});
