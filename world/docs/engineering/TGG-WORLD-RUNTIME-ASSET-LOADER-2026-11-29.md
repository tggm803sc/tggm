# TGG World · Runtime Asset Loader v1 — integration map

**Date** 2026-11-29
**Branch** `recovery/tgg-graphics-studio-1deb130` (continues `348805f`, `3a9ba0c`)
**Contract** `docs/engineering/TGG-WORLD-ASSET-HANDOFF-CONTRACT-2026-11-28.md`
**Scope of this document** delivery recovery + verification, and a map of the World
runtime the loader has to plug into. No game code changed in this step.

---

## 1. Status

| Milestone step | State |
| --- | --- |
| 1. Inspect the World renderer, GLB loader, scene lifecycle, asset registry, save system | **done** — §4–§8 |
| 2. Locate or regenerate both certified package files | **done** — §2 |
| 3. Verify both through `world-import.mjs` and record them in the ledger | **done** — §3 |
| 4. Implement the runtime loader | **done — slice 1**, §11: `--unpack` + `src/world/game/asset-loader.js` |
| 5. Staging-only showcase scene | **done for the monolith**, §11: `asset-staging.js` + QA hooks |
| 6–8. Chain loading, distance switching, unload/reload | **done for the monolith**, measured in the browser, §11 |
| 9–10. Provenance in the staging record, rollback | **done — slice 2**, §12: digests in the record, durable import history, rollback to the ledger's `previous` |
| 11–12. Failure tests, proof in the browser runtime | failure paths **tested** (checksum, size, missing chain, unknown profile, unknown asset); the textured block is not yet mounted by the game |

Verifying a package is not loading it. Nothing in §2 or §3 has been rendered by
TGG World, and no World asset, save or district has been touched.

---

## 2. The two delivery files

Both are real packages built by the studio pipeline, written to
`artifacts/handoff/` (workspace only, gitignored):

| Asset | File | Bytes | package SHA-256 |
| --- | --- | --- | --- |
| Studio monolith `1.0.0` | `tgg.studio-monolith-1.0.0.tggworld.json` | 1,435,534 | `1ffc0e0641a2d5abd9f8ca0d1d7cb4bd25b6fb29c2fdf8d0b6a4fab3d208fc29` |
| Textured block `1.0.1` | `tgg.textured-block-1.0.1.tggworld.json` | 25,962,622 | `e1459d18f703aea11ce9cb415206757c39149d1299d08faf8b4480b1f3daf2ae` |

### Studio monolith 1.0.0 (untextured, built in Node)

Built by `node scripts/certify-handoff.mjs` from
`public/assets/studio/studio-monolith-source.glb`
(`8cd484249c07cad6312f86753f2b19157aaf65cf23be16fb4a7d277a63a94856`,
20,256 triangles, 9 files, 1,072,780 B of payload).

| Chain | Levels (distance → triangles, bytes) |
| --- | --- |
| `pc` | 0 m → 8,712 (198,408 B) · 14 m → 1,394 (35,824 B) · 32 m → 442 (15,584 B) · 70 m → 52 (6,788 B) |
| `android` | 0 m → 3,152 (75,604 B) · 9 m → 454 (15,268 B) · 22 m → 32 (5,812 B) |

Materials: painted steel, brushed trim, neon tube. No texture images.

### Textured block 1.0.1 (three PNGs, rebuilt in the browser)

Node cannot decode PNGs, so this package is built in the studio page by
`scripts/browser/certify-textured-block.js` — the same `processGLB` →
`buildLODChain` → `exportLODChain` → `buildPackage` path the studio card runs —
and handed back to the workspace as text. Source
`public/assets/studio/textured-block-source.glb`
(`acdd8f69fda0a4c3fbd60260b5596fa3828027dda6a6e8321507627525d4bd0d`, 1,913,876 B,
3,168 triangles, immutable), 12 files, 19,466,865 B of payload, 3 textures.

| Chain | Levels (distance → triangles, bytes) |
| --- | --- |
| `pc` | 0 m → 3,168 (2,326,704 B) · 14 m → 576 (2,266,800 B) · 32 m → 176 (2,258,016 B) · 70 m → 48 (2,255,188 B) |
| `android` | 0 m → 3,168 (1,472,316 B) · 9 m → 320 (1,408,496 B) · 22 m → 80 (1,403,184 B) |

| Texture | Dimensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| baseColor | 1024×1024 | 754,072 | `6be95345cbcf1d7060b15ba806c6dd1bad5a62c46ca263d6a343079e1e5dd692` |
| normal | 512×512 | 821,589 | `48603f2da05e3ee9f9c8fcc0c83f3768ef9c3fad22c8395ed8753b0529effafe` |
| metallicRoughness | 512×512 | 260,036 | `e079725136fecced1bbc88fe10175656c50044a9ee7443c13546ff77d9903a60` |

**Honest difference from the 2026-11-28 record.** The texture digests and every
triangle count match `docs/acceptance/TGG-WORLD-HANDOFF-2026-11-28.json` exactly,
but each GLB is 12–64 B smaller (optimized 2,326,588 B vs 2,326,608 B; `lod0`
2,326,704 B vs 2,326,764 B), so the package is 25,962,622 B rather than the
29,376,263 B of JSON it reported. That earlier package existed only in browser
memory and was never written to disk; the count cannot be reproduced from the
code at `HEAD`. This document and the acceptance record now describe the file
that actually exists. Version 1.0.1 is unchanged because the source is unchanged
and this is the first 1.0.1 package delivered to World.

---

## 3. Verification and ledger

`scripts/world-import.mjs` read both files; every run exited `0` with 10/10
checks. Both chains of both assets were verified:

```
node scripts/world-import.mjs artifacts/handoff/tgg.studio-monolith-1.0.0.tggworld.json --ledger artifacts/handoff/asset-ledger.json
node scripts/world-import.mjs artifacts/handoff/tgg.studio-monolith-1.0.0.tggworld.json --profile android
node scripts/world-import.mjs artifacts/handoff/tgg.textured-block-1.0.1.tggworld.json --ledger artifacts/handoff/asset-ledger.json
node scripts/world-import.mjs artifacts/handoff/tgg.textured-block-1.0.1.tggworld.json --profile android
```

