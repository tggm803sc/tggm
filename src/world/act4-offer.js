/**
 * TGG World — Act 4.5, The Offer, and the Act 4 ending record.
 *
 * Five scenes that close Act 4: Voss's envelope, Ade's partnership, Maya and
 * Nia's split, Deuce's side of the booth, and the sentence on Pier 12. The
 * chapter starts from the festival finale (`m4-28-last-twenty`), never from
 * 4.4, so the Flats stays optional exactly as the screenplay says.
 *
 * Contract notes:
 * - No new save field. The last scene writes `catalog-crown` /
 *   `catalog-collective` / `catalog-ade` / `catalog-masters` through the
 *   existing decision store; that flag and the decision record are the ending
 *   record.
 * - `endingRecord(save)` is derived, never written. It reads only flags the
 *   player actually earned: an older save that never ran 4.4 gets no Dre row,
 *   and a save that never answered the envelope gets no invented answer.
 * - Every scene pays once. Replaying the pier swaps the `catalog-*` flag and
 *   pays nothing again; the earlier 4.5 answers keep their own flags.
 * - Act 5 is not pre-empted: the record names the Act 4 position, not a
 *   ending for the whole game.
 */
import { careerLabel, rankFor, readCareer } from './careers.js';

const LINE = (speakerId, line, when = null) => ({ speakerId, line, ...(when ? { when } : {}) });
const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

const EFFECT = (flags, { cash = 0, reputation = 0, xp = 0, note = '' } = {}) => ({
  cash,
  reputation,
  xp,
  ...(flags ? { flags: Array.isArray(flags) ? flags : [flags] } : {}),
  note,
});

const OFFER = (seed) => ({
  chapterId: 'ch-a4-05',
  missionType: 'dialogue',
  status: 'implemented',
  timeLimitSeconds: 0,
  locationId: seed.locationId,
  giverId: seed.giverId,
  playableSceneId: seed.sceneId,
  rewards: seed.rewards,
  unlocks: [],
  implementation: {
    sceneId: seed.sceneId,
    venue: seed.venueId,
    beats: seed.beats,
    consequences: ['One consequence flag stored in world.story.decisions and world.story.flags'],
  },
});

export const ACT4_OFFER_CHAPTER = {
  id: 'ch-a4-05',
  number: '4.5',
  title: 'The Offer',
  logline:
    'Three things in one envelope, a partnership with a roof, a split with one blank line, and a sentence on a pier. Act 4 ends with a position, not a maybe.',
  theme: 'Position',
  arc: 'The festival settled who owned the night; 4.5 asks what you are willing to be in the morning.',
  locationIds: ['crown-heights', 'harborline', 'studio-row', 'the-vault'],
  missionIds: [
    'm4-29-the-envelope',
    'm4-30-the-partnership',
    'm4-31-the-split',
    'm4-32-the-corner-booth',
    'm4-33-pier-twelve',
  ],
  status: 'in-production',
};

