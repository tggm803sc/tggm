// The Room — Act III story beats and Studio 808 production gate.
//
// Story authority: docs/TGG-WORLD-STORY-BIBLE.md, Act III ("Building a Name")
// and docs/TGG-WORLD-FREEBUFF-MASTER-BUILD.md.
//
// The Story Bible records only confirmed roles for Maya and Dante and forbids
// inventing their occupations, histories, relationships or dialogue. This module
// therefore ships no character lines at all: each beat is a playable objective
// plus the Bible's own approved summary sentence. When approved dialogue exists
// it can be attached to a beat without changing the progression contract.
//
// Progress is persisted through maya-story-progress.js, which enforces the
// ordered chain and the airport-cargo prerequisite on the shared save-v2 key.

import {
  MAYA_STORY_JOURNAL_EVENTS,
  parseMayaStoryProgress,
  saveMayaStoryEvent,
} from './maya-story-progress.js';
import { TAKE_PASS_SCORE } from './studio-session.js';
import { appendStudioRelease, studioRelease } from './progress.js';

export const ROOM_RELEASE_ID = 'the-room-release';

export const THE_ROOM = Object.freeze({
  act: 'Act III — Building a Name',
  // Verbatim from the Story Bible's Act III section.
  summary: 'Maya and Dante enter the developing story. Local begins building a reputation and a real career through the entertainment world.',
  dialogueStatus: 'not-approved',
  dialoguePolicy: 'No character lines are authored in this build. Only confirmed roles and the approved beat order are used.',
});

/**
 * One beat per save-v2 journal event, in the order the Story Bible requires.
 * `stage` is the progression stage at which the beat becomes playable, which is
 * the same list maya-story-progress.js exposes.
 */
export const THE_ROOM_BEATS = Object.freeze([
  {
    id: 'meet-maya',
    stage: 'meet-maya',
    event: 'maya-met',
    journalId: MAYA_STORY_JOURNAL_EVENTS['maya-met'],
    kind: 'conversation',
    character: 'maya',
    title: 'Conversation with Maya',
    objective: 'Meet Maya at Studio 808',
    // Approved role text only; no backstory is asserted.
    canon: 'Maya: a key character introduced only after the airport cargo / van-return prerequisite.',
    action: 'Meet Maya',
  },
  {
    id: 'assignments',
    stage: 'maya-assignments',
    event: 'maya-assignments-complete',
    journalId: MAYA_STORY_JOURNAL_EVENTS['maya-assignments-complete'],
    kind: 'assignment',
    character: 'maya',
    title: 'The assignment',
    objective: 'Clear the three studio assignment checks',
    canon: 'Local has conversations and assignments with Maya before the session is recorded.',
    action: 'Hand in the assignment',
  },
  {
    id: 'meet-dante',
    stage: 'meet-dante',
    event: 'dante-met',
    journalId: MAYA_STORY_JOURNAL_EVENTS['dante-met'],
    kind: 'conversation',
    character: 'dante',
    title: 'Dante joins the room',
    objective: 'Meet Dante in the Studio 808 live room',
    canon: 'Dante: a key character in the Building a Name phase alongside Maya.',
    action: 'Meet Dante',
  },
  {
    id: 'record',
    stage: 'record-session',
    event: 'recording-complete',
    journalId: MAYA_STORY_JOURNAL_EVENTS['recording-complete'],
    kind: 'production',
    character: null,
    title: 'Record the take',
    objective: `Record a take at ${TAKE_PASS_SCORE} or better`,
    canon: 'The player records through the Studio 808 sequencer.',
    action: 'Record take',
  },
  {
    id: 'review',
    stage: 'review',
    event: 'review-approved',
    journalId: MAYA_STORY_JOURNAL_EVENTS['review-approved'],
    kind: 'review',
    character: null,
    title: 'Review the take',
    objective: 'Run the mix review and approve the take',
    canon: 'The work goes through review before it proceeds to release.',
    action: 'Approve review',
  },
  {
    id: 'release',
    stage: 'release',
    event: 'release-complete',
    journalId: MAYA_STORY_JOURNAL_EVENTS['release-complete'],
    kind: 'release',
    character: null,
    title: 'Release the record',
    objective: 'Release the approved take',
    canon: 'Recording, review and release are separate progression states; release only follows review.',
    action: 'Release',
  },
]);

const BEATS_BY_ID = new Map(THE_ROOM_BEATS.map((beat) => [beat.id, beat]));

function roomBeat(beatId) {
  return BEATS_BY_ID.get(beatId) ?? null;
}

