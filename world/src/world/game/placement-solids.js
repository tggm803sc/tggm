/**
 * Solid geometry for placed assets.
 *
 * A delivered asset is staging content: it is mounted, moved, replaced and
 * removed independently of the city, so it never joins `sceneInfo.colliders`.
 * These helpers turn a mounted asset's world bounding box into one collider and
 * merge those with the scene's own, which makes a placement solid without
 * making the staging layout part of the world plan.
 */

/** A collider for one mounted asset, or null when it has no measurable volume. */
export function placementCollider(box, id) {
  const minX = Number(box?.min?.x);
  const maxX = Number(box?.max?.x);
  const minZ = Number(box?.min?.z);
  const maxZ = Number(box?.max?.z);
  const top = Number(box?.max?.y);
  if (![minX, maxX, minZ, maxZ, top].every(Number.isFinite)) return null;
  if (maxX - minX < 0.02 || maxZ - minZ < 0.02) return null;
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    // The height the box reaches, so the follow camera is allowed to look over
    // a low asset instead of being dragged in front of it.
    top: Math.max(top, 0.2),
    tag: `placement-${id}`,
  };
}

/** The scene's own colliders plus every placed asset's, or the scene's alone. */
export function mergeColliders(base, extra) {
  const list = extra ? [...extra].filter(Boolean) : [];
  if (!list.length) return base || [];
  return [...(base || []), ...list];
}