export const ACT4_OFFER_STORY_MISSIONS = [
  {
    ...OFFER({
      venueId: 'voss-office',
      sceneId: 'scene-venue-voss-office',
      giverId: 'harlan-voss',
      locationId: 'crown-heights',
      beats: ['talk:a45-envelope-chair', 'talk:a45-envelope-read', 'talk:a45-envelope-answer'],
      rewards: { cash: 550, reputation: 5, xp: 320 },
    }),
    id: 'm4-29-the-envelope',
    order: 1,
    title: 'The Envelope',
    logline:
      'Voss puts the catalog, the station and the festival in one envelope. Deuce is in the room because Voss wants you to see who wrote the friendly part.',
    objectives: [
      OBJECTIVE('a45-envelope-chair', 'Take the low chair', 'dialogue', 'Same office, different week. The chair is still lower than his.'),
      OBJECTIVE('a45-envelope-read', 'Read the three tabs', 'dialogue', 'Catalog, station, festival — one price for all three.'),
      OBJECTIVE('a45-envelope-answer', 'Answer the envelope', 'branch', 'Take everything, take the station, or leave it sealed.'),
    ],
    branches: ['envelope-all', 'envelope-station', 'envelope-sealed'],
    prerequisites: ['m4-28-last-twenty'],
    requires: {
      flags: ['festival-open'],
      hint: 'Finish the Meridian Festival first — Act 4.5 is the week after.',
    },
  },
  {
    ...OFFER({
      venueId: 'harborline',
      sceneId: 'scene-venue-harborline',
      giverId: 'ade-okonkwo',
      locationId: 'harborline',
      beats: ['talk:a45-partner-offer', 'talk:a45-partner-keys', 'talk:a45-partner-answer'],
      rewards: { cash: 500, reputation: 5, xp: 300 },
    }),
    id: 'm4-30-the-partnership',
    order: 2,
    title: 'The Partnership',
    logline:
      'Ade offers to buy the block and make you a partner. Marisol brings the hall keys to the meeting, which is not a negotiating tactic.',
    objectives: [
      OBJECTIVE('a45-partner-offer', 'Hear the partnership', 'dialogue', 'Partner, not tenant. He has never offered a chair before.'),
      OBJECTIVE('a45-partner-keys', 'Hear what the keys weigh', 'dialogue', 'Marisol is in the doorway and does not sit down.'),
      OBJECTIVE('a45-partner-answer', 'Take a position on the block', 'branch', 'The partnership, the hall as a hall, or the block in the room.'),
    ],
    branches: ['block-partner', 'block-hall', 'block-ask'],
    prerequisites: ['m4-29-the-envelope'],
  },
  {
    ...OFFER({
      venueId: 'studio-808',
      sceneId: 'scene-venue-studio-808',
      giverId: 'maya-osei',
      locationId: 'studio-row',
      beats: ['talk:a45-maya-terms', 'talk:a45-nia-paper', 'talk:a45-split-answer'],
      rewards: { cash: 520, reputation: 5, xp: 300 },
    }),
    id: 'm4-31-the-split',
    order: 3,
    title: 'The Split',
    logline:
      'Maya states her terms and Nia brings the one asset Crown cannot own alone: the split record with one blank line on it.',
    objectives: [
      OBJECTIVE('a45-maya-terms', 'Hear Maya’s terms', 'dialogue', 'The room rate is in pencil so it can be argued with.'),
      OBJECTIVE('a45-nia-paper', 'Read the split paperwork', 'dialogue', 'Two signatures and one blank line.'),
      OBJECTIVE('a45-split-answer', 'Decide what happens to the split', 'branch', 'Sign it shared, leave it blank, or hand your half to Maya.'),
    ],
    branches: ['split-shared', 'split-blank', 'split-maya'],
    prerequisites: ['m4-30-the-partnership'],
  },
  {
    ...OFFER({
      venueId: 'the-vault',
      sceneId: 'scene-venue-the-vault',
      giverId: 'rome-castellanos',
      locationId: 'the-vault',
      beats: ['talk:a45-booth-arrive', 'talk:a45-deuce-ask', 'talk:a45-booth-answer'],
      rewards: { cash: 520, reputation: 5, xp: 310 },
    }),
    id: 'm4-32-the-corner-booth',
    order: 4,
    title: 'The Corner Booth',
    logline:
      'Deuce chooses a side out loud. Rome writes the ledger entry while he does it, because somebody in this room should.',
    objectives: [
      OBJECTIVE('a45-booth-arrive', 'Take the corner booth', 'dialogue', 'The table Crown used in Act 2. Different week, same table.'),
      OBJECTIVE('a45-deuce-ask', 'Hear Deuce’s ask', 'dialogue', 'A job, not a favour — and a record collection that stays his.'),
      OBJECTIVE('a45-booth-answer', 'Answer Deuce', 'branch', 'Hire him, keep him inside, or tell him you are not fighting.'),
    ],
    branches: ['deuce-hired', 'deuce-inside', 'deuce-refused'],
    prerequisites: ['m4-31-the-split'],
  },
  {
    ...OFFER({
      venueId: 'pier-12',
      sceneId: 'scene-venue-pier-12',
      giverId: 'harlan-voss',
      locationId: 'harborline',
      beats: ['talk:a45-pier-arrive', 'talk:a45-pier-tally', 'talk:a45-pier-sentence'],
      rewards: { cash: 900, reputation: 8, xp: 600 },
    }),
    id: 'm4-33-pier-twelve',
    order: 5,
    title: 'Pier 12',
    logline:
      'Seven o’clock on the pier. Voss has the envelope, Maya has the room rate, and you have one sentence about what happens next.',
    objectives: [
      OBJECTIVE('a45-pier-arrive', 'Meet Voss at the end of the pier', 'dialogue', 'Rain he does not acknowledge and one lamp working.'),
      OBJECTIVE('a45-pier-tally', 'Hear what you are holding', 'dialogue', 'Maya reads the week back to you before you answer.'),
      OBJECTIVE('a45-pier-sentence', 'Say the sentence', 'branch', 'Crown, the collective, Ade, or the masters.'),
    ],
    branches: ['catalog-crown', 'catalog-collective', 'catalog-ade', 'catalog-masters'],
    missionType: 'finale',
    ending: true,
    prerequisites: ['m4-32-the-corner-booth'],
    requires: {
      flags: ['festival-open'],
      hint: 'Finish the Meridian Festival and the Act 4.5 week first.',
    },
  },
];

