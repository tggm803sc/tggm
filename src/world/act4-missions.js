/**
 * TGG World — Act 4 playable entry.
 *
 * Chapter 4.1 is playable end to end: 4.1.1 at 91.7 The Current, 4.1.2 in
 * Voss's Crown Heights office, 4.1.3 at Nadine's salon, and 4.1.4 at The
 * Vault. Each scene is a real venue with its own geometry, host and beats.
 *
 * Contract notes:
 * - Act 4 is earned: both missions require a completed Signature (`m3-04`) and
 *   one of the three signature flags. `progression.missionAvailable` enforces it.
 * - No new save fields. Choices land in `world.story.decisions`; dialogue has no
 *   flags in 4.1 by design (the screenplay's flag families start in 4.3).
 * - The mission engine (`day4-missions.js` + `mission-state.js`) owns the beats,
 *   so these are real playable missions, not screenplay rows.
 */

import { ACT4_FESTIVAL_CHAPTERS, ACT4_FESTIVAL_STORY_MISSIONS } from './act4-festival.js';
import {
  ACT4_LONG_STRAIGHT_CHAPTER,
  ACT4_LONG_STRAIGHT_STORY_MISSIONS,
} from './act4-long-straight.js';
import { ACT4_OFFER_CHAPTER, ACT4_OFFER_STORY_MISSIONS } from './act4-offer.js';
import { ACT4_ROOMS_CHAPTER, ACT4_ROOMS_STORY_MISSIONS } from './act4-rooms.js';

const LINE = (speakerId, line) => ({ speakerId, line });
const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

export const ACT4_CHAPTERS = [
  {
    id: 'ch-a4-01',
    number: '4.1',
    title: 'The Price of a Name',
    logline: 'You are a story now. The station, the label and the block all want a sentence they can sell.',
    theme: 'Consequence',
    arc: 'The signature buys a city; Act 4 sends the bill in other people’s voices.',
    locationIds: ['studio-row', 'crown-heights', 'old-meridian', 'the-vault'],
    missionIds: [
      'm4-01-the-price-of-a-name',
      'm4-02-the-better-version',
      'm4-03-the-letter',
      'm4-02-the-second-page',
    ],
    status: 'in-production',
  },
  ACT4_ROOMS_CHAPTER,
  ...ACT4_FESTIVAL_CHAPTERS,
  ACT4_LONG_STRAIGHT_CHAPTER,
  ACT4_OFFER_CHAPTER,
];

