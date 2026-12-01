/**
 * TGG World — Day 4 missions.
 *
 * Five playable missions that sit on top of the systems already built: the
 * four enterable venues, the Midtown drive and the phone. Each mission is a
 * short chain of beats (hold to interact, talk, perform, drive) with at least
 * one dialogue choice whose consequence is written into the save.
 *
 * Pure data + pure rules: the session reads beats and dispatches mission
 * events; this module never touches the DOM or the renderer.
 */
import { ACT4_PLAYABLE_MISSIONS } from './act4-missions.js';
import { awardCareerXp } from './careers.js';
import { ACT4_FESTIVAL_PLAYABLE_MISSIONS } from './act4-festival.js';
import { ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS } from './act4-long-straight.js';
import { ACT4_OFFER_PLAYABLE_MISSIONS, endingRecord } from './act4-offer.js';
import { ACT4_ROOMS_PLAYABLE_MISSIONS } from './act4-rooms.js';
import { STREET_LIFE_PLAYABLE_MISSIONS } from './street-missions.js';
import { CARGO_FREIGHT_PLAYABLE_MISSIONS } from './cargo-freight.js';

const LINE = (speakerId, line) => ({ speakerId, line });

/** Interaction points inside an interior, by beat point id. */
export const INTERIOR_POINTS = {
  desk: { x: 0, z: -3.4, radius: 2.7, label: 'the front desk' },
  stage: { x: 0, z: -3.6, radius: 2.8, label: 'the stage' },
  // `host` resolves to the venue host NPC's live position.
  host: { radius: 3.6, label: 'the host' },
};