export const ACT4_OFFER_PLAYABLE_MISSIONS = [
  {
    id: 'm4-29-the-envelope',
    title: 'The Envelope',
    venueId: 'voss-office',
    sceneId: 'scene-venue-voss-office',
    giverId: 'harlan-voss',
    logline: 'Three things in one envelope, and Deuce standing where he stood before.',
    beats: [
      {
        objectiveId: 'a45-envelope-chair',
        event: 'envelope-chair-taken',
        kind: 'talk',
        point: 'host',
        speakerId: 'harlan-voss',
        prompt: 'Press E to take the low chair',
        away: 'Voss is at the glass with the envelope in his hand',
        lines: [
          LINE('harlan-voss', 'You signed well. I said that once and I meant it. This is the week I ask what it bought you.'),
          LINE(null, 'It bought me a week.'),
          LINE('harlan-voss', 'It bought you a festival and a story. I am offering to buy the story back at a price you can defend.'),
          LINE('deuce-hamilton', 'He’s not lying. That’s what makes it hard. If he were lying you could just leave.'),
          LINE('harlan-voss', 'You gave me the last twenty and the field stayed. That is a fact I can put in a sentence.', {
            flag: 'festival-crown',
          }),
          LINE('harlan-voss', 'You kept the night. I watched you do it. It was expensive and it was yours.', {
            flag: 'festival-independent',
          }),
          LINE('harlan-voss', 'You split the last twenty like a politician. Half the field went home believing they won.', {
            flag: 'festival-split',
          }),
          LINE('deuce-hamilton', 'The tow sheet made the rounds. The kid with the wrist is on it.', { flag: 'dre-exposed' }),
          LINE('deuce-hamilton', 'The tow sheet says nothing. I notice when paperwork says nothing.', { flag: 'dre-cover' }),
          LINE('harlan-voss', 'You opened the library. Generous, or a very slow way to go broke.', { flag: 'signature-share' }),
          LINE('harlan-voss', 'You sold me a catalogue once. This is the week I ask whether you want it back.', {
            flag: 'signature-sell',
          }),
        ],
        tutorial: 'Same office. The framed covers are the same. The river is the same.',
      },
      {
        objectiveId: 'a45-envelope-read',
        event: 'envelope-read',
        kind: 'talk',
        point: 'host',
        speakerId: 'harlan-voss',
        prompt: 'Press E to read the three tabs',
        away: 'The envelope is on the desk with three tabs sticking out of it',
        lines: [
          LINE('harlan-voss', 'Three things. You can take one, two or all three, and each one has a different price, which is the most honest thing I will say today.'),
          LINE(null, 'Read them.'),
          LINE('harlan-voss', 'Catalog: yours in name, mine in distribution, forty years. Station: the late show, Zara’s seat, her conditions removed. Festival: the headline for three years, the gate, the stream, the poster.'),
          LINE(null, 'And the price?'),
          LINE('harlan-voss', 'The price is the same for all three. You stop being independent. Not the word. The thing.'),
          LINE('deuce-hamilton', 'Harlan.'),
          LINE('harlan-voss', 'You wanted to be in the room, Deuce. Be in the room.'),
          LINE('deuce-hamilton', 'Three artists signed page four in that chair. I told every one of them it was a formality.'),
          LINE('harlan-voss', 'You signed a page like this at The Vault. It felt like a formality then too.', {
            flag: 'crown-signed',
          }),
          LINE('harlan-voss', 'You called me out on the radio. I listened to every minute of it.', {
            flag: 'voss-called-out',
          }),
        ],
        tutorial: 'One envelope. Three tabs. Deuce’s hands are not behind his back this time.',
      },
      {
        objectiveId: 'a45-envelope-answer',
        event: 'envelope-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'harlan-voss',
        prompt: 'Press E to answer the envelope',
        away: 'Voss is waiting with the envelope unsealed',
        lines: [LINE('harlan-voss', 'So. What do you take out of it?')],
        branch: {
          prompt: 'What do you take from the envelope?',
          options: [
            {
              id: 'envelope-all',
              label: 'All three',
              response: 'Voss: “Ambitious. Sign here and here and we’ll discuss the third one in a year when you’ve stopped sleeping.”',
              effects: EFFECT('offer-all-three', { reputation: 1, xp: 110, note: 'Took the whole envelope: +1 reputation' }),
            },
            {
              id: 'envelope-station',
              label: 'The station only',
              response: 'Voss: “You’re buying the thing that talks about you. That’s either clever or vain. I’ve never been sure which.”',
              effects: EFFECT('offer-station-only', { reputation: 3, xp: 100, note: 'Took the station: +3 reputation' }),
            },
            {
              id: 'envelope-sealed',
              label: 'Nothing — leave it sealed',
              response: 'Voss puts it in a drawer. “Then we’ll do this at the pier, and you’ll have less to hold.”',
              effects: EFFECT('offer-sealed', { reputation: 2, xp: 90, note: 'Left the envelope sealed: +2 reputation' }),
            },
          ],
        },
        tutorial: 'The office has an answer. Ade has a chair for you at Harborline.',
      },
    ],
    completion: {
      subtitle: 'The lift closes on the eleventh floor with the envelope still in the building.',
      rows: ['The envelope read', 'Crown’s price named', 'Harborline is next'],
    },
  },
  {
    id: 'm4-30-the-partnership',
    title: 'The Partnership',
    venueId: 'harborline',
    sceneId: 'scene-venue-harborline',
    giverId: 'ade-okonkwo',
    logline: 'Ade has two chairs at the table. Marisol has the hall keys and no intention of sitting down.',
    beats: [
      {
        objectiveId: 'a45-partner-offer',
        event: 'partnership-offered',
        kind: 'talk',
        point: 'host',
        speakerId: 'ade-okonkwo',
        prompt: 'Press E to hear the partnership',
        away: 'Ade is standing at the green model of the block',
        lines: [
          LINE('ade-okonkwo', 'Partner. Not tenant, not tenant-with-a-sign. Partner. You bring the name and the block’s trust; I bring the ground and the patience.'),
          LINE(null, 'And the hall?'),
          LINE('ade-okonkwo', 'The hall becomes a room in a building that has a hall in it. That’s more than it has now.'),
          LINE('marisol-vega', 'It has a hall now. It’s just cold.'),
          LINE('ade-okonkwo', 'It’s cold because the roof is failing and the city won’t fix it. I’ll fix the roof. I’ll also decide what happens under it.'),
          LINE('marisol-vega', 'Then say that in the room. Say “I’ll decide.” Not “we’ll see.”'),
          LINE('ade-okonkwo', 'I’ll decide. That’s the offer. It’s the only honest version of it.'),
          LINE('marisol-vega', 'You put money into this hall already. That’s not the same as owning the decision.', {
            flags: ['hall-funded', 'room-community'],
          }),
          LINE('marisol-vega', 'You sold it once. The keys still cut.', { flag: 'hall-sold' }),
          LINE('marisol-vega', 'You said the owners’ names at the hearing. They heard you. I heard you.', {
            flag: 'hearing-owners',
          }),
        ],
        tutorial: 'The block is green on the model now, labelled COMMUNITY MIXED USE.',
      },
      {
        objectiveId: 'a45-partner-keys',
        event: 'keys-weighed',
        kind: 'talk',
        point: 'npc:marisol-vega',
        speakerId: 'marisol-vega',
        prompt: 'Press E to hear what the keys weigh',
        away: 'Marisol is in the doorway with the hall keys in her hand',
        lines: [
          LINE('marisol-vega', 'I’m not telling you to refuse. I’m telling you what the keys weigh. You’ve held them.'),
          LINE(null, 'And if I take the partnership?'),
          LINE('marisol-vega', 'Then you’ll be the one who decides, and you’ll find out it’s not the same as being the one who’s there.'),
          LINE('ade-okonkwo', 'She’s right. I’d rather she said it in this room than outside it.'),
          LINE('marisol-vega', 'You kept your name off the sign. That was the smart part.', { flag: 'block-nia' }),
          LINE('marisol-vega', 'You told Keon you were paying for the staying. He still brings it up.', { flag: 'block-keon' }),
          LINE('ade-okonkwo', 'You already leased a share of a room from me. This is the same paper with a bigger number.', {
            flag: 'room-share',
          }),
        ],
        tutorial: 'The waterfront below is loud enough that nobody has to fill a silence.',
      },
      {
        objectiveId: 'a45-partner-answer',
        event: 'partnership-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'ade-okonkwo',
        prompt: 'Press E to answer the block',
        away: 'Ade has his hand flat on the model of the block',
        lines: [LINE('ade-okonkwo', 'Where do you stand on the block?')],
        branch: {
          prompt: 'Where do you stand on the block?',
          options: [
            {
              id: 'block-partner',
              label: '“I’ll take the partnership.”',
              response: 'Ade: “Good. We’ll start Monday and you’ll hate me by March.” Marisol puts the keys back in her pocket.',
              effects: EFFECT('offer-partner', { reputation: 2, xp: 100, note: 'Took the partnership: +2 reputation' }),
            },
            {
              id: 'block-hall',
              label: '“The hall stays a hall, or I’m out.”',
              response: 'Ade: “Then we’ll write that in. Words cost more than roofs. I’ll need it in the second page.”',
              effects: EFFECT('offer-hall', { reputation: 4, xp: 110, note: 'The hall stays a hall: +4 reputation' }),
            },
            {
              id: 'block-ask',
              label: '“Ask the block, not me.”',
              response: 'Marisol: “Finally. Somebody said it in a boardroom.” Ade closes the folder.',
              effects: EFFECT('offer-block-ask', { reputation: 3, xp: 105, note: 'Put it to the block: +3 reputation' }),
            },
          ],
        },
        tutorial: 'The boardroom has an answer. Maya is at the console tonight.',
      },
    ],
    completion: {
      subtitle: 'The model goes back under its cover. Marisol leaves with the keys still in her pocket.',
      rows: ['The partnership heard', 'The keys weighed', 'Studio 808 is next'],
    },
  },
  {
    id: 'm4-31-the-split',
    title: 'The Split',
    venueId: 'studio-808',
    sceneId: 'scene-venue-studio-808',
    giverId: 'maya-osei',
    logline: 'The room rate is in pencil. The split has one blank line. The console is warm.',
    beats: [
      {
        objectiveId: 'a45-maya-terms',
        event: 'maya-terms-stated',
        kind: 'talk',
        point: 'host',
        speakerId: 'maya-osei',
        prompt: 'Press E to hear Maya’s terms',
        away: 'Maya is at the console with a session running for nobody',
        lines: [
          LINE('maya-osei', 'Here are my terms, and then I’m going to say something that isn’t a term. The room rate is on the sheet. I’ll take the work either way.'),
          LINE(null, 'And the something else?'),
          LINE('maya-osei', 'If you sign with him, don’t do it in this room. I’ve had one artist sign at that console. I don’t want a second.'),
          LINE('nia-bellamy', 'She means it. She cried after the first one, which she’ll deny.'),
          LINE('maya-osei', 'I’ll deny it.'),
          LINE('maya-osei', 'You took the room rate and no strings. That’s the version of you I can work with.', {
            flag: 'room-rate',
          }),
          LINE('maya-osei', 'You asked for a partnership on one record. I said one record. I meant it.', {
            flag: 'room-partner',
          }),
          LINE('maya-osei', 'You asked for the room exclusive. I’m still saying no, and you’re still in the room. That counts for something.', {
            flag: 'room-exclusive-refused',
          }),
        ],
        tutorial: 'The empty frame is still on the wall with no glass in it.',
      },
      {
        objectiveId: 'a45-nia-paper',
        event: 'split-paper-read',
        kind: 'talk',
        point: 'npc:nia-bellamy',
        speakerId: 'nia-bellamy',
        prompt: 'Press E to read the split paperwork',
        away: 'Nia is holding the split sheet with the blank line facing you',
        lines: [
          LINE('nia-bellamy', 'This is the split. Half of it is mine, half is yours, and neither of us can sell it without the other. Which means Crown can’t buy it. Which means it’s the only thing on the table that isn’t his.'),
          LINE(null, 'Unless I sell my half.'),
          LINE('nia-bellamy', 'Then you sell it to me first. That’s what the blank line is for.'),
          LINE('maya-osei', 'Sign it or don’t. But if you’re going to hold something, hold that. It’s the only thing in this city that gets more valuable when it’s shared.'),
          LINE('nia-bellamy', 'You split the last record even. That’s why I brought the paper here and not to a lawyer.', {
            flag: 'split-even',
          }),
          LINE('nia-bellamy', 'You kept the majority last time. I still came. Don’t make me regret the habit.', {
            flag: 'split-major',
          }),
          LINE('nia-bellamy', 'You bought my verse once. The paper this time has two names and a blank line. That’s the difference.', {
            flag: 'split-bought',
          }),
          LINE('nia-bellamy', 'Crown owns the night’s headline. He still can’t own this. Watch him try.', {
            flag: 'festival-crown-headline',
          }),
        ],
        tutorial: 'Two signatures on the sheet and one blank line. The pencil rate is on the back.',
      },
      {
        objectiveId: 'a45-split-answer',
        event: 'split-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'maya-osei',
        prompt: 'Press E to decide what happens to the split',
        away: 'Maya is waiting with one hand on the talkback',
        lines: [LINE('maya-osei', 'What do you do with the split?')],
        branch: {
          prompt: 'What do you do with the split?',
          options: [
            {
              id: 'split-shared',
              label: 'Sign the split, keep the record shared',
              response: 'Nia signs above the line. Maya turns the console light down, which is her version of approval.',
              effects: EFFECT('offer-split-shared', { reputation: 4, xp: 110, note: 'Signed the split shared: +4 reputation' }),
            },
            {
              id: 'split-blank',
              label: 'Leave the line blank',
              response: 'Nia takes the paper back without a word. Maya does not look up.',
              effects: EFFECT('offer-split-blank', { xp: 80, note: 'Left the line blank' }),
            },
            {
              id: 'split-maya',
              label: 'Offer your half to Maya instead',
              response: 'Maya: “No. I don’t want your half. I want you to stop selling pieces of yourself to stay in the room.”',
              effects: EFFECT('offer-split-maya', { reputation: 2, xp: 95, note: 'Offered your half to Maya: +2 reputation' }),
            },
          ],
        },
        tutorial: 'The studio has an answer. Deuce is in the corner booth at The Vault.',
      },
    ],
    completion: {
      subtitle: 'The session runs on with nobody in front of the glass. The blank line is still a decision.',
      rows: ['Maya’s terms heard', 'The split read', 'The Vault is next'],
    },
  },
  {
    id: 'm4-32-the-corner-booth',
    title: 'The Corner Booth',
    venueId: 'the-vault',
    sceneId: 'scene-venue-the-vault',
    giverId: 'rome-castellanos',
    logline: 'Deuce has brought a folder with his own name on it. Rome has the ledger.',
    beats: [
      {
        objectiveId: 'a45-booth-arrive',
        event: 'booth-arrived',
        kind: 'talk',
        point: 'host',
        speakerId: 'rome-castellanos',
        prompt: 'Press E to take the corner booth',
        away: 'Rome is at the end of the corner booth with the ledger',
        lines: [
          LINE('rome-castellanos', 'Say it once, say it clearly, and I’ll write it down. That’s how this room works.'),
          LINE('deuce-hamilton', 'I’m not doing the Crown offer. I’ll hand in the laminate Monday.'),
          LINE(null, 'Because of me?'),
          LINE('deuce-hamilton', 'Because of the clause. Because I’ve watched three artists sign that page four and I’ve been the one who told them it was a formality.'),
          LINE('rome-castellanos', 'And what do you want from the player?'),
          LINE('deuce-hamilton', 'A job. Not a favour. A job, and a record collection that stays mine.'),
          LINE('deuce-hamilton', 'You took Crown’s money once. I’m not asking you to pretend you didn’t.', { flag: 'crown-deal' }),
          LINE('deuce-hamilton', 'You called Harlan out on the station. He still listens to the tape.', {
            flag: 'voss-called-out',
          }),
        ],
        tutorial: 'The table Crown used in Act 2. The Vault is full and the bass is doing what bass does.',
      },
      {
        objectiveId: 'a45-deuce-ask',
        event: 'deuce-ask-heard',
        kind: 'talk',
        point: 'npc:deuce-hamilton',
        speakerId: 'deuce-hamilton',
        prompt: 'Press E to hear the rest of the ask',
        away: 'Deuce has the folder open on the table',
        lines: [
          LINE('deuce-hamilton', 'I know how the label works. I know where the bodies are and which ones are paperwork. If you’re going to fight him, you need somebody who’s read the second page.'),
          LINE('rome-castellanos', 'And if you’re not going to fight him, tell him now. He’s got a kid and a laminate and I’ve got a door to run.'),
          LINE('deuce-hamilton', 'I’m not asking for the old job back. I’m asking for a different one.'),
          LINE('rome-castellanos', 'That’s the first honest ask I’ve heard in this booth since February.'),
        ],
        tutorial: 'Rome writes the date at the top of the page before anyone answers.',
      },
      {
        objectiveId: 'a45-booth-answer',
        event: 'booth-answered',
        kind: 'talk',
        point: 'npc:deuce-hamilton',
        speakerId: 'deuce-hamilton',
        prompt: 'Press E to answer Deuce',
        away: 'Deuce is waiting with his hands on the folder',
        lines: [LINE('deuce-hamilton', 'So. Do I hand in the laminate, or do I keep it?')],
        branch: {
          prompt: 'Do you take Deuce?',
          options: [
            {
              id: 'deuce-hired',
              label: '“You’re in. Bring the paperwork.”',
              response: 'Deuce puts the folder on the table and finally sits down.',
              effects: EFFECT('offer-deuce-hired', { reputation: 4, xp: 110, note: 'Hired Deuce: +4 reputation' }),
            },
            {
              id: 'deuce-inside',
              label: '“Stay where you are. Feed me from inside.”',
              response: 'Deuce: “That’s the answer I was afraid of. It’s also the smart one.”',
              effects: EFFECT('offer-deuce-inside', { reputation: 2, xp: 100, note: 'Kept Deuce inside Crown: +2 reputation' }),
            },
            {
              id: 'deuce-refused',
              label: '“I’m not fighting him.”',
              response: 'Deuce takes the folder back. Rome writes nothing, which is worse.',
              effects: EFFECT('offer-deuce-refused', { reputation: -1, xp: 70, note: 'Told Deuce the truth: −1 reputation' }),
            },
          ],
        },
        tutorial: 'The pier is at seven. The envelope will be there whether you are.',
      },
    ],
    completion: {
      subtitle: 'Rome closes the ledger. Deuce leaves through the staff door with the folder under his coat.',
      rows: ['The corner booth taken', 'Deuce’s ask heard', 'Pier 12 is next'],
    },
  },
  {
    id: 'm4-33-pier-twelve',
    title: 'Pier 12',
    venueId: 'pier-12',
    sceneId: 'scene-venue-pier-12',
    giverId: 'harlan-voss',
    ending: true,
    logline: 'Seven o’clock, one lamp, the envelope, and the sentence that tells him what you are.',
    beats: [
      {
        objectiveId: 'a45-pier-arrive',
        event: 'pier-arrived',
        kind: 'talk',
        point: 'host',
        speakerId: 'harlan-voss',
        prompt: 'Press E to meet Voss at the end of the pier',
        away: 'Voss is at the end of the pier with the envelope in his coat',
        lines: [
          LINE('harlan-voss', 'You’ve had a week. I’ve had the same week. Say the sentence.'),
          LINE(null, 'Which sentence?'),
          LINE('harlan-voss', 'The one that tells me what you are. Everything else is a negotiation and I’ve been in more of those than you’ve been in rooms.'),
          LINE('maya-osei', 'Don’t answer the question he asked. Answer the one you came here with.'),
          LINE('harlan-voss', 'Maya. You look well. You always looked well when you were losing.'),
          LINE('maya-osei', 'I look well when I’m not signing.'),
          LINE('harlan-voss', 'You took the whole envelope and didn’t sign it. That’s a new one.', { flag: 'offer-all-three' }),
          LINE('harlan-voss', 'You took the station. You’re buying the thing that talks about you.', { flag: 'offer-station-only' }),
          LINE('harlan-voss', 'You brought it back sealed. Discipline or cowardice — I said I’d accept either.', {
            flag: 'offer-sealed',
          }),
          LINE('harlan-voss', 'Ade’s partnership. He’ll make the numbers work and you’ll be a line in them.', {
            flag: 'offer-partner',
          }),
          LINE('harlan-voss', 'The hall stays a hall. Words cost more than roofs; you’ll learn that in the second page.', {
            flag: 'offer-hall',
          }),
          LINE('harlan-voss', 'You asked the block. That’s the slowest answer in the room and the only one I can’t buy.', {
            flag: 'offer-block-ask',
          }),
          LINE('maya-osei', 'The split is signed. That’s the one asset he can’t buy alone. Remember that in ten minutes.', {
            flag: 'offer-split-shared',
          }),
          LINE('harlan-voss', 'Deuce handed in his laminate. I assume you’re paying him.', { flag: 'offer-deuce-hired' }),
          LINE('harlan-voss', 'Deuce is still on my payroll. He thinks I don’t know whose side he’s on.', {
            flag: 'offer-deuce-inside',
          }),
          LINE('harlan-voss', 'Deuce asked for a job and you told him you weren’t fighting. He took it badly.', {
            flag: 'offer-deuce-refused',
          }),
        ],
        tutorial: 'Rain he does not acknowledge. One lamp working. The festival barriers are stacked for collection.',
      },
      {
        objectiveId: 'a45-pier-tally',
        event: 'pier-tally-heard',
        kind: 'talk',
        point: 'npc:maya-osei',
        speakerId: 'maya-osei',
        prompt: 'Press E to hear what you are holding',
        away: 'Maya is ten feet back with her hands in her pockets',
        lines: [
          LINE('maya-osei', 'Before you answer him, hear the week back.'),
          LINE('maya-osei', 'You own the night. Crown has the headline and the station has the tape.', { flag: 'festival-crown' }),
          LINE('maya-osei', 'You kept the night. Nobody owns it but the people who stayed.', { flag: 'festival-independent' }),
          LINE('maya-osei', 'You split the night. Both sides think they won, which is what a split is for.', {
            flag: 'festival-split',
          }),
          LINE('maya-osei', 'The Flats run is still on the tow sheet. Dre’s name stayed off it.', { flag: 'dre-cover' }),
          LINE('maya-osei', 'The Flats run is on the tow sheet with Dre’s name. The block knows.', { flag: 'dre-exposed' }),
          LINE('maya-osei', 'You took Rae’s seat. The Flats will answer if you call them.', { flag: 'run-rae-crew' }),
          LINE('maya-osei', 'You ran under Keon’s name. He’ll be asked about it for a year.', { flag: 'run-keon-name' }),
          LINE('maya-osei', 'You gave the seat back. That’s the reason Dre is still standing.', { flag: 'run-declined' }),
          LINE('maya-osei', 'You ran the straight clean. There’s no story in it, which is why it holds.', {
            flag: 'straight-clean',
          }),
          LINE('maya-osei', 'You took the inside at the marker. Keon’s door still doesn’t open.', {
            flag: 'straight-contact',
          }),
          LINE('maya-osei', 'You let Keon have the marker. He hasn’t celebrated it once.', { flag: 'straight-conceded' }),
          LINE('maya-osei', 'And you are the artist this whole act was about. That is not nothing.', { career: 'artist' }),
          LINE('maya-osei', 'And you are the producer. You made the room sound like a record. That is not nothing.', {
            career: 'producer',
          }),
          LINE('maya-osei', 'And you are the DJ. You can move a room without saying a word. That is not nothing.', {
            career: 'dj',
          }),
          LINE('maya-osei', 'And you are the actor. You gave the block a face it can stand behind. That is not nothing.', {
            career: 'actor',
          }),
          LINE('maya-osei', 'And you are the creator. You put the block in frame when the station wouldn’t. That is not nothing.', {
            career: 'creator',
          }),
          LINE('maya-osei', 'And you are the entrepreneur. You made the block a line somebody has to argue with. That is not nothing.', {
            career: 'entrepreneur',
          }),
          LINE('maya-osei', 'And you are the promoter. You put the city in one field and got them home. That is not nothing.', {
            career: 'promoter',
          }),
          LINE('harlan-voss', 'The envelope is still sealed, which is either discipline or cowardice. I’ll accept either. What I won’t accept is a maybe.'),
        ],
        tutorial: 'The city is doing its evening behind you: trams, a radio, somebody’s bass through concrete.',
      },
      {
        objectiveId: 'a45-pier-sentence',
        event: 'pier-sentence-said',
        kind: 'talk',
        point: 'host',
        speakerId: 'harlan-voss',
        prompt: 'Press E to say the sentence',
        away: 'Voss is holding the envelope against the rain',
        lines: [LINE('harlan-voss', 'Then here’s the sentence. What are you?')],
        branch: {
          prompt: 'What is your position going into Act 5?',
          options: [
            {
              id: 'catalog-crown',
              label: 'Accept Crown — the catalog is his',
              response: 'Voss takes the envelope back and writes a date on it. Maya walks to the end of the pier and stands there.',
              effects: EFFECT('catalog-crown', {
                cash: 4000,
                reputation: -6,
                xp: 300,
                note: 'Crown keeps the catalog: +$4,000 · −6 reputation',
              }),
            },
            {
              id: 'catalog-collective',
              label: 'Counter with the collective',
              response: 'Voss listens to the whole sentence without interrupting. Then he says: “No.” Maya finally takes her hands out of her pockets.',
              effects: EFFECT('catalog-collective', {
                cash: 600,
                reputation: 8,
                xp: 350,
                note: 'Countered with the collective: +$600 · +8 reputation',
              }),
            },
            {
              id: 'catalog-ade',
              label: 'Take Ade’s partnership',
              response: 'Voss: “Ade. Of course. He’ll make the numbers work and you’ll be a line in them.” Maya does not come any closer.',
              effects: EFFECT('catalog-ade', {
                cash: 2000,
                reputation: 4,
                xp: 320,
                note: 'Took Ade’s partnership: +$2,000 · +4 reputation',
              }),
            },
            {
              id: 'catalog-masters',
              label: 'Walk with the masters',
              response: 'The envelope goes into the water, which is childish, and Voss watches it go with something that is almost respect.',
              effects: EFFECT('catalog-masters', {
                reputation: 10,
                xp: 360,
                note: 'Walked with the masters: +10 reputation',
              }),
            },
          ],
        },
        tutorial: 'The envelope is the last thing between Act 4 and the morning.',
      },
    ],
    completion: {
      subtitle: 'The envelope is in the water or in his coat. Either way, the position is on the record.',
      rows: ['The week read back', 'The sentence said', 'Act 4 complete'],
    },
  },
];

