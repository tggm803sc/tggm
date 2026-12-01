/**
 * TGG World — Chapter 6, Freight.
 *
 * The airport freight run: the TGG cargo van, the sealed manifest at the Salt
 * Flats cargo counter, the Meridian Air Cargo hall on the runway, and the van
 * coming back to TGG HQ. Maya's storyline opens only when the van is back, not
 * when a button is pressed.
 *
 * Two things live here, and they are deliberately separate:
 *
 * 1. **The mission** — a normal story mission and playable beats, exactly like
 *    the Chapter 5 street missions. The session's beat engine mounts the van,
 *    completes each beat on arrival and dispatches the beat's own event, so
 *    nothing in `session.js` is special-cased for this chapter.
 * 2. **The run's progress** — a stage machine persisted in the save at
 *    `world.freight`. It is replayed from the events it recorded rather than
 *    trusting a stored stage or a stored unlock flag, so an edited save can
 *    neither skip a leg nor open Maya's story early.
 *
 * The events below are the ones the runtime already dispatches for a drive
 * beat: `enter-vehicle`, `cargo-loaded`, `arrive-delivery`, `route-complete`.
 */

export const FREIGHT_VERSION = 1;

export const FREIGHT_STAGES = Object.freeze([
  'collect-van',
  'load-cargo',
  'deliver-to-airport',
  'return-van',
  'complete',
]);

/** The mission event that ends each leg, in the order the legs must be run. */
export const FREIGHT_EVENT_ORDER = Object.freeze([
  'enter-vehicle',
  'cargo-loaded',
  'arrive-delivery',
  'route-complete',
]);

const TRANSITIONS = Object.freeze({
  'enter-vehicle': { from: 'collect-van', to: 'load-cargo' },
  'cargo-loaded': { from: 'load-cargo', to: 'deliver-to-airport' },
  'arrive-delivery': { from: 'deliver-to-airport', to: 'return-van' },
  'route-complete': { from: 'return-van', to: 'complete' },
});

/** The event a leg is waiting for, or null once the run is closed. */
export function freightEventForStage(stage) {
  const entry = Object.entries(TRANSITIONS).find(([, transition]) => transition.from === stage);
  return entry ? entry[0] : null;
}

export function createFreightState() {
  return {
    version: FREIGHT_VERSION,
    stage: 'collect-van',
    completedEvents: [],
    updatedAt: 0,
  };
}

/**
 * Rebuild the run from the events it recorded.
 *
 * Only a valid prefix of the canonical order counts. A forged stage, a repeated
 * event or an event out of order contributes nothing, so `mayaUnlocked` (read
 * through `canStartMayaStory`) cannot be set by editing the save.
 */
function replayFreight(events) {
  const recorded = Array.isArray(events) ? events : [];
  let stage = 'collect-van';
  const completedEvents = [];
  for (const event of FREIGHT_EVENT_ORDER) {
    if (!recorded.includes(event)) break;
    stage = TRANSITIONS[event].to;
    completedEvents.push(event);
  }
  return { stage, completedEvents };
}

function normalizeFreight(state) {
  const replayed = replayFreight(state?.completedEvents);
  return {
    version: FREIGHT_VERSION,
    stage: replayed.stage,
    completedEvents: replayed.completedEvents,
    updatedAt: Math.max(0, Number(state?.updatedAt) || 0),
  };
}

/**
 * Apply one real gameplay event to the run.
 * Returns `changed: false` for repeated, out-of-order, unknown or post-completion
 * events, so a double dispatch cannot buy two legs of progress.
 */
export function advanceFreight(state, event) {
  const current = normalizeFreight(state);
  const transition = TRANSITIONS[event];
  if (!transition) return { state: current, changed: false, reason: 'unknown-event' };
  if (current.stage !== transition.from) return { state: current, changed: false, reason: 'not-current-leg' };
  if (current.completedEvents.includes(event)) return { state: current, changed: false, reason: 'already-recorded' };
  const next = {
    version: FREIGHT_VERSION,
    stage: transition.to,
    completedEvents: [...current.completedEvents, event],
    updatedAt: current.updatedAt,
  };
  return { state: next, changed: true, reason: 'advanced' };
}