/** The released take already stored on this save, or null. */
export function roomRelease(progress) {
  return studioRelease(progress, ROOM_RELEASE_ID);
}

/**
 * Read-only view of The Room for the UI. `locked` means the airport cargo chain
 * is not complete in the shared save; a locked route may explain the gate but
 * must not advance a beat.
 */
export function theRoomScene(progress) {
  const state = parseMayaStoryProgress(progress);
  if (state.status === 'locked') {
    return {
      unlocked: false,
      status: 'locked',
      stage: 'locked',
      beat: null,
      completedEvents: [],
      objective: 'Return the cargo van to TGG HQ to unlock The Room',
      progressLabel: 'LOCKED',
    };
  }
  if (state.status === 'corrupt') {
    return {
      unlocked: false,
      status: 'corrupt',
      stage: 'locked',
      beat: null,
      completedEvents: [],
      objective: 'The saved story order is unreadable — restore a backup before continuing',
      progressLabel: 'SAVE ERROR',
    };
  }
  const beat = state.stage === 'complete'
    ? null
    : THE_ROOM_BEATS.find((item) => item.stage === state.stage) ?? null;
  return {
    unlocked: true,
    status: state.stage === 'complete' ? 'complete' : 'ok',
    stage: state.stage,
    beat,
    completedEvents: state.completedEvents,
    objective: beat ? beat.objective : 'The Room is complete',
    progressLabel: `${state.completedEvents.length} / ${THE_ROOM_BEATS.length}`,
  };
}

function beatPrecondition(beat, context) {
  if (beat.id === 'assignments') {
    const checklist = context.assignment ?? null;
    if (!checklist || checklist.complete !== true) return 'assignment-incomplete';
  }
  if (beat.id === 'record') {
    if (!context.take || typeof context.take !== 'object') return 'take-required';
    if (typeof context.take.score !== 'number' || context.take.score < TAKE_PASS_SCORE) {
      return 'take-below-pass-score';
    }
  }
  if (beat.id === 'review') {
    if (!context.take) return 'take-required';
    if (context.review?.approved !== true) return 'review-not-approved';
  }
  if (beat.id === 'release') {
    if (!context.release?.ok || !context.release.release) return 'release-required';
  }
  return null;
}

/**
 * Complete exactly the playable beat for the current save state.
 *
 * Every refusal returns the unchanged scene and a reason, so the UI can explain
 * the gate instead of silently advancing. Persistence always goes through the
 * ordered maya-story-progress writer on the shared save-v2 key.
 */
export function completeRoomBeat(storage, beatId, context = {}) {
  const scene = theRoomScene(context.progress ?? null);
  const beat = roomBeat(beatId);
  if (!beat) return { changed: false, reason: 'unknown-beat', scene };

  if (!scene.unlocked) {
    return {
      changed: false,
      reason: scene.status === 'corrupt' ? 'corrupt' : 'airport-cargo-required',
      status: scene.status,
      scene,
    };
  }
  // Preconditions are checked before any write, so a refused beat never lands in
  // the journal. saveMayaStoryEvent also rejects out-of-order events.
  if (!scene.beat || scene.beat.id !== beat.id) {
    const already = scene.completedEvents.includes(beat.event);
    return {
      changed: false,
      reason: already
        ? 'already-complete'
        : scene.stage === 'complete'
          ? 'the-room-complete'
          : 'out-of-order',
      status: scene.status,
      scene,
    };
  }
  const blocked = beatPrecondition(beat, context);
  if (blocked) {
    return { changed: false, reason: blocked, status: scene.status, scene };
  }

  // The released take is written with the release beat, not after it, so the
  // record and the progression event share one verified save write.
  const extend = beat.id === 'release' && context.release?.release
    ? (next) => appendStudioRelease(next, { ...context.release.release, id: ROOM_RELEASE_ID })
    : null;
  const save = saveMayaStoryEvent(storage, beat.event, { extend });
  if (save.status === 'locked') {
    return { changed: false, reason: 'airport-cargo-required', status: save.status, scene };
  }
  if (save.status === 'corrupt' || save.status === 'invalid-story-order') {
    return { changed: false, reason: save.status, status: save.status, scene };
  }
  if (save.status === 'already-complete') {
    return { changed: false, reason: 'already-complete', status: save.status, scene };
  }
  if (save.status !== 'saved' || !save.progress) {
    return { changed: false, reason: save.status, status: save.status, scene };
  }
  return {
    changed: true,
    status: save.status,
    progress: save.progress,
    scene: theRoomScene(save.progress),
  };
}
