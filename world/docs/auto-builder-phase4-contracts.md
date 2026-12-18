# Auto Builder Phase 4.0 — contracts, fixtures and opt-in boundaries

Baseline: `1b740b3` (Phase 3 review simplification). This phase is additive; it
does not alter the default generated city, the 17-stage queue, the 27-specialist
workflow, AUTO modes, recovery or the Phase 3 GLB/glTF Asset Lab.

## Regression fixture

`test/fixtures/phase4/project-types.json` is the unmodified `1b740b3` baseline
for all 13 project types. Each entry records the selected type/family/dimension/
quality, requirements, owned files, all 17 task definitions, the assigned team,
lead and independent reviewer. It deliberately contains no Phase 4 files.

`test/fixtures/phase4/phase4-additions.json` keeps the intentional Phase 4.0
additions separate. It lists the eight added immersive files, their owners and
the baseline file each one follows.

`test/builder-world.test.js` verifies both directions: removing the declared
additions from the current plan reproduces the baseline exactly, and applying
the additions to the baseline reproduces the current plan and file owners.

## World document v1

The generated `src/world-document.js` is the portable contract. A world has:

- `format: "tgg-world"` and `version: 1`;
- a name, 32-bit seed, creation and update timestamps;
- terrain `preset`, `seed`, `size`, `segments` and `height`; `terrain.seed`
  always mirrors the world seed so a terrain block is a complete sampling input;
- player spawn `x`, `z` and `yaw`;
- lighting preset/shadows, time hour/speed and weather;
- bounded `placements` with ids, kinds, positions and collision radius;
- separate `assets` references (id, kind, name, byte length, optional hash).

`normalizeWorldDocument` fills defaults and clamps ranges; `validateWorldDocument`
is strict for imports and saved records. The browser editor only saves validated
documents.

## Placement contract (Phase 4.1b, slice 1)

`placementBounds(world)` derives the legal area from the terrain: `±size / 2` on
x and z, and `0 … 60` on y (the sculptable height band), so a placement must
stay over the mesh and inside the band the surface can occupy. The ceiling is
not `terrain.height`: sculpting can raise the surface above the amplitude
setting.

`normalizePlacement(input, { index, world })` fills defaults (origin position,
scale 1, no rotation or collision radius) and clamps a placement into those
bounds. `validatePlacement(world, input, { index })` is strict and returns every
problem instead of rejecting at the first one:

- non-empty id that is unique within `world.placements`;
- a known `kind` from `PLACEMENT_KINDS`;
- finite `x`/`z` inside the terrain bounds, `y` inside the surface band, finite
  `rotationY` within ±4π, `scale` greater than 0 and at most 100, and
  `collisionRadius` from 0 to the terrain half-size;
- an asset reference for every kind except `road`. The reference must exist in
  `world.assets` and be a compatible kind: `building`/`vehicle`/`prop` accept
  `glb`/`gltf`, `character` accepts `character`/`glb`, `asset` accepts any, and
  `road` is procedural and needs none.

Placements reference assets by id only. GLB bytes live in the asset store and are
never written into the world JSON, so export/import round-trips metadata without
embedding binaries. `validateWorldDocument` runs the same placement checks, so a
saved or imported world cannot contain a placement the editor would refuse to
create.

## Placement operations (Phase 4.1b, slice 2)

`world-document.js` exposes the editor's placement operations: `addPlacement`,
`movePlacement`, `rotatePlacement`, `scalePlacement`, `duplicatePlacement` and
`deletePlacement`. Terrain presets and the surface sampler live in `terrain.js`,
which the document imports, so the dependency stays one-way. Each returns `{ ok: true, world, placement }` or
`{ ok: false, errors }`, never mutates the input document and leaves it byte-for-
byte unchanged on failure, so a rejected edit cannot half-apply.

- Existing placements keep their ids through move, rotate and scale; duplicates
  get a genuinely new id (`<id>-copy`, then `<id>-copy-2`, …) or a caller-supplied
  one that must still be unique.
- `addPlacement` and `movePlacement` place a placement on the rendered surface:
  `y` is replaced by `sampleTerrainSurface` at its x/z, so a new or moved
  placement cannot be saved under the terrain. Pass `{ snap: false }` to keep an
  explicitly supplied height; a height below the sampled surface is still
  rejected. Rotate and scale leave the height alone; `duplicatePlacement` snaps
  the copy onto the terrain at its offset position with the same `{ snap: false }`
  opt-out, so a duplicate cannot land buried in or floating over a slope.