export const ACT4_STORY_MISSIONS = [
  {
    id: 'm4-01-the-price-of-a-name',
    chapterId: 'ch-a4-01',
    order: 1,
    title: 'The Price of a Name',
    logline:
      'The Current has the version of your return it wants to read. Zara will not read it. Imani can fix the post, if you give her a sentence that is true.',
    locationId: 'studio-row',
    giverId: 'zara-kade',
    missionType: 'dialogue',
    status: 'implemented',
    playableSceneId: 'scene-venue-the-current',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('a4-meet-zara', 'Meet Zara in the green room', 'dialogue', 'She has the station’s release and no patience for it.'),
      OBJECTIVE('a4-hear-line', 'Hear what the station wrote', 'dialogue', 'Imani has three drafts and one question.'),
      OBJECTIVE('a4-give-sentence', 'Give Zara a sentence she will read', 'branch', 'It has to be something you would say with your mother in the room.'),
    ],
    branches: ['read-finish', 'read-signed', 'read-release'],
    rewards: { cash: 400, reputation: 4, xp: 220 },
    unlocks: ['m4-02-the-second-page'],
    requires: {
      flags: ['signature-own', 'signature-share', 'signature-sell'],
      hint: 'Choose what you sign in Act 3 — the signature — first.',
    },
    implementation: {
      sceneId: 'scene-venue-the-current',
      venue: 'the-current',
      beats: ['talk:a4-meet-zara', 'talk:a4-hear-line', 'talk:a4-give-sentence'],
      consequences: ['Press-line decision stored in world.story.decisions'],
    },
  },
  {
    id: 'm4-02-the-better-version',
    chapterId: 'ch-a4-01',
    order: 2,
    title: 'The Better Version',
    logline:
      'Voss has read the signature and is not angry, which is worse. He offers a better version of the same deal and one quiet consequence.',
    locationId: 'crown-heights',
    giverId: 'harlan-voss',
    missionType: 'dialogue',
    status: 'implemented',
    playableSceneId: 'scene-venue-voss-office',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('a4-take-chair', 'Take the low chair', 'dialogue', 'The office is on the eleventh floor and the chair is lower than his.'),
      OBJECTIVE('a4-hear-offer', 'Hear the offer out', 'dialogue', 'Distribution, rotation, the festival’s top slot — and the next two records.'),
      OBJECTIVE('a4-answer-voss', 'Answer Voss', 'branch', 'Put it in writing, headline without him, or say nothing.'),
    ],
    branches: ['put-in-writing', 'headline-alone', 'say-nothing'],
    rewards: { cash: 500, reputation: 4, xp: 240 },
    unlocks: ['m4-03-the-letter'],
    requires: {
      flags: ['signature-own', 'signature-share', 'signature-sell'],
      hint: 'Choose what you sign in Act 3 — the signature — first.',
    },
    implementation: {
      sceneId: 'scene-venue-voss-office',
      venue: 'voss-office',
      beats: ['talk:a4-take-chair', 'talk:a4-hear-offer', 'talk:a4-answer-voss'],
      consequences: ['Crown answer stored in world.story.decisions'],
    },
  },
  {
    id: 'm4-03-the-letter',
    chapterId: 'ch-a4-01',
    order: 3,
    title: 'The Letter',
    logline:
      'Harborline’s letter is on the salon counter where the key used to be. Nadine has done the arithmetic; Imani has done the version with a future in it.',
    locationId: 'old-meridian',
    giverId: 'nadine-rowe',
    missionType: 'dialogue',
    status: 'implemented',
    playableSceneId: 'scene-venue-nadine-salon',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('a4-sit-nadine', 'Sit with Nadine', 'dialogue', 'She is in her own chair, which she never does.'),
      OBJECTIVE('a4-hear-imani', 'Hear what Imani is not saying', 'dialogue', 'There is a tuition page open on her laptop.'),
      OBJECTIVE('a4-answer-family', 'Answer the room', 'branch', 'Cover the tuition, read the letter together, or take the building.'),
    ],
    branches: ['cover-tuition', 'read-together', 'take-building'],
    rewards: { cash: 0, reputation: 5, xp: 260 },
    unlocks: ['m4-02-the-second-page'],
    requires: {
      flags: ['signature-own', 'signature-share', 'signature-sell'],
      hint: 'Choose what you sign in Act 3 — the signature — first.',
    },
    implementation: {
      sceneId: 'scene-venue-nadine-salon',
      venue: 'nadine-salon',
      beats: ['talk:a4-sit-nadine', 'talk:a4-hear-imani', 'talk:a4-answer-family'],
      consequences: ['Family answer stored in world.story.decisions'],
    },
  },
  {
    id: 'm4-02-the-second-page',
    chapterId: 'ch-a4-01',
    order: 4,
    title: 'The Second Page',
    logline:
      'The Vault before opening. Deuce has a way inside Crown that does not require selling; Rome counts the door while he says it.',
    locationId: 'the-vault',
    giverId: 'deuce-hamilton',
    missionType: 'dialogue',
    status: 'implemented',
    playableSceneId: 'scene-venue-the-vault',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('a4-take-booth', 'Take the corner booth', 'dialogue', 'Deuce came in through the staff door.'),
      OBJECTIVE('a4-hear-deuce', 'Hear Deuce out', 'dialogue', 'He has carried this version around for six years.'),
      OBJECTIVE('a4-answer-deuce', 'Answer Deuce', 'branch', 'Take the split, keep the job, or take the deal.'),
    ],
    branches: ['show-second-page', 'keep-the-job', 'take-the-deal'],
    rewards: { cash: 600, reputation: 5, xp: 260 },
    unlocks: ['ch-a4-02'],
    requires: {
      flags: ['signature-own', 'signature-share', 'signature-sell'],
      hint: 'Choose what you sign in Act 3 — the signature — first.',
    },
    /* The chain order carries the previous scene; the signature stays explicit. */
    implementation: {
      sceneId: 'scene-venue-the-vault',
      venue: 'the-vault',
      beats: ['talk:a4-take-booth', 'talk:a4-hear-deuce', 'talk:a4-answer-deuce'],
      consequences: ['Deuce decision stored in world.story.decisions'],
    },
  },
  ...ACT4_ROOMS_STORY_MISSIONS,
  ...ACT4_FESTIVAL_STORY_MISSIONS,
  ...ACT4_LONG_STRAIGHT_STORY_MISSIONS,
  ...ACT4_OFFER_STORY_MISSIONS,
];