/** The finale mission id, exported so the menu and tests share one constant. */
export const ACT4_ENDING_MISSION_ID = 'm4-33-pier-twelve';

/**
 * The four positions the pier can leave the player in. The titles are the six
 * shared endings' Act 4 names; Act 5 still owns the final signature.
 */
export const ENDING_POSITIONS = {
  'catalog-crown': {
    id: 'crown',
    flag: 'catalog-crown',
    title: 'Crown’s Crown',
    subtitle:
      'You took the machine. The catalog, the station and the festival answer to Crown, and the city will remember the hit before it remembers the person.',
    line: 'Money and reach. The catalog is gone, and so is the room that was only yours.',
  },
  'catalog-collective': {
    id: 'collective',
    flag: 'catalog-collective',
    title: 'The People’s Catalog',
    subtitle:
      'You said no to the envelope and yes to the people who made the work. Crown froze the station; the block kept the keys.',
    line: 'Ownership and craft, shared. Act 5 opens with a war, not a signing.',
  },
  'catalog-ade': {
    id: 'ade',
    flag: 'catalog-ade',
    title: 'The House That Sound Built',
    subtitle:
      'Ade has the ground and you have the name. The block becomes a project with a hall in it, and a second page you will have to read every year.',
    line: 'Capital and property. The block is a partner; the room is a line in the model.',
  },
  'catalog-masters': {
    id: 'masters',
    flag: 'catalog-masters',
    title: 'The Signature',
    subtitle:
      'You kept the masters and the door. There is no distribution, no station and no gate, and the work is still yours in the morning.',
    line: 'Independence. The work survives; the machine has to come to you.',
  },
};

