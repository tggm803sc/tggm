import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARGO_MISSION_SAVE_KEY,
  CARGO_MISSION_BACKUP_KEY,
  loadCargoMissionProgress,
  parseCargoMissionProgress,
  saveCargoMissionProgress,
  serializeCargoMissionProgress,
} from '../src/cargo-mission-progress.js';
import { advanceCargoMission, createCargoMissionState } from '../src/cargo-mission.js';

function store(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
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

test('cargo mission progress uses a dedicated save key and round-trips valid stages', () => {
  const storage = store();
  let state = createCargoMissionState();
  state = advanceCargoMission(state, 'van-collected').state;
  assert.equal(saveCargoMissionProgress(storage, state), 'saved');
  assert.ok(storage.getItem(CARGO_MISSION_SAVE_KEY));
  assert.equal(loadCargoMissionProgress(storage).state.stage, 'load-cargo');
  assert.equal(loadCargoMissionProgress(storage).status, 'ok');
});

test('completed mission round-trips the Maya unlock only from the valid event chain', () => {
  const raw = serializeCargoMissionProgress(completedState());
  const parsed = parseCargoMissionProgress(raw);
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.state.stage, 'complete');
  assert.equal(parsed.state.mayaUnlocked, true);
});

test('forged unlocks and out-of-order saved events fail closed', () => {
  const forged = JSON.stringify({
    schemaVersion: 1, stage: 'complete', completedEvents: [], mayaUnlocked: true,
  });
  assert.equal(parseCargoMissionProgress(forged).status, 'corrupt');
  const skipped = JSON.stringify({
    schemaVersion: 1, stage: 'return-van', completedEvents: ['cargo-delivered'], mayaUnlocked: false,
  });
  assert.equal(parseCargoMissionProgress(skipped).status, 'corrupt');
});

test('corrupt progress is backed up before a fresh mission is offered', () => {
  const storage = store({ [CARGO_MISSION_SAVE_KEY]: '{broken' });
  const loaded = loadCargoMissionProgress(storage);
  assert.equal(loaded.status, 'corrupt');
  assert.equal(loaded.state.stage, 'collect-van');
  assert.equal(storage.getItem(CARGO_MISSION_BACKUP_KEY), '{broken');
});

test('newer progress is read-only and is never overwritten', () => {
  const raw = JSON.stringify({ schemaVersion: 2, stage: 'future-stage' });
  const storage = store({ [CARGO_MISSION_SAVE_KEY]: raw });
  const loaded = loadCargoMissionProgress(storage);
  assert.equal(loaded.status, 'newer');
  assert.equal(loaded.writable, false);
  assert.equal(saveCargoMissionProgress(storage, loaded.state, { writable: loaded.writable }), 'read-only');
  assert.equal(storage.getItem(CARGO_MISSION_SAVE_KEY), raw);
});

test('invalid state cannot be serialized and blocked storage is non-fatal', () => {
  assert.throws(() => serializeCargoMissionProgress({
    stage: 'complete', completedEvents: [], mayaUnlocked: true,
  }), /invalid/);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(loadCargoMissionProgress(blocked).status, 'unavailable');
  assert.equal(saveCargoMissionProgress(blocked, createCargoMissionState()), 'unavailable');
});