`artifacts/handoff/asset-ledger.json` (`tgg.world.asset-ledger.v1`) now holds one
entry per asset id, `previous: null` for both because neither asset has a
successor yet:

| Asset | current | root | root SHA-256 | manifest SHA-256 |
| --- | --- | --- | --- | --- |
| `tgg.studio-monolith` | `1.0.0`, `pc`, 4 levels, 8,712 tris | `lod/pc/lod0.glb` | `d4d92b77528a3e64ac00b6148dee4658a2bdfcf614ff52c9ae41a4a594aa868c` | `e158be06e5a009d54c6b687a114ec3e9db2b771aa56cde11e07fd6761715d9aa` |
| `tgg.textured-block` | `1.0.1`, `pc`, 4 levels, 3,168 tris | `lod/pc/lod0.glb` | `dcded3da9a70415659acb445ac9805582432ee9c876b6f6e43d4d93ef38b6a24` | `04aca8b96bf891e6e06edcb2729c3674bebf85dcc6704b489143f99db9a872b5` |

The ledger records the profile each verification used. That is a *verification
choice*, not the asset's runtime configuration: both entries list
`availableProfiles: ["pc", "android"]`, and a World session picks the chain it
loads at mount time. Recording the same version twice with different bytes is
refused, so a rollback has to be a real version change.

---

## 4. The renderer — one, and it stays one

`src/world/game/engine.js`

- `createEngine({ container, profile, timeOfDay, onFrame })` (`:161`) owns the only
  `WebGLRenderer`, the `Scene`, the `PerspectiveCamera`, hemisphere/ambient/moon
  lights, the PMREM environment, and the optional `EffectComposer` (bloom).
- Quality is four profiles (`mobile-low`, `mobile-balanced`, `pc-high`,
  `pc-ultra`) with legacy aliases (`pc`, `mobile`, `tv`, `performance`) in
  `PERFORMANCE_PROFILES`. `activeProfile` is the *quality* id (`pc`, `mobile`,
  `tv`, `performance`), which is what `engine.profile` returns.
- Public surface (`:479`): `renderer, scene, camera, settings, profileId, profile,
  stats, timeOfDay, weather, adaptiveScale, renderInfo, graphics, applyProfile,
  applyTimeOfDay, applyHour, applyWeather, resize, stop, disposeScene(root)`.
- `disposeScene(root)` (`:556`) traverses and disposes geometry, materials and
  every texture-valued material field. This is the disposal path the loader must
  use, not a private copy of it.
- `renderer.info.autoReset = false`, so `renderInfo.calls/triangles/textures` are
  per-frame totals across all passes — the numbers a draw-call check should read.

**No loader may create a renderer, scene, camera or frame loop.** The loader gets
`engine.scene` (or a `THREE.Group` inside a scene root) and the existing
`disposeScene`.

## 5. Scene lifecycle

`src/world/game/session.js`

- `attachScene(sceneId)` (`:814`) builds exactly one scene root —
  `buildDistrict` / `buildStudio` / `buildAirport` / `buildInterior` — adds it to
  `engine.scene` (`:853`), then attaches traffic, the district cast and the studio
  showcase.
- `clearScene()` (`:289`) is the teardown: `districtCast.dispose()`,
  `studioShowcase.dispose()`, `traffic.dispose()`, then
  `engine.scene.remove(sceneInfo.root)` + `engine.disposeScene(sceneInfo.root)`.
- Any new mount must follow the same shape: attach under `sceneInfo.root`, expose
  `dispose()` that removes itself and disposes only what it owns, and be disposed
  in `clearScene` before the root's `disposeScene`.
- QA surface: `window.__TGG_WORLD__.session` exposes `debugShowcase(mode)`
  (`:3926`), `debugSetCastVisible`, `debugState`, `graphics()`. A loader needs the
  same kind of read-only hook (`debugAsset()`), because a claim of "loaded" must
  be measurable from outside the renderer.

## 6. What already loads GLBs (three paths, no registry)

| Path | File | Pattern |
| --- | --- | --- |
| Studio showcase | `src/world/game/studio-showcase.js` (`mountStudioShowcase :68`) | `fetch` → `GLTFLoader.parseAsync` → wrap in a `Group` → toggle source/optimized → `dispose()` (`:164`) disposes geometry, materials and textures |
| Authored characters | `src/world/game/characters.js` (`loadAuthoredCharacter :163`) | module-level promise `CACHE` per outfit, `SkeletonUtils.clone` per instance, shared clip library cache, per-outfit ground offset and clip calibration |
| Character LOD figure | `src/world/game/characters.js` (`createAuthoredFigure :206`) | `THREE.LOD` with three levels (`CHARACTER_LOD`): authored skinned mesh → instanced crowd proxy → empty |
| District cast | `src/world/game/district-cast.js` (`createDistrictCast :26`) | orchestration: load outfits, place walkers/hosts, `setBooked`, `animate`, `debug`, `dispose` |

There is **no asset registry** today: URLs are constants and each subsystem holds
its own cache. The ledger file is therefore the natural registry — produced by a
tool, not by the runtime — and the loader should read it rather than invent a
second one.

`src/graphics/lod.js` also exports `selectLODLevel` / `createLODSwitcher`, but
those belong to the studio preview. In the game, distance switching is
`THREE.LOD`, which the renderer updates during `render`. The loader should build
`THREE.LOD` from the package's own distances (0/14/32/70 pc, 0/9/22 android), so
switching is the renderer's real culling, not a distance test in a `tick()`.

## 7. Save system — nothing here may change

`src/world/save.js`

- `SAVE_FORMAT 'tgg-world-save'`, `SAVE_VERSION 1`, `SAVE_KEY
  'tgg-world:saves:v1'`, three slots, `slot.revision` write guard (`writeSave
  :138`).
- `validateSave` requires format, version, `profile.name`, `profile.careerId` and
  `progress.missionsCompleted`. A save written by an older build must still
  validate.