/** The run recorded in a save, replayed rather than trusted. */
export function freightState(save) {
  return normalizeFreight(save?.world?.freight);
}

/**
 * Write the run back into a save without mutating the input.
 * The save's own schema is untouched: `world.freight` is additive, and a save
 * written before this chapter simply reads as an unstarted run.
 */
export function recordFreightEvent(save, event, { at = Date.now() } = {}) {
  if (!save || typeof save !== 'object') return { save, changed: false, reason: 'no-save' };
  const result = advanceFreight(freightState(save), event);
  if (!result.changed) return { save, changed: false, reason: result.reason, state: result.state };
  const world = save.world || {};
  return {
    save: {
      ...save,
      world: {
        ...world,
        freight: { ...result.state, updatedAt: Math.max(0, Number(at) || 0) },
      },
      modified: Math.max(0, Number(at) || 0),
    },
    changed: true,
    reason: 'advanced',
    state: result.state,
  };
}

/** Maya's storyline opens on the completed return leg, and nothing else. */
export function canStartMayaStory(save) {
  return freightState(save).stage === 'complete';
}

/** Accept either a save or a freight state, so a caller cannot silently read the wrong one. */
function coerceFreight(value) {
  if (value && typeof value === 'object' && value.world) return freightState(value);
  return normalizeFreight(value);
}

export function freightObjective(value) {
  const objectives = {
    'collect-van': 'Take the TGG cargo van from the HQ curb',
    'load-cargo': 'Load the sealed freight at the Salt Flats cargo counter',
    'deliver-to-airport': 'Hand the freight to the Meridian Air Cargo hall',
    'return-van': 'Return the cargo van to TGG HQ',
    complete: 'Freight run closed · Maya’s storyline is open',
  };
  return objectives[coerceFreight(value).stage];
}

export function freightProgress(value) {
  const current = coerceFreight(value);
  const done = current.completedEvents.length;
  const total = FREIGHT_EVENT_ORDER.length;
  return { stage: current.stage, done, total, percent: Math.round((done / total) * 100) };
}

const LINE = (speakerId, line) => ({ speakerId, line });
const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

export const CARGO_FREIGHT_CHAPTER = {
  id: 'ch6-freight',
  number: 6,
  title: 'Freight',
  logline: 'The city ships everything through one hall, and the hall answers to a manifest with your name on it.',
  theme: 'Logistics',
  arc: 'A record only travels as far as the freight does. This is the run that decides how far that is.',
  locationIds: ['runway', 'studio-row'],
  missionIds: ['m6-01-airport-freight'],
  status: 'in-production',
};

export const CARGO_FREIGHT_STORY_MISSIONS = [
  {
    id: 'm6-01-airport-freight',
    chapterId: 'ch6-freight',
    order: 1,
    title: 'The Freight Run',
    logline:
      'Tariq has twelve crates under one seal and no driver he trusts. The van is on the HQ curb, the counter closes at four, and the air-cargo hall will not hold the pallet for a late run.',
    locationId: 'runway',
    giverId: 'tariq-vaughn',
    missionType: 'driving + freight',
    status: 'implemented',
    playableSceneId: 'scene-district',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('cf-collect-van', 'Take the TGG cargo van', 'drive', 'The dedicated cargo van is on the TGG HQ curb.'),
      OBJECTIVE('cf-load-cargo', 'Load the sealed freight', 'drive', 'Twelve crates, one manifest, at the Salt Flats cargo counter.'),
      OBJECTIVE('cf-deliver-airport', 'Deliver the freight to the air-cargo hall', 'drive', 'Meridian Air Cargo, shed 2, night shift.'),
      OBJECTIVE('cf-return-van', 'Return the cargo van to TGG HQ', 'drive', 'The van goes back to the HQ curb before the run closes.'),
    ],
    branches: ['freight-seal-intact', 'freight-count-crates', 'freight-hold-run'],
    rewards: { cash: 900, reputation: 10, xp: 320 },
    unlocks: [],
    implementation: {
      sceneId: 'scene-district',
      vehicle: 'cargo-van',
      beats: [
        'drive:cf-collect-van',
        'drive:cf-load-cargo',
        'drive:cf-deliver-airport',
        'drive:cf-return-van',
      ],
      consequences: [
        'Freight stage stored in world.freight, replayed from the events that ended each leg',
        'Maya’s storyline opens only on the completed return leg',
      ],
    },
  },
];

