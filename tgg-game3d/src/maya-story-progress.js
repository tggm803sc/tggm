import { BACKUP_KEY, SAVE_KEY, appendJournalCompletion, parseProgress, serializeProgress, setStudioSession } from './progress.js';
import { writeProgressVerified } from './save-status.js';
import { parseCargoMissionProgress } from './cargo-mission-progress.js';
import { awardCareerEvent } from './career-progression.js';

export const MAYA_STORY_JOURNAL_EVENTS = Object.freeze({
  'maya-met': 'maya:met',
  'maya-assignments-complete': 'maya:assignments-complete',
  'dante-met': 'maya:dante-met',
  'recording-complete': 'maya:recording-complete',
  'review-approved': 'maya:review-approved',
  'release-complete': 'maya:release-complete',
});

const ORDERED_EVENTS = Object.freeze(Object.keys(MAYA_STORY_JOURNAL_EVENTS));
const ORDERED_IDS = Object.freeze(ORDERED_EVENTS.map((event) => MAYA_STORY_JOURNAL_EVENTS[event]));
const STAGES = Object.freeze([
  'meet-maya',
  'maya-assignments',
  'meet-dante',
  'record-session',
  'review',
  'release',
  'complete',
]);

function completedIds(progress) {
  const entries = progress?.journal?.completed;
  return Array.isArray(entries) ? entries.filter((id) => ORDERED_IDS.includes(id)) : [];
}

/**
 * Read the Maya / The Room progression from the shared campaign journal.
 * This is a progression contract only; it does not claim scenes or dialogue exist.
 */
export function parseMayaStoryProgress(progress) {
  const ids = completedIds(progress);
  const cargo = parseCargoMissionProgress(serializeProgress(progress));
  if (cargo.status === 'corrupt') {
    return { status: 'corrupt', stage: 'locked', completedEvents: [] };
  }
  if (!cargo.state.mayaUnlocked) {
    return {
      status: ids.length === 0 ? 'locked' : 'corrupt',
      stage: 'locked',
      completedEvents: [],
    };
  }

  const unique = [...new Set(ids)];
  const isOrderedPrefix = unique.length === ids.length
    && unique.every((id, index) => id === ORDERED_IDS[index]);
  if (!isOrderedPrefix) {
    return { status: 'corrupt', stage: 'locked', completedEvents: [] };
  }

  return {
    status: 'ok',
    stage: STAGES[unique.length],
    completedEvents: unique.map((id) => ORDERED_EVENTS[ORDERED_IDS.indexOf(id)]),
  };
}

/**
 * Append one valid next story beat to save-v3. Persistence must still go through
 * the shared verified save writer when this contract is connected to a runtime.
 */
export function advanceMayaStory(progress, event) {
  const current = parseMayaStoryProgress(progress);
  if (current.status === 'locked') {
    return { changed: false, reason: 'airport-cargo-required', progress, state: current };
  }
  if (current.status === 'corrupt') {
    return { changed: false, reason: 'invalid-story-order', progress, state: current };
  }
  const expected = ORDERED_EVENTS[current.completedEvents.length];
  if (event !== expected) {
    return { changed: false, reason: 'out-of-order', progress, state: current };
  }
  const nextProgress = appendJournalCompletion(progress, MAYA_STORY_JOURNAL_EVENTS[event]);
  return {
    changed: true,
    progress: nextProgress,
    state: parseMayaStoryProgress(nextProgress),
  };
}

/**
 * Persist one Maya story beat against the latest local save. Retries are
 * idempotent, newer schemas remain read-only, and all writes use the shared
 * verified save-v3 writer.
 *
 * `extend` folds extra save state into the same verified write, so a beat and
 * the record it produces can never land as two separate documents. `careerId`
 * folds the selected career's milestone reward into that same write, so a beat
 * and its XP cannot land separately either.
 */
export function saveMayaStoryEvent(storage, event, { extend = null, careerId = null } = {}) {
  if (
    !storage
    || typeof storage.getItem !== 'function'
    || typeof storage.setItem !== 'function'
    || typeof storage.removeItem !== 'function'
  ) return { status: 'unavailable', changed: false };

  try {
    const raw = storage.getItem(SAVE_KEY);
    const parsed = parseProgress(raw);
    if (parsed.status === 'newer') return { status: 'newer', changed: false };
    if (parsed.status === 'corrupt') {
      if (raw !== null) {
        try { storage.setItem(BACKUP_KEY, raw); } catch { /* best-effort preservation */ }
      }
      return { status: 'corrupt', changed: false };
    }

    const current = parseMayaStoryProgress(parsed.progress);
    if (current.status === 'locked') return { status: 'locked', changed: false };
    if (current.status === 'corrupt') {
      try { storage.setItem(BACKUP_KEY, raw); } catch { /* best-effort preservation */ }
      return { status: 'corrupt', changed: false };
    }
    if (current.completedEvents.includes(event)) {
      return { status: 'already-complete', changed: false, state: current };
    }

    const result = advanceMayaStory(parsed.progress, event);
    if (!result.changed) {
      return { status: result.reason, changed: false, state: result.state };
    }
    // The award is idempotent by milestone ID: a repeated beat is already
    // refused above, and a merge from another device cannot pay twice either.
    const awarded = careerId
      ? awardCareerEvent(result.progress.career, careerId, MAYA_STORY_JOURNAL_EVENTS[event])
      : null;
    let next = awarded?.changed ? { ...result.progress, career: awarded.progression } : result.progress;
    if (typeof extend === 'function') next = extend(next);
    const verified = writeProgressVerified(storage, next);
    return verified.ok
      ? {
        status: 'saved',
        changed: true,
        state: result.state,
        progress: next,
        reward: awarded?.changed ? awarded.reward : null,
      }
      : { status: 'unavailable', changed: false, state: current };
  } catch {
    return { status: 'unavailable', changed: false };
  }
}


/**
 * Persist the in-progress Studio 808 arrangement without advancing the story.
 * The same save-v3 gate and verified writer protect it; locked, corrupt and
 * newer-schema saves are never overwritten.
 */
export function saveMayaStudioSession(storage, session) {
  if (
    !storage
    || typeof storage.getItem !== 'function'
    || typeof storage.setItem !== 'function'
    || typeof storage.removeItem !== 'function'
  ) return { status: 'unavailable', changed: false };

  try {
    const raw = storage.getItem(SAVE_KEY);
    const parsed = parseProgress(raw);
    if (parsed.status === 'newer') return { status: 'newer', changed: false };
    if (parsed.status === 'corrupt') {
      if (raw !== null) {
        try { storage.setItem(BACKUP_KEY, raw); } catch { /* best-effort preservation */ }
      }
      return { status: 'corrupt', changed: false };
    }

    const story = parseMayaStoryProgress(parsed.progress);
    if (story.status === 'locked') return { status: 'locked', changed: false };
    if (story.status === 'corrupt') return { status: 'corrupt', changed: false };

    const next = setStudioSession(parsed.progress, session);
    if (!next.studioSession) return { status: 'invalid-session', changed: false };
    const verified = writeProgressVerified(storage, next);
    return verified.ok
      ? { status: 'saved', changed: true, progress: next }
      : { status: 'unavailable', changed: false };
  } catch {
    return { status: 'unavailable', changed: false };
  }
}
