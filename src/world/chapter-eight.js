/**
 * TGG World — Chapter 8, Name on It.
 *
 * Chapter 7 asked whose record the session was. Chapter 8 is the first work
 * done under that answer: an artist goes back to the Neon Room with a bill to
 * answer for, a producer cuts somebody else's side and has to decide what the
 * credit is worth.
 *
 * The two missions are alternatives inside one chapter, not two systems. Both
 * are gated on the saved completion of Chapter 7 (`progress.missionsCompleted`)
 * and on the agreement Chapter 7 stored, so a hand-edited flag can open the
 * wrong door but never an unearned one. The beats are the room's own: the
 * console in Studio 808, the stage ring at the Neon Room, and the people
 * standing in them.
 */
import { MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID } from './maya-story.js';

export const CHAPTER_EIGHT_ID = 'ch8-name-on-it';
export const CHAPTER_EIGHT_ARTIST_MISSION = 'm8-01-the-set-that-sticks';
export const CHAPTER_EIGHT_PRODUCER_MISSION = 'm8-02-the-credit';

const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

/** The three ways an artist answers Zara's poster. */
export const ARTIST_BILL_CHOICES = [
  {
    id: 'artist-bill-support',
    flag: 'artist-bill-support',
    label: 'Open for Nia, take the support slot',
    response:
      'Zara writes your name under Nia’s and underlines it. It is a real room and a real cheque, and it is still her night.',
    line: 'Support slot: a real room, a real cheque, Nia’s name on top.',
  },
  {
    id: 'artist-bill-split',
    flag: 'artist-bill-split',
    label: 'Split the bill and share the encore',
    response:
      'Nia is already walking back out. The room gets two names and neither of them owns the night.',
    line: 'Shared bill: two names, one encore, the door split down the middle.',
  },
  {
    id: 'artist-bill-headline',
    flag: 'artist-bill-headline',
    label: 'Demand the headline and close the night',
    response:
      'Zara takes her name off the top and puts yours there. Nia watches her do it and does not blink.',
    line: 'Headline: your name on top, Nia underneath, and a poster that will cost something later.',
  },
];

/** The three things a producer can be paid with. */
export const PRODUCER_CREDIT_CHOICES = [
  {
    id: 'producer-fee',
    flag: 'producer-fee',
    label: 'Take the flat fee',
    response:
      'The invoice clears before the coffee. Voss notes, to somebody else, that you are affordable.',
    line: 'Flat fee: paid in full, no position in the record.',
  },
  {
    id: 'producer-points',
    flag: 'producer-points',
    label: 'Take two points',
    response:
      'Two points is a position in the record. The artist’s team stops returning your calls by Friday.',
    line: 'Two points: a share of the master, and a room that knows it.',
  },
  {
    id: 'producer-credit-shared',
    flag: 'producer-credit-shared',
    label: 'Share the credit with Maya',
    response:
      'Maya reads her name next to yours and does not say thank you. She also does not cross it out.',
    line: 'Shared credit: Maya’s name on the line, and Otis in the room when it plays.',
  },
];

export const CHAPTER_EIGHT_DECISIONS = [...ARTIST_BILL_CHOICES, ...PRODUCER_CREDIT_CHOICES];

export const CHAPTER_EIGHT = {
  id: CHAPTER_EIGHT_ID,
  number: 8,
  title: 'Name on It',
  logline:
    'The session was the easy part. Now the poster has a name on it, or the record does, and either way somebody else has to live with where you put yours.',
  theme: 'Ownership',
  arc: 'The agreement from the tape becomes a bill, a fee or a credit — and the room remembers which one you took.',
  locationIds: ['studio-row', 'midtown'],
  missionIds: [CHAPTER_EIGHT_ARTIST_MISSION, CHAPTER_EIGHT_PRODUCER_MISSION],
  status: 'in-production',
};