const CAREER_EPILOGUES = {
  artist:
    'You end the act as the artist the city came for. The size of the room is still the argument, and your name is still above the title.',
  producer:
    'You end the act with the console warm and the credit in your name. The artists you developed are the catalogue now.',
  dj: 'You end the act with a room that moves when you do. The booth is still yours on a Thursday, wherever the Thursday is.',
  actor:
    'You end the act with a face the block recognizes. The film Lena shot in the hall has one scene nobody had to act.',
  creator:
    'You end the act with the block in frame and the station asking for the next segment. The signal is yours; the feed is somebody else’s.',
  entrepreneur:
    'You end the act with a lease, a hall and a second page. The block has your signature on it, and the roof still leaks.',
  promoter:
    'You end the act with a field that got home and a gate sheet that tells the truth. The next night is already asking who is on it.',
};

function festivalRow(flags) {
  if (flags['festival-crown']) return 'The festival · Crown owned the last twenty';
  if (flags['festival-independent']) return 'The festival · the night stayed independent';
  if (flags['festival-split']) return 'The festival · the last twenty was split';
  return null;
}

function flatsRows(flags) {
  const rows = [];
  if (flags['run-rae-crew']) rows.push('The Flats · you took Rae’s seat');
  else if (flags['run-keon-name']) rows.push('The Flats · you ran under Keon’s name');
  else if (flags['run-declined']) rows.push('The Flats · you gave the seat back');
  else rows.push('The Flats · the run stayed optional and unrun');
  if (flags['dre-cover']) rows.push('Dre · his name stayed off the tow sheet');
  else if (flags['dre-exposed']) rows.push('Dre · the block knows he drove');
  if (flags['straight-clean']) rows.push('The straight · run clean, no contact');
  else if (flags['straight-contact']) rows.push('The straight · contact at the marker');
  else if (flags['straight-conceded']) rows.push('The straight · Keon took the marker');
  return rows;
}

