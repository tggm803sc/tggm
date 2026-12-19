const STICK_RADIUS_WIDTH = 0.38;
const STICK_DEAD_ZONE = 0.18;
const EDGE_REACH = 0.28;
const MIN_INPUT = 0.22;
const TARGET_TOLERANCE = 0.24;
const SLOW_AT_METRES = 1.1;
const EDGE_INPUT = (EDGE_REACH / STICK_RADIUS_WIDTH - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE);

// Return the fraction of stick width used by a real touch coordinate.
// Close to the waypoint use gentle movement, but stay above the HUD dead zone.
export function garageApproachReach(gap) {
  if (!Number.isFinite(gap) || gap <= 0) return 0;
  if (gap >= SLOW_AT_METRES) return EDGE_REACH;
  const t = Math.max(0,(gap - TARGET_TOLERANCE) / (SLOW_AT_METRES - TARGET_TOLERANCE));
  const analog = MIN_INPUT + (EDGE_INPUT - MIN_INPUT) * t;
  return STICK_RADIUS_WIDTH * (STICK_DEAD_ZONE + (1 - STICK_DEAD_ZONE) * analog);
}
