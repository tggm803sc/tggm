/**
 * Pedestrian behaviour vocabulary.
 *
 * One place that decides how a person walks: how fast, how long their stride is,
 * whether they pause at the end of a stretch before turning, and how quickly
 * they swing round. Pure functions so the variety can be tested without a
 * browser — a crowd that walks in lockstep is a bug here, not a rendering one.
 */

/** Styles are picks from a shared vocabulary, not random noise. */
export const WALK_STYLES = {
  steady: { id: 'steady', speed: 1.0, stride: 0.94, dwell: [0.6, 1.6], turn: 6 },
  brisk: { id: 'brisk', speed: 1.2, stride: 1.08, dwell: [0.2, 0.8], turn: 9 },
  stroll: { id: 'stroll', speed: 0.78, stride: 0.86, dwell: [1.6, 3.4], turn: 4 },
  windowShopper: { id: 'windowShopper', speed: 0.66, stride: 0.8, dwell: [3.0, 6.0], turn: 3 },
};

export const STYLE_ORDER = ['steady', 'brisk', 'stroll', 'windowShopper'];

/** Deterministic 0..1 from a seed: the same pedestrian behaves the same each load. */
export function hash01(seed) {
  const value = Math.sin((seed + 1) * 127.1) * 43758.5453;
  return value - Math.floor(value);
}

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

/**
 * One movement tick. Returns the new offset and heading plus whether the person
 * is standing (paused at the end of the stretch) so the caller can hold the idle
 * clip instead of pacing on the spot.
 */
export function advanceWalk(
  state,
  delta,
  { reach = 4.2, speed = 1, baseSpeed = 0.9, turn = 6 } = {},
) {
  let { offset, direction, pause = 0, heading = 0 } = state;

  // Spend part of the tick standing, then walk the remainder: a dwell that ends
  // mid-frame must not leave the pedestrian frozen for a whole frame.
  let remaining = delta;
  if (pause > 0) {
    const spent = Math.min(pause, remaining);
    pause -= spent;
    remaining -= spent;
  }
  const paused = pause > 0;

  if (remaining > 0) {
    offset += direction * baseSpeed * speed * remaining;
    if (offset >= reach) {
      offset = reach;
      direction = -1;
      pause = state.dwell ?? 0;
    } else if (offset <= -reach) {
      offset = -reach;
      direction = 1;
      pause = state.dwell ?? 0;
    }
  }

  const target = Math.atan2(direction * (state.dirX ?? 0), direction * (state.dirZ ?? 1));
  // Shortest way round, then ease so a turn is a turn and not a snap.
  let diff = target - heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const ease = Math.min(1, delta * turn);
  heading += diff * ease;

  return { offset, direction, pause, paused, heading };
}
