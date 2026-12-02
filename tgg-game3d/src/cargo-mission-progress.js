import {
  advanceCargoMission,
  createCargoMissionState,
} from './cargo-mission.js';

export const CARGO_MISSION_SAVE_KEY = 'tgg.world.aircargo.v1';
export const CARGO_MISSION_BACKUP_KEY = 'tgg.world.aircargo.backup.v1';
export const CARGO_MISSION_SAVE_VERSION = 1;

function replayEvents(events) {
  let state = createCargoMissionState();
  for (const event of events) {
    const result = advanceCargoMission(state, event);
    if (!result.changed) return null;
    state = result.state;
  }
  return state;
}

export function parseCargoMissionProgress(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return { state: createCargoMissionState(), status: 'empty', writable: true };
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return { state: createCargoMissionState(), status: 'corrupt', writable: true };
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { state: createCargoMissionState(), status: 'corrupt', writable: true };
  }
  const version = Number(payload.schemaVersion ?? payload.version);
  if (Number.isInteger(version) && version > CARGO_MISSION_SAVE_VERSION) {
    return { state: createCargoMissionState(), status: 'newer', writable: false };
  }
  if (version !== CARGO_MISSION_SAVE_VERSION || !Array.isArray(payload.completedEvents)) {
    return { state: createCargoMissionState(), status: 'corrupt', writable: true };
  }

  const state = replayEvents(payload.completedEvents);
  if (
    !state
    || payload.stage !== state.stage
    || Boolean(payload.mayaUnlocked) !== state.mayaUnlocked
  ) {
    return { state: createCargoMissionState(), status: 'corrupt', writable: true };
  }
  return { state, status: 'ok', writable: true };
}

export function serializeCargoMissionProgress(state) {
  const rebuilt = replayEvents(state?.completedEvents ?? []);
  if (
    !rebuilt
    || state?.stage !== rebuilt.stage
    || Boolean(state?.mayaUnlocked) !== rebuilt.mayaUnlocked
  ) {
    throw new TypeError('Refusing to serialize invalid cargo mission progress');
  }
  return JSON.stringify({
    schemaVersion: CARGO_MISSION_SAVE_VERSION,
    stage: rebuilt.stage,
    completedEvents: rebuilt.completedEvents,
    mayaUnlocked: rebuilt.mayaUnlocked,
  });
}

export function loadCargoMissionProgress(storage) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { state: createCargoMissionState(), status: 'unavailable', writable: false };
  }
  let raw;
  try {
    raw = storage.getItem(CARGO_MISSION_SAVE_KEY);
  } catch {
    return { state: createCargoMissionState(), status: 'unavailable', writable: false };
  }
  const parsed = parseCargoMissionProgress(raw);
  if (parsed.status === 'corrupt' && raw !== null) {
    try {
      storage.setItem(CARGO_MISSION_BACKUP_KEY, raw);
    } catch {
      // Preserve the playable fresh mission even when the backup cannot be written.
    }
  }
  return parsed;
}

export function saveCargoMissionProgress(storage, state, { writable = true } = {}) {
  if (!writable) return 'read-only';
  if (!storage || typeof storage.setItem !== 'function') return 'unavailable';
  try {
    storage.setItem(CARGO_MISSION_SAVE_KEY, serializeCargoMissionProgress(state));
    return 'saved';
  } catch {
    return 'unavailable';
  }
}
