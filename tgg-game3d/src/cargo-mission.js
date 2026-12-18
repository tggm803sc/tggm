// TGG World airport cargo mission progression.
//
// This is a pure, renderer-independent campaign state machine. It is deliberately
// separate from the Act I timed driving demo until the FreeBuff runtime integration
// is ready; importing this module never changes the existing Act I save schema.

export const CARGO_MISSION_VERSION = 1;

export const CARGO_MISSION_STAGES = Object.freeze([
  'collect-van',
  'load-cargo',
  'deliver-to-airport',
  'return-van',
  'complete',
]);

const TRANSITIONS = Object.freeze({
  'van-collected': { from: 'collect-van', to: 'load-cargo' },
  'cargo-loaded': { from: 'load-cargo', to: 'deliver-to-airport' },
  'cargo-delivered': { from: 'deliver-to-airport', to: 'return-van' },
  'van-returned': { from: 'return-van', to: 'complete' },
});

export function createCargoMissionState() {
  return {
    version: CARGO_MISSION_VERSION,
    stage: 'collect-van',
    completedEvents: [],
    mayaUnlocked: false,
  };
}

function normalizeState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return createCargoMissionState();
  }
  const validStage = CARGO_MISSION_STAGES.includes(state.stage);
  const events = Array.isArray(state.completedEvents)
    ? state.completedEvents.filter((event) => Object.hasOwn(TRANSITIONS, event))
    : [];
  const stage = validStage ? state.stage : 'collect-van';
  return {
    version: CARGO_MISSION_VERSION,
    stage,
    completedEvents: [...new Set(events)],
    // Maya is unlocked only by the completed return leg, never by a supplied flag.
    mayaUnlocked: stage === 'complete' && events.includes('van-returned'),
  };
}

/**
 * Apply one authenticated gameplay event to the airport cargo mission.
 * Unknown, repeated, out-of-order and post-completion events are safe no-ops.
 */
export function advanceCargoMission(state, event) {
  const current = normalizeState(state);
  const transition = TRANSITIONS[event];
  if (!transition || current.stage !== transition.from || current.completedEvents.includes(event)) {
    return { state: current, changed: false, reason: 'not-current-step' };
  }

  const next = {
    version: CARGO_MISSION_VERSION,
    stage: transition.to,
    completedEvents: [...current.completedEvents, event],
    mayaUnlocked: transition.to === 'complete',
  };
  return { state: next, changed: true, reason: 'advanced' };
}

export function canStartMayaStory(state) {
  return normalizeState(state).mayaUnlocked;
}

export function cargoMissionObjective(state) {
  const stage = normalizeState(state).stage;
  const objectives = {
    'collect-van': 'Collect the TGG cargo van',
    'load-cargo': 'Load the sealed freight at the Salt Flats cargo terminal',
    'deliver-to-airport': 'Deliver the freight to the airport air-cargo hall',
    'return-van': 'Return the cargo van to TGG HQ',
    complete: 'Airport freight run complete · Maya story unlocked',
  };
  return objectives[stage];
}