- `settings.profile` (`auto`/`mobile`/`pc`) and `settings.displayProfile` decide
  the engine profile in `main.js` → `createSession` → `engineProfileFor`.
- `world` holds the clock, venues, story flags, careers, bookings, garage. Asset
  provenance must not be added here: an asset version is not player progress, and
  putting it in the save would make a rollback look like a career edit.

**Decision for the loader:** the staging record (asset id, version, package and
manifest digests, selected profile, level count) lives with the mount and is
exposed through the QA hook. It is not written to a save slot. If it ever needs
persistence it gets its own storage key, so `validateSave` and every migration
stay untouched.

## 8. Defect found while mapping (fixed in slice 1)

`session.js:840`

```js
const showcaseProfile = engine.graphics?.mobile ? 'mobile' : 'pc';
mountStudioShowcase({ root: sceneInfo.root, profile: showcaseProfile });
```

`engine.graphics` (the getter at `engine.js:517`) has no `mobile` field — it
reports `profile`, `label`, `pixelRatio`, `shadows`, … but not `mobile`. So the
expression is always falsy and the showcase loads `studio-monolith-pc.glb` even
on a phone profile. The correct source is `engine.settings.mobile` (set by the
active quality profile) or `engine.profile === 'mobile'`.

This matters for the loader milestone: chain selection is exactly the thing being
built, and inheriting this line would mean "Android chain works" could be
demonstrated while the runtime was actually serving the PC chain. The fix belongs
with the loader's mount code, together with a check that reads back which chain
was mounted.

**Fixed in slice 1.** `chainForQuality(engine.profile)` is now the only mapping,
the showcase uses it too, and the staging record reports the quality profile, the
chain it produced and the root path that was loaded — so the selection is read
back rather than assumed. See §11.

## 9. Loader design (implemented in slice 1; as-built in §11)

Constraints from the brief: additive staging scene, no second renderer, registry
or save system, no district or gameplay replacement, and no claim of integration
beyond what the browser shows.

**Transport vs. serving.** A `.tggworld.json` package is a base64 transport
document (26 MB for one small block). The runtime should not parse it per session.
The CLI gains an `--unpack <dir>` step that re-verifies the package and writes the
real files plus the ledger to a served directory, e.g.

```
public/assets/world/
  asset-ledger.json                     ← the registry the loader reads
  tgg.studio-monolith/1.0.0/{source,optimized}.glb, lod/pc/lod0..3.glb, lod/android/lod0..2.glb
  tgg.textured-block/1.0.1/{…, textures/baseColor-0.png, textures/normal-1.png, textures/metallicRoughness-2.png}
```

**Runtime shape** — one new module, `src/world/game/asset-loader.js`:

1. `readLedger(url)` — fetch and shape-check `tgg.world.asset-ledger.v1`.
2. `loadWorldAsset({ entry, profile, root })` — fetch each level of the selected
   chain, check its `sha256` against the entry before it reaches the renderer,
   build `THREE.LOD` from the level distances, add it under `root`.
3. Returns a handle `{ container, record, levels, dispose() }` where `record` is
   the provenance: `assetId, version, profile, packageSha256, manifestSha256,
   rootSha256, levels, triangles, drawCalls`. `dispose()` removes the container
   and disposes geometry, materials and textures through `engine.disposeScene`.
4. A staging mount, `mountAssetStaging({ root, ledger, profile })`, places the two
   assets on the Neon Room forecourt beside — not instead of — the existing
   showcase, and refuses to double-mount (one container per `assetId@version`).
5. `session.debugAsset()` returns the staging record plus `renderer.info` deltas,
   so "loaded" is a measurement (meshes, materials, texture count and size,
   bounds, draw calls, active LOD level at a given camera distance).

**Rollback** — reading `previous` from the ledger and mounting that version is the
whole rollback; a save slot is never involved. Unload/reload is `dispose()` then
`loadWorldAsset()` again, and the "no duplicates" check is that the scene contains
exactly one container per asset key afterwards.

**Failure cases to prove with the staging scene** (item 11): corrupt level bytes
(digest mismatch → refuse, keep the scene intact), a missing texture (refuse the
level, do not fall back silently), an unsupported profile (no chain → refuse with
a reason), a failed fetch (warn, keep the district), and rollback to `previous`.

**Not in v1**: streaming, compression, per-device certification, Unreal.

---

## 10. Evidence

| Claim | Command / file |
| --- | --- |
| CLI tests: reference shape, exit codes, ledger, conflict | `node --test test/world-import.test.js` → 8/8 |
| Monolith verified, both chains | §3 commands, exit 0, 10/10 |
| Textured block rebuilt with real PNGs | `scripts/browser/certify-textured-block.js` in the studio page; 10/10; §2 digests |
| Delivery ledger | `artifacts/handoff/asset-ledger.json` |
| Measured record | `docs/acceptance/TGG-WORLD-ASSET-DELIVERY-2026-11-29.json` |
| Loader/staging tests (12): chain mapping, digest refusal, tamper, staging read-back | `test/world-asset-loader.test.js` |
| `--unpack` test: files, per-chain references, served ledger | `node --test test/world-import.test.js` |
| Slice 1 browser proof: chain selection, LOD switching, unload, save untouched | `docs/acceptance/TGG-WORLD-ASSET-STAGING-2026-11-29.json` |

---

## 11. Slice 1 — as built and measured

### 11.1 One command publishes a delivery

`node scripts/world-import.mjs <package> --unpack <dir>` verifies the package
first and only then writes. It refuses a package it cannot verify, so a tampered
file produces no directory at all.

```
public/assets/world/                     ← gitignored, served by the dev server
  asset-ledger.json                     ← the registry the runtime reads
  tgg.studio-monolith/1.0.0/
    source.glb  optimized.glb
    lod/pc/lod0..3.glb  lod/android/lod0..2.glb
    scene-ref.pc.json  scene-ref.android.json
  tgg.textured-block/1.0.1/
    …same shape, plus textures/*.png
```

`npm run world:unpack` unpacks both recorded deliveries. The base64 package stays
a transport document: it is decoded by the tool that verified it, never by the
running game.

### 11.2 The loader

