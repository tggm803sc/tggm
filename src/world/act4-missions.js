/**
 * TGG World — Act 4 playable entry.
 *
 * First runtime slice of Act 4: chapter 4.1's two scenes that already have real
 * interiors — 4.1.1 at 91.7 The Current and 4.1.4 at The Vault. The screenplay
 * scenes 4.1.2 (Voss's office) and 4.1.3 (Nadine's salon) are held back until
 * those locations exist; this module does not fake them.
 *
 * Contract notes:
 * - Act 4 is earned: both missions require a completed Signature (`m3-04`) and
 *   one of the three signature flags. `progression.missionAvailable` enforces it.
 * - No new save fields. Choices land in `world.story.decisions`; dialogue has no
 *   flags in 4.1 by design (the screenplay's flag families start in 4.3).
 * - The mission engine (`day4-missions.js` + `mission-state.js`) owns the beats,
 *   so these are real playable missions, not screenplay rows.
 */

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
    locationIds: ['studio-row', 'the-vault'],
    missionIds: ['m4-01-the-price-of-a-name', 'm4-02-the-second-page'],
    status: 'in-production',
  },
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
    id: 'm4-02-the-second-page',
    chapterId: 'ch-a4-01',
    order: 2,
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
    implementation: {
      sceneId: 'scene-venue-the-vault',
      venue: 'the-vault',
      beats: ['talk:a4-take-booth', 'talk:a4-hear-deuce', 'talk:a4-answer-deuce'],
      consequences: ['Deuce decision stored in world.story.decisions'],
    },
  },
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
      rows: ['The Current release line answered', 'Act 4 has begun', 'The Vault is next'],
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
      rows: ['Deuce answered', 'The festival is set up', 'Chapter 4.1 closes two scenes in'],
    },
  },
];
