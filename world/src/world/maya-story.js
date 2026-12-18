/**
 * TGG World — Chapter 7, The Room.
 *
 * Maya Osei's storyline, opened by finishing the airport freight run. The gate
 * is the save's own record of completed missions: `progress.missionsCompleted`
 * is written by the mission runtime when a run actually finishes, so a hand-
 * edited flag cannot open this chapter and a replay cannot pay it twice.
 *
 * The chapter plays in Studio 808 and reuses the room's real objectives —
 * walk in, talk to Maya, build the loop at the console, play it for her, save
 * the session (`src/world/game/session.js`, `studioObjectives`). What is new
 * here is the entry, the invitation, and the terms the player picks: those
 * terms are stored as story flags and read back on the completion card.
 */
import { FREIGHT_MISSION_ID } from './cargo-freight.js';

export const MAYA_CHAPTER_ID = 'ch7-studio';
export const MAYA_INTRO_MISSION_ID = 'm7-01-the-room-answers';
export const MAYA_TAKE_MISSION_ID = 'm7-02-first-take';
export const LEGACY_ROOM_MISSION_ID = 'm1-02-the-room';
const FREIGHT_GATED_MAYA_MISSIONS = new Set([LEGACY_ROOM_MISSION_ID, MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID]);
export const requiresMayaFreight = (missionId) => FREIGHT_GATED_MAYA_MISSIONS.has(missionId);

/** The two ways into the room. Both are real; each one is remembered. */
export const MAYA_TERMS = [
  {
    id: 'maya-terms-artist',
    choiceId: 'terms-artist',
    label: 'Take the session as the artist',
    line: 'You keep the master and the name on it. Maya keeps the room and the right to say no.',
  },
  {
    id: 'maya-terms-producer',
    choiceId: 'terms-producer',
    label: 'Take the session as the producer',
    line: 'You run the desk and hand her the finished record. The credit is hers; the call is yours.',
  },
];

const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

export const MAYA_CHAPTER = {
  id: MAYA_CHAPTER_ID,
  number: 7,
  title: 'The Room',
  logline: 'The crate made it. The room is still running, and Maya has been waiting for someone who can hear it.',
  theme: 'Craft',
  arc: 'Access was never the door. It is the take you are willing to put your name on.',
  locationIds: ['studio-row'],
  missionIds: [MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID],
  status: 'in-production',
};

export const MAYA_STORY_MISSIONS = [
  {
    id: MAYA_INTRO_MISSION_ID,
    chapterId: MAYA_CHAPTER_ID,
    order: 1,
    title: 'The Room Answers',
    logline:
      'The van is back at the curb and the crate is on the floor of Studio 808. Maya has a session running with nobody playing it, and one question about whose name goes on it.',
    locationId: 'studio-row',
    giverId: 'maya-osei',
    missionType: 'story',
    status: 'implemented',
    playableSceneId: 'scene-studio',
    timeLimitSeconds: 0,
    // Authoritative gate: the freight run has to be in the completed list that
    // the runtime writes. Nothing here reads a UI flag.
    requires: {
      missions: [FREIGHT_MISSION_ID],
      hint: 'Finish The Freight Run before Maya opens the room.',
    },
    objectives: [
      OBJECTIVE('m7-enter-studio', 'Walk into Studio 808', 'story', 'The bay door on Studio Row is open; the room is running.'),
      OBJECTIVE('m7-meet-maya', 'Talk to Maya at the console', 'story', 'She has terms, and she will not start the tape until you answer.'),
    ],
    branches: MAYA_TERMS.map((terms) => terms.choiceId),
    rewards: { cash: 250, reputation: 6, xp: 140 },
    unlocks: [],
  },
  {
    id: MAYA_TAKE_MISSION_ID,
    chapterId: MAYA_CHAPTER_ID,
    order: 2,
    title: 'First Take',
    logline:
      'Build the eight bars, play them for the person who owns the room, and save the take. It is not a demo if she keeps it.',
    locationId: 'studio-row',
    giverId: 'maya-osei',
    missionType: 'studio',
    status: 'implemented',
    playableSceneId: 'scene-studio',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('m7-build-loop', 'Build the loop at the console', 'studio', 'Program kick, bass, chord and melody.'),
      OBJECTIVE('m7-play-for-maya', 'Play it for Maya', 'studio', 'The room hears it before the file does.'),
      OBJECTIVE('m7-save-session', 'Save the take', 'studio', 'A saved session is the first thing this room has kept in months.'),
    ],
    branches: [],
    rewards: { cash: 420, reputation: 9, xp: 260 },
    unlocks: [],
  },
];