`src/world/game/asset-loader.js`

- `chainForQuality(profile)` — the one mapping from a renderer quality profile to
  a delivered chain (`mobile*`/`performance` → `android`, `pc*`/`tv` → `pc`). An
  unknown id returns `null`, so the mount refuses instead of loading the other
  chain.
- `readWorldAssetLedger({ url, fetchImpl })` — shape-checks
  `tgg.world.asset-ledger.v1`. A missing, foreign or unreachable ledger reads as
  "nothing delivered".
- `loadAssetChain({ assetId, qualityProfile, chain, … })` — reads the ledger
  entry, fetches `scene-ref.<chain>.json`, then for every level checks the byte
  length *and* the SHA-256 before parsing, and builds a `THREE.LOD` from the
  reference's own distances. A refusal returns a named reason and disposes
  anything it had already parsed.

Refusals, all tested: `unsupported_profile`, `ledger_unreachable`, `ledger_format`,
`asset_not_delivered`, `chain_unavailable`, `reference_format`,
`reference_mismatch`, `reference_profile`, `reference_levels`, `level_unreachable`,
`level_size`, `checksum_mismatch`, `level_unreadable`, `level_resource_failed`,
`level_malformed`, `level_texture_failed`.

`level_resource_failed` is §14: a level whose own glTF asks the network for a
texture the server does not have. It parses fine — three answers a failed texture
with a null map — so the refusal is what stops a broken delivery reading as a
clean mount. `level_malformed` and `level_texture_failed` are §15: the same hole
for an image that is present but undecodable, and for a declaration that points
at something the file does not contain.

### 11.3 The staging mount and its QA hook

`src/world/game/asset-staging.js` mounts one asset into its own group under the
scene, a few metres in front of the player. It replaces a previous mount rather
than stacking one, and `clearScene()` disposes it with the cast and the showcase.

`window.__TGG_WORLD__.session`:

| Hook | Returns |
| --- | --- |
| `debugStageAsset({ assetId, chain })` | mounts (async) and returns the record |
| `debugStagingAsset()` | the record without remounting |
| `debugStagingDistance(meters)` | moves the asset to that distance and reports the selected level |
| `debugUnstageAsset()` | disposes the group and its GPU resources |

The record carries `qualityProfile`, `chain`, `chainSelectedBy`, the loaded
`root` and its digest, every level with `index`/`distance`/`path`/`bytes`/`sha256`,
resident `meshes`, `meshesDrawn`, `drawCalls`, `triangles`, `materials` with their
map slots and sizes, `textures` with real pixel sizes, `bounds`, the active LOD
level and the renderer's own `calls`/`triangles`/`geometries`/`textures`.

`meshes` counts every level in the graph; `meshesDrawn`, `drawCalls` and
`triangles` are measured on the selected level only. `inspectObject` counts a mesh
as visible from its own flag, and `THREE.LOD` hides a level through its parent
group — reporting one number for both would have overstated the draw calls.

### 11.4 Measured in the TGG World runtime

Airport scene, headless browser reporting a `mobile` quality profile:

| Claim | Measured |
| --- | --- |
| chain chosen by the quality profile | `qualityProfile: mobile` → `chain: android` → root `lod/android/lod0.glb` (3,152 tris) |
| the PC/Android mix-up is gone | the same page previously loaded the PC GLB for the showcase; the record now names the chain and its root |
| explicit chain request | `{ chain: 'pc' }` → `lod/pc/lod0.glb`, 4 levels, 8,712 tris |
| every level verified before parsing | 3/3 levels `verified: true` with the digests in the ledger |
| distance switching (android 0/9/22 m) | 4.05 m → LOD0 · 9.06 m → LOD1 · 14.1 m → LOD1 · 20.22 m → LOD1 · 36.24 m → LOD2 · 72.14 m → LOD2 |
| geometry | 9 meshes resident, 3 drawn, 3 draw calls, bounds 3.777 × 2.910 × 0.860 m |
| textures | monolith: none (untextured, correct). Block, same hook: 5 map slots at 512×512, +3 GPU textures |
| no duplicate mount | staging twice leaves 9 meshes, not 18 |
| unload leaves nothing behind | GPU geometries/textures 316/31 → 319/31 mounted → 316/31 after unstage |
| save untouched | `tgg-world-save` still validates; `world` has no asset or staging key |

Screenshots: `artifacts/world-staging/*.png` (workspace only).

### 11.5 Regenerating from a fresh workspace

The packages and the unpacked directory are both gitignored. A fresh clone
rebuilds them; nothing has to be restored from a backup.

```bash
npm ci                                   # three + vite from the lockfile
npm run world:deliver                    # monolith package, in Node
#   → artifacts/handoff/tgg.studio-monolith-1.0.0.tggworld.json
#   → and it refreshes public/assets/studio/handoff-report.json
# textured block: it has PNGs, so it is certified in the studio page (see below)
npm run world:unpack                     # verify + publish both, writes public/assets/world/
```

The textured block needs a browser because Node has no PNG decoder. With the dev
server running (`npm run dev`), open `/graphics.html` and run this in its console
or through browser automation:

```js
const { certifyTexturedBlock } = await import('/scripts/browser/certify-textured-block.js');
const built = await certifyTexturedBlock();   // built.text → artifacts/handoff/tgg.textured-block-1.0.1.tggworld.json
```

A browser session cannot write to the workspace, so the text has to come back to
the filesystem — that is what the certification run does, and why the reload
procedure is two steps rather than one. Once both packages are in
`artifacts/handoff/`, `npm run world:unpack` is the only command needed, and the
loader picks the result up with no code change.

To verify a delivery by hand at any point:

```bash
node scripts/world-import.mjs artifacts/handoff/tgg.studio-monolith-1.0.0.tggworld.json --profile android
```

### 11.6 Still open

- the textured block is loadable by the same code but is not yet part of the
  district staging scene (slice 2)
- rollback to a ledger `previous` version, and the corrupt-package / missing
  texture / failed-fetch demonstrations inside the game (slice 2)
- provenance lives in the mount record only; it is deliberately not persisted to
  a save slot