export const CHAPTER_EIGHT_MISSIONS = [
  {
    id: CHAPTER_EIGHT_ARTIST_MISSION,
    chapterId: CHAPTER_EIGHT_ID,
    order: 1,
    title: 'The Set That Sticks',
    logline:
      'Zara posted the bill with Nia on top and your name under it, and the station is recording the whole night. Play the set, then answer for the poster.',
    locationId: 'studio-row',
    giverId: 'zara-kade',
    missionType: 'performance',
    status: 'implemented',
    playableSceneId: 'scene-venue-neon-room',
    timeLimitSeconds: 0,
    // Chapter 7 is the entry, not the previous row in the catalogue: the
    // producer mission sits beside this one, so both name the shared parent.
    prerequisites: [MAYA_TAKE_MISSION_ID],
    requires: {
      missions: [MAYA_TAKE_MISSION_ID],
      flags: ['maya-terms-artist'],
      hint: 'Take the session as the artist in The Room before the bill is yours.',
    },
    objectives: [
      OBJECTIVE('m8-read-the-bill', 'Read Zara’s poster', 'dialogue', 'Nia has it on her phone and an opinion about it.'),
      OBJECTIVE('m8-hold-the-room', 'Play the midnight set', 'performance', 'Three songs, the station recording, the room not yours yet.'),
      OBJECTIVE('m8-answer-the-room', 'Answer for the poster', 'branch', 'Support, split or headline — Zara is holding the pen.'),
    ],
    branches: ARTIST_BILL_CHOICES.map((choice) => choice.id),
    rewards: { cash: 600, reputation: 12, xp: 300 },
    unlocks: [],
    implementation: {
      sceneId: 'scene-venue-neon-room',
      venue: 'neon-room',
      beats: ['talk:m8-read-the-bill', 'perform:m8-hold-the-room', 'talk:m8-answer-the-room'],
      consequences: ['Poster decision stored in world.story.flags'],
    },
  },
  {
    id: CHAPTER_EIGHT_PRODUCER_MISSION,
    chapterId: CHAPTER_EIGHT_ID,
    order: 2,
    title: 'The Credit',
    logline:
      'Deuce books Maya’s room for a Crown artist who wants the Studio 808 sound and will not pay for her name. You are the compromise. Otis hears it cold.',
    locationId: 'studio-row',
    giverId: 'maya-osei',
    missionType: 'studio',
    status: 'implemented',
    playableSceneId: 'scene-studio',
    timeLimitSeconds: 0,
    prerequisites: [MAYA_TAKE_MISSION_ID],
    requires: {
      missions: [MAYA_TAKE_MISSION_ID],
      flags: ['maya-terms-producer'],
      hint: 'Take the session as the producer in The Room before the desk is yours.',
    },
    objectives: [
      OBJECTIVE('m8-cut-the-side', 'Cut the side at the console', 'create', 'Somebody else’s song, your name nowhere near it yet.'),
      OBJECTIVE('m8-otis-listens', 'Hear Otis play it cold', 'dialogue', 'Six people in the listening room who do not work for the label.'),
      OBJECTIVE('m8-sign-the-line', 'Sign the producer line', 'branch', 'A fee, two points, or a credit that has to be shared.'),
    ],
    branches: PRODUCER_CREDIT_CHOICES.map((choice) => choice.id),
    rewards: { cash: 750, reputation: 14, xp: 320 },
    unlocks: [],
    implementation: {
      sceneId: 'scene-studio',
      beats: ['console:m8-cut-the-side', 'talk:m8-otis-listens', 'talk:m8-sign-the-line'],
      consequences: ['Producer terms stored in world.story.flags'],
    },
  },
];

/** 'artist' | 'producer' | null — the agreement Chapter 7 stored. */
export function chapterEightPath(save) {
  const terms = save?.world?.story?.flags || {};
  if (terms['maya-terms-artist']) return 'artist';
  if (terms['maya-terms-producer']) return 'producer';
  return null;
}

/** The mission that belongs to the agreement the save already holds. */
export function chapterEightMissionFor(save) {
  const path = chapterEightPath(save);
  if (path === 'artist') return CHAPTER_EIGHT_MISSIONS[0];
  if (path === 'producer') return CHAPTER_EIGHT_MISSIONS[1];
  return null;
}

export function isChapterEightMission(missionId) {
  return CHAPTER_EIGHT_MISSIONS.some((mission) => mission.id === missionId);
}

/** The decision that was taken on this chapter's last beat, or null. */
export function chapterEightDecision(save, missionId) {
  const choices = missionId === CHAPTER_EIGHT_ARTIST_MISSION ? ARTIST_BILL_CHOICES : PRODUCER_CREDIT_CHOICES;
  const flags = save?.world?.story?.flags || {};
  return choices.find((choice) => flags[choice.flag]) || null;
}

/**
 * Record the poster or the producer line.
 *
 * Idempotent like the Chapter 7 terms: the first answer is the one the save
 * keeps, an unknown id is refused, and the mission list is untouched — the work
 * is completed by the mission runtime, not by this flag.
 */