export const ACT4_PLAYABLE_MISSIONS = [
  {
    id: 'm4-01-the-price-of-a-name',
    title: 'The Price of a Name',
    venueId: 'the-current',
    sceneId: 'scene-venue-the-current',
    giverId: 'zara-kade',
    logline: 'The Current has the version of your return it wants to read. Zara will not read it.',
    beats: [
      {
        objectiveId: 'a4-meet-zara',
        event: 'zara-met',
        kind: 'talk',
        point: 'host',
        speakerId: 'zara-kade',
        prompt: 'Press E to talk to Zara',
        away: 'Zara is reading the release in the green room',
        lines: [
          LINE('zara-kade', '“Meridian’s own returns to sign the sound she left behind.” That’s the line they gave me.'),
          LINE(null, 'It’s not wrong.'),
          LINE('zara-kade', 'It’s not true either. You didn’t sign the sound. You signed a piece of paper that says who owns it.'),
        ],
        tutorial: 'Imani is on the couch with the post open. Hear her out.',
      },
      {
        objectiveId: 'a4-hear-line',
        event: 'line-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'zara-kade',
        prompt: 'Press E to hear Imani out',
        away: 'Imani is on the arm of the couch, deleting the first line again',
        lines: [
          LINE('imani-rowe', 'I can fix the post. I just need to know which part you want to be true.'),
          LINE(null, 'Which part would you pick?'),
          LINE('imani-rowe', 'The part where you came back for us. It’s the only one that doesn’t need a lawyer.'),
          LINE('zara-kade', 'Careful. The city loves a return story right up until the second act, and then it wants to know what you’re charging.'),
          LINE('zara-kade', 'I’ll give you the late show either way. But I’m not reading that line. Bring me a sentence you’d say with your mother in the room.'),
        ],
      },
      {
        objectiveId: 'a4-give-sentence',
        event: 'sentence-given',
        kind: 'talk',
        point: 'host',
        speakerId: 'zara-kade',
        prompt: 'Press E to give Zara the sentence',
        away: 'Zara is waiting with the release face down',
        lines: [
          LINE('zara-kade', 'One sentence. Make it yours, not the label’s.'),
        ],
        branch: {
          prompt: 'What do you give Zara to read?',
          options: [
            {
              id: 'read-finish',
              label: '“I came back to finish something.”',
              response: 'Zara writes it down. “Boring. True. I can work with boring.”',
              effects: { cash: 0, reputation: 3, xp: 70, note: 'The honest line: +3 reputation' },
            },
            {
              id: 'read-signed',
              label: '“I signed so the city could hear it.”',
              response: 'Zara: “That’s the line a label writes. Say it anyway and I’ll make it sound like you.”',
              effects: { cash: 0, reputation: 1, xp: 45, note: 'The label line: +1 reputation' },
            },
            {
              id: 'read-release',
              label: '“Read the release. It’s easier.”',
              response: 'Zara: “Easy is what they’re counting on.” She reads it anyway, and the city hears exactly that.',
              effects: { cash: 0, reputation: -2, xp: 20, note: 'The easy line: −2 reputation' },
            },
          ],
        },
        tutorial: 'The station has its sentence. Deuce is waiting at The Vault.',
      },
    ],
    completion: {
      subtitle: 'The station has its sentence. Somewhere across 8th Street, Deuce is already carrying a better one.',
      rows: ['The Current release line answered', 'Act 4 has begun', 'Voss’s office is next'],
    },
  },
  {
    id: 'm4-02-the-better-version',
    title: 'The Better Version',
    venueId: 'voss-office',
    sceneId: 'scene-venue-voss-office',
    giverId: 'harlan-voss',
    logline: 'Voss has read the signature and is not angry, which is worse.',
    beats: [
      {
        objectiveId: 'a4-take-chair',
        event: 'office-seated',
        kind: 'talk',
        point: 'host',
        speakerId: 'harlan-voss',
        prompt: 'Press E to take the chair',
        away: 'Voss is at the glass, listening to the radio edit',
        lines: [
          LINE('harlan-voss', 'You signed well. I want that on the record before we say anything else.'),
          LINE(null, 'I didn’t sign with you.'),
          LINE('harlan-voss', 'No. You signed with yourself, which is more expensive. I’m offering to make it cheaper.'),
          LINE('deuce-hamilton', 'It’s not a buyout. It’s a window.'),
        ],
        tutorial: 'The chair is lower than his. Deuce is standing by the door.',
      },
      {
        objectiveId: 'a4-hear-offer',
        event: 'offer-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'harlan-voss',
        prompt: 'Press E to hear the whole offer',
        away: 'Voss is turning a page, waiting for you to sit back down',
        lines: [
          LINE('harlan-voss', 'Distribution, the station’s rotation, the festival’s top slot. In exchange: the next two records, first refusal, and a line about the catalog that Deuce will explain in words you like better.'),
          LINE(null, 'Whose window?'),
          LINE('deuce-hamilton', 'His.'),
          LINE('harlan-voss', 'Deuce is honest in rooms where honesty is free. It’s why I keep him in this one.'),
          LINE('harlan-voss', 'Take the week. The festival needs a headline. So does your career. They can be the same sentence, or two different ones, and only one of those is interesting to me.'),
        ],
      },
      {
        objectiveId: 'a4-answer-voss',
        event: 'voss-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'harlan-voss',
        prompt: 'Press E to answer the offer',
        away: 'Voss is waiting without looking at Deuce',
        lines: [LINE('harlan-voss', 'So. Which sentence do you want to be?')],
        branch: {
          prompt: 'How do you answer the offer?',
          options: [
            {
              id: 'put-in-writing',
              label: '“Put it in writing.”',
              response: 'Voss: “It’s already in writing. That’s what a contract is.” Deuce does not meet your eye.',
              effects: { cash: 0, reputation: 1, xp: 55, note: 'Asked for the paper: +1 reputation' },
            },
            {
              id: 'headline-alone',
              label: '“I’ll headline without you.”',
              response: 'Voss smiles for the first time. “Then you’ll need a bigger gate than mine. Good luck with the weather.”',
              effects: { cash: 0, reputation: 3, xp: 75, note: 'Refused the gate: +3 reputation' },
            },
            {
              id: 'say-nothing',
              label: '“What happens if I say nothing?”',
              response: 'Voss: “Nothing. That’s the offer. Silence is a very affordable option.”',
              effects: { cash: 0, reputation: -1, xp: 30, note: 'Left it open: -1 reputation' },
            },
          ],
        },
        tutorial: 'The eleventh floor has an answer. Nadine is waiting at the salon.',
      },
    ],
    completion: {
      subtitle: 'The lift closes on the eleventh floor. The radio edit is already shorter, already cleaner, already playing somewhere you are not.',
      rows: ['Crown terms heard', 'The offer left open or refused', 'Nadine’s salon is next'],
    },
  },
  {
    id: 'm4-03-the-letter',
    title: 'The Letter',
    venueId: 'nadine-salon',
    sceneId: 'scene-venue-nadine-salon',
    giverId: 'nadine-rowe',
    logline: 'Harborline’s letter is on the salon counter where the key used to be.',
    beats: [
      {
        objectiveId: 'a4-sit-nadine',
        event: 'salon-seated',
        kind: 'talk',
        point: 'host',
        speakerId: 'nadine-rowe',
        prompt: 'Press E to sit with Nadine',
        away: 'Nadine is in her own chair with the letter on the counter',
        lines: [
          LINE('nadine-rowe', 'They offered me the building. Not the lease. The building.'),
          LINE(null, 'That’s good.'),
          LINE('nadine-rowe', 'It’s good for eleven months. Then the rent is theirs to set and the salon is theirs to like or not like.'),
          LINE('imani-rowe', 'Mom.'),
          LINE('nadine-rowe', 'I’m not asking you to fix it. I’m telling you what it says, because you’ll hear the version with the word “opportunity” in it from somebody in a better coat.'),
        ],
        tutorial: 'Imani is by the laptop. The letter has a coffee ring on the page that matters.',
      },
      {
        objectiveId: 'a4-hear-imani',
        event: 'tuition-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'nadine-rowe',
        prompt: 'Press E to hear what Imani is not saying',
        away: 'Imani is closing the laptop again',
        lines: [
          LINE(null, 'What do you want to do?'),
          LINE('nadine-rowe', 'I want to cut hair in a room that’s mine until I’m done cutting hair.'),
          LINE('imani-rowe', 'There’s a tuition page open on my laptop and I’ve been closing it every time you walk in.'),
          LINE('nadine-rowe', 'I know. You close it loud.'),
          LINE('imani-rowe', 'I can defer a year.'),
          LINE('nadine-rowe', 'You can. You won’t. And I’m not going to be the reason you don’t.'),
        ],
      },
      {
        objectiveId: 'a4-answer-family',
        event: 'family-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'nadine-rowe',
        prompt: 'Press E to answer the room',
        away: 'Nadine is holding the letter, not reading it',
        lines: [LINE('nadine-rowe', 'So what do we do with the money?')],
        branch: {
          prompt: 'What do you say about the money?',
          options: [
            {
              id: 'cover-tuition',
              label: '“I’ll cover the tuition.”',
              response: 'Imani: “You just signed a deal. Don’t turn it into a loan with a sister attached.”',
              effects: { cash: 0, reputation: 2, xp: 60, note: 'Covered Imani: +2 reputation' },
            },
            {
              id: 'read-together',
              label: '“We’ll read the letter together.”',
              response: 'Nadine: “That’s the first sensible thing anyone’s said in this room since the airport.”',
              effects: { cash: 0, reputation: 3, xp: 70, note: 'Read it together: +3 reputation' },
            },
            {
              id: 'take-building',
              label: '“Take the building. It’s leverage.”',
              response: 'Nadine: “It’s a hand on my shoulder. Leverage is what you call it when it’s not yours.”',
              effects: { cash: 0, reputation: -2, xp: 30, note: 'Called it leverage: -2 reputation' },
            },
          ],
        },
        tutorial: 'The salon has an answer. Deuce is waiting at The Vault.',
      },
    ],
    completion: {
      subtitle: 'The chairs go up. Nadine keeps the letter face down, and Imani closes the laptop all the way.',
      rows: ['The building offer read', 'Imani’s tuition named', 'The Vault is next'],
    },
  },
  {
    id: 'm4-02-the-second-page',
    title: 'The Second Page',
    venueId: 'the-vault',
    sceneId: 'scene-venue-the-vault',
    giverId: 'deuce-hamilton',
    logline: 'The Vault before opening. Deuce has a way inside Crown that does not require selling.',
    beats: [
      {
        objectiveId: 'a4-take-booth',
        event: 'vault-arrived',
        kind: 'talk',
        point: 'host',
        speakerId: 'deuce-hamilton',
        prompt: 'Press E to talk to Deuce',
        away: 'Deuce is standing where the staff stand',
        lines: [
          LINE('deuce-hamilton', 'He’s going to offer you the festival. Say yes to the festival. Say no to the rest.'),
          LINE(null, 'That’s not an answer. That’s a split.'),
          LINE('deuce-hamilton', 'It’s what I did. It’s why I still have a job and a record collection.'),
          LINE('rome-castellanos', 'It’s why he has a job. The collection he bought himself.'),
        ],
        tutorial: 'Let him finish. Rome is counting the door and listening.',
      },
      {
        objectiveId: 'a4-hear-deuce',
        event: 'deuce-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'deuce-hamilton',
        prompt: 'Press E to let Deuce finish',
        away: 'Deuce is at the bar, and Rome has stopped counting',
        lines: [
          LINE('rome-castellanos', 'He’s right, though. Take the slot. Just don’t take the paper with it.'),
          LINE(null, 'And if I want the paper?'),
          LINE('rome-castellanos', 'Then come back when the room’s empty and tell me what you’re paying for it with. Because it won’t be money. It’s never money.'),
          LINE('deuce-hamilton', 'There’s a version of this where you get the catalog and I get to work for someone who likes records. I’ve been carrying that version around for six years. Don’t make me put it down.'),
        ],
      },
      {
        objectiveId: 'a4-answer-deuce',
        event: 'deuce-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'deuce-hamilton',
        prompt: 'Press E to answer Deuce',
        away: 'Deuce is at the staff door, waiting for one sentence',
        lines: [
          LINE('deuce-hamilton', 'So. What do I tell the version of me that has been waiting six years?'),
        ],
        branch: {
          prompt: 'What do you tell Deuce?',
          options: [
            {
              id: 'show-second-page',
              label: '“Show me the second page.”',
              response: 'Deuce: “Thursday. Bring a pen you don’t mind losing.”',
              effects: { cash: 0, reputation: 2, xp: 80, note: 'Asked for the second page: +2 reputation' },
            },
            {
              id: 'keep-the-job',
              label: '“Stay where you are. Keep the job.”',
              response: 'Deuce: “That’s the safe answer. Safe is how the page gets signed.”',
              effects: { cash: 0, reputation: 1, xp: 55, note: 'Kept Deuce in place: +1 reputation' },
            },
            {
              id: 'take-the-deal',
              label: '“I’m taking the deal.”',
              response: 'Deuce puts his card on the bar. “Then you’ll need this more than I do.”',
              effects: { cash: 0, reputation: -3, xp: 30, note: 'Took the deal: −3 reputation' },
            },
          ],
        },
        tutorial: 'The Vault has an answer. The festival is next.',
      },
    ],
    completion: {
      subtitle: 'Deuce leaves through the staff door. Rome goes back to the count, which is how you know the room heard everything.',
      rows: ['Deuce answered', 'The festival is set up', 'Chapter 4.1 complete'],
    },
  },
];