- the staging mount is additive and QA-driven; it is not part of any mission,
  district asset or save, and nothing here is Unreal-integrated

---

## 12. Slice 2 — textures, durable provenance, rollback

### 12.1 The record lists a finish once, not once per level

Three parses every LOD separately, so a four-level chain produced four copies of
each material in the read-back and would have produced four of each texture slot.
`distinctMaterials` and `distinctTextures` in `asset-staging.js` key on the finish
(name, type, colour, emissive, metalness, roughness, transparency, map slots and
sizes) and on the slot size, so the record states the finish rather than the
instances. The same read-back now also reports UVs:
`uvs: { meshes, channels, mappedMeshes, mappedWithoutUv }`. A textured delivery
whose meshes draw a map with no `uv` channel would render as flat colour, and
`mappedWithoutUv` is the number that catches it.

### 12.2 Two assets in one staging container

`session` keeps a `Map` of mounts keyed by asset id. `debugStageAsset` replaces
only that asset's mount, so the monolith and the block stand together;
`debugStagingAsset()` with no argument reports every mount, which is what proves
one container per asset rather than a stack. The block sits 4.5 m ahead and 2.8 m
beside the player at 1.6× scale; the monolith stays at 6 m.

### 12.3 A second delivery, so rollback has a target

A version with nothing behind it cannot demonstrate a rollback. `certify-handoff.mjs`
now takes `--version`, `--preset "material=presetId"` (repeatable) and `--report`,
so a finish pass is a new delivery rather than an edit:

| Delivery | Package bytes | Package SHA-256 |
| --- | --- | --- |
| monolith 1.0.0 (original)` | 1,435,534 | `1ffc0e0641a2d5abd9f8ca0d1d7cb4bd25b6fb29c2fdf8d0b6a4fab3d208fc29` |
| monolith 1.0.1 (finish pass) | 1,437,618 | `f132160aa919a4fba200ae88ab2d3fc8398e65f44e0f71db09a93a60d8357d7d` |
| textured block 1.0.1 | 25,962,622 | `e1459d18f703aea11ce9cb415206757c39149d1299d08faf8b4480b1f3daf2ae` |

The finish pass maps `painted steel → tgg-wet-asphalt`,
`brushed trim → tgg-brushed-aluminium`, `neon tube → tgg-neon-sign`. The source
GLB is untouched (`8cd48424…`, 20,256 triangles); the optimized export and both
chains are rebuilt with the new finish, so it is a real content change, not a
version label. `npm run world:deliver:finish` builds it and
`npm run world:unpack` publishes all three, in order, which leaves the ledger with
`current: 1.0.1` and `previous: 1.0.0` for the monolith.

The CLI also refuses a downgrade: delivering 1.0.0 over a recorded 1.0.1 fails
with "roll back in the runtime instead of re-delivering an older version", so a
rollback cannot quietly rewrite the registry.

### 12.4 Durable provenance, separate from the saves

`src/world/game/asset-history.js`, storage key `tgg-world:asset-history:v1`
(`tgg.world.asset-history.v1`). Per asset id it keeps `current`, `previous` and
`versions`, each entry carrying asset id, version, package SHA-256, manifest
SHA-256, the quality profile, the selected chain, the root path, the level count,
the result (`imported` / `rolled-back`) and a timestamp; plus a bounded `attempts`
list (20, newest first) that records refusals and conflicts.

- re-importing the same version, digest and chain changes nothing
- the same version with a different package digest is a conflict and is refused
- a refused mount is an attempt with a reason, never an imported version
- a rollback is recorded as `rolled-back`, and the version it left becomes the
  next rollback target

It never touches `tgg-world:saves:v1`. `validateSave` still passes and the save's
`world` carries no asset key, which is the point: asset production state and
player progress are different records.

### 12.5 Measured in the running game

PC profile, both assets staged together (`artifacts/world-staging/10-both-assets-pc.png`):

| | Monolith 1.0.1 | Textured block 1.0.1 |
| --- | --- | --- |
| chain / root | `pc` / `lod/pc/lod0.glb` | `pc` / `lod/pc/lod0.glb` |
| level count | 4 (0/14/32/70 m) | 4 (0/14/32/70 m) |
| materials, once each | 3 — `#14181d` wet asphalt, `#c8d0d8` aluminium, `#0d1016` + emissive `#37e6ff` neon | 1 — weathered concrete |
| texture slots | none | 5 — `map 1024×1024`, normal/roughness/metalness/ao `512×512` |
| UVs | `uv` on all meshes | `uv` on all meshes, `mappedWithoutUv: 0` |
| meshes resident / drawn | 12 / 3 | 4 / 1 |
| draw calls | 3 | 1 |
| triangles drawn | 8,712 | 3,168 |
| bounds (m) | 3.800 × 2.910 × 0.860 | 2.733 × 1.537 × 1.168 |

Profile switch, block re-staged on `mobile`: chain `android`, root
`lod/android/lod0.glb`, `map 512×512`, all five slots 512, 3 levels (0/9/22 m),
active LOD1 (320 triangles) at 11.42 m, 1 draw call, containers still 2.

Rollback (`debugRollbackAsset({ assetId: 'tgg.studio-monolith' })`): version
`1.0.0`, `selection: previous`, chain `pc`, and the materials return to the
original finish (`#6e737a` / `#aeb4bb` / `#9aa3ab`) — the swap is visible in the
record and in `artifacts/world-staging/11-after-rollback.png`. Containers stay at
2: one per asset, no stale copy of the version left behind.

Repeated lifecycle, same profile, three cycles of mount-both → unstage:

| | geometries | textures | containers |
| --- | --- | --- | --- |
| empty | 319 | 31 | 0 |
| mounted (each pass) | 323 | 34 | 2 |
| cleaned (pass 1, 2, 3) | 319 | 31 | 0 |

Regression: player still at `(14, -4)`, mission state unchanged, HUD intact, save
validates, `world` has no asset key, and staging containers never enter the
district or mission asset data.

### 12.6 Regenerating the three deliveries