- Operations fill omitted fields with defaults but validate submitted values.
  An out-of-bounds coordinate, invalid scale or string number is rejected rather
  than clamped; clamping stays inside `normalizePlacement` for stored data only.
- Every operation validates the resulting placement against the current world
  before returning it, so operations cannot produce a document that
  `validateWorldDocument` would refuse.
- `addPlacement` and `duplicatePlacement` refuse to exceed the 500-placement
  document limit, so the editor cannot build a world the store would reject.

## Terrain-aware spawning (Phase 4.1b, slice 3)

Everything that rests on the world reads the same sampled triangle:

- `spawnPoint(world, overrides)` returns the player spawn `{ x, y, z, yaw }` with
  `y` from `sampleTerrainSurface`, the surface `normal` and `slopeDegrees`, and an
  `orientation` whose quaternion maps local up onto that normal while turning by
  `yaw`. An out-of-bounds, non-finite or non-numeric spawn is an error, never a
  clamp, and `validateWorldDocument` rejects a stored player spawn outside the
  terrain.
- `alignPlacement(world, placement, { lift })` returns a copy of the placement
  with `y` from the same sampler, ready for `validatePlacement` and a placement
  operation. A placement and the spawn at the same x/z therefore share one
  height.
- `surfaceOrientation(normal, yaw)` is pure maths and reusable for characters,
  vehicles or props that should sit flush on a slope.

Player spawns are normalized into the terrain bounds as stored data, while
submitted spawns and placements are validated and rejected, keeping clamping and
validation separate.

## Storage design

`src/world-store.js` uses IndexedDB database `tgg-world` (version 1) with:

- `worlds` store keyed by the project slug, holding the complete versioned world;
- `assets` store keyed by `<project-slug>:<asset-id>`, holding binary bytes.

A localStorage fallback stores the same document JSON and base64 asset bytes for
browsers where IndexedDB is unavailable. The save result records the backend used
(`indexeddb` or `localstorage`). No world or asset leaves the browser.

After the first successful save, the lab calls `navigator.storage.persist()` once
through `requestPersistentStorage()` and shows the outcome in the panel footer as
`Persistent storage granted`, `Best-effort storage` or `Storage status
unavailable`. The request is advisory: it is not awaited, a decline or a missing
Storage API leaves the saved world untouched, and `getState().storage` records
`{ status, requested }`. Persistence lowers eviction risk; it is not a backup and
does not guarantee that a browser keeps site data forever.

A failed IndexedDB open (private mode, blocked upgrade) is not cached: the failed
promise is dropped so the next save or load retries, and the write still succeeds
through the localStorage fallback in the meantime. A successful connection is
reused for later transactions.

### Asset retention and cleanup

Assets are retained by reference, not by a stored counter: an asset survives
while any stored world lists it in its `assets` manifest or points at it from a
placement, across every world in the origin. `worldAssetReferences(document)`
returns that set for one document.

`findOrphanAssets()` scans all stored worlds and returns the unreferenced assets
as cleanup candidates without deleting anything. `pruneAssets()` re-runs the same
scan and then deletes the candidate binaries. It refuses to delete when any world
or asset record cannot be read, so a corrupt record or a failed IndexedDB read
cannot turn into data loss.

`save()` and `remove()` call the same cleanup after their own persistence step
succeeds, so a deleted placement or world releases only assets nothing else
references. Both accept `{ prune: false }` to skip cleanup, and report
`removedAssets` (or a `warning` when cleanup was skipped). Placements themselves
are document data: deleting one never deletes its asset binary while the world
manifest still lists it.

## Character boundary

`src/builder/contracts/character-document.js` validates the existing
`tgg-character` document (`format`, `version: 1`, params/pose/rig) without
importing app state. `createCharacterReference` creates the small world-side
reference that links a placement to a character asset id, clips and rig summary.

## Terrain

`src/terrain.js` is pure and deterministic: `heightAt`, `sampleTerrainSurface`,
`slopeAt`, `buildTerrainGrid` and `terrainStats` depend only on preset, seed,
size, segments and height. `src/terrain-mesh.js` is the Three.js adapter that
builds the mesh from the same grid. No randomness is used during rendering.

`heightAt` is the analytic heightfield used to generate grid vertices.
`sampleTerrainSurface` is the authoritative surface: it picks the drawn triangle
(`a-c-b` or `b-c-d`, split along the same diagonal as the index buffer) and
returns its interpolated height, face normal and plane slope. Placement, spawn,
prop and collision code must use it (directly or through `clampToTerrain` and
`slopeAt`) instead of differencing or re-implementing heights, so nothing can
drift off the visible mesh. Terrain settings resolve the seed from the terrain
block first and the world seed second; there is no implicit default-seed path
for a normalized world.