export const DAY4_MISSIONS = [
  {
    id: 'm1-04-first-drop',
    title: 'First Drop',
    venueId: 'the-vault',
    sceneId: 'scene-venue-the-vault',
    giverId: 'rome-castellanos',
    logline: 'The record is out, the room is full, and Crown is in the corner booth with an envelope.',
    beats: [
      {
        objectiveId: 'soundcheck',
        event: 'soundcheck-done',
        kind: 'hold',
        point: 'stage',
        seconds: 1.6,
        prompt: 'Hold E to soundcheck the booth',
        away: 'The booth is at the front of the room',
        tutorial: 'Line check clean. Now play the set.',
      },
      {
        objectiveId: 'play-set',
        event: 'set-complete',
        kind: 'perform',
        point: 'stage',
        prompt: 'Press E to play the set',
        away: 'Get to the stage to play the set',
      },
      {
        objectiveId: 'aftermath',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'rome-castellanos',
        prompt: 'Press E to talk to Rome',
        away: 'Rome is holding the corner booth',
        lines: [
          LINE('rome-castellanos', 'Two hundred people just watched you earn the room. That is the easy part.'),
          LINE('rome-castellanos', 'Crown sent a man with an envelope. He is still here. So is the envelope.'),
          LINE(null, 'What is in it?'),
          LINE('rome-castellanos', 'A number with a leash attached. Take it, leave it, or call somebody who has read one before.'),
        ],
        branch: {
          prompt: 'What do you do with Crown’s envelope?',
          options: [
            {
              id: 'take-crown-deal',
              label: 'Take the envelope',
              response: 'Deuce’s envelope is thicker than the applause. You fold it into your jacket and the room gets a little further away.',
              effects: { cash: 2500, reputation: -6, xp: 40, flag: 'crown-deal', note: 'Crown money: +$2,500, −6 reputation' },
            },
            {
              id: 'stay-independent',
              label: 'Leave it on the table',
              response: 'You slide it back across the table. Rome watches the envelope, not you, and that is how you know it was a test.',
              effects: { cash: 0, reputation: 8, xp: 90, flag: 'independent', note: 'Independent: +8 reputation' },
            },
            {
              id: 'ask-maya',
              label: 'Call Maya before you answer',
              response: 'Maya picks up on the second ring. “Don’t sign anything tonight. Especially not anything with a bow on it.”',
              effects: { cash: 0, reputation: 3, xp: 60, flag: 'crown-pending', note: 'Crown left waiting: +3 reputation' },
            },
          ],
        },
      },
    ],
    completion: {
      subtitle: 'The set is over. The envelope is a decision now, and decisions leave receipts.',
      rows: ['The Vault set recorded', 'Crown’s first offer handled', 'Chapter 2 is open'],
    },
  },
  {
    id: 'm2-01-crown-offer',
    title: 'Crown Offer',
    venueId: 'the-vault',
    sceneId: 'scene-venue-the-vault',
    giverId: 'rome-castellanos',
    logline: 'Three albums, no masters, one option. Rome has the paper and Maya has opinions.',
    beats: [
      {
        objectiveId: 'read-contract',
        event: 'contract-read',
        kind: 'hold',
        point: 'desk',
        seconds: 2.0,
        prompt: 'Hold E to read the contract',
        away: 'The contract is on the front desk',
        tutorial: 'Three albums. No masters. One option. Call Maya.',
      },
      {
        objectiveId: 'consult-maya',
        event: 'maya-consulted',
        kind: 'call',
        contactId: 'maya-osei',
        prompt: 'Call Maya from your phone · P',
        away: 'Call Maya from your phone · P',
      },
      {
        objectiveId: 'decide',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'rome-castellanos',
        prompt: 'Press E to answer Rome',
        away: 'Rome is waiting at the bar',
        lines: [
          LINE('rome-castellanos', 'Maya says no. Crown says everybody says no until the number moves.'),
          LINE('rome-castellanos', 'So. Sign it, counter it, or walk out with your name still yours.'),
        ],
        branch: {
          prompt: 'How do you answer Crown?',
          options: [
            {
              id: 'sign-crown',
              label: 'Sign it',
              response: 'You sign on the line that gives away the masters. The pen is heavier than it looks.',
              effects: { cash: 1500, reputation: -10, xp: 60, flag: 'crown-signed', note: 'Crown signed: +$1,500, −10 reputation' },
            },
            {
              id: 'counter-crown',
              label: 'Counter the offer',
              response: 'You cross out the option, write in a reversion clause, and slide it back. Rome reads it twice.',
              effects: { cash: 400, reputation: 6, xp: 120, flag: 'crown-countered', note: 'Countered Crown: +$400, +6 reputation' },
            },
            {
              id: 'walk-crown',
              label: 'Walk out',
              response: 'You leave the paper on the bar. The room does not stop, which is the point.',
              effects: { cash: 0, reputation: 10, xp: 140, flag: 'crown-walked', note: 'Walked from Crown: +10 reputation' },
            },
          ],
        },
      },
    ],
    completion: {
      subtitle: 'Crown has an answer. So does the city, and it is louder.',
      rows: ['Crown’s offer answered', 'The Vault set is next', 'Maya is still talking to you'],
    },
  },
  {
    id: 'm2-02-the-vault-set',
    title: 'The Vault Set',
    venueId: 'the-vault',
    sceneId: 'scene-venue-the-vault',
    giverId: 'rome-castellanos',
    logline: 'Rome wants a night that trends. Skye wants a night that matters. You are the set.',
    beats: [
      {
        objectiveId: 'build-set',
        event: 'set-built',
        kind: 'console',
        point: 'desk',
        prompt: 'Press E to build the set',
        away: 'The console is at the front desk',
        tutorial: 'Save the set, then take it to the stage.',
      },
      {
        objectiveId: 'hold-room',
        event: 'room-held',
        kind: 'hold',
        point: 'stage',
        seconds: 2.2,
        prompt: 'Hold E to hold the room',
        away: 'The stage is at the front of the room',
        tutorial: 'They stayed. Earn the encore.',
      },
      {
        objectiveId: 'encore',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'rome-castellanos',
        prompt: 'Press E to answer the room',
        away: 'Rome is holding the door to the booth',
        lines: [
          LINE('rome-castellanos', 'They are not leaving. That is not the same as them wanting more.'),
          LINE('rome-castellanos', 'One more or the lights up. Your call, and it is the only one tonight that is.'),
        ],
        branch: {
          prompt: 'Do you play the encore?',
          options: [
            {
              id: 'play-encore',
              label: 'Play the encore',
              response: 'You go back out. The room makes a sound you will spend the rest of the year trying to record.',
              effects: { cash: 300, reputation: 8, xp: 120, flag: 'vault-encore', note: 'Encore played: +$300, +8 reputation' },
            },
            {
              id: 'walk-off',
              label: 'Walk off',
              response: 'You leave the booth and let the lights come up. The room remembers the set that ended on its own terms.',
              effects: { cash: 0, reputation: 2, xp: 80, flag: 'vault-walkoff', note: 'Walked off: +2 reputation' },
            },
          ],
        },
      },
    ],
    completion: {
      subtitle: 'The Vault is on your side. Harborline heard about it before you left the building.',
      rows: ['The Vault set closed', 'Encore decided', 'Harborline wants a meeting'],
    },
  },
  {
    id: 'm2-03-harborline-money',
    title: 'Harborline Money',
    venueId: 'the-current',
    sceneId: 'scene-venue-the-current',
    giverId: 'skye-adeyemi',
    logline: 'Ade sends Harborline’s number to The Current. Skye has the paper, and the number is the problem.',
    beats: [
      {
        objectiveId: 'tour-pier',
        event: 'tour-complete',
        kind: 'walk',
        point: 'stage',
        prompt: 'Walk the room Skye is offering',
        away: 'Walk up to the console and see the room from the desk',
        tutorial: 'This is the room. Now the split.',
      },
      {
        objectiveId: 'negotiate',
        event: 'negotiate-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'skye-adeyemi',
        prompt: 'Press E to negotiate with Skye',
        away: 'Skye is at the desk with Ade’s term sheet',
        lines: [
          LINE('skye-adeyemi', 'Ade will give you the room and keep the door. That is what equity means when somebody else writes it down.'),
          LINE('skye-adeyemi', 'Two ways to answer. Take the room, or take the control. You do not get both this week.'),
        ],
        branch: {
          prompt: 'What do you ask Harborline for?',
          options: [
            {
              id: 'take-equity',
              label: 'Take the equity',
              response: 'You take a slice of the pier instead of the keys. Ade signs without reading the second page.',
              effects: { cash: 1200, reputation: 4, xp: 90, flag: 'harborline-equity', note: 'Harborline equity: +$1,200, +4 reputation' },
            },
            {
              id: 'take-control',
              label: 'Take the control',
              response: 'You ask for the door, the books and the calendar. Ade laughs, then stops laughing.',
              effects: { cash: 300, reputation: 10, xp: 120, flag: 'harborline-control', note: 'Harborline control: +$300, +10 reputation' },
            },
            {
              id: 'walk-ade',
              label: 'Walk away from the number',
              response: 'You leave the term sheet on the console. Skye watches you do it and does not argue.',
              effects: { cash: 0, reputation: 6, xp: 100, flag: 'harborline-walked', note: 'Walked from Harborline: +6 reputation' },
            },
          ],
        },
      },
      {
        objectiveId: 'sign-or-walk',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'skye-adeyemi',
        prompt: 'Press E to give Skye the answer',
        away: 'Skye is still at the desk',
        lines: [
          LINE('skye-adeyemi', 'Ade needs an answer before the top of the hour. So do I.'),
        ],
        branch: {
          prompt: 'Sign the Harborline paper?',
          options: [
            {
              id: 'sign-pier',
              label: 'Sign it',
              response: 'You sign. The pier is yours on paper and Ade’s in practice, which is a lesson with a receipt.',
              effects: { cash: 1000, reputation: 6, xp: 60, flag: 'harborline-signed', note: 'Harborline signed: +$1,000, +6 reputation' },
            },
            {
              id: 'walk-pier',
              label: 'Don’t sign',
              response: 'You hand the paper back. Skye nods once, which from her is a paragraph.',
              effects: { cash: 0, reputation: 8, xp: 80, flag: 'harborline-unsigned', note: 'Harborline unsigned: +8 reputation' },
            },
          ],
        },
      },
    ],
    completion: {
      subtitle: 'Harborline is a name on a paper. The Flats crews deal in something less patient.',
      rows: ['Harborline terms answered', 'The Current still books you', 'The Flats want a run'],
    },
  },
  {
    id: 'm2-04-flats-invite',
    title: 'Flats Invite',
    venueId: null,
    sceneId: 'scene-district',
    giverId: 'nia-bellamy',
    logline: 'The Salt Flats crews want a name on their card. One run, no traffic, no second chance.',
    beats: [
      {
        objectiveId: 'reach-flats',
        event: 'enter-vehicle',
        kind: 'drive',
        point: 'van',
        prompt: 'Press E to take the van',
        away: 'The cargo van is on the Studio Row curb',
        tutorial: 'Drive to the crew at the east marker. Watch the lights.',
      },
      {
        objectiveId: 'meet-crew',
        event: 'arrive-pickup',
        kind: 'drive',
        point: 'venue',
        prompt: 'Drive to the crew at the Neon Room forecourt',
        away: 'The crew is waiting under the Neon Room marquee',
        lines: [
          LINE('nia-bellamy', 'You came. Good. Half the card thought you would send the van and a note.'),
          LINE('nia-bellamy', 'One run, from here to the bay. No traffic, no second chance. Terms before the lights.'),
        ],
        branch: {
          prompt: 'What terms do you run on?',
          options: [
            {
              id: 'run-clean',
              label: 'Run it clean',
              response: '“Clean run, no paint traded.” Nia taps the roof twice. The card respects a driver who can lose slowly.',
              effects: { cash: 0, reputation: 6, xp: 90, flag: 'flats-clean', note: 'Clean run: +6 reputation' },
            },
            {
              id: 'run-for-the-card',
              label: 'Run for the card',
              response: '“I run for the card, not the cash.” Somebody in the dark says your name like it is already on the wall.',
              effects: { cash: 500, reputation: 3, xp: 60, flag: 'flats-card', note: 'Card run: +$500, +3 reputation' },
            },
          ],
        },
      },
      {
        objectiveId: 'run-route',
        event: 'route-complete',
        kind: 'drive',
        point: 'booth',
        prompt: 'Run the straight to the stage door',
        away: 'Run the straight to the bay marker at the stage door',
        tutorial: 'That is the run. The card has a new name on it.',
      },
    ],
    completion: {
      subtitle: 'The Flats know your name now. So does everybody who watches the Flats.',
      rows: ['First run finished', 'Flats card updated', 'Chapter 2 complete'],
    },
  },
  {
    id: 'm2-05-depot-session',
    title: 'Depot Session',
    venueId: 'west-depot',
    sceneId: 'scene-venue-west-depot',
    giverId: 'nia-bellamy',
    logline: 'West Depot has one room, one hour and a crew that does not care who you were last night.',
    beats: [
      {
        objectiveId: 'load-gear',
        event: 'gear-loaded',
        kind: 'hold',
        point: 'stage',
        seconds: 1.8,
        prompt: 'Hold E to clear the riser',
        away: 'The riser is at the back of the room',
        tutorial: 'Cases clear. The crew can hear themselves now.',
      },
      {
        objectiveId: 'hold-rehearsal',
        event: 'rehearsal-held',
        kind: 'hold',
        point: 'stage',
        seconds: 2.2,
        prompt: 'Hold E to run the rehearsal',
        away: 'Get back on the riser to run the pass',
        tutorial: 'Full pass. Nobody stopped playing.',
      },
      {
        objectiveId: 'answer-crew',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'nia-bellamy',
        prompt: 'Press E to answer the crew',
        away: 'Nia is by the freight door',
        lines: [
          LINE('nia-bellamy', 'The room sounded like a record. The crew heard it too, which is the problem.'),
          LINE('nia-bellamy', 'They want a cut or a credit. Either one puts their name next to yours.'),
        ],
        branch: {
          prompt: 'What do you offer the crew?',
          options: [
            {
              id: 'depot-crew',
              label: 'Put the crew on the record',
              response: 'You write the crew into the credits. The room gets louder, and so does the invoice.',
              effects: { cash: 300, reputation: 8, xp: 100, flag: 'depot-crew', note: 'Crew credited: +$300, +8 reputation' },
            },
            {
              id: 'depot-solo',
              label: 'Buy the room outright',
              response: 'You pay the crew off and keep the session. The money is clean; the room remembers.',
              effects: { cash: 500, reputation: 4, xp: 80, flag: 'depot-solo', note: 'Bought the session: +$500, +4 reputation' },
            },
            {
              id: 'depot-walk',
              label: 'Walk the session out',
              response: 'You take the drive and leave the room as it was. Dee writes your name on the board anyway.',
              effects: { cash: 0, reputation: 10, xp: 90, flag: 'depot-walk', note: 'Walked the session: +10 reputation' },
            },
          ],
        },
      },
    ],
    completion: {
      subtitle: 'The depot has heard the record before the city has. That is how a rumour starts.',
      rows: ['West Depot rehearsal run', 'Crew terms settled', 'The split is next'],
    },
  },
  {
    id: 'm3-01-the-split',
    title: 'The Split',
    venueId: 'neon-room',
    sceneId: 'scene-venue-neon-room',
    giverId: 'nia-bellamy',
    logline: 'Maya wants the record. Crown wants the masters. Nia wants to be heard.',
    beats: [
      {
        objectiveId: 'hear-nia',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'nia-bellamy',
        prompt: 'Press E to hear Nia out',
        away: 'Nia is at the back of the room',
        lines: [
          LINE('nia-bellamy', 'I am not asking for forgiveness. I am asking for the verse I wrote.'),
          LINE('nia-bellamy', 'Maya says the record is yours. Crown says the record is theirs. I say we cut it and find out.'),
        ],
      },
      {
        objectiveId: 'studio-session',
        event: 'session-cut',
        kind: 'console',
        point: 'desk',
        prompt: 'Press E to cut the record',
        away: 'The console is at the front desk',
        tutorial: 'One room, two artists, no label. Save it before somebody changes their mind.',
      },
      {
        objectiveId: 'split-sheet',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'nia-bellamy',
        prompt: 'Press E to sign the split',
        away: 'Nia is waiting with the split sheet',
        lines: [
          LINE('nia-bellamy', 'The take is good. The paper is the hard part.'),
          LINE('nia-bellamy', 'Even, mostly mine, or bought out. Pick one and do not pretend it was free.'),
        ],
        branch: {
          prompt: 'How do you split the record?',
          options: [
            {
              id: 'split-even',
              label: 'Split it even',
              response: 'You split the record down the middle. Nia signs first, which surprises both of you.',
              effects: { cash: 800, reputation: 10, xp: 120, flag: 'split-even', note: 'Even split: +$800, +10 reputation' },
            },
            {
              id: 'split-major',
              label: 'Keep the majority',
              response: 'You take the larger share. The record is still good; the room is a little quieter.',
              effects: { cash: 1600, reputation: -4, xp: 90, flag: 'split-major', note: 'Majority split: +$1,600, −4 reputation' },
            },
            {
              id: 'split-bought',
              label: 'Buy Nia out',
              response: 'You pay for the verse outright. The paperwork is clean and Nia does not shake your hand.',
              effects: { cash: 2400, reputation: -12, xp: 60, flag: 'split-bought', note: 'Bought out: +$2,400, −12 reputation' },
            },
          ],
        },
      },
    ],
    completion: {
      subtitle: 'The split is signed. The record belongs to somebody now, and so does the argument.',
      rows: ['Record cut at The Neon Room', 'Split signed', 'The Current is next'],
    },
  },
  {
    id: 'm3-02-live-at-the-current',
    title: 'Live at The Current',
    venueId: 'the-current',
    sceneId: 'scene-venue-the-current',
    giverId: 'zara-kade',
    logline: 'Zara gives you the whole show. Crown gives you a deadline to refuse.',
    beats: [
      {
        objectiveId: 'prep-show',
        event: 'show-prepped',
        kind: 'console',
        point: 'desk',
        prompt: 'Press E to build the show',
        away: 'The console is at the front desk',
        tutorial: 'Three records, one story. Save the run order.',
      },
      {
        objectiveId: 'go-live',
        event: 'broadcast-complete',
        kind: 'hold',
        point: 'stage',
        seconds: 2.4,
        prompt: 'Hold E to go live',
        away: 'The live mic is at the desk',
        tutorial: 'You are on air. Say the true thing.',
      },
      {
        objectiveId: 'handle-call',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'zara-kade',
        prompt: 'Press E to take the call-in with Zara',
        away: 'Zara is holding line two',
        lines: [
          LINE('zara-kade', 'Voss is on line two. He says he is a listener. He is never just a listener.'),
          LINE('zara-kade', 'You can name him, duck him, or take him apart on air. The switchboard is recording either way.'),
        ],
        branch: {
          prompt: 'How do you handle Voss on air?',
          options: [
            {
              id: 'name-voss',
              label: 'Name him',
              response: 'You say his name on air and let the city do the rest. The line goes dead before the chorus.',
              effects: { cash: 400, reputation: 8, xp: 100, flag: 'voss-named', note: 'Named Voss: +$400, +8 reputation' },
            },
            {
              id: 'duck-voss',
              label: 'Duck the call',
              response: 'You drop the line and play the record. Zara raises one eyebrow, which is a review.',
              effects: { cash: 0, reputation: 2, xp: 70, flag: 'voss-ducked', note: 'Ducked the call: +2 reputation' },
            },
            {
              id: 'call-voss-out',
              label: 'Take him apart on air',
              response: 'You keep him talking until he says the quiet part. The station switchboard lights up for an hour.',
              effects: { cash: 600, reputation: 12, xp: 120, flag: 'voss-called-out', note: 'Called Voss out: +$600, +12 reputation' },
            },
          ],
        },
      },
    ],
    completion: {
      subtitle: 'The show is over and the city is still calling. Somebody at Crown heard every word.',
      rows: ['Live show aired', 'Call-in answered', 'Meridian Sound is next'],
    },
  },
  {
    id: 'm3-03-meridian-sound',
    title: 'Meridian Sound',
    venueId: 'neon-room',
    sceneId: 'scene-venue-neon-room',
    giverId: 'marisol-vega',
    logline: 'Marisol has turned The Neon Room into a benefit for the community hall. One night to prove the block is worth keeping.',
    beats: [
      {
        objectiveId: 'rally-hall',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'marisol-vega',
        prompt: 'Press E to rally the hall',
        away: 'Marisol is at the front of the room',
        lines: [
          LINE('marisol-vega', 'The hall has been sold twice this year. Nia gave us the room, so tonight it is a venue, not a petition.'),
          LINE('marisol-vega', 'Every artist you helped is here because you asked, not because I did.'),
        ],
      },
      {
        objectiveId: 'run-show',
        event: 'benefit-run',
        kind: 'console',
        point: 'desk',
        prompt: 'Press E to run the benefit',
        away: 'The run order is at the front of the stage',
        tutorial: 'Three acts, one block. Save the run before the power dips again.',
      },
      {
        objectiveId: 'save-hall',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'marisol-vega',
        prompt: 'Press E to decide the hall',
        away: 'Marisol is holding the buyer\u2019s letter',
        lines: [
          LINE('marisol-vega', 'The buyer is still in the room. So is the press, and so is every person who played for free tonight.'),
          LINE('marisol-vega', 'Fund it, put it in the papers, or take Crown\u2019s offer and call it a business decision.'),
        ],
        branch: {
          prompt: 'How do you save the hall?',
          options: [
            {
              id: 'hall-funded',
              label: 'Fund the hall yourself',
              response: 'You put the night\u2019s take back into the building. Marisol pins the receipt above the door.',
              effects: { cash: 500, reputation: 18, xp: 150, flag: 'hall-funded', note: 'Hall funded: +$500, +18 reputation' },
            },
            {
              id: 'hall-press',
              label: 'Put it in the papers',
              response: 'You give the room to the press and let the block make the argument. The phones start before the last set ends.',
              effects: { cash: 0, reputation: 26, xp: 180, flag: 'hall-press', note: 'Press night: +26 reputation' },
            },
            {
              id: 'hall-sold',
              label: 'Take Crown\u2019s offer',
              response: 'You sign the hall over and take the cheque. The room goes quiet in a way that has nothing to do with the power.',
              effects: { cash: 2500, reputation: -20, xp: 100, flag: 'hall-sold', note: 'Hall sold: +$2,500, \u221220 reputation' },
            },
          ],
        },
      },
    ],
    completion: {
      subtitle: 'The benefit ends after midnight. The building is still standing, and so is the argument about who owns it.',
      rows: ['Meridian Sound benefit run', 'Hall decision signed', 'One last record to cut'],
    },
  },
  {
    id: 'm3-04-signature',
    title: 'Signature',
    venueId: 'harborline',
    sceneId: 'scene-venue-harborline',
    giverId: 'maya-osei',
    logline: 'Maya brings the final master to the Harborline boardroom. The city offers you a pen.',
    beats: [
      {
        objectiveId: 'final-session',
        event: 'final-mastered',
        kind: 'console',
        point: 'desk',
        prompt: 'Press E to cut the final record',
        away: 'Maya has the master cued on the boardroom console',
        tutorial: 'Everything you learned, one take. Save it before anyone speaks.',
      },
      {
        objectiveId: 'choose-future',
        event: 'dialogue-complete',
        kind: 'talk',
        point: 'host',
        speakerId: 'maya-osei',
        prompt: 'Press E to choose the future',
        away: 'Maya is at the head of the table',
        lines: [
          LINE('maya-osei', 'The master is done. Crown has a number, Harborline has a room, and the block has a memory.'),
          LINE('maya-osei', 'Own it, share it, or sell it. Whatever you sign becomes the Meridian sound.'),
        ],
        branch: {
          prompt: 'What do you sign?',
          options: [
            {
              id: 'signature-own',
              label: 'Own the masters',
              response: 'You keep the masters and the door. The record ships with your name above the title.',
              effects: { cash: 3000, reputation: 20, xp: 200, flag: 'signature-own', note: 'Masters owned: +$3,000, +20 reputation' },
            },
            {
              id: 'signature-share',
              label: 'Open the library',
              response: 'You put the catalogue in the city\u2019s hands. Every artist who played on it gets a key.',
              effects: { cash: 1500, reputation: 30, xp: 220, flag: 'signature-share', note: 'Library opened: +$1,500, +30 reputation' },
            },
            {
              id: 'signature-sell',
              label: 'Take Crown\u2019s deal',
              response: 'You sell the catalogue and keep the credit. The number clears before the ink is dry.',
              effects: { cash: 8000, reputation: -15, xp: 120, flag: 'signature-sell', note: 'Catalogue sold: +$8,000, \u221215 reputation' },
            },
          ],
        },
      },
      {
        objectiveId: 'credits',
        event: 'credits-rolled',
        kind: 'hold',
        point: 'stage',
        seconds: 2.6,
        prompt: 'Hold E to let the city hear it',
        away: 'The boardroom speakers are at the far end',
        tutorial: 'The record plays out. Nobody in the room reaches for the phone.',
      },
    ],
    completion: {
      subtitle: 'The record plays to the end. Chapter three is closed, and the city knows whose signature is on it.',
      rows: ['Final master cut', 'Future of the catalogue signed', 'Chapter 3 complete'],
    },
  },
  // Act 4 entry scenes share this beat engine and decision store.
  ...ACT4_PLAYABLE_MISSIONS,
  // 4.2 turns the signature into rooms; the same beats and decision store.
  ...ACT4_ROOMS_PLAYABLE_MISSIONS,
  // 4.3 and the seven career rooms use the same beats and decision store.
  ...ACT4_FESTIVAL_PLAYABLE_MISSIONS,
  // 4.4 the long straight: the diner and the Salt Flats on the same engine.
  ...ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS,
  // 4.5 the offer: the envelope, the block, the split, the booth and the pier.
  ...ACT4_OFFER_PLAYABLE_MISSIONS,
  // 5.1–5.2 the block: street missions on the same beats and decision store.
  ...STREET_LIFE_PLAYABLE_MISSIONS,
  // 6.1 the freight run: the cargo van, the counter, the air-cargo hall and the return.
  ...CARGO_FREIGHT_PLAYABLE_MISSIONS,
];