```bash
npm ci
npm run world:deliver          # monolith 1.0.0
npm run world:deliver:finish   # monolith 1.0.1 (finish pass)
# textured block: certified in the studio page, see §11.5
npm run world:unpack           # 1.0.0 → 1.0.1 → block, which is the order that
                               # leaves previous: 1.0.0 in the ledger
```

### 12.7 Still open at the end of slice 2

- the failure paths (tampered package, missing texture, failed fetch) had only
automated tests, not a live refusal — closed in §13
- the version entry in the import history was rewritten by a later mount, so a
pc delivery mounted on android read as delivered android — closed in §13.2
- the delivery record in `docs/acceptance/TGG-WORLD-ASSET-DELIVERY-2026-11-29.json`
still described two deliveries — reconciled in §13.4

---

## 13. Slice 3 — failure certification, and facts that stop moving

### 13.1 What changed in the history

The slice 2 record put the mount on the version: `current` held the delivery
facts, and mounting the same version on the other chain overwrote `chain` and
`result`. That made the record answer "where is it now" when it should answer
"what was delivered". Now:

```js
state.assets[id] = {
  current:  { version, selection, chain, qualityProfile, result, at, import },  // the mount
  previous: { version, selection, chain, qualityProfile, at, import },          // what it replaced
  versions: [ { assetId, version, packageSha256, manifestSha256,
                qualityProfile, chain, root, levels, result, at } ],            // the delivery
}
```

`import` is the frozen delivery entry, written by the first successful mount and
never rewritten; `chain` beside it is the chain this mount actually used. The
result follows: a pc delivery mounted on android reads `current.chain: android`
with `current.import.chain: pc`, and rolling back to a version does not relabel
it `rolled-back` — the mount says that, the import does not. Documents written
before this change are promoted on read (their facts become `import`), so the
history a player already has is kept rather than dropped.

### 13.2 The three failures, in the running game

Each case was produced by `session.debugStageAsset` through the delivered ledger,
scene reference and LOD files, with only the served bytes or response changed —
no mock loader, no test double inside the game, no weakened check. The fixtures
come from `npm run world:qa:fixtures`, which reads the delivered block and writes
two doctored copies under `artifacts/`; `public/assets/world` is never altered.

| Case | What was served | Refusal | Containers | Scene scan | GPU before → after |
| --- | --- | --- | --- | --- | --- |
| Tampered package | block `lod0.glb` with one byte flipped, same length, reference untouched | `checksum_mismatch` — "hashes to 989c8adb869f… but the reference says dcded3da9a70…" | 0 | 0 | 310/31 → 310/31 |
| Missing texture | doctored `lod0.glb` **plus** a reference declaring that file's own digest and size, so integrity passes | `level_unreadable` — "LOD0: Cannot read properties of undefined (reading 'extensions')" | 0 | 0 | 310/31 → 310/31 |
| Failed fetch | `lod0.glb` request aborted (`net::ERR_FAILED`) | `level_unreachable` — "LOD0: Failed to fetch" | 0 | 0 | 310/31 → 310/31 |

The first is refused before any bytes reach the renderer; the other two are
refused while the renderer resolves a resource, and the loader disposes every
level it had already parsed. `debugStagingScan` walks the scene for staging
containers rather than trusting the mount map, and found none in any case. Each
is recorded in `attempts` as `rejected` with its reason and detail, and none
created a version entry.

Screenshots: `artifacts/world-staging/20-failure-tampered.png`,
`21-failure-missing-texture.png`, `22-failure-fetch.png` — all three show the
airport and HUD unchanged, with no asset attached.

### 13.3 Recovery, and what the record said afterwards

Nothing needed a reload. After unrouting, both assets staged on the same page:
pc 314/34 with the block's five slots at 1024, android 314/34 with the same slots
at 512 and LOD1 (320 triangles) at 11.42 m, rollback to 1.0.0 with the original
finish and containers still at 2, then unstage back to 310/31 with a scene scan
of 0. The ledger still read monolith `1.0.1` / previous `1.0.0` and block `1.0.1`
/ previous `null`: a refused mount cannot reach the delivery record.

The history after all three failures and the recovery, read back from the running
game with a cleared record:

- after a pc mount — facts `1.0.1 delivered pc imported`; current `mounted pc`
- after an android mount — facts unchanged; current `mounted android`
- after rolling back — facts for 1.0.1 *and* 1.0.0 still `delivered pc imported`;
  current `1.0.0 mounted pc rolled-back`; previous `1.0.1`

Screenshots: `23-recovered-both-assets.png`, `24-history-immutable-rollback.png`
(the 1.0.0 finish, grey and unlit, beside the textured block) and
`25-recovered-good-staging.png`.

### 13.4 Delivery record reconciled

The record at `docs/acceptance/TGG-WORLD-ASSET-DELIVERY-2026-11-29.json` says two
deliveries with `previous: null` for both, which was true when it was written.
The monolith finish pass added a third delivery and a `previous`, so the record
now carries a dated `reconciliation` entry rather than an edited claim: what it
said, what is true now, why, and which file is authoritative
(`public/assets/world/asset-ledger.json`, the one the runtime reads). Its digests
and sizes were not touched, and the slice 2 acceptance record gained a
`supersededBy` note where slice 3 changed the history shape.

### 13.5 Reproducing the failures

```bash
npm run world:qa:fixtures    # doctored copies under artifacts/world-staging/fixtures
npm run world:unpack         # the delivered assets the run stages
```

Then, with the game running at `world.html#debug`, intercept the matching URL in
the browser and call `session.debugStageAsset({ assetId })`. The refusal id and
message come back in `errors`; `debugStagingScan()` and
`graphics().memory` are the before/after proof, and `debugAssetHistory()` is the
record of the attempt.

### 13.6 Still open at the end of slice 3

- ~~the missing-texture case is a delivery whose GLB asks for a texture it does
  not contain; the block's GLBs embed their textures, so no texture request can
  404.~~ Closed in §14 with a delivery that references its texture by URI: the
  browser requests it and the server answers 404.
- no district, venue, vehicle, interior or character asset has been replaced;
  this is still staging only
- the rollback remains a version and appearance change: both monolith versions
  carry the same 8,712 / 3,152-triangle geometry