function offerRows(flags) {
  const rows = [];
  if (flags['offer-all-three']) rows.push('The envelope · all three tabs');
  else if (flags['offer-station-only']) rows.push('The envelope · the station only');
  else if (flags['offer-sealed']) rows.push('The envelope · left sealed');
  if (flags['offer-partner']) rows.push('The block · Ade’s partnership');
  else if (flags['offer-hall']) rows.push('The block · the hall stays a hall');
  else if (flags['offer-block-ask']) rows.push('The block · put to the block');
  if (flags['offer-split-shared']) rows.push('The split · signed and shared');
  else if (flags['offer-split-blank']) rows.push('The split · the line stayed blank');
  else if (flags['offer-split-maya']) rows.push('The split · offered to Maya');
  if (flags['offer-deuce-hired']) rows.push('Deuce · hired with the paperwork');
  else if (flags['offer-deuce-inside']) rows.push('Deuce · still inside Crown');
  else if (flags['offer-deuce-refused']) rows.push('Deuce · told you are not fighting');
  return rows;
}

function signatureRow(flags) {
  if (flags['signature-own']) return 'The masters · owned since Act 3';
  if (flags['signature-share']) return 'The library · opened in Act 3';
  if (flags['signature-sell']) return 'The catalogue · sold in Act 3';
  return null;
}

