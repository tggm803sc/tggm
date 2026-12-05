# Permanent asset placement — the plan

The delivery pipeline can now carry a verified asset from the Builder into a
running World session and stand it on the ground. That is a **staging** system:
the asset lives in the scene graph, in its own `tgg:world:placements:v1`
document, and nothing in the world treats it as part of the city.

This is the plan to make a placement permanent district content — with collision,
navigation and streaming — without turning the staging path into something a
player can accidentally break their career with.

## Where it stands today

| Layer | Status |
|---|---|
| Verify, deliver, persist (IndexedDB) | Done. Hash-checked on every mount. |
| Place / move / rotate / scale / replace / remove | Done, phone-reachable, self-tested. |
| Ground alignment and site bounds | Done. Base sits at `y = 0`; spots clamp to the scene footprint. |
| Wall rejection on placement | Done for the point of placement (`clearSpot`), not for the asset's own volume. |
| Minimap pin | Done — the same `drawMap` markers the mission uses. |
| Collision against the placed asset | **Not done.** The player walks through it. |
| Navigation (pedestrians, traffic, mission routing) | **Not done.** No obstacle, no navmesh contribution. |
| Streaming / LOD by distance in the district | **Not done beyond the asset's own LOD chain.** |
| Authoring by anyone but the player | **Not done.** No district manifest, no review step. |

## The split that has to stay

Two documents, two owners, one direction of dependency:

- **Career** (`tgg-world:saves:v1`) — cash, XP, missions, identity, rewards. It
  must never learn an asset id. Enforced today by a byte-identical before/after
  test across a full deliver/place/move/scale/remove run.
- **World layout** (`tgg:world:placements:v1`) — placements, and later the
  permanent district manifest. It may read the delivery ledger; nothing reads it
  from inside a save.

Permanent content adds a third: **the district manifest**, versioned and shipped
with the build, reviewed, and *not* editable at runtime. Player placements stay
in their own document and are applied on top.

## Phase A — collision (smallest permanent step)

1. A placement already knows its asset's measured `bounds` at mount time. Cache
   `{halfX, halfZ, height}` on the placement record when it is committed.
2. Add those boxes to the collider list the on-foot solver already uses
   (`sceneInfo.colliders` is a plain array of `{minX,maxX,minZ,maxZ}`).
   `resolveObstacles` and `resolveCameraCollision` need no change.
3. Keep the boxes out of `sceneInfo` itself — build one derived array per frame
   from `placements + colliders`, so a removed placement disappears immediately.
4. Test: walk into a placed cube and stop; walk through the gap beside it; the
   camera does not clip into it (this is the same solver that was just fixed for
   the studio's back wall).

Cost: about a day. Risk: low — it reuses the two solvers that already exist.

## Phase B — navigation

1. Pedestrians and traffic route on `sceneInfo.navGraph`. Permanent assets become
   **navmesh obstacles**: the cell-based graph drops or re-costs cells inside a
   placement's footprint, and a rebuild happens when the layout document changes.
2. Staging placements are excluded from the navmesh on purpose: an asset being
   moved must not re-path the entire street on every nudge. A placement becomes a
   navigation obstacle only when it is *committed* (a new `committedAt` field and
   an explicit "Make permanent" action, see Phase D).
3. Mission routing (`nearestNode`, `findPath`) then avoids it for free.

Cost: two to three days. Risk: medium — the nav graph build is shared with
mission beats, so it needs its own fixture test (a graph with one blocked cell
must still reach the far side by a detour).

## Phase C — streaming

1. The asset's own LOD chain already handles distance. What is missing is
   *scene* streaming: in the district, a placement 150 m away should not be a
   resident mesh.
2. Add a distance gate per placement (`visibleWithin`, default 90 m) that swaps
   the mounted container for a nothing-mount, with a hysteresis band so a player
   walking the boundary does not thrash mounts.
3. Keep the mount cheap to rebuild: the delivery fetch is in memory
   (`createDeliveryFetch`), so a remount is a parse, not a network round trip.
   Cache the parsed chain per `assetId@version` to make the second mount free.
4. Test: mount counts at three distances across a boundary sweep, and a
   round-trip that ends with exactly one mounted container per placement.

Cost: two days. Risk: medium — cache lifetime and disposal are where this leaks.

## Phase D — who may make it permanent

Player placements stay per-device. District content is shipped, so the flow is:

1. A player (or a designer) arranges a layout in staging.
2. **Export layout** writes a reviewed `.tgglayout.json`: placement list plus the
   ledger entries and hashes they refer to. No bytes, just references.
3. The build (`scripts/world-import.mjs`) refuses a layout whose assets are not in
   the shipped ledger, or whose hashes do not match the package it is importing.
4. Imported layouts live in the district manifest and are read-only at runtime;
   player placements still layer on top and can be cleared independently.

This keeps the "no unverified content in the city" rule while letting a player
propose something a human can ship.

## What is deliberately not in this plan

- Runtime editing of the district manifest. Shipping content is a build step.
- Asset deletion. A delivered asset that a permanent placement refers to must
  survive; the ledger keeps it, and the layout refuses to load without it.
- Multiplayer sync. Placements are per-device documents; the realtime layer is a
  separate decision with its own cost.

## Order of work

Collision first (it is the visible one), then streaming (it is the one that
protects frame time as the layout grows), then navigation (it changes behaviour
other systems already depend on), then the export/review path (it needs all three
to be trustworthy).
