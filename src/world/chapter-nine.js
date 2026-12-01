/**
 * TGG World — Chapter 9, The Headline.
 *
 * Chapter 8 settled whose name went on the work. Chapter 9 is the first chapter
 * written after that answer: an artist with a name big enough to be offered a
 * festival, and a producer with a record good enough to be offered a desk. Both
 * missions end the same way — the work is finished, and the question is what the
 * career becomes, not what the record is worth.
 *
 * The two missions remain alternatives inside one chapter. Each is gated on the
 * saved completion of its Chapter 8 counterpart, so a hand-edited flag can open
 * the wrong door but never an unearned one. The beats are the rooms the game
 * already has: the Neon Room's stage ring and Studio 808's console.
 */
import { CHAPTER_EIGHT_ARTIST_MISSION, CHAPTER_EIGHT_PRODUCER_MISSION } from './chapter-eight.js';

export const CHAPTER_NINE_ID = 'ch9-the-headline';
export const CHAPTER_NINE_ARTIST_MISSION = 'm9-01-the-headline';
export const CHAPTER_NINE_PRODUCER_MISSION = 'm9-02-the-executive-room';

const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

/** The three doors a headliner is offered, and what each one costs. */
export const FESTIVAL_DOOR_CHOICES = [
  {
    id: 'festival-crown-headline',
    flag: 'festival-crown-headline',
    label: 'Take the Crown headline',
    response:
      'Voss’s poster goes up before the ink is dry. Your name is the biggest thing on it, and so is his.',
    line: 'Crown headline: the biggest stage in the city, and a poster that belongs to somebody else.',
  },
  {
    id: 'festival-independent-bill',
    flag: 'festival-independent-bill',
    label: 'Keep the bill independent',
    response:
      'Zara books the same night without the Crown money. The gate is smaller and every name on the bill is yours to answer for.',
    line: 'Independent bill: a smaller gate, and nobody above you on the poster.',
  },
  {
    id: 'festival-keon-headline',
    flag: 'festival-keon-headline',
    label: 'Put Keon on top and close the night',
    response:
      'Keon reads the bill twice, looking for the catch. There is not one. He goes on last.',
    line: 'Keon headlines: you close the night under somebody else’s name, and the room remembers who gave it away.',
  },
];

/** The three things a producer can be offered once the record travels. */
export const EXECUTIVE_ROOM_CHOICES = [
  {
    id: 'producer-exec-crown',
    flag: 'producer-exec-crown',
    label: 'Take the desk at Crown',
    response:
      'The contract is three pages and the salary is a number you have only ever said out loud as a joke. The room stops being yours on the first of the month.',
    line: 'The Crown desk: a salary, a staff, and a house sound that is theirs to approve.',
  },
  {
    id: 'producer-collective',
    flag: 'producer-collective',
    label: 'Build the collective instead',
    response:
      'Maya reads the plan twice and asks who owns the room. When you say the room owns itself, she signs the lease with you.',
    line: 'The collective: no salary, a shared room, and a house sound with nobody’s name over the door.',
  },
  {
    id: 'producer-hired-gun',
    flag: 'producer-hired-gun',
    label: 'Stay a hired gun',
    response:
      'No desk, no staff, no meetings. The invoice is the whole relationship, and it clears every time.',
    line: 'Hired gun: paid per record, nobody’s name on the door, free to walk into any room.',
  },
];

export const CHAPTER_NINE_DECISIONS = [...FESTIVAL_DOOR_CHOICES, ...EXECUTIVE_ROOM_CHOICES];

export const CHAPTER_NINE = {
  id: CHAPTER_NINE_ID,
  number: 9,
  title: 'The Headline',
  logline:
    'The work is good enough that the city has to make an offer. What it offers is a place in somebody else’s structure — and the only thing you own outright is the answer.',
  theme: 'Scale',
  arc: 'A named record buys a real offer: a festival headline or an executive desk. Taking it, sharing it or refusing it decides what the career is built on.',
  locationIds: ['studio-row', 'midtown'],
  missionIds: [CHAPTER_NINE_ARTIST_MISSION, CHAPTER_NINE_PRODUCER_MISSION],
  status: 'in-production',
};

