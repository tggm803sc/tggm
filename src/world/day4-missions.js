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
    giverId: 'deuce-hamilton',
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
    giverId: 'skye-adeyemi',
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
    giverId: 'ade-okonkwo',
    logline: 'Ade Okonkwo offers a venue and a number. The number is the problem.',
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
  // Consequences land once per mission: replaying to change your answer
  // rewrites the decision and its flags, but cannot farm the payout.
  const first = !story.decisions[missionId];
  const paid = first ? effects : { cash: 0, reputation: 0, xp: 0 };
  profile.cash = Math.max(0, (profile.cash || 0) + (paid.cash || 0));
  profile.reputation = Math.max(0, (profile.reputation || 0) + (paid.reputation || 0));
  profile.xp = Math.max(0, (profile.xp || 0) + (paid.xp || 0));
  if (effects.flag) story.flags[effects.flag] = true;
  story.decisions[missionId] = {
    choiceId,
    label: option.label,
    note: effects.note || '',
    at,
    paid: first,
  };
  const progress = { ...(save.progress || {}), xp: profile.xp };
  return {
    ...save,
    profile,
    progress,
    world: { ...(save.world || {}), story },
    modified: at,
  };
}

/** Decisions the player has made, newest last, for the phone and reports. */
export function decisionLog(save) {
  const decisions = save?.world?.story?.decisions || {};
  return Object.entries(decisions).map(([missionId, decision]) => ({
    missionId,
    title: day4Mission(missionId)?.title || missionId,
    ...decision,
  }));
}

/** Complete-screen copy for a finished Day 4 mission. */
export function day4Completion(missionId, choiceId = null) {
  const mission = day4Mission(missionId);
  if (!mission) return null;
  const option = choiceId ? day4Choice(missionId, choiceId) : null;
  return {
    subtitle: mission.completion?.subtitle || mission.logline,
    rows: [...(mission.completion?.rows || []), ...(option ? [`Decision · ${option.label}`] : [])],
  };
}
