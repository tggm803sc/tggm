/**
 * TGG World — Act 4.2, Rooms of Your Own.
 *
 * Five scenes that turn the signature into property: Ade's four folders at
 * Harborline, Rome's Thursday at The Vault, Maya's room rate at Studio 808,
 * the rezoning hearing at the community hall, and the block afterwards.
 *
 * Contract notes:
 * - 4.2 sits between 4.1 and the festival. Its first scene needs the last 4.1
 *   mission; every later scene names the one before it, so the chapter is a
 *   real chain rather than a menu.
 * - Each scene asks one question and writes its own consequence flag through
 *   the existing decision store (`day4-missions.applyDecision`). Replaying a
 *   scene swaps the flag and pays nothing twice; no save field was added.
 * - 4.2 is career-neutral. It pays cash, reputation and XP, never career XP,
 *   so the seven career ladders still start at the festival.
 * - The scenes reuse three real venues (Harborline, The Vault, Studio 808) and
 *   add two Old Meridian rooms (the community hall and the block).
 */

const LINE = (speakerId, line, when = null) => ({ speakerId, line, ...(when ? { when } : {}) });
const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

const EFFECT = (flags, { reputation = 0, xp = 0, note = '' } = {}) => ({
  cash: 0,
  reputation,
  xp,
  ...(flags ? { flags: Array.isArray(flags) ? flags : [flags] } : {}),
  note,
});

const ROOMS = (seed) => ({
  chapterId: 'ch-a4-02',
  missionType: 'dialogue',
  status: 'implemented',
  timeLimitSeconds: 0,
  locationId: seed.locationId,
  giverId: seed.giverId,
  playableSceneId: seed.sceneId,
  rewards: seed.rewards,
  unlocks: seed.unlocks || [],
  implementation: {
    sceneId: seed.sceneId,
    venue: seed.venueId,
    beats: seed.beats,
    consequences: ['One consequence flag stored in world.story.decisions and world.story.flags'],
  },
});

export const ACT4_ROOMS_CHAPTER = {
  id: 'ch-a4-02',
  number: '4.2',
  title: 'Rooms of Your Own',
  logline:
    'Four folders, a Thursday, a room rate and three minutes at a microphone. The city will rent you a place in it, or sell you the lease.',
  theme: 'Tenancy',
  arc: 'The signature bought attention; 4.2 turns attention into rooms, terms and a place to stand.',
  locationIds: ['harborline', 'the-vault', 'studio-row', 'old-meridian'],
  missionIds: [
    'm4-05-the-four-folders',
    'm4-06-the-thursday',
    'm4-07-the-room-rate',
    'm4-08-three-minutes',
    'm4-09-the-block',
  ],
  status: 'in-production',
};