/**
 * The same beat shape the street missions use: a district scene, drive beats,
 * and the van mounted by the existing `point: 'van'` path.
 */
export const CARGO_FREIGHT_PLAYABLE_MISSIONS = [
  {
    id: 'm6-01-airport-freight',
    title: 'The Freight Run',
    venueId: null,
    sceneId: 'scene-district',
    giverId: 'tariq-vaughn',
    logline: 'Twelve crates, one seal, and a hall that closes the pallet at four.',
    beats: [
      {
        objectiveId: 'cf-collect-van',
        event: 'enter-vehicle',
        kind: 'drive',
        point: 'van',
        prompt: 'Press E to take the cargo van',
        away: 'The cargo van is on the TGG HQ curb',
        tutorial: 'Collect the cargo van, then run the manifest to the Salt Flats cargo counter.',
      },
      {
        objectiveId: 'cf-load-cargo',
        event: 'cargo-loaded',
        kind: 'drive',
        point: 'venue',
        prompt: 'Drive to the Salt Flats cargo counter',
        away: 'The cargo counter is under the Studio Row marquee',
        lines: [
          LINE('tariq-vaughn', 'Twelve crates, one seal, one manifest. The counter signed for all of it and none of it is yours.'),
          LINE('tariq-vaughn', 'The hall holds the pallet until four. After four it goes back on the freighter and we eat the run.'),
        ],
        branch: {
          prompt: 'The seal is intact and the manifest says twelve. How do you take it?',
          options: [
            {
              id: 'freight-seal-intact',
              label: 'Sign for the seal and run it',
              response: 'You sign the seal number and the counter loads all twelve without opening one. The hall counts crates, and the count matches.',
              effects: {
                cash: 0,
                reputation: 6,
                xp: 90,
                flag: 'freight-seal-signed',
                note: 'Seal signed: +6 reputation',
              },
            },
            {
              id: 'freight-count-crates',
              label: 'Break the seal and count every crate',
              response: 'Twelve crates, twelve manifest lines, one seal cut open on the counter. Tariq watches the clock and says nothing.',
              effects: {
                cash: 0,
                reputation: 10,
                xp: 130,
                flag: 'freight-counted',
                note: 'Every crate counted: +10 reputation',
              },
            },
            {
              id: 'freight-hold-run',
              label: 'Hold the run for the hall’s paperwork',
              response: 'You wait for a corrected manifest. The hall keeps the pallet but bills the wait, and the counter remembers who made it wait.',
              effects: {
                cash: -150,
                reputation: -3,
                xp: 70,
                flag: 'freight-held',
                note: 'Run held for paperwork: −$150, −3 reputation',
              },
            },
          ],
        },
        tutorial: 'Freight loaded. The air-cargo hall is at the north end of the block.',
      },
      {
        objectiveId: 'cf-deliver-airport',
        event: 'arrive-delivery',
        kind: 'drive',
        point: 'booth',
        prompt: 'Drive the freight to Meridian Air Cargo',
        away: 'Meridian Air Cargo, shed 2, is at the north end of the block',
        lines: [
          LINE('tariq-vaughn', 'Shed 2, night shift. The seal number is on the manifest and the hall counts crates, not stories.'),
        ],
        tutorial: 'Freight handed over. Bring the van back to the HQ curb.',
      },
      {
        objectiveId: 'cf-return-van',
        event: 'route-complete',
        kind: 'drive',
        point: 'venue',
        prompt: 'Return the cargo van to TGG HQ',
        away: 'TGG HQ is on the Studio Row curb',
        lines: [
          LINE('maya-osei', 'The hall called. Twelve crates, seal intact. That is the first run anybody has closed clean this month.'),
        ],
        tutorial: 'Van back on the curb. The freight run is closed.',
      },
    ],
    completion: {
      subtitle:
        'The van is back on the curb with an empty bed and a signed manifest. Maya is already in the room, and the door is open.',
      rows: ['Cargo van collected and returned', 'Freight delivered to the air-cargo hall', 'Maya’s storyline unlocked'],
    },
  },
];