## 14. Slice 4 — the URI texture that really 404s

### 14.1 Fresh-eyes review

| Area | Verdict | Why |
| --- | --- | --- |
| `asset-loader.js` ledger, chain, refusal flow | keep | one SHA-256 per level at one trust boundary; the importer's re-hash is the producer's check, not a duplicate |
| `asset-loader.js` `defaultParse` | **fix** | it parsed with path `''`, so a relative texture URI resolved against the page, not the level; and three answers a failed texture with a null map, so a delivery missing its texture mounted with the finish silently absent. It now roots the parse at the level's directory and refuses a declared external image that failed, as `level_resource_failed` |
| `asset-staging.js` `record()`, dedupe, disposal | keep | the two traversals are the measurement (graph totals vs the level actually drawn); dedupe is per finish, not per instance; `dispose()` is idempotent and reports whether it ran |
| `asset-history.js` | **simplify** | `list()` and `forAsset()` each deep-copied the same record, and `list()` dropped the asset id, so two records could only be told apart by order. One `expose()` now feeds both |
| `world-import.mjs` ledger, unpack, downgrade guard | keep | one write path per directory, atomic ledger rename, and a conflict leaves the file alone |
| `vite.config.js` | **fix** | the dev SPA fallback answered a missing `assets/...` URL with index.html and HTTP 200 for any Accept carrying a wildcard — exactly what an `<img>` and a GLB fetch send. An absent file under `public/assets/` now 404s, as a static host and `vite preview` already do. Without it the browser evidence below would have been a 200 |
| tests | keep | loader, staging, history and import tests protect distinct behaviours; the new `world-asset-uri-texture.test.js` is the only one that goes through a real HTTP server |
| removals | none | `forAsset()` and `previous()` are used by the history tests and the rollback record; no dead module was found |

Nothing was refactored for line count. No district asset, mission, save slot or
Unreal file was touched.

### 14.2 A delivery that references its texture by URI

The delivered block's GLBs embed their images, so no texture request can fail.
`npm run world:qa:uri-texture` (`scripts/make-qa-uri-texture.mjs`) publishes the
other case:

- `tgg.qa.uri-texture@0.0.0-qa`, under `public/assets/world-qa/` with **its own
  `asset-ledger.json`**. The World ledger and `public/assets/world` are untouched.
- built with `buildPackage`, written to
  `artifacts/handoff/tgg.qa.uri-texture-0.0.0-qa.tggworld.json` (10,721 B,
  sha256 `07a29b36…`), then published by the same
  `scripts/world-import.mjs --unpack` the real deliveries use — exit 0.
- the level GLB (1,432 B, sha256 `c5f0dd64…`, identical on both chains) declares
  `images[0].uri = "../../textures/tgg-qa-missing-texture.png"` and carries **no
  image bytes**. The URI resolves from `lod/<chain>/` to
  `assets/world-qa/tgg.qa.uri-texture/0.0.0-qa/textures/tgg-qa-missing-texture.png`,
  which is neither packaged nor published.
- the manifest is valid and its checksums match every file it carries. It does
  not declare the texture because it does not carry it; the reference is visible
  only in the level's own glTF, which is why only a runtime request can catch it.

### 14.3 The request, the 404, and the refusal

Same browser session, `world.html#debug`, pc profile, before any staging:

| Request | Status | Type |
| --- | --- | --- |
| `…/0.0.0-qa/scene-ref.pc.json` | 200 | fetch |
| `…/0.0.0-qa/lod/pc/lod0.glb` | 200 | fetch |
| `…/0.0.0-qa/textures/tgg-qa-missing-texture.png` | **404** | fetch |

Console: `Failed to load resource: the server responded with a status of 404 ()`.

`session.debugStageAsset({ assetId: 'tgg.qa.uri-texture', base: 'assets/world-qa' })`
resolved to `{ mounted: false }` with

```json
{
  "id": "level_resource_failed",
  "message": "LOD0: external texture ../../textures/tgg-qa-missing-texture.png could not be loaded (https://…/assets/world-qa/tgg.qa.uri-texture/0.0.0-qa/textures/tgg-qa-missing-texture.png)",
  "resource": "https://…/assets/world-qa/tgg.qa.uri-texture/0.0.0-qa/textures/tgg-qa-missing-texture.png"
}
```

Counts, same measurement method and same session:

| | geometries | textures | draw calls | triangles | staging containers | scene scan |
| --- | --- | --- | --- | --- | --- | --- |
| before | 303 | 31 | 428 | 547,430 | 0 | 0 |
| after | 303 | 31 | 428 | 547,430 | 0 | 0 |

Screenshot: `artifacts/world-staging/26-uri-texture-404.png` — the airport and HUD
are unchanged and nothing is attached. The attempt is in `attempts` as
`rejected` / `level_resource_failed`; no version entry was created.

### 14.4 Recovery, same page, no reload

| Step | Profile | Containers | Scene scan | Geometries / textures | Detail |
| --- | --- | --- | --- | --- | --- |
| baseline | pc | 0 | 0 | 303 / 31 | |
| stage monolith 1.0.1 | pc | 1 | 1 | | `quality profile pc → pc`, 4 levels, 3 draw calls, 8,712 tris |
| stage block 1.0.1 | pc | 2 | 2 | 307 / 34 | 5 texture slots at 1024, `mappedWithoutUv: 0` |
| switch to mobile | mobile | 2 | 2 | 307 / 34 | remount reads `quality profile mobile → android` |
| android monolith | mobile | 2 | 2 | | LOD1 `lod/android/lod1.glb`, 454 tris at 12.48 m |
| android block | mobile | 2 | 2 | 307 / 34 | 5 slots at 512, LOD1 320 tris at 11.42 m |
| roll back monolith | mobile | 2 | 2 | 307 / 34 | 1.0.0, `#6e737a` / `#aeb4bb` / `#9aa3ab` |
| unstage both | mobile | 0 | 0 | **303 / 31** | calls 428, tris 547,430 — the exact baseline |

Screenshot: `artifacts/world-staging/27-uri-texture-recovery-both-assets.png` (the
glowing 1.0.1 monolith beside the textured block).

