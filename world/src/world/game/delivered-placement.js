/**
 * TGG World — a delivered asset becomes a placement, not a staged mount.
 *
 * A staged mount lives in the session's staging map: it exists for the frame it
 * was made in, it is never saved, and the next scene drops it. So a Builder
 * delivery used to appear, then quietly disappear on the next reload. The fix
 * (ledger A-18) is that a delivery is also a *record* — a placement in the
 * layout document, in its own storage key, with the package's hashes in its
 * provenance — and the placement is what mounts it.
 *
 * This module is that decision, taken out of `session.js` so it can be measured
 * headlessly. The session injects its own aim/clear-floor/store/mount hooks; the
 * rules here are the ones a test pins:
 *
 *  - a successful delivery leaves exactly one placement, saved, pinned to the
 *    delivered version, carrying the package hash;
 *  - a record that cannot mount is removed and saved away again, not left as a
 *    phantom in the layout, and the asset is staged instead;
 *  - a delivery whose bytes never verified writes nothing at all.
 */


/** Where `placementFromPlayer` aims when the caller asks for no placement. */
export const DELIVERY_AIM_DISTANCE = 6;
export const DELIVERY_SCALE_RANGE = Object.freeze([0.05, 20]);

function outcome(extra) {
  return {
    delivered: true,
    placed: false,
    placement: null,
    state: extra.state ?? null,
    assetId: extra.assetId ?? null,
    version: extra.version ?? null,
    license: extra.license ?? null,
    ...extra,
  };
}

/**
 * Publish a package and place it.
 *
 * `hooks` is the session:
 *   `deliver(text)`                     verify + record the package
 *   `persistDelivery()`                 save the delivery document (awaited)
 *   `currentDelivery()`                 the live delivery (after `deliver`)
 *   `aim(placement)`                    where the object should land
 *   `clearFloor(spot)`                  walk a blocked spot back to open floor
 *   `bounds()`                          the placement footprint, or null
 *   `place(state, draft)`               add one placement → `addPlacement` result
 *   `remove(state, id)`                 drop one placement → `removePlacement` result
 *   `save(state)`                       persist the layout
 *   `mount(placement)`                  mount one placement → `{ ok, record? }`
 *   `stage(input)`                      the staging fallback → `{ mounted, ... }`
 */
export async function placeDeliveredPackage(text, placement, hooks) {
  const delivered = await hooks.deliver(text);
  await hooks.persistDelivery?.();
  if (!delivered.ok) {
    return {
      ok: false,
      delivered: false,
      placed: false,
      placement: null,
      state: delivered.state ?? null,
      errors: delivered.errors,
      license: delivered.license ?? null,
    };
  }

  const aim = placement
    ? { scale: 1, heading: 0, ...placement }
    : hooks.aim(DELIVERY_AIM_DISTANCE);
  const spot = hooks.clearFloor(aim);
  // The digests live on the delivered record (`delivery.ledger.assets[id].current`),
  // not on the delivery result itself: a placement that claims a package hash
  // must take it from where the verifier wrote it.
  const record = delivered.delivery?.ledger?.assets?.[delivered.assetId]?.current || {};
  const before = hooks.state();

  if (spot.blocked) {
    const staged = await hooks.stage(delivered);
    return outcome({
      ok: staged.mounted !== false,
      state: delivered.state,
      assetId: delivered.assetId,
      version: delivered.version,
      license: delivered.license,
      placementError: 'There is no clear floor in front of you. Turn around or step back, then deliver it again.',
      ...staged,
    });
  }

  const added = hooks.place(before, {
    assetId: delivered.assetId,
    version: delivered.version,
    x: spot.x,
    z: spot.z,
    heading: spot.heading ?? aim.heading ?? 0,
    scale: Math.max(DELIVERY_SCALE_RANGE[0], Math.min(DELIVERY_SCALE_RANGE[1], Number(aim.scale) || 1)),
    provenance: {
      packageSha256: record.packageSha256 ?? null,
      manifestSha256: record.manifestSha256 ?? null,
    },
  });

  if (added.ok) {
    hooks.set(added.state);
    hooks.save(added.state);
    const mounted = await hooks.mount(added.placement);
    if (mounted?.ok) {
      return outcome({
        ok: true,
        placed: true,
        state: delivered.state,
        assetId: delivered.assetId,
        version: delivered.version,
        license: delivered.license,
        placement: added.placement,
        ...mounted,
      });
    }
    // A placement is only a record until its mount succeeds. One that could not
    // mount goes away again rather than leaving a row that stands for nothing.
    const removed = hooks.remove(added.state, added.placement.id);
    hooks.set(removed.state);
    hooks.save(removed.state);
  }

  const staged = await hooks.stage(delivered);
  return outcome({
    ok: staged.mounted !== false,
    state: delivered.state,
    assetId: delivered.assetId,
    version: delivered.version,
    license: delivered.license,
    placementError: added.ok ? 'mount_failed' : added.message,
    ...staged,
  });
}