export function recordChapterEightChoice(save, choiceId) {
  const choice = CHAPTER_EIGHT_DECISIONS.find((entry) => entry.id === choiceId);
  if (!save || !choice) return save;
  // An artist's poster cannot be answered on the producer's path: the chapter
  // the save is walking decides which decision exists at all.
  const path = chapterEightPath(save);
  const choicePath = ARTIST_BILL_CHOICES.includes(choice) ? 'artist' : 'producer';
  if (path !== choicePath) return save;
  const flags = save.world?.story?.flags || {};
  if (flags[choice.flag]) return save;
  return {
    ...save,
    world: {
      ...(save.world || {}),
      story: { ...(save.world?.story || {}), flags: { ...flags, [choice.flag]: true } },
    },
  };
}

/** Nia's bill, as the Neon Room plays it. */
export function artistBillScript() {
  return {
    lines: [
      {
        speakerId: 'nia-bellamy',
        line: 'Zara put the poster up at six. Her name at the top, yours under it, and a line about the station recording the whole night.',
      },
      {
        speakerId: 'nia-bellamy',
        line: 'She wants to know what you do with the third song. So do I, and I am standing right here.',
      },
      {
        speakerId: 'nia-bellamy',
        line: 'Play the set. Answer her after, when the room has already decided for you.',
      },
    ],
    branch: null,
  };
}

/** Zara's ninety seconds after the last song, relayed by the only person in the room. */
export function artistPosterScript() {
  return {
    lines: [
      {
        speakerId: 'nia-bellamy',
        line: 'That was a room, not a support slot. Zara is in the doorway with next season’s poster and a pen she is not putting away.',
      },
    ],
    branch: {
      id: 'artist-poster',
      prompt: 'What goes on the poster?',
      options: ARTIST_BILL_CHOICES.map((choice) => ({ id: choice.id, label: choice.label, response: choice.response })),
    },
  };
}

/** The producer's side, briefed by the person whose name is not being paid for. */
export function producerBriefScript() {
  return {
    lines: [
      {
        speakerId: 'maya-osei',
        line: 'Deuce booked the room for a Crown artist who wants the Studio 808 sound and will not pay for my name.',
      },
      {
        speakerId: 'maya-osei',
        line: 'You are the compromise. Cut the side and make me wrong about that.',
      },
      {
        speakerId: 'maya-osei',
        line: 'Otis will hear it cold, in a room with six people who do not work for the label. Bring it finished.',
      },
    ],
    branch: null,
  };
}

/** Otis's verdict, before the paperwork is opened. */
export function producerVerdictScript() {
  return {
    lines: [
      {
        speakerId: 'maya-osei',
        line: 'Otis played it twice. Nobody said anything for the length of the side. That has not happened in this room.',
      },
      {
        speakerId: 'maya-osei',
        line: 'Six people who do not work for the label, and not one of them asked what it cost. That is the whole review.',
      },
    ],
    branch: null,
  };
}

/** The paperwork that follows Otis's verdict. */
export function producerCreditScript() {
  return {
    lines: [
      {
        speakerId: 'maya-osei',
        line: 'The paperwork is on the desk. A fee, two points, or a line with my name on it. All three are survivable.',
      },
    ],
    branch: {
      id: 'producer-line',
      prompt: 'What is your name worth on this record?',
      options: PRODUCER_CREDIT_CHOICES.map((choice) => ({ id: choice.id, label: choice.label, response: choice.response })),
    },
  };
}

/** The card a finished Chapter 8 mission shows; the decision comes from the save. */
export function chapterEightCompletion(missionId, save) {
  const decision = chapterEightDecision(save, missionId);
  if (missionId === CHAPTER_EIGHT_ARTIST_MISSION) {
    return {
      subtitle: decision
        ? `The Neon Room stayed past one. ${decision.line}`
        : 'The Neon Room stayed past one. Zara has a poster for next season and your name is on it.',
      rows: [
        'Read the bill at the Neon Room',
        'Played the midnight set',
        decision ? decision.label : 'Answered for the poster',
      ],
    };
  }
  return {
    subtitle: decision
      ? `The side is finished and Otis played it cold. ${decision.line}`
      : 'The side is finished and Otis played it cold. The paperwork settled it.',
    rows: [
      'Cut the side at the console',
      'Heard Otis play it cold',
      decision ? decision.label : 'Signed the producer line',
    ],
  };
}

/** The next chapter the save can actually start, or null. */
export function chapterEightNext(save) {
  const done = new Set(Array.isArray(save?.progress?.missionsCompleted) ? save.progress.missionsCompleted : []);
  for (const mission of CHAPTER_EIGHT_MISSIONS) {
    if (!done.has(mission.id)) return mission;
  }
  return null;
}

/** Missions that Chapter 7 opens, for the catalogue and for tests. */
export const CHAPTER_EIGHT_ENTRY = MAYA_INTRO_MISSION_ID;
