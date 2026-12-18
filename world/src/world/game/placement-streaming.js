/**
 * Streaming for placed assets, as a pure plan.
 *
 * A placement record is the durable thing: it lives in the layout document with
 * its transform, its asset id and the version it was pinned to, and it survives
 * a scene change, a reload and a district transition. A *mount* is the expensive
 * thing: parsed geometry, materials and textures sitting in the scene. Phase B
 * keeps the first and releases the second when it is far away.
 *
 * Two distances, not one: a mount appears inside `STREAM_IN` and is only
 * released past `STREAM_OUT`, so standing on the boundary does not thrash the
 * parser every frame.
 */

/** Metres at which an unmounted placement is brought back into the scene. */
export const STREAM_IN = 90;
/** Metres past which a mounted placement releases its render resources. */
export const STREAM_OUT = 115;

/** Seconds a failed mount waits before it is tried again. */
export const MOUNT_RETRY_AFTER = 30;

/** Distance from a player position to a placement, in metres. */
export function placementDistance(placement, position) {
  const x = Number(placement?.x);
  const z = Number(placement?.z);
  const px = Number(position?.x);
  const pz = Number(position?.z);
  if (![x, z, px, pz].every(Number.isFinite)) return Infinity;
  return Math.hypot(x - px, z - pz);
}

/**
 * Should this placement hold a mount right now?
 *
 * `mounted` is what makes it sticky: a mounted asset stays mounted until it is
 * past the far distance, and an unmounted one only comes back inside the near
 * one.
 */
export function shouldStream({
  distance,
  mounted,
  mountWithin = STREAM_IN,
  unmountWithin = STREAM_OUT,
}) {
  if (!Number.isFinite(distance)) return false;
  return mounted ? distance <= unmountWithin : distance <= mountWithin;
}

/**
 * What to mount and what to release, given where the player is and what is
 * currently mounted. Pure: no scene, no storage, no async.
 */
export function streamPlan(placements = [], position = {}, mountedIds = new Set(), {
  mountWithin = STREAM_IN,
  unmountWithin = STREAM_OUT,
} = {}) {
  const mounted = mountedIds instanceof Set ? mountedIds : new Set(mountedIds);
  const toMount = [];
  const toUnmount = [];
  const seen = new Set();
  for (const placement of placements || []) {
    if (!placement?.id) continue;
    seen.add(placement.id);
    const distance = placementDistance(placement, position);
    const isMounted = mounted.has(placement.id);
    const keep = shouldStream({ distance, mounted: isMounted, mountWithin, unmountWithin });
    if (keep && !isMounted) toMount.push({ id: placement.id, distance });
    else if (!keep && isMounted) toUnmount.push(placement.id);
  }
  // A mount with no record behind it is a leak, not a placement: release it.
  for (const id of mounted) {
    if (!seen.has(id)) toUnmount.push(id);
  }
  toMount.sort((left, right) => left.distance - right.distance);
  return { toMount: toMount.map(({ id }) => id), toUnmount };
}

/**
 * One line a player can read when a placed asset will not mount.
 *
 * A streamed mount used to fail into an empty `catch`: the asset was simply not
 * there, and nothing said why. The reason is carried through instead, with the
 * asset id, because "something failed" is not something a player can act on.
 */
export function mountFailureMessage(assetId, errors) {
  const first = Array.isArray(errors) ? errors[0] : errors;
  const reason = first?.message || first?.code || first?.id || 'no reason reported';
  return `Placed asset ${assetId || 'unknown'} did not mount: ${reason}`;
}

/**
 * Should a placement whose last mount failed be tried again now?
 *
 * Streaming runs several times a second. Retrying there would hammer the
 * delivery fetch and bury the failure under its own noise, so a failure is
 * sticky and waits out `retryAfter`. An attempt time we do not know is not
 * treated as "long ago": better to stay quiet than to spin.
 */
export function shouldRetryMount({
  failures = 0,
  sinceAttempt = Infinity,
  retryAfter = MOUNT_RETRY_AFTER,
} = {}) {
  if (failures <= 0) return true;
  if (!Number.isFinite(sinceAttempt)) return false;
  return sinceAttempt >= retryAfter;
}
