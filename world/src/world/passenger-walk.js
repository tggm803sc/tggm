/**
 * TGG RIDE — the passenger on foot.
 *
 * A fare is not a teleport. The person who took the trip stands on the
 * pavement, walks to the car, sits in it, and walks into the destination when
 * the car stops. This module is the authority on where that person is and what
 * they are doing; the mesh that draws them is told what to do rather than
 * deciding for itself.
 *
 * No THREE, no DOM, no save: the whole boarding sequence can be tested in node,
 * and if the figure never loads the fare still resolves on time.
 */

/** Walking pace, metres per second. A person, not the car. */
export const PASSENGER_SPEED = 1.4;
/** Close enough to the door to be considered there. */
export const PASSENGER_ARRIVE_RADIUS = 1.15;
/** How far out from the car body the passenger steps before walking off. */
export const PASSENGER_STEP_OUT = 1.5;
/** How far off a venue door the passenger waits, so they stand in front of it. */
export const PASSENGER_ZONE = 2.2;

/** A passenger standing at the pick-up, waiting to be called. */
export function spawnPassenger({ fareId = null, stopId = null, x = 0, z = 0, heading = 0 } = {}) {
  return {
    fareId,
    stopId,
    phase: 'waiting',
    x,
    z,
    heading,
    targetX: x,
    targetZ: z,
    moving: false,
  };
}

/** Phases the figure is drawn in. Seated and gone are inside / removed. */
export function passengerVisible(state) {
  if (!state) return false;
  return state.phase === 'waiting' || state.phase === 'boarding' || state.phase === 'walking';
}

/** The passenger is in the car and rides with it. */
export function passengerSeated(state) {
  return !!state && state.phase === 'seated';
}

/** Call the passenger to the car. Only someone still waiting walks over. */
export function callPassenger(state, { x = 0, z = 0 } = {}) {
  if (!state || state.phase !== 'waiting') return state;
  return { ...state, phase: 'boarding', targetX: x, targetZ: z, moving: true };
}

/**
 * The car stopped at the destination: get out, then walk to the door.
 *
 * The step out is sideways, not forward. A cab that parks on the doorstep has
 * no distance left to walk, so an exit measured from the door collapsed to a
 * teleport at exactly the moment a player would be watching. Stepping out to
 * the side of the car always leaves a real stride to the entrance.
 */
export function exitPassenger(state, { x = 0, z = 0, toX = 0, toZ = 0 } = {}) {
  if (!state || state.phase !== 'seated') return state;
  const dx = toX - x;
  const dz = toZ - z;
  const span = Math.hypot(dx, dz);
  // Facing the door: the side of the car is a quarter turn from that line. With
  // the car already on the door there is no line, so step out to the left.
  const sideX = span > 0.01 ? -dz / span : 1;
  const sideZ = span > 0.01 ? dx / span : 0;
  return {
    ...state,
    phase: 'walking',
    x: x + sideX * PASSENGER_STEP_OUT,
    z: z + sideZ * PASSENGER_STEP_OUT,
    targetX: toX,
    targetZ: toZ,
    moving: true,
  };
}

/** Shortest way round, eased so a turn is a turn and not a snap. */
function turnToward(heading, target, delta) {
  let diff = target - heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const ease = Math.min(1, Math.max(0, Number(delta) || 0) * 8);
  return heading + diff * ease;
}

/**
 * One movement tick.
 *
 * Returns the new state and what just happened, so the caller owns the
 * consequences: `done: 'seated'` fires the pick-up (the meter starts),
 * `done: 'walkedOff'` fires the payment (they are through the door).
 */
export function advancePassenger(state, delta) {
  if (!state) return { state: null, done: null };
  if (!passengerVisible(state)) return { state: { ...state, moving: false }, done: null };
  const dx = state.targetX - state.x;
  const dz = state.targetZ - state.z;
  const span = Math.hypot(dx, dz);
  if (span <= PASSENGER_ARRIVE_RADIUS) {
    if (state.phase === 'boarding') {
      return { state: { ...state, phase: 'seated', moving: false }, done: 'seated' };
    }
    if (state.phase === 'walking') {
      return { state: { ...state, phase: 'gone', moving: false }, done: 'walkedOff' };
    }
    return { state: { ...state, moving: false }, done: null };
  }
  const step = Math.min(span, Math.max(0, Number(delta) || 0) * PASSENGER_SPEED);
  return {
    state: {
      ...state,
      x: state.x + (dx / span) * step,
      z: state.z + (dz / span) * step,
      heading: turnToward(state.heading, Math.atan2(dx, dz), delta),
      moving: step > 1e-5,
    },
    done: null,
  };
}

/** Where a passenger waits: just off the door, not standing in it. */
export function waitingSpot({ x = 0, z = 0 } = {}, { offset = PASSENGER_ZONE } = {}) {
  return { x: x + offset, z: z + offset };
}
