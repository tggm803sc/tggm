import {
  SAVE_KEY,
  BACKUP_KEY,
  appendJournalCompletion,
  parseProgress,
  serializeProgress,
} from './progress.js';
import { advanceCargoMission, createCargoMissionState } from './cargo-mission.js';
import { mergeProgress } from './cloud.js';
import { writeProgressVerified } from './save-status.js';
import { awardCareerEvent } from './career-progression.js';

export const AIRPORT_CARGO_JOURNAL_PREFIX = 'airport-cargo:';
export const MAYA_STORY_UNLOCK_ID = 'maya:story-unlocked';
export const AIRPORT_CARGO_JOURNAL_EVENTS = Object.freeze({
  'van-collected': `${AIRPORT_CARGO_JOURNAL_PREFIX}van-collected`,
  'cargo-loaded': `${AIRPORT_CARGO_JOURNAL_PREFIX}cargo-loaded`,
  'cargo-delivered': `${AIRPORT_CARGO_JOURNAL_PREFIX}cargo-delivered`,
  'van-returned': `${AIRPORT_CARGO_JOURNAL_PREFIX}van-returned`,
});

const EVENT_BY_JOURNAL_ID = Object.freeze(
  Object.fromEntries(Object.entries(AIRPORT_CARGO_JOURNAL_EVENTS).map(([event, id]) => [id, event])),
);

function replayJournal(progress) {
  const entries = progress?.journal?.completed ?? [];
  let state = createCargoMissionState();
  for (const id of entries) {
    if (id === MAYA_STORY_UNLOCK_ID) {
      // The marker follows the return. A later return cannot retroactively
      // make an earlier marker valid.
      if (state.stage !== 'complete') return null;
      continue;
    }
    if (!Object.hasOwn(EVENT_BY_JOURNAL_ID, id)) continue;
    const result = advanceCargoMission(state, EVENT_BY_JOURNAL_ID[id]);
    if (!result.changed) return null;
    state = result.state;
  }
  return state;
}

function withoutCargoJournalEntries(progress) {
  return {
    ...progress,
    journal: {
      completed: (progress?.journal?.completed ?? [])
        .filter((id) => typeof id !== 'string' || (
          !id.startsWith(AIRPORT_CARGO_JOURNAL_PREFIX) && id !== MAYA_STORY_UNLOCK_ID
        )),
    },
  };
}

export function parseCargoMissionProgress(raw) {
  const parsed = parseProgress(raw);
  if (parsed.status === 'newer') {
    return {
      state: createCargoMissionState(),
      progress: parsed.progress,
      status: 'newer',
      writable: false,
    };
  }
  if (parsed.status === 'corrupt') {
    return { state: createCargoMissionState(), progress: parsed.progress, status: 'corrupt', writable: true };
  }
  const state = replayJournal(parsed.progress);
  if (!state) {
    return {
      state: createCargoMissionState(),
      progress: withoutCargoJournalEntries(parsed.progress),
      status: 'corrupt',
      writable: true,
    };
  }
  return {
    state,
    progress: parsed.progress,
    status: parsed.status,
    writable: parsed.status !== 'newer',
  };
}

export function serializeCargoMissionProgress(progress, state) {
  let next = progress;
  const rebuilt = replayJournal({
    journal: {
      completed: Object.entries(AIRPORT_CARGO_JOURNAL_EVENTS)
        .filter(([event]) => state?.completedEvents?.includes(event))
        .map(([, id]) => id),
    },
  });
  if (
    !rebuilt
    || rebuilt.stage !== state?.stage
    || rebuilt.mayaUnlocked !== Boolean(state?.mayaUnlocked)
  ) {
    throw new TypeError('Refusing to serialize invalid cargo mission progress');
  }
  if (
    next?.journal?.completed?.includes(MAYA_STORY_UNLOCK_ID)
    && state.stage !== 'complete'
  ) throw new TypeError('Refusing to preserve an early Maya unlock marker');
  for (const event of state.completedEvents) {
    const journalId = AIRPORT_CARGO_JOURNAL_EVENTS[event];
    if (journalId) next = appendJournalCompletion(next, journalId);
  }
  if (state.mayaUnlocked) next = appendJournalCompletion(next, MAYA_STORY_UNLOCK_ID);
  if (!replayJournal(next)) throw new TypeError('Refusing to serialize out-of-order cargo journal entries');
  return serializeProgress(next);
}

export function loadCargoMissionProgress(storage) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { state: createCargoMissionState(), progress: null, status: 'unavailable', writable: false };
  }
  let raw;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return { state: createCargoMissionState(), progress: null, status: 'unavailable', writable: false };
  }
  const loaded = parseCargoMissionProgress(raw);
  if (loaded.status === 'corrupt' && raw !== null) {
    try {
      storage.setItem(BACKUP_KEY, raw);
    } catch {
      // Keep the mission playable if the existing save backup cannot be written.
    }
  }
  return loaded;
}

/**
 * Award every cargo beat the selected career has not banked yet. Replaying the
 * same run only re-reads milestones the save already holds, so it pays nothing.
 */
function awardCargoCareer(value, state, careerId) {
  let progression = value?.career;
  let next = value;
  const rewards = [];
  let changed = false;
  if (!careerId) return { progress: next, rewards, changed };
  for (const event of state?.completedEvents ?? []) {
    const journalId = AIRPORT_CARGO_JOURNAL_EVENTS[event];
    if (!journalId) continue;
    const result = awardCareerEvent(progression, careerId, journalId);
    if (!result.changed) continue;
    progression = result.progression;
    next = { ...next, career: progression };
    rewards.push(result.reward);
    changed = true;
  }
  return { progress: next, rewards, changed };
}

export function saveCargoMissionProgress(storage, progress, state, { writable = true, careerId = null } = {}) {
  if (!writable) return { status: 'newer', progress };
  if (
    !storage
    || typeof storage.getItem !== 'function'
    || typeof storage.setItem !== 'function'
  ) return { status: 'unavailable', progress };
  try {
    const latestRaw = storage.getItem(SAVE_KEY);
    const latest = parseCargoMissionProgress(latestRaw);
    if (latest.status === 'newer') return { status: 'newer', progress };
    if (latest.status === 'corrupt' && latestRaw !== null) {
      try { storage.setItem(BACKUP_KEY, latestRaw); } catch { /* best-effort recovery */ }
    }
    const merged = mergeProgress(progress, latest.progress ?? parseProgress(latestRaw).progress);
    const serialized = serializeCargoMissionProgress(merged, state);
    const parsedNext = parseProgress(serialized).progress;
    const awarded = awardCargoCareer(parsedNext, state, careerId);
    const verified = writeProgressVerified(storage, awarded.progress);
    return verified.ok
      ? { status: 'saved', progress: awarded.progress, rewards: awarded.rewards }
      : { status: 'unavailable', progress };
  } catch {
    return { status: 'unavailable', progress };
  }
}

/** Shared campaign gate for the existing Maya story flow. */
export function isMayaStoryUnlocked(progress) {
  const state = replayJournal(progress);
  // A complete legacy journal can lack the redundant marker. Preserve access
  // based on its ordered cargo events, just like The Room's save loader.
  return Boolean(state && state.stage === 'complete' && state.mayaUnlocked);
}
