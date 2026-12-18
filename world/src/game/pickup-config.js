/**
 * Collectible pickup radius (W5-12).
 *
 * Radius is stored on the project, clamped to a playable range and carried in
 * the game manifest. Play and the exported controller compare 3D distance.
 */
export const PICKUP_RADIUS_DEFAULT = 1;
export const PICKUP_RADIUS_MIN = 0.3;
export const PICKUP_RADIUS_MAX = 4;

export function pickupRadius(value, fallback = PICKUP_RADIUS_DEFAULT) {
  const number = Number(value);
  const base = Number.isFinite(number) ? number : Number(fallback);
  if (!Number.isFinite(base)) return PICKUP_RADIUS_DEFAULT;
  return Math.round(Math.min(PICKUP_RADIUS_MAX, Math.max(PICKUP_RADIUS_MIN, base)) * 100) / 100;
}