const BY_ID = new Map(DAY4_MISSIONS.map((mission) => [mission.id, mission]));

export const DAY4_MISSION_IDS = DAY4_MISSIONS.map((mission) => mission.id);

export function isDay4Mission(missionId) {
  return BY_ID.has(missionId);
}

export function day4Mission(missionId) {
  return BY_ID.get(missionId) || null;
}

/** The beat for this mission's current objective, or null. */
export function day4Beat(missionId, objectiveId) {
  const mission = day4Mission(missionId);
  if (!mission) return null;
  return mission.beats.find((beat) => beat.objectiveId === objectiveId) || null;
}

/** Every objective id a Day 4 mission can ask for, for the event table. */
export function day4EventTable() {
  const table = {};
  DAY4_MISSIONS.forEach((mission) => {
    mission.beats.forEach((beat) => {
      table[beat.objectiveId] = beat.event;
    });
  });
  return table;
}

/** Options for every decision, keyed by mission then choice id. */
export function day4Choices(missionId) {
  const mission = day4Mission(missionId);
  if (!mission) return [];
  return mission.beats.flatMap((beat) => beat.branch?.options || []);
}

export function day4Choice(missionId, choiceId) {
  return day4Choices(missionId).find((option) => option.id === choiceId) || null;
}

function storyOf(save) {
  const world = save?.world || {};
  return {
    decisions: { ...(world.story?.decisions || {}) },
    flags: { ...(world.story?.flags || {}) },
  };
}

