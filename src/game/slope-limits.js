/**
 * Slope limits (W5-36).
 *
 * Terrain records carry the steepest slope the character may walk up; the
 * exported controller measures the local gradient from the same surface probe it
 * already uses for floors and refuses a step that exceeds it. The measurement
 * source is embedded so the exported game does not depend on studio modules.
 */

export const DEFAULT_MAX_SLOPE_DEG = 45;
export const SLOPE_SAMPLE_DISTANCE = 0.35;

/** Clamp a per-terrain slope limit to 1–89°; anything unusable uses the default. */
export function normaliseMaxSlope(value, fallback = DEFAULT_MAX_SLOPE_DEG) {
  if (value == null || value === '') return fallback;
  const degrees = Number(value);
  if (!Number.isFinite(degrees)) return fallback;
  return Math.min(89, Math.max(1, Math.round(degrees)));
}

/**
 * Embedded in the exported game. `surfaceY(x, z, referenceY, maxStep)` is the
 * controller's floor probe; sampling a cross around the character gives the
 * local gradient in degrees.
 */
export const SLOPE_LIMIT_SOURCE = `
function slopeSample(surfaceY, x, z, center, maxStep) {
  if (surfaceY.hasSurface && !surfaceY.hasSurface(x, z, center, maxStep)) return center;
  return surfaceY(x, z, center, maxStep);
}
function slopeDegreesAt(surfaceY, x, z, referenceY, maxStep, sample = ${SLOPE_SAMPLE_DISTANCE}) {
  const center = surfaceY(x, z, referenceY, maxStep);
  const dx = slopeSample(surfaceY, x + sample, z, center, maxStep) - slopeSample(surfaceY, x - sample, z, center, maxStep);
  const dz = slopeSample(surfaceY, x, z + sample, center, maxStep) - slopeSample(surfaceY, x, z - sample, center, maxStep);
  return Math.atan2(Math.hypot(dx, dz), sample * 2) * 180 / Math.PI;
}
function withinSlopeLimit(degrees, maxDeg) {
  return Number.isFinite(degrees) && degrees <= maxDeg;
}
`;