export const CHAPTER_NINE_MISSIONS = [
  {
    id: CHAPTER_NINE_ARTIST_MISSION,
    chapterId: CHAPTER_NINE_ID,
    order: 1,
    title: 'The Headline',
    logline:
      'The set that stuck travelled. Crown wants it on their festival poster with your name on top, and Zara wants to know which poster you are actually playing.',
    locationId: 'studio-row',
    giverId: 'zara-kade',
    missionType: 'performance',
    status: 'implemented',
    playableSceneId: 'scene-venue-neon-room',
    timeLimitSeconds: 0,
    prerequisites: [CHAPTER_EIGHT_ARTIST_MISSION],
    requires: {
      missions: [CHAPTER_EIGHT_ARTIST_MISSION],
      flags: [],
      hint: 'Play the set that sticks before the festival asks for it.',
    },
    objectives: [
      OBJECTIVE('m9-read-the-offer', 'Read the festival offer', 'dialogue', 'Nia has the Crown letter and an opinion about the fine print.'),
      OBJECTIVE('m9-hold-the-headline', 'Play the headline set', 'performance', 'The whole room, the whole night, your name on the door.'),
      OBJECTIVE('m9-sign-the-door', 'Choose whose poster it is', 'branch', 'Crown, independent, or Keon on top.'),
    ],
    branches: FESTIVAL_DOOR_CHOICES.map((choice) => choice.id),
    rewards: { cash: 900, reputation: 18, xp: 380 },
    unlocks: [],
    implementation: {
      sceneId: 'scene-venue-neon-room',
      venue: 'neon-room',
      beats: ['talk:m9-read-the-offer', 'perform:m9-hold-the-headline', 'talk:m9-sign-the-door'],
      consequences: ['Festival decision stored in world.story.flags'],
    },
  },
  {
    id: CHAPTER_NINE_PRODUCER_MISSION,
    chapterId: CHAPTER_NINE_ID,
    order: 2,
    title: 'The Executive Room',
    logline:
      'The side travelled further than the artist did. Voss wants the house sound under a Crown roof, and he is offering you the room it would be made in.',
    locationId: 'studio-row',
    giverId: 'harlan-voss',
    missionType: 'studio',
    status: 'implemented',
    playableSceneId: 'scene-studio',
    timeLimitSeconds: 0,
    prerequisites: [CHAPTER_EIGHT_PRODUCER_MISSION],
    requires: {
      missions: [CHAPTER_EIGHT_PRODUCER_MISSION],
      flags: [],
      hint: 'Cut the side that travels before the desk is offered.',
    },
    objectives: [
      OBJECTIVE('m9-cut-the-house', 'Cut the house record', 'create', 'One record that sounds like the room and travels like a single.'),
      OBJECTIVE('m9-hear-crown', 'Take Voss’s call', 'dialogue', 'He has heard it. He is not calling about the record.'),
      OBJECTIVE('m9-take-the-desk', 'Answer the offer', 'branch', 'A desk, a collective, or an invoice.'),
    ],
    branches: EXECUTIVE_ROOM_CHOICES.map((choice) => choice.id),
    rewards: { cash: 1100, reputation: 20, xp: 420 },
    unlocks: [],
    implementation: {
      sceneId: 'scene-studio',
      beats: ['console:m9-cut-the-house', 'talk:m9-hear-crown', 'talk:m9-take-the-desk'],
      consequences: ['Executive-room decision stored in world.story.flags'],
    },
  },
];

/** 'artist' | 'producer' | null — inherited from the Chapter 8 agreement. */
export function chapterNinePath(save) {
  const flags = save?.world?.story?.flags || {};
  if (flags['maya-terms-artist']) return 'artist';
  if (flags['maya-terms-producer']) return 'producer';
  return null;
}

export function isChapterNineMission(missionId) {
  return CHAPTER_NINE_MISSIONS.some((mission) => mission.id === missionId);
}

/** The door that was chosen on this chapter's last beat, or null. */
export function chapterNineDecision(save, missionId) {
  const choices = missionId === CHAPTER_NINE_ARTIST_MISSION ? FESTIVAL_DOOR_CHOICES : EXECUTIVE_ROOM_CHOICES;
  const flags = save?.world?.story?.flags || {};
  return choices.find((choice) => flags[choice.flag]) || null;
}

/**
 * Record the festival door or the desk.
 *
 * Idempotent like the earlier chapters: the first answer is the one the save
 * keeps, an unknown id is refused, and the wrong path's decision cannot be
 * written. The mission runtime completes the work; this only names the choice.
 */
