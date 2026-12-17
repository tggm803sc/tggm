/** Roof volumes in world metres. Interior and rooftop can share X/Z but not Y. */
export function roofVolume(id, x, z, width, depth, ceiling, floor = 0) {
  return { id, minX: x - width / 2, maxX: x + width / 2,
    minZ: z - depth / 2, maxZ: z + depth / 2, minY: floor, maxY: ceiling };
}
export function validWeatherVolume(v) {
  return Boolean(v && typeof v.id === 'string' && v.id &&
    ['minX','maxX','minY','maxY','minZ','maxZ'].every(k => Number.isFinite(v[k])) &&
    v.minX < v.maxX && v.minY < v.maxY && v.minZ < v.maxZ);
}
/** Conservative segment bounding-box overlap: reject even a streak crossing
 * a roof boundary. A tiny over-rejection is preferable to rain through glass.
 * No per-drop allocations, no scene raycasts and no GPU pass.
 */
export function rainIntersectsRoof(ax, ay, az, bx, by, bz, volumes = []) {
  for (const v of volumes) {
    if (Math.max(ax,bx) >= v.minX && Math.min(ax,bx) <= v.maxX &&
        Math.max(ay,by) >= v.minY && Math.min(ay,by) <= v.maxY &&
        Math.max(az,bz) >= v.minZ && Math.min(az,bz) <= v.maxZ) return true;
  }
  return false;
}
/** Dedicated enclosed venue scenes stay dry. Mixed residential scenes use
 * their registered roof volumes so exterior rain remains visible.
 */
export function sceneRainAmount(sceneId, sceneInfo, rain, enabled = true) {
  if (!enabled || sceneInfo?.venue || sceneId === 'scene-studio') return 0;
  // Preserve the old safe behavior if a mixed scene fails to supply bounds.
  if (['scene-family-home','scene-apartments'].includes(sceneId) &&
      !sceneInfo?.weatherExclusions?.some(validWeatherVolume)) return 0;
  return Math.max(0, Math.min(1, Number(rain) || 0));
}