The import history after everything: monolith and block facts both still
`delivered pc imported` (1.0.1 and 1.0.0), `current` followed the mount to
android, and the rollback kept the record of what was delivered. Player at
`x 14, z -4`, `missionId null`, scene "The Runway" before and after the failure;
the save at `tgg-world:saves:v1` still validates as `tgg-world-save` and mentions
no asset.

### 14.5 Reproducing

```bash
npm run world:qa:uri-texture   # package → public/assets/world-qa, its own ledger
npm run world:unpack           # the real deliveries the recovery stages
node --test test/world-asset-uri-texture.test.js
```

The test generates the same delivery into a temp directory, serves it over a real
HTTP server, and drives the real loader: absent texture → `level_resource_failed`
with the requested URL and a 404; the same level with the PNG present → loads and
keeps the map. Node has no `<img>`, so the only shim is the image element the
browser provides, and it follows the real response.

### 14.6 Limits

- the QA panel is a two-triangle quad; it is not production content and it is not
  in the World ledger or the player save
- the dev-server 404 is a development-server correction; production static
  hosting already answers 404 for an absent file
- ~~an *embedded* image that fails to decode still reaches three's null-map path~~
  — closed in §15, which verifies every declared slot on the built material
- no district, venue, vehicle, interior or character asset has been replaced

## 15. The embedded image that does not decode

`GLTFLoader.loadTexture` ends in `.catch(() => null)`. When an image inside the
GLB will not decode, the texture resolves `null`, `assignTexture` returns without
setting `materialParams[mapName]`, and the parse resolves: the level mounts, the
checksum matches, the ledger is happy, and the material draws with the slot empty.
The old `defaultParse` only looked at `manager.itemError`, and only for the
external URIs the glTF declared, so nothing caught it.

### 15.1 What the loader checks now

1. **Malformed declarations, before parse.** `declaredTextureSlots(json)` reads
the material slots in `TEXTURE_SLOTS` (core: base colour, metallic roughness,
normal, occlusion, emissive; plus the `KHR_materials_*` slots three draws). Each
slot is followed to its texture, then to its image (`source`, or the
`KHR_texture_basisu` / `EXT_texture_webp` / `EXT_texture_avif` source), then to
its `bufferView`. A reference to a texture, image or bufferView the file does not
contain refuses the level as `level_malformed` before three sees it.
2. **Every declared slot, after parse.** `unresolvedTextureSlots` maps each built
`THREE.Material` back to its glTF index through `gltf.parser.associations`, and
requires every declared slot to be a `Texture` on **every** copy of that material
(`assignFinalMaterial` clones a material per primitive). A slot the level does not
declare is optional and is never a failure — glTF has no "required" flag, so
absence is a real choice — and an extension three does not implement leaves
nothing to compare, so it is skipped rather than guessed at.
3. **Two reasons, named separately.** A slot that failed after a network request
is `level_resource_failed` (unchanged, §14). A slot whose embedded or data-URI
image never decoded is `level_texture_failed`, with `texture: { material, slot,
properties, textureIndex, imageIndex, mimeType, reason }`; `reason` is `decode`
for an image that was present and would not decode, `load` for an external one
that failed without ever reporting on the manager.
4. **Disposal before the throw.** `defaultParse` calls `disposeLoaded(gltf.scene)`
as soon as a slot is missing, so the geometries, materials and textures three had
already built are released before the refusal leaves the function; `loadAssetChain`
still disposes any earlier level it had parsed.

### 15.2 Certified against the delivered block's own bytes

`test/world-asset-texture-slots.test.js` copies
`public/assets/world/tgg.textured-block/1.0.1/lod/pc/lod0.glb` — the file the game
serves — into a temp delivery, and rewrites only the scene reference's digest so
the copy is a legitimate signed delivery. The block declares one material,
`weathered concrete`, with `map`, `metalnessMap`/`roughnessMap`, `normalMap` and
`aoMap` over three embedded PNGs (512², 1024², 512²).

| Case | Bytes | Result |
|---|---|---|
| delivered, untouched | the shipped GLB | loads; all five properties are `Texture`s with a decoded image |
| normal image zeroed inside the binary chunk | same length, JSON chunk untouched, signature broken | `level_texture_failed` — "declares normalTexture (texture 2) but embedded image 2 image/png did not resolve into normalMap"; 1 material, ≥2 textures and 1 geometry disposed; nothing added to the scene |
| restored delivered bytes | the shipped GLB | loads again, `normalMap` present — same process, no reload |
| `textures[2].source` pointed past `images` | JSON re-encoded, binary chunk kept | `level_malformed` — "resolves to no image (source 7)" |

Node has no `<img>`, so the test installs the element a browser would provide: it
fetches `src` and decodes the PNG for real (signature, IHDR, concatenated IDAT,
exact inflate size for the header's dimensions). Corrupting the signature is
therefore an actual decode failure, not an injected error. No loader, ledger,
parse or refusal is faked, and the corrupt file still passes the size and SHA-256
check the delivery reference declares.

The delivered assets were also mounted in the running game on the same page:
the block staged on `pc` with `map 1024×1024`, `normalMap`, `roughnessMap`,
`metalnessMap` and `aoMap` at 512 (staging record: 5 textures, max 1024), then on
`mobile` as the `android` chain with the same five slots at 512. No refusal was
recorded for either, the staging scan found the one container, and unstaging
disposed it (`disposed: 1, mounted: 0`). In the same session the monolith still
staged and unstaged, and geometries returned 347 → 350 → 347 with textures
unchanged at 38. Screenshots: `artifacts/world-texture-slots/28-block-slots-pc.png`,
`29-block-textured-in-world.png`.

### 15.3 Reproducing

```bash
node --test test/world-asset-texture-slots.test.js
```

### 15.4 Limits

The check covers the slots three materialises for the material versions this
build draws. A GLB that declares a texture only inside an extension three does
not implement will not have that slot on the material either, so it is skipped
rather than refused; the same is true of a declared material no primitive uses.
No delivered asset changed: the block and monolith still load with all five slots
in the browser.