/**
 * Write a decision into the save and pay its effects.
 * Pure: returns a new save. Unknown choices return null so a bad call cannot
 * pay out or overwrite an earlier decision.
 */
export function applyDecision(save, missionId, choiceId, { at = Date.now() } = {}) {
  const option = day4Choice(missionId, choiceId);
  if (!save || !option) return null;
  const story = storyOf(save);
  const effects = option.effects || {};
  const profile = { ...(save.profile || {}) };
  // A mission can ask more than one question (the festival asks three). Each
  // question owns its own decision record and flags; the mission-level record
  // remains the last answer so existing readers and the phone keep working.
  const decisionKey = effects.decisionKey ? `${missionId}#${effects.decisionKey}` : missionId;
  const previous = story.decisions[decisionKey];
  const missionDone = (save?.progress?.missionsCompleted || []).includes(missionId);
  // Consequences land once per question: replaying to change your answer
  // rewrites the decision and its flags, but cannot farm the payout. A legacy
  // save that finished the mission before per-page keys existed also counts as
  // already paid, so its first replay cannot pay the pages again.
  const first = !previous && !missionDone;
  const paid = first ? effects : { cash: 0, reputation: 0, xp: 0 };
  profile.cash = Math.max(0, (profile.cash || 0) + (paid.cash || 0));
  profile.reputation = Math.max(0, (profile.reputation || 0) + (paid.reputation || 0));
  profile.xp = Math.max(0, (profile.xp || 0) + (paid.xp || 0));
  // A decision owns the flags it writes. Replaying with another answer removes
  // the previous answer's flags first, so a save cannot hold both positions.
  const nextFlags = [...new Set([...(effects.flags || []), ...(effects.flag ? [effects.flag] : [])])];
  const previousFlags = previous?.flags || [];
  previousFlags.forEach((flag) => { delete story.flags[flag]; });
  nextFlags.forEach((flag) => { story.flags[flag] = true; });
  const record = {
    choiceId,
    label: option.label,
    note: effects.note || '',
    at,
    paid: first,
    flags: nextFlags,
  };
  story.decisions[decisionKey] = record;
  if (decisionKey !== missionId) {
    const owned = Object.entries(story.decisions)
      .filter(([key]) => key.startsWith(`${missionId}#`))
      .flatMap(([, entry]) => entry.flags || []);
    story.decisions[missionId] = { ...record, flags: [...new Set(owned)] };
  }
  const progress = { ...(save.progress || {}), xp: profile.xp };
  const next = {
    ...save,
    profile,
    progress,
    world: { ...(save.world || {}), story },
    modified: at,
  };
  // Career XP is paid on the first clear only and lands in the existing career
  // block through the existing rank rules.
  return first && paid.careerXp ? awardCareerXp(next, paid.careerXp, { at }) : next;
}

/** Decisions the player has made, newest last, for the phone and reports. */
export function decisionLog(save) {
  const decisions = save?.world?.story?.decisions || {};
  return Object.entries(decisions).filter(([missionId]) => !missionId.includes('#')).map(([missionId, decision]) => ({
    missionId,
    title: day4Mission(missionId)?.title || missionId,
    ...decision,
  }));
}

/**
 * Complete-screen copy for a finished Day 4 mission. The Act 4 finale supplies
 * the save when it can, so its card is the derived ending record — career,
 * festival, optional Flats choices and the position actually taken.
 */
export function day4Completion(missionId, choiceId = null, save = null) {
  const mission = day4Mission(missionId);
  if (!mission) return null;
  const option = choiceId ? day4Choice(missionId, choiceId) : null;
  const ending = mission.ending ? endingRecord(save) : null;
  const rows = ending
    ? [...ending.rows, `Career epilogue · ${ending.career.epilogue}`]
    : [...(mission.completion?.rows || [])];
  return {
    subtitle: ending ? ending.subtitle : mission.completion?.subtitle || mission.logline,
    rows: [...rows, ...(option ? [`Decision · ${option.label}`] : [])],
    ending,
  };
}