function hallRow(flags) {
  if (flags['hall-funded']) return 'The hall · funded and standing';
  if (flags['hall-press']) return 'The hall · the press made it a story';
  if (flags['hall-sold']) return 'The hall · sold and still arguing';
  return null;
}

/**
 * The Act 4 ending record. Derived from the save only: a save without the
 * pier decision returns null, and a save without 4.4 never grows a Dre row.
 */
export function endingRecord(save) {
  const completed = save?.progress?.missionsCompleted || [];
  const flags = save?.world?.story?.flags || {};
  const decided = !!save?.world?.story?.decisions?.[ACT4_ENDING_MISSION_ID];
  if (!completed.includes(ACT4_ENDING_MISSION_ID) && !decided) return null;

  const positionKey = Object.keys(ENDING_POSITIONS).find((flag) => !!flags[flag]) || null;
  const position = positionKey
    ? ENDING_POSITIONS[positionKey]
    : {
        id: 'open',
        flag: null,
        title: 'The Offer, Unanswered',
        subtitle: 'The pier happened, but no position was recorded. Act 4 has no sentence to hand Act 5.',
        line: 'No catalog flag is set.',
      };

  const career = readCareer(save);
  const rank = career.track ? rankFor(career.track, career.xp, flags) : null;
  const careerRow = career.careerId
    ? `Career · ${career.label}${rank?.rank?.name ? ` · ${rank.rank.name}` : ''}`
    : 'Career · unassigned';

  const rows = [careerRow];
  const festival = festivalRow(flags);
  if (festival) rows.push(festival);
  rows.push(...flatsRows(flags));
  rows.push(...offerRows(flags));
  const signature = signatureRow(flags);
  if (signature) rows.push(signature);
  const hall = hallRow(flags);
  if (hall) rows.push(hall);

  return {
    id: position.id,
    title: position.title,
    subtitle: position.subtitle,
    line: position.line,
    completed: true,
    position: { id: position.id, flag: position.flag, title: position.title },
    career: {
      id: career.careerId,
      label: career.careerId ? career.label : 'Unassigned',
      rank: rank?.rank?.name || null,
      epilogue: CAREER_EPILOGUES[career.careerId] || 'You end the act without a career assigned; the story still closes.',
    },
    rows,
    // Everything below is read from the save, never written by this module.
    reads: {
      flags: Object.keys(flags).filter((flag) => /^(catalog|festival|dre|run|straight|offer|signature|hall|split|block|hearing|room)/.test(flag)).sort(),
      flagsUsed: positionKey ? [positionKey] : [],
    },
  };
}

/** Convenience for the menu: the ending title, or null when Act 4 is open. */
export function endingTitle(save) {
  return endingRecord(save)?.title || null;
}

/** Career label used by the record copy, kept beside the epilogues. */
export function endingCareerLabel(careerId) {
  return careerId ? careerLabel(careerId) : 'Unassigned';
}