## Placement UI

`world-lab.html` exposes an asset palette built from `world.assets`, a GLB import
control, a placement list and a selected-placement inspector. GLB bytes are
stored once through `worldStore.saveAsset`; the world document keeps only the
asset reference, so saves and exports never carry model bytes.

The UI is a thin layer over the validated operations. PLACE calls `addPlacement`
at the rounded spawn (which snaps to `sampleTerrainSurface`), the inspector maps
X/Z to `movePlacement`, HEIGHT to `movePlacement` with `snap: false`, ROTATION to
`rotatePlacement` and SCALE to `scalePlacement`, and DUPLICATE/DELETE call
`duplicatePlacement`/`deletePlacement`. Selecting through the list or a canvas
click only changes UI state and never rewrites the world. Reloading a saved
world restores its placements, transforms and asset references; a model that
cannot be read reports `ASSET MISSING` instead of disappearing silently.

## Asset identity and references (Phase 4.1a)

Each imported model is identified by the SHA-256 of its bytes: `asset-store.js`
computes the hash in plain JavaScript (the same value on HTTPS and on a plain
HTTP LAN page, where `crypto.subtle` does not exist) and `assetEntryForBytes`
returns `{ id: "sha256-<hex>", kind, name, byteLength, hash }`. The asset id is
stable across imports and machines, and two imports of identical bytes share
one palette entry.

`addAssetReference(world, entry)` appends a reference only when the id is new,
so re-importing an asset cannot duplicate the manifest, and the store already
holds those exact bytes under the same content key.
`assetUsage(document)` reports every asset the document mentions with its
placement count, which the Asset palette shows as `N PLACED` or `UNUSED`; the
retention rule itself is unchanged — any manifest entry or placement reference
keeps the binary alive, including entries whose placements were deleted.

Asset Lab handoff: Asset Lab's PLACE IN WORLD writes a bundle under
`tgg-asset-world:<slug>`. World Lab's FROM ASSET LAB reads that bundle,
extracts the main GLB (`bundleMainBytes`) and registers it through the same
content-hash path, so the two labs share one asset identity without copying
bytes by hand.

## Terrain sculpting (Phase 4.1b)

Sculpting is stored as data, not baked vertices, so the terrain stays
deterministic and saveable:

- `terrain.sculpt = { version: 1, strokes: [{ id, brush, radius, strength, dabs: [{ x, z }] }] }`;
  the world document version remains 1 because the layer is optional and a
  reader that ignores it still sees the analytic terrain;
- brushes are `raise`, `lower` and `smooth`, radius 1–40 m, strength 0.05–1,
  at most 120 strokes and 128 dabs per stroke;
- `heightAt` replays the strokes over the analytic heightfield on the grid the
  mesh draws (memoized by the stroke list identity) and then interpolates the
  same triangles as `sampleTerrainSurface`, so placements, spawn and collision
  follow the sculpted surface; heights are clamped to the 0–60 m sculptable
  band, which is also the placement y ceiling;
- `addSculptStroke` validates a submitted stroke (brush, ranges, finite dabs
  inside the world, unique id) and returns a new world; `undoSculptStroke`
  removes the last stroke — one drag is one undo step — and
  `clearSculptStrokes` restores the analytic terrain.

In World Lab, SCULPT OFF/ON toggles sculpting on the viewport: a left-drag
raycasts the terrain, previews the growing stroke without touching the
document, and commits it on pointer up; orbit remains available on empty
space. UNDO and Ctrl/Cmd+Z undo the last stroke, CLEAR drops them all, and the
stroke count is shown in the panel. Sculpting does not move existing placements.

## Opt-in integration boundaries

- `world-lab.html` is a separate route, linked from the existing preview but
  never auto-opened.
- `preview.html` still starts the existing procedural city when no world is
  saved. Loading a saved world requires an explicit action in World Lab.
- The generated project is standalone; Phase 4 modules do not import root TGG
  application state.
- Existing generated workspaces are not rewritten by this change.
- No deployment, publishing, external provider calls or network asset storage
  are introduced.

## Evidence and limits

Verified in this slice: root contract/terrain/storage tests, generated fixture
tests, full root suite and production build (recorded at commit time). Browser
acceptance requires generating a new project and opening its World Lab route.
Physical Android/PWA, VR/AR and camera mocap remain hardware-gated and are not
claimed as verified by this document.