export const ACT4_ROOMS_STORY_MISSIONS = [
  {
    ...ROOMS({
      venueId: 'harborline',
      sceneId: 'scene-venue-harborline',
      giverId: 'ade-okonkwo',
      locationId: 'harborline',
      beats: ['talk:a42-four-folders', 'talk:a42-ade-math', 'talk:a42-open-folder'],
      rewards: { cash: 450, reputation: 4, xp: 240 },
    }),
    id: 'm4-05-the-four-folders',
    order: 1,
    title: 'The Four Folders',
    logline:
      'Ade spreads four offers across the boardroom table and does not hide which two he has already signed. One room. One year. Pick a folder.',
    objectives: [
      OBJECTIVE('a42-four-folders', 'Open the four folders', 'dialogue', 'Buy a room, lease a share, community-own the hall, or walk.'),
      OBJECTIVE('a42-ade-math', 'Hear Ade do the arithmetic', 'dialogue', 'He has been poor in a way you have not, and says so.'),
      OBJECTIVE('a42-open-folder', 'Choose a folder', 'branch', 'One of these is a room. One is a hand on your shoulder.'),
    ],
    branches: ['folder-studio', 'folder-share', 'folder-community', 'folder-none'],
    prerequisites: ['m4-02-the-second-page'],
    requires: {
      flags: ['signature-own', 'signature-share', 'signature-sell'],
      hint: 'Finish Act 4.1 and carry your Act 3 signature first.',
    },
  },
  {
    ...ROOMS({
      venueId: 'the-vault',
      sceneId: 'scene-venue-the-vault',
      giverId: 'rome-castellanos',
      locationId: 'the-vault',
      beats: ['talk:a42-thursday-terms', 'talk:a42-rome-math', 'talk:a42-thursday-answer'],
      rewards: { cash: 500, reputation: 4, xp: 250 },
    }),
    id: 'm4-06-the-thursday',
    order: 2,
    title: 'The Thursday',
    logline:
      'Rome’s door deal is the cheapest room in the city and the most expensive favour. He explains the difference while the queue forms outside.',
    objectives: [
      OBJECTIVE('a42-thursday-terms', 'Hear the Thursday terms', 'dialogue', 'No rent, twenty per cent of the door, and you bring the people.'),
      OBJECTIVE('a42-rome-math', 'Hear the part you will pretend not to hear', 'dialogue', 'If the room empties, he still owns Thursday.'),
      OBJECTIVE('a42-thursday-answer', 'Answer Rome', 'branch', 'Take the night, ask for a piece, or wait.'),
    ],
    branches: ['thursday-yes', 'thursday-buy-in', 'thursday-not-yet'],
    prerequisites: ['m4-05-the-four-folders'],
  },
  {
    ...ROOMS({
      venueId: 'studio-808',
      sceneId: 'scene-venue-studio-808',
      giverId: 'maya-osei',
      locationId: 'studio-row',
      beats: ['talk:a42-studio-tour', 'talk:a42-maya-terms', 'talk:a42-room-offer'],
      rewards: { cash: 520, reputation: 5, xp: 250 },
    }),
    id: 'm4-07-the-room-rate',
    order: 3,
    title: 'The Room Rate',
    logline:
      'Maya will not sell a room she built, and will not let you buy one either without hearing what it is for. The console is still warm at midnight.',
    objectives: [
      OBJECTIVE('a42-studio-tour', 'Walk the control room', 'dialogue', 'The empty frame is still on the wall with no glass in it.'),
      OBJECTIVE('a42-maya-terms', 'Hear Maya’s terms', 'dialogue', 'Room rate, no strings, no logo on the door.'),
      OBJECTIVE('a42-room-offer', 'Decide what you offer Maya', 'branch', 'The rate, a partnership on one record, or the room exclusive.'),
    ],
    branches: ['room-rate', 'room-partner', 'room-exclusive'],
    prerequisites: ['m4-06-the-thursday'],
  },
  {
    ...ROOMS({
      venueId: 'meridian-hall',
      sceneId: 'scene-venue-meridian-hall',
      giverId: 'marisol-vega',
      locationId: 'old-meridian',
      beats: ['talk:a42-hearing-seat', 'talk:a42-nadine-line', 'talk:a42-hearing-speech'],
      rewards: { cash: 300, reputation: 6, xp: 260 },
    }),
    id: 'm4-08-three-minutes',
    order: 4,
    title: 'Three Minutes',
    logline:
      'The rezoning hearing is forty people, three council members and a projector that will not stay on. Marisol asks you to speak; Nadine asks you not to lie.',
    objectives: [
      OBJECTIVE('a42-hearing-seat', 'Take the sign-in sheet', 'dialogue', 'You are on the letter. That is the only residency the city recognises.'),
      OBJECTIVE('a42-nadine-line', 'Hear Nadine from the third row', 'dialogue', 'Say the hall. It has a name.'),
      OBJECTIVE('a42-hearing-speech', 'Use your three minutes', 'branch', 'Speak for the hall, for the owners, or hand the time back.'),
    ],
    branches: ['hearing-hall', 'hearing-owners', 'hearing-marisol'],
    prerequisites: ['m4-07-the-room-rate'],
  },
  {
    ...ROOMS({
      venueId: 'meridian-block',
      sceneId: 'scene-venue-meridian-block',
      giverId: 'keon-mercer',
      locationId: 'old-meridian',
      beats: ['talk:a42-block-keon', 'talk:a42-block-nia', 'talk:a42-block-answer'],
      rewards: { cash: 400, reputation: 5, xp: 270 },
      unlocks: ['ch-a4-03'],
    }),
    id: 'm4-09-the-block',
    order: 5,
    title: 'The Block',
    logline:
      'After the hearing: the hoarding lit, the hall dark, and two people outside the diner that closed an hour ago. Neither of them is wrong.',
    objectives: [
      OBJECTIVE('a42-block-keon', 'Hear Keon on the car hood', 'dialogue', 'He has heard what you are buying.'),
      OBJECTIVE('a42-block-nia', 'Hear Nia on the kerb', 'dialogue', 'The block needs a tenant, not a saviour.'),
      OBJECTIVE('a42-block-answer', 'Answer the block', 'branch', 'Keon, Nia, or nobody.'),
    ],
    branches: ['block-keon', 'block-nia', 'block-walk'],
    prerequisites: ['m4-08-three-minutes'],
  },
];

