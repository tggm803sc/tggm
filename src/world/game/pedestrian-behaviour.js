/**
 * Pedestrian behaviour vocabulary.
 *
 * One place that decides how a person walks: how fast, how long their stride is,
 * whether they pause when they reach a stop, and how quickly they swing round.
 * Pure functions so the variety can be tested without a browser — a crowd that
 * walks in lockstep is a bug here, not a rendering one.
 */
import { sampleRoute } from '../npc-ai.js';
import { hash01 } from './pedestrian-population.js';

/** Styles are picks from a shared vocabulary, not random noise. */
export const WALK_STYLES = {
  steady: { id: 'steady', speed: 1.0, stride: 0.94, dwell: [0.6, 1.6], turn: 6 },
  brisk: { id: 'brisk', speed: 1.2, stride: 1.08, dwell: [0.2, 0.8], turn: 9 },
  stroll: { id: 'stroll', speed: 0.78, stride: 0.86, dwell: [1.6, 3.4], turn: 4 },
  windowShopper: { id: 'windowShopper', speed: 0.66, stride: 0.8, dwell: [3.0, 6.0], turn: 3 },
};

export const STYLE_ORDER = ['steady', 'brisk', 'stroll', 'windowShopper'];

/**
 * Per-pedestrian behaviour. `phase` offsets the stride so two people walking
 * side by side are never on the same foot.
 */
export function walkProfileFor(seed) {
  const style = WALK_STYLES[STYLE_ORDER[Math.floor(hash01(seed) * STYLE_ORDER.length) % STYLE_ORDER.length]];
  const jitter = (hash01(seed + 11) - 0.5) * 0.14;
  const dwellSpan = style.dwell[1] - style.dwell[0];
  return {
    style: style.id,
    speed: Number(Math.max(0.45, style.speed + jitter).toFixed(3)),
    stride: Number((style.stride + (hash01(seed + 23) - 0.5) * 0.1).toFixed(3)),
    dwell: Number((style.dwell[0] + hash01(seed + 31) * dwellSpan).toFixed(2)),
    turn: style.turn,
    phase: Number((hash01(seed + 47) * Math.PI * 2).toFixed(3)),
  };
}

/** Distance forward around a closed loop, always 0..length. */
export function forwardGap(from, to, length) {
  const span = length > 0 ? length : 1;
  const gap = (to - from) % span;
  return gap < 0 ? gap + span : gap;
}

function wrapDistance(value, length) {
  return ((value % length) + length) % length;
}

/**
 * One movement tick along a sidewalk route.
 *
 * `distance` only ever advances forward around the loop, so a pedestrian turns
 * at the corner instead of reversing in the middle of a pavement. The caller
 * picks the next stop when `arrived` comes back true; the figure then stands for
 * its dwell and holds the idle clip rather than pacing on the spot.
 */
export function advanceRoute(
  state,
  delta,
  { route = [], length = 0, speed = 1, baseSpeed = 0.9, turn = 6 } = {},
) {
  const span = length > 0 ? length : 1;
  let { distance = 0, destination = 0, pause = 0, heading = 0 } = state;
  let arrived = false;

  // Spend part of the tick standing, then walk the remainder: a dwell that ends
  // mid-frame must not leave the pedestrian frozen for a whole frame.
  let remaining = Number.isFinite(delta) ? Math.max(0, delta) : 0;
  if (pause > 0) {
    const spent = Math.min(pause, remaining);
    pause -= spent;
    remaining -= spent;
  }
  const paused = pause > 0;

  if (remaining > 0) {
    const gap = forwardGap(distance, destination, span);
    const step = Math.min(gap, baseSpeed * speed * remaining);
    distance = wrapDistance(distance + step, span);
    if (step >= gap - 1e-6) {
      arrived = true;
      distance = wrapDistance(destination, span);
      pause = state.dwell ?? 0;
    }
  }

  const point = sampleRoute(route, distance);
  // Shortest way round, then ease so a turn is a turn and not a snap.
  let diff = point.heading - heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const ease = Math.min(1, Math.max(0, delta || 0) * turn);
  heading += diff * ease;

  return { distance, destination, pause, paused, arrived, heading, x: point.x, z: point.z };
}
