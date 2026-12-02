import { appendJournalCompletion } from './progress.js';
import { isMayaStoryUnlocked } from './cargo-mission-progress.js';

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
  if (!isMayaStoryUnlocked(progress)) {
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
 * Append one valid next story beat to save-v2. Persistence must still go through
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
