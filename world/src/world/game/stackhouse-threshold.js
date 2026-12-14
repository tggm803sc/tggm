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
  const atLegacyStreetSpawn = !leaving && from.z >= 7.7 && from.z < outerZ && to.z < from.z;
  if (leaving ? !(from.z <= outerZ && to.z > outerZ)
              : !atLegacyStreetSpawn && !(from.z >= outerZ && to.z < outerZ)) return null;
  const seam = atLegacyStreetSpawn ? from.z : outerZ;
  const crossX = from.x + (to.x - from.x) * (seam - from.z) / (to.z - from.z);
  if (Math.abs(crossX) > halfWalk - radius || Math.abs(to.x) > halfWalk - radius) return null;
  // Never construct a prefab spawn, round the coordinates, or turn the actor.
  return leaving ? street : home;
}

/** Both regions use one short porch view near the outer walk. */
export function stackhousePorchCameraWeight(scene, x, z) {
  const {home,street,outerZ}=STACKHOUSE_FRONT;
  if ((scene!==home && scene!==street) || !Number.isFinite(x) || !Number.isFinite(z)) return 0;
  const edge=Math.max(Math.max(0,Math.abs(x)-1.7),Math.max(0,Math.abs(z-outerZ)-.55));
  const u=Math.min(1,edge/1.65);
  return 1-u*u*(3-2*u);
}