export const ACT4_ROOMS_PLAYABLE_MISSIONS = [
  {
    id: 'm4-05-the-four-folders',
    title: 'The Four Folders',
    venueId: 'harborline',
    sceneId: 'scene-venue-harborline',
    giverId: 'ade-okonkwo',
    logline: 'Ade spreads four offers across the boardroom table and does not hide which two he has signed.',
    beats: [
      {
        objectiveId: 'a42-four-folders',
        event: 'room-folders-seen',
        kind: 'talk',
        point: 'host',
        speakerId: 'ade-okonkwo',
        prompt: 'Press E to open the four folders',
        away: 'Ade is at the side of the table with the folders squared',
        lines: [
          LINE('ade-okonkwo', 'You signed with yourself, so you can afford one of these. Not two.'),
          LINE(null, 'Which one would you take?'),
          LINE('ade-okonkwo', 'I’d take the lease and keep my money. But I’ve been poor in a way you haven’t, so discount that.'),
          LINE('ade-okonkwo', 'Buy the studio room: yours, taxed, a roof with opinions. Lease the venue share: mine, workable, a hand on your shoulder. Community-own the hall: slow, real, no return for four years.'),
          LINE(null, 'And the fourth?'),
          LINE('ade-okonkwo', 'The fourth is the one where you walk out of this room and I buy the block anyway. I’m not threatening you. I’m reading the page to you.'),
        ],
        tutorial: 'Four folders on the table. Ade has already signed two of them.',
      },
      {
        objectiveId: 'a42-ade-math',
        event: 'room-math-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'ade-okonkwo',
        prompt: 'Press E to hear the arithmetic',
        away: 'Ade is turning the model of the waterfront so the block faces you',
        lines: [
          LINE(null, 'You said there’s always a second page.'),
          LINE('ade-okonkwo', 'This time I brought it.'),
          LINE('ade-okonkwo', 'The studio is the smallest number and the largest risk. The share keeps me in the room. The hall keeps the block standing and pays nobody for four years.'),
          LINE('ade-okonkwo', 'You already signed a pier once. You know what the paper does after the ink.', {
            flag: 'harborline-signed',
          }),
          LINE('ade-okonkwo', 'You put the hall on the radio. That made the block a story. Stories cost more than buildings.', {
            flag: 'hall-press',
          }),
          LINE(null, 'Four years is a long time.'),
          LINE('ade-okonkwo', 'It is. That’s why I’m telling you before you sign, not after.'),
        ],
        tutorial: 'The water moves against the pilings below the window.',
      },
      {
        objectiveId: 'a42-open-folder',
        event: 'room-folder-opened',
        kind: 'talk',
        point: 'host',
        speakerId: 'ade-okonkwo',
        prompt: 'Press E to choose a folder',
        away: 'Ade is waiting with his hand flat on the fourth folder',
        lines: [LINE('ade-okonkwo', 'Which folder do you open?')],
        branch: {
          prompt: 'Which folder do you open?',
          options: [
            {
              id: 'folder-studio',
              label: 'The studio room',
              response: 'Ade: “Good. Expensive. You’ll learn what a roof costs by February.”',
              effects: EFFECT('room-studio', { reputation: 2, xp: 80, note: 'Bought the studio room: +2 reputation' }),
            },
            {
              id: 'folder-share',
              label: 'The venue share',
              response: 'Ade: “You’ll have a room and a partner. One of those will keep you up.”',
              effects: EFFECT('room-share', { reputation: 3, xp: 90, note: 'Leased the venue share: +3 reputation' }),
            },
            {
              id: 'folder-community',
              label: 'The community plan',
              response: 'Ade: “Four years. No return. I’ll still be here, and so will the interest.”',
              effects: EFFECT('room-community', { reputation: 4, xp: 100, note: 'Backed the community plan: +4 reputation' }),
            },
            {
              id: 'folder-none',
              label: 'None of them',
              response: 'Ade closes all four folders. “Then we’ll meet at the hearing.”',
              effects: EFFECT('room-walked', { reputation: 1, xp: 60, note: 'Left the folders closed: +1 reputation' }),
            },
          ],
        },
        tutorial: 'The boardroom has an answer. Rome is holding a Thursday at The Vault.',
      },
    ],
    completion: {
      subtitle: 'Ade squares the folders he did not sell. The river keeps time against the pilings.',
      rows: ['Four offers read', 'One folder opened', 'The Vault is next'],
    },
  },
  {
    id: 'm4-06-the-thursday',
    title: 'The Thursday',
    venueId: 'the-vault',
    sceneId: 'scene-venue-the-vault',
    giverId: 'rome-castellanos',
    logline: 'Rome’s door deal is the cheapest room in the city and the most expensive favour.',
    beats: [
      {
        objectiveId: 'a42-thursday-terms',
        event: 'thursday-terms-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'rome-castellanos',
        prompt: 'Press E to hear the Thursday terms',
        away: 'Rome is in the rent office with the door count on the whiteboard',
        lines: [
          LINE('rome-castellanos', 'I’ll give you the room Thursdays. No rent. Twenty per cent of the door, and you bring the people.'),
          LINE(null, 'That’s not a deal. That’s a bet.'),
          LINE('rome-castellanos', 'It’s the same thing with better lighting.'),
          LINE('rome-castellanos', 'The door count from last night is on the board. Three colours. Two of them are arguments.'),
        ],
        tutorial: 'The rent office is a converted vault with no window. The queue is already three deep.',
      },
      {
        objectiveId: 'a42-rome-math',
        event: 'thursday-math-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'rome-castellanos',
        prompt: 'Press E to hear the rest',
        away: 'Rome is circling a number on the back of a flyer',
        lines: [
          LINE('rome-castellanos', 'Here’s the part you’ll pretend not to hear: if the room empties, I still own Thursday. You’ll have spent a year learning that a room you don’t own can still be taken away from you.'),
          LINE(null, 'And if it fills?'),
          LINE('rome-castellanos', 'Then we renegotiate, and you’ll find out what my friendship costs. It’s not free. Nothing in this building is free. I sleep here.'),
          LINE(null, 'You sleep here?'),
          LINE('rome-castellanos', 'I own a club. I sleep where the money is.'),
          LINE('rome-castellanos', 'You took Crown’s deal once already. This one has better lighting and worse company.', {
            decision: ['m4-02-the-second-page', 'take-the-deal'],
          }),
        ],
      },
      {
        objectiveId: 'a42-thursday-answer',
        event: 'thursday-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'rome-castellanos',
        prompt: 'Press E to answer Rome',
        away: 'Rome is at the desk with the flyer face up',
        lines: [LINE('rome-castellanos', 'So. Do you take the Thursday?')],
        branch: {
          prompt: 'Do you take the Thursday?',
          options: [
            {
              id: 'thursday-yes',
              label: '“Thursdays are mine.”',
              response: 'Rome shakes on it. “Twenty per cent and the door. Bring people who pay.”',
              effects: EFFECT('thursday-taken', { reputation: 3, xp: 90, note: 'Took the Thursday: +3 reputation' }),
            },
            {
              id: 'thursday-buy-in',
              label: '“I want a piece of the room.”',
              response: 'Rome: “Then buy one. Ade’s selling. I’m not.”',
              effects: EFFECT('thursday-buyin', { reputation: 2, xp: 80, note: 'Asked for a stake: +2 reputation' }),
            },
            {
              id: 'thursday-not-yet',
              label: '“Not yet.”',
              response: 'Rome: “Not yet is how I lost the first club. Come back when the queue’s shorter.”',
              effects: EFFECT('thursday-declined', { xp: 60, note: 'Left the Thursday on the desk' }),
            },
          ],
        },
        tutorial: 'The Vault has an answer. Maya is still in the control room at Studio 808.',
      },
    ],
    completion: {
      subtitle: 'Rome writes the terms on the back of a flyer. He keeps the flyer.',
      rows: ['Thursday terms heard', 'The room answered', 'Studio 808 is next'],
    },
  },
  {
    id: 'm4-07-the-room-rate',
    title: 'The Room Rate',
    venueId: 'studio-808',
    sceneId: 'scene-venue-studio-808',
    giverId: 'maya-osei',
    logline: 'Maya will not sell a room she built, and will not let you buy one either without hearing what it is for.',
    beats: [
      {
        objectiveId: 'a42-studio-tour',
        event: 'studio-tour-walked',
        kind: 'talk',
        point: 'host',
        speakerId: 'maya-osei',
        prompt: 'Press E to walk the control room',
        away: 'Maya is at the console with a session running for nobody',
        lines: [
          LINE('maya-osei', 'You can buy a room. You can’t buy this one. I’m telling you now so you don’t waste a folder on it.'),
          LINE(null, 'I wasn’t going to.'),
          LINE('maya-osei', 'You were going to ask. Asking is how it starts.'),
          LINE('maya-osei', 'The console is warm because I left it running. The empty frame stays empty until somebody earns the glass.'),
          LINE('maya-osei', 'You took a piece of Harborline. That’s a room with a water problem. This one has a console.', {
            flag: 'harborline-control',
          }),
        ],
        tutorial: 'Studio 808 at midnight. The session hum is the only thing in the room.',
      },
      {
        objectiveId: 'a42-maya-terms',
        event: 'studio-terms-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'maya-osei',
        prompt: 'Press E to hear Maya’s terms',
        away: 'Maya is turning a fader down to nothing',
        lines: [
          LINE('maya-osei', 'Here’s what I’ll do. You bring the work here, you pay the room rate, and the room stays a room. No equity, no silent partner, no logo on the door.'),
          LINE(null, 'That’s not a partnership.'),
          LINE('maya-osei', 'No. It’s a studio. Partnerships are what people call it when they want the keys.'),
          LINE('maya-osei', 'I made three artists. Two are rich and one still calls me at Christmas. I’m not looking for a fourth. I’m looking for work that’s worth the electricity.'),
          LINE(null, 'What if the work needs a label?'),
          LINE('maya-osei', 'Then the work needs a label, and you’ll find out which one of us was right. Bring it here either way.'),
        ],
      },
      {
        objectiveId: 'a42-room-offer',
        event: 'studio-offer-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'maya-osei',
        prompt: 'Press E to answer Maya',
        away: 'Maya is waiting with one hand on the talkback',
        lines: [LINE('maya-osei', 'What do you offer the room?')],
        branch: {
          prompt: 'What do you offer Maya?',
          options: [
            {
              id: 'room-rate',
              label: '“Room rate. No strings.”',
              response: 'Maya: “Good. I’ll put the rate on the wall so you can’t pretend you forgot it.”',
              effects: EFFECT('room-rate', { reputation: 4, xp: 90, note: 'Took the room rate: +4 reputation' }),
            },
            {
              id: 'room-partner',
              label: '“Partner with me on the record.”',
              response: 'Maya: “One record. If it sells, we talk about the second one. If it doesn’t, we don’t.”',
              effects: EFFECT('room-partner', { reputation: 2, xp: 100, note: 'One-record partnership: +2 reputation' }),
            },
            {
              id: 'room-exclusive',
              label: '“I need the room exclusive.”',
              response: 'Maya: “Then you need a different room. This one has other people in it.”',
              effects: EFFECT('room-exclusive-refused', { reputation: -1, xp: 50, note: 'Asked for exclusivity: −1 reputation' }),
            },
          ],
        },
        tutorial: 'The studio has an answer. The hearing at the community hall is tonight.',
      },
    ],
    completion: {
      subtitle: 'Maya leaves the session running. The room stays a room, which is the whole point.',
      rows: ['Control room walked', 'Maya’s terms heard', 'The hearing is next'],
    },
  },
  {
    id: 'm4-08-three-minutes',
    title: 'Three Minutes',
    venueId: 'meridian-hall',
    sceneId: 'scene-venue-meridian-hall',
    giverId: 'marisol-vega',
    logline: 'The rezoning hearing is forty people, three council members and a projector that will not stay on.',
    beats: [
      {
        objectiveId: 'a42-hearing-seat',
        event: 'hearing-seated',
        kind: 'talk',
        point: 'host',
        speakerId: 'marisol-vega',
        prompt: 'Press E to take the sign-in sheet',
        away: 'Marisol is at the front doing the work of six people',
        lines: [
          LINE('marisol-vega', 'You’ve got three minutes. So does everybody. The difference is people will listen to yours.'),
          LINE(null, 'I’m not a resident anymore. I’ve been back a month.'),
          LINE('marisol-vega', 'You’re on the letter. That’s the only residency the city recognises.'),
          LINE(null, '(amplified) ...and the applicant proposes a mixed-use development with community space on the ground floor...'),
          LINE('nadine-rowe', 'Don’t say “community space.” Say the hall. It has a name. They keep taking the name off it.'),
        ],
        tutorial: 'The hall is full for the first time in a year. Nadine is in the third row with her coat on.',
      },
      {
        objectiveId: 'a42-nadine-line',
        event: 'hearing-line-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'marisol-vega',
        prompt: 'Press E to hear Nadine out',
        away: 'Nadine is not turning around',
        lines: [
          LINE('marisol-vega', 'She’s right. Say the hall.'),
          LINE(null, 'And if I say the wrong thing?'),
          LINE('marisol-vega', 'Then you’ll have said something. That’s more than the last three speakers.'),
          LINE('nadine-rowe', 'You put the benefit on the radio. The council read the coverage this morning and is pretending it didn’t.', {
            flag: 'hall-press',
          }),
          LINE('nadine-rowe', 'You sold the hall once and the lease still says so. Say the name anyway.', {
            flag: 'hall-sold',
          }),
        ],
      },
      {
        objectiveId: 'a42-hearing-speech',
        event: 'hearing-spoken',
        kind: 'talk',
        point: 'host',
        speakerId: 'marisol-vega',
        prompt: 'Press E to use your three minutes',
        away: 'The council table is waiting and the projector has gone dark again',
        lines: [LINE('marisol-vega', 'They’re at your name on the sheet. What do you say?')],
        branch: {
          prompt: 'What do you say at the hearing?',
          options: [
            {
              id: 'hearing-hall',
              label: 'Speak for the hall',
              response: 'The room goes quiet in the way rooms do when someone says the obvious thing first. Marisol writes something down and does not show you.',
              effects: EFFECT('hearing-hall', { reputation: 4, xp: 100, note: 'Spoke for the hall: +4 reputation' }),
            },
            {
              id: 'hearing-owners',
              label: 'Speak for the block’s owners',
              response: 'Nadine looks at the floor. A man in the second row writes down your name.',
              effects: EFFECT('hearing-owners', { reputation: -2, xp: 60, note: 'Spoke for the owners: −2 reputation' }),
            },
            {
              id: 'hearing-marisol',
              label: 'Pass the three minutes to Marisol',
              response: 'Marisol: “No. You’re on the letter. Stand up.”',
              effects: EFFECT('hearing-marisol', { reputation: 1, xp: 70, note: 'Tried to hand it back: +1 reputation' }),
            },
          ],
        },
        tutorial: 'The hearing is a scene, not a vote. The vote is later. The block is outside.',
      },
    ],
    completion: {
      subtitle: 'The projector stays dark for the last speaker. Nobody moves to fix it.',
      rows: ['Hearing attended', 'Three minutes used', 'The block is next'],
    },
  },
  {
    id: 'm4-09-the-block',
    title: 'The Block',
    venueId: 'meridian-block',
    sceneId: 'scene-venue-meridian-block',
    giverId: 'keon-mercer',
    logline: 'After the hearing: the hoarding lit, the hall dark, and two people outside the diner that closed an hour ago.',
    beats: [
      {
        objectiveId: 'a42-block-keon',
        event: 'block-keon-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'keon-mercer',
        prompt: 'Press E to talk to Keon',
        away: 'Keon is sitting on the hood of a car that is not his',
        lines: [
          LINE('keon-mercer', 'So you’re buying the block.'),
          LINE(null, 'I’m looking at a room.'),
          LINE('keon-mercer', 'That’s what Ade says. He says it very well.'),
          LINE('nia-bellamy', 'He does. He said it to my mother about the shop.'),
          LINE('keon-mercer', 'Whose side are you on?'),
          LINE('nia-bellamy', 'The one with the lease.'),
        ],
        tutorial: 'The poster from Act 1 is still up, weathered at the corner. Somebody’s radio is playing your record low.',
      },
      {
        objectiveId: 'a42-block-nia',
        event: 'block-nia-heard',
        kind: 'talk',
        point: 'host',
        speakerId: 'keon-mercer',
        prompt: 'Press E to hear Nia out',
        away: 'Nia is on the kerb with a cup she is not drinking',
        lines: [
          LINE('nia-bellamy', 'I’ll tell you what nobody at that hearing told you. The block doesn’t need a saviour. It needs a tenant who pays on time and doesn’t put their name on the sign.'),
          LINE('keon-mercer', 'And it needs somebody who stayed.'),
          LINE('nia-bellamy', 'It needs both. That’s the annoying part.'),
          LINE('keon-mercer', 'You said the owners’ names at the hearing. They heard you.', {
            flag: 'hearing-owners',
          }),
          LINE('nia-bellamy', 'You said the hall, not the community space. People noticed.', {
            flag: 'hearing-hall',
          }),
        ],
      },
      {
        objectiveId: 'a42-block-answer',
        event: 'block-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'keon-mercer',
        prompt: 'Press E to answer the block',
        away: 'Keon has his keys out and Nia has stopped pretending to drink',
        lines: [LINE('keon-mercer', 'So. Who do you answer?')],
        branch: {
          prompt: 'Who do you answer?',
          options: [
            {
              id: 'block-keon',
              label: 'Keon: “You stayed. I’m paying for it.”',
              response: 'Keon: “Finally. Something true.” He gets off the car.',
              effects: EFFECT('block-keon', { reputation: 3, xp: 90, note: 'Answered Keon: +3 reputation' }),
            },
            {
              id: 'block-nia',
              label: 'Nia: “I’ll keep my name off the sign.”',
              response: 'Nia: “Then we might get through this.”',
              effects: EFFECT('block-nia', { reputation: 4, xp: 90, note: 'Answered Nia: +4 reputation' }),
            },
            {
              id: 'block-walk',
              label: 'Neither. Walk home.',
              response: 'The radio in the window changes track. Neither of them calls after you.',
              effects: EFFECT('block-walked', { xp: 60, note: 'Walked home without an answer' }),
            },
          ],
        },
        tutorial: 'The block has an answer. The festival site is two days out.',
      },
    ],
    completion: {
      subtitle: 'The hoarding goes dark a street at a time. The block is still there in the morning, which is the argument.',
      rows: ['The block walked', 'Keon and Nia answered', 'Chapter 4.2 complete · the festival is open'],
    },
  },
];