/** Flags the invitation writes, in the shape the save already stores them. */
function storyFlags(save) {
  return save?.world?.story?.flags || {};
}

/**
 * Maya's chapter is open when the freight run is in the saved completion list.
 * Reads the save the runtime writes; a forged flag does nothing.
 */
export function mayaUnlocked(save) {
  const completed = save?.progress?.missionsCompleted;
  return Array.isArray(completed) && completed.includes(FREIGHT_MISSION_ID);
}

/** 'artist' | 'producer' | null, from the flag the invitation wrote. */
export function mayaTerms(save) {
  const flags = storyFlags(save);
  const found = MAYA_TERMS.find((terms) => flags[terms.id]);
  return found ? found.id.replace('maya-terms-', '') : null;
}

/** The invitation terms that were actually chosen, or null. */
export function mayaTermsRecord(save) {
  const flags = storyFlags(save);
  return MAYA_TERMS.find((terms) => flags[terms.id]) || null;
}

/**
 * Record the terms Maya and the player agreed on.
 *
 * One door at a time: the later answer replaces the earlier one, so a replay
 * that changes its mind cannot leave both agreements in the save and let the
 * chapter path read a stale one. The same answer again is a no-op; an unknown
 * choice is refused rather than inventing a third agreement; the save's
 * mission list is never touched — this is a story flag, not a completion.
 */
export function recordMayaTerms(save, choiceId) {
  const terms = MAYA_TERMS.find((entry) => entry.choiceId === choiceId);
  if (!save || !terms) return save;
  const flags = storyFlags(save);
  const otherAgreement = MAYA_TERMS.some((entry) => entry !== terms && flags[entry.id]);
  if (flags[terms.id] && !otherAgreement) return save;
  const next = { ...flags };
  for (const entry of MAYA_TERMS) delete next[entry.id];
  next[terms.id] = true;
  return {
    ...save,
    world: {
      ...(save.world || {}),
      story: { ...(save.world?.story || {}), flags: next },
    },
  };
}

/**
 * Maya's invitation, as the room plays it. The console dialogue in
 * `sc-studio-01` is the session that follows; this is the decision before it.
 *
 * The shape is the one `hud.playDialogue` reads — lines carry `speakerId` and
 * `line`, and the branch carries `options` with a `response` per choice — so
 * the overlay renders the words and the artist/producer pick lands.
 */
export function mayaInvitation() {
  return {
    lines: [
      {
        speakerId: 'maya-osei',
        line: 'You drove the crate across the city and it is standing on my floor. That buys you one answer, not a favour.',
      },
      {
        speakerId: 'maya-osei',
        line: 'The session is running. Nobody is playing it. Before you touch the desk I need to know whose record this is.',
      },
      {
        speakerId: 'maya-osei',
        line: 'Artist or producer. Say it now and I will hold you to it.',
      },
    ],
    branch: {
      id: 'maya-terms',
      prompt: 'Whose record is this?',
      options: MAYA_TERMS.map((terms) => ({
        id: terms.choiceId,
        label: terms.label,
        response: terms.line,
      })),
    },
  };
}

/** The card the finished chapter shows; the terms are read from the save. */
export function mayaCompletion(missionId, save) {
  if (missionId === MAYA_INTRO_MISSION_ID) {
    const terms = mayaTermsRecord(save);
    return {
      subtitle: terms
        ? `Maya sets the tape running. ${terms.line}`
        : 'Maya sets the tape running and leaves the desk to you.',
      rows: [
        'Walked into Studio 808',
        'Heard Maya out at the console',
        terms ? terms.label : 'Took the session',
      ],
    };
  }
  const terms = mayaTermsRecord(save);
  return {
    subtitle: terms
      ? `Eight bars saved. ${terms.line}`
      : 'Eight bars saved in Studio 808. The room kept the take.',
    rows: ['Loop built at the console', 'Played for Maya', 'Take saved', terms ? terms.label : 'Session kept'],
  };
}
