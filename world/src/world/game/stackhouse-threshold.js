// The front leaf and its porch are one physical space. Only the outer walk
// changes simulation regions; both regions use the same metre coordinates.
export const STACKHOUSE_FRONT = Object.freeze({
  doorZ: 7.15, outerZ: 10.85, halfWalk: 2, radius: 0.42,
  home: 'scene-family-home', street: 'scene-neighborhood',
});

export function crossStackhouseWalk(sceneId, from, to, mode = 'foot') {
  const { home, street, outerZ, halfWalk, radius } = STACKHOUSE_FRONT;
  if (mode !== 'foot' || (sceneId !== home && sceneId !== street) ||
      ![from?.x, from?.z, to?.x, to?.z].every(Number.isFinite)) return null;
  const leaving = sceneId === home;
  // Equality on the start side also covers a stable checkpoint at the line.
  if (leaving ? !(from.z <= outerZ && to.z > outerZ)
              : !(from.z >= outerZ && to.z < outerZ)) return null;
  const crossX = from.x + (to.x - from.x) * (outerZ - from.z) / (to.z - from.z);
  if (Math.abs(crossX) > halfWalk - radius || Math.abs(to.x) > halfWalk - radius) return null;
  // Never construct a prefab spawn, round the coordinates, or turn the actor.
  return leaving ? street : home;
}
