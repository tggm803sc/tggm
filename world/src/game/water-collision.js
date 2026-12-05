/**
 * Water-plane collision metadata (W5-42).
 *
 * Water is not a walkable floor; the export manifest records the plane height
 * and opacity so a host or future controller can apply buoyancy or a swim
 * volume without guessing from the environment palette.
 */
export const WATER_COLLISION_VERSION = 1;

export function waterCollisionRecord(environment = {}) {
  const water = environment?.water;
  if (!water?.enabled) {
    return { version: WATER_COLLISION_VERSION, enabled: false, height: null, opacity: null };
  }
  const height = Number(water.height);
  const opacity = Number(water.opacity);
  return {
    version: WATER_COLLISION_VERSION,
    enabled: true,
    height: Number.isFinite(height) ? Number(height.toFixed(3)) : null,
    opacity: Number.isFinite(opacity) ? Math.max(0, Math.min(1, Number(opacity.toFixed(3)))) : null,
  };
}
