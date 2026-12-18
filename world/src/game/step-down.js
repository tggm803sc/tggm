/**
 * Step-down smoothing (W5-38).
 *
 * A grounded walk off a small ledge should stay grounded instead of becoming a
 * short fall. If the drop is at most the step height, the feet ease down to the
 * new floor; larger drops still fall under gravity.
 */
export const STEP_DOWN_RATE = 20;

export const STEP_DOWN_SOURCE = `
function stepDownTarget(wasGrounded, vy, feetY, floorY, stepHeight) {
  if (!wasGrounded || vy > 0) return null;
  const drop = feetY - floorY;
  if (!(drop > 0.02 && drop <= stepHeight + 1e-6)) return null;
  return floorY;
}
function stepDownY(currentY, targetY, dt, rate = ${STEP_DOWN_RATE}) {
  const blend = Math.min(1, Math.max(0, dt) * rate);
  const next = currentY + (targetY - currentY) * blend;
  return Math.abs(targetY - next) < 0.005 ? targetY : next;
}
`;
