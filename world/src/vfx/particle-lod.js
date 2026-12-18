/**
 * Particle system LOD (W3-21).
 *
 * The shader still animates every vertex, but distant systems draw fewer points
 * through a draw range. The near tier is unscaled; mid and far keep 60% and 25%
 * with a floor of 16 points so a system never disappears entirely.
 */
export const PARTICLE_LOD_MIN = 16;
export const PARTICLE_LOD_TIERS = Object.freeze([
  Object.freeze({ maxDistance: 12, factor: 1, label: 'near' }),
  Object.freeze({ maxDistance: 28, factor: 0.6, label: 'mid' }),
  Object.freeze({ maxDistance: Infinity, factor: 0.25, label: 'far' }),
]);

export function particleLodFor(distance, baseCount) {
  const total = Math.max(1, Math.floor(Number(baseCount) || 0));
  const d = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  const tier = PARTICLE_LOD_TIERS.find((entry) => d <= entry.maxDistance) || PARTICLE_LOD_TIERS[2];
  const floor = Math.min(PARTICLE_LOD_MIN, total);
  return {
    tier: tier.label,
    factor: tier.factor,
    distance: Number(d.toFixed(2)),
    count: Math.max(floor, Math.round(total * tier.factor)),
  };
}

/** Set a system's draw range from its world-space distance to the camera. */
export function applyParticleLod(points, cameraPosition) {
  const base = points?.userData?.vfx?.count || points?.geometry?.attributes?.position?.count;
  if (!base || typeof points.geometry?.setDrawRange !== 'function') return null;
  points.updateWorldMatrix(true, false);
  const e = points.matrixWorld.elements;
  const dx = e[12] - (cameraPosition?.x || 0);
  const dy = e[13] - (cameraPosition?.y || 0);
  const dz = e[14] - (cameraPosition?.z || 0);
  const lod = particleLodFor(Math.hypot(dx, dy, dz), base);
  points.geometry.setDrawRange(0, lod.count);
  points.userData.vfx.lod = lod;
  return lod;
}