export function recordChapterNineChoice(save, choiceId) {
  const choice = CHAPTER_NINE_DECISIONS.find((entry) => entry.id === choiceId);
  if (!save || !choice) return save;
  const path = chapterNinePath(save);
  const choicePath = FESTIVAL_DOOR_CHOICES.includes(choice) ? 'artist' : 'producer';
  if (path !== choicePath) return save;
  const flags = save.world?.story?.flags || {};
  // One door per path: the first answer is the one the chapter keeps, so a
  // second visit cannot collect both endings.
  const samePath = choicePath === 'artist' ? FESTIVAL_DOOR_CHOICES : EXECUTIVE_ROOM_CHOICES;
  if (samePath.some((entry) => flags[entry.flag])) return save;
  return {
    ...save,
    world: {
      ...(save.world || {}),
      story: { ...(save.world?.story || {}), flags: { ...flags, [choice.flag]: true } },
    },
  };
}

/** The Crown letter, read in the room it would fill. */
export function artistOfferScript() {
  return {
    lines: [
      {
        speakerId: 'nia-bellamy',
        line: 'The station got a letter from Crown. They want the set that stuck, on the festival stage, with your name at the top of the poster.',
      },
      {
        speakerId: 'nia-bellamy',
        line: 'Zara read it twice. She says the only line that matters is the one about who approves the bill.',
      },
      {
        speakerId: 'nia-bellamy',
        line: 'So play the room first. Then tell her whose poster you are playing under — because after tonight, there is no version where nobody asks.',
      },
    ],
    branch: null,
  };
}

/** Zara's question, on the poster she has already half-printed. */
export function artistDoorScript() {
  return {
    lines: [
      {
        speakerId: 'nia-bellamy',
        line: 'That was a headline set. Zara is at the door with the poster and a pen, and the Crown money is already on the bar.',
      },
      {
        speakerId: 'nia-bellamy',
        line: 'She is not asking whether you can do it. She is asking what happens to the bill when you are the reason people came.',
      },
    ],
    branch: {
      id: 'festival-door',
      prompt: 'Whose poster is this?',
      options: FESTIVAL_DOOR_CHOICES.map((choice) => ({ id: choice.id, label: choice.label, response: choice.response })),
    },
  };
}

/** The house record, briefed by the person losing the room either way. */
export function producerHouseBriefScript() {
  return {
    lines: [
      {
        speakerId: 'maya-osei',
        line: 'The side travelled. Voss heard it in a car, which is the only place he listens.',
      },
      {
        speakerId: 'maya-osei',
        line: 'He wants a house record — one that sounds like this room and moves like a single. Cut it tonight and he will call at nine.',
      },
      {
        speakerId: 'maya-osei',
        line: 'Whatever he offers, remember he is not offering you a record. He is offering you his building.',
      },
    ],
    branch: null,
  };
}

/** Voss, on the studio phone, at nine exactly. */
export function producerCallScript() {
  return {
    lines: [
      {
        speakerId: 'harlan-voss',
        line: 'I heard the house record. It is the first thing out of Meridian in a year that does not sound like a demo.',
      },
      {
        speakerId: 'harlan-voss',
        line: 'I am not calling to buy it. I am calling to offer you the room it would be made in — my room, my staff, my approval on the mastering.',
      },
    ],
    branch: null,
  };
}

/** The contract Voss leaves on the desk, and the three ways to answer it. */
export function producerOfferScript() {
  return {
    lines: [
      {
        speakerId: 'harlan-voss',
        line: 'The contract is on the desk. The desk, the collective or the invoice — all three are survivable. Only one of them is mine.',
      },
    ],
    branch: {
      id: 'executive-room',
      prompt: 'What do you do with the offer?',
      options: EXECUTIVE_ROOM_CHOICES.map((choice) => ({ id: choice.id, label: choice.label, response: choice.response })),
    },
  };
}

/** The card a finished Chapter 9 mission shows; the decision comes from the save. */
export function chapterNineCompletion(missionId, save) {
  const decision = chapterNineDecision(save, missionId);
  if (missionId === CHAPTER_NINE_ARTIST_MISSION) {
    return {
      subtitle: decision
        ? `The Neon Room sold out on your name. ${decision.line}`
        : 'The Neon Room sold out on your name, and the poster went up with it.',
      rows: [
        'Read the Crown letter at the Neon Room',
        'Played the headline set',
        decision ? decision.label : 'Chose whose poster it is',
      ],
    };
  }
  return {
    subtitle: decision
      ? `The house record is finished and Voss called at nine. ${decision.line}`
      : 'The house record is finished and Voss called at nine. The offer was answered.',
    rows: [
      'Cut the house record at the console',
      'Took Voss’s call',
      decision ? decision.label : 'Answered the offer',
    ],
  };
}
