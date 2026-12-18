# TGG Graphics Studio → TGG World · Asset Handoff Contract v1

**Date:** 2026-11-28
**Format id:** `tgg.asset.handoff.v1`
**Producer:** TGG Graphics Studio (`graphics.html`, `src/graphics/`)
**Consumer:** TGG World
**Status:** implemented and proven locally. **No Unreal project was modified and no asset was loaded into a TGG World scene.** `IMPORTED` means a World-side importer verified and staged the package; it does not mean the game rendered it.

The Studio and World stay separate products. This document is the only thing
between them: one JSON document, one manifest, one set of rules.

---

## 1. What is delivered

A delivery is a single JSON file:

```
tgg.textured-block-1.0.1.tggworld.json
```

It contains the manifest and every packaged file as base64:

```json
{
  "format": "tgg.asset.handoff.v1",
  "manifest": { "...": "see §4" },
  "files": [
    { "path": "source.glb", "role": "source", "bytes": 1913876, "sha256": "acdd8f69…", "base64": "…" }
  ]
}
```

Why one document instead of a zip: a World importer needs nothing but a JSON
parser and SHA-256. There is no archive library to trust, no partial extraction
to clean up, and the bytes a consumer validates are exactly the bytes it is
handed. `serialisePackage` / `deserialisePackage` round-trip it unchanged.

The package is content-addressed by construction: every file carries its own
SHA-256 and length in the manifest, and the manifest lists all of them.

## 2. Layout inside a package

| Path | Role | Notes |
| --- | --- | --- |
| `source.glb` | `source` | the immutable original; never rewritten by the Studio |
| `optimized.glb` | `optimized` | the export for the manifest's `targetProfile` |
| `lod/pc/lod0..3.glb` | `lod` | PC chain, level 0 is the optimized export |
| `lod/android/lod0..2.glb` | `lod` | Android chain, its own textures and budget |
| `textures/<slot>-<index>.png` | `texture` | extracted images, one per glTF image index |

Textures travel twice on purpose: inside each GLB (so a level is self-contained)
and as standalone PNGs (so a consumer can check image bytes and dimensions
without parsing a container).

## 3. Identity, versions, immutability

- `assetId` is a stable dotted id (`tgg.textured-block`). It never changes when
  the asset is re-exported.
- `version` is a semantic version (`1.0.1`). `HandoffHistory.nextVersion(id)`
  suggests the next patch version from the delivery history.
- **The source GLB is immutable.** The Studio never rewrites it; `source.sha256`
  is recorded in every delivery so a consumer can prove the original behind an
  optimized export.
- **Every optimization or export is a new version.** Building a package for an
  `assetId@version` that already exists in the history is refused with
  `duplicate_asset_version`; delivering different bytes under an existing key is
  refused with `delivery_conflict`. Nothing is overwritten, silently or
  otherwise.

## 4. Manifest

Required fields (`REQUIRED_MANIFEST_FIELDS`): `format`, `assetId`, `version`,
`createdAt`, `targetProfile`, `source`, `optimized`, `lod`, `files`, `totals`.

| Field | Type | Meaning |
| --- | --- | --- |
| `format` | string | `tgg.asset.handoff.v1` |
| `assetId` | string | stable asset id, non-empty |
| `version` | string | `major.minor.patch` |
| `name` | string | human label from the Studio |
| `createdAt` | ISO-8601 string | packaging time |
| `targetProfile` | `pc` \| `android` | profile the `optimized.glb` was exported for (`mobile` is accepted as an alias) |
| `producer` | object | product, tool, format version |
| `consumer` | object | product and the path of this contract |
| `source` | object | `path`, `sha256`, `bytes`, `triangles`, `meshes`, `drawCalls` |
| `optimized` | object | same fields plus `profile` |
| `lod.pc[]`, `lod.android[]` | arrays | `level`, `distance` (m), `path`, `sha256`, `bytes`, `triangles`, `drawCalls`, `meshes` |
| `textures[]` | array | `slot`, `path`, `imageIndex`, `width`, `height`, `bytes`, `sha256` |
| `materials[]` | array | `name`, `slots` (`baseColor`, `normal`, `metallicRoughness`, `occlusion` → image index) |
| `files[]` | array | `path`, `slot`, `role`, `bytes`, `sha256` for **every** packaged file |
| `totals` | object | `files`, `bytes`, `textures`, `lodLevels` |

Every number in the manifest is measured from the exported bytes:
`triangles`, `meshes` and `drawCalls` come from re-importing each GLB, texture
`width`/`height` from the PNG header, `bytes` from the buffer length. Nothing is
copied from a UI label.

Example (abridged, from the certified monolith delivery):

```json
{
  "format": "tgg.asset.handoff.v1",
  "assetId": "tgg.studio-monolith",
  "version": "1.0.0",
  "createdAt": "2026-11-28T23:43:33.842Z",
  "targetProfile": "pc",
  "source": { "path": "source.glb", "sha256": "8cd484249c07cad6…", "bytes": 521248, "triangles": 20256, "meshes": 12, "drawCalls": 12 },
  "optimized": { "path": "optimized.glb", "sha256": "db47a666b6987b1d…", "bytes": 198244, "triangles": 8712, "meshes": 3, "drawCalls": 3, "profile": "pc" },
  "lod": {
    "pc": [
      { "level": 0, "distance": 0, "path": "lod/pc/lod0.glb", "triangles": 8712, "bytes": 198408, "sha256": "…" },
      { "level": 1, "distance": 14, "path": "lod/pc/lod1.glb", "triangles": 1394, "bytes": 35824, "sha256": "…" },
      { "level": 2, "distance": 32, "path": "lod/pc/lod2.glb", "triangles": 442, "bytes": 15584, "sha256": "…" },
      { "level": 3, "distance": 70, "path": "lod/pc/lod3.glb", "triangles": 52, "bytes": 6788, "sha256": "…" }
    ],
    "android": [
      { "level": 0, "distance": 0, "triangles": 3152, "bytes": 75604 },
      { "level": 1, "distance": 9, "triangles": 454, "bytes": 15268 },
      { "level": 2, "distance": 22, "triangles": 32, "bytes": 5812 }
    ]
  },
  "totals": { "files": 9, "bytes": 1072780, "textures": 0, "lodLevels": 7 }
}
```

## 5. Lifecycle

```
DRAFT ──validate──▶ VALIDATING ──pass──▶ READY ──import──▶ IMPORTED
                        └────────fail────▶ REJECTED
```

| State | Meaning |
| --- | --- |
| `DRAFT` | files packaged and digested, nothing checked yet |
| `VALIDATING` | checks running |
| `READY` | every file and every reference verified; safe to deliver |
| `IMPORTED` | a World-side importer verified the delivered bytes and staged them |
| `REJECTED` | a check failed; the reasons are returned and no history record is written |

`transitionState` throws on any move the table does not allow (for example
`draft → imported` or `imported → ready`). A package cannot skip validation.

Re-importing the same package is idempotent and moves the existing delivery
`ready → imported`. Importing different bytes under a delivered `assetId@version`
is a `delivery_conflict`.

## 6. Validation

`validatePackage(pkg, { history })` returns `{ ok, state, checks, errors }` with
one `checks[]` entry per rule. A package becomes `READY` only when all pass.

| Check id | Fails when |
| --- | --- |
| `manifest_present` | no manifest |
| `manifest_fields` | a required field is missing, null or empty |
| `manifest_format` | format is not `tgg.asset.handoff.v1` |
| `profile_supported` | `targetProfile` is not `pc`/`android` |
| `file_digests` | a manifest file is absent or re-hashes to a different SHA-256 |
| `source_digest` | `source.glb` is missing or referenced by two digests |
| `glb_headers` | a payload does not open as a GLB with a JSON chunk |
| `lod_chains` | either chain is missing |
| `lod_order` | a chain's distance does not increase or a coarser level is heavier |
| `textures_packaged` | a declared texture is missing or its length disagrees |
| `materials_reference_textures` | materials reference texture slots but no image is packaged |
| `delivery_history` | the `assetId@version` is already delivered (producer-side) |

`errors[]` entries carry `id` and `message`; checksum failures name the file and
both digests. Additional error ids outside the check list: `package_json`
(unparseable document), `package_manifest` (no manifest), `checksum_mismatch`
(per-file), `duplicate_asset_version`, `delivery_conflict`.

## 7. Consumer procedure (TGG World)

```js
import { importPackage, HandoffHistory } from './graphics/handoff.js';

const history = new HandoffHistory();            // or your own storage
const result = await importPackage(text, { history });

if (!result.ok) {
  // result.state === 'rejected'; result.errors[0].id says why
  return;
}
const { manifest } = result;                     // verified
// manifest.lod.pc[0] → lod/pc/lod0.glb, manifest.textures[], manifest.materials[]
```

The same verification ships as a command that prints the scene reference instead
of loading anything:

```
node scripts/world-import.mjs <package>.tggworld.json [--profile pc|android] [--ledger <file>] [--json]
```

Exit `0` means every digest verified; `1` means the package was rejected (the
reasons go to stderr); `2` means the file or the arguments were unusable. The
reference is `tgg.world.scene-ref.v1`: `key`, `profile`, `scene.root`, the ordered
`levels` with their distances, triangles and digests, `textures`, `materials`, and
`provenance` (manifest and package digests, file count, bytes, checks passed).
Nothing is written, loaded or replaced.

`--ledger <file>` is the one opt-in write. It records the verified delivery in a
`tgg.world.asset-ledger.v1` document:

```json
{
  "format": "tgg.world.asset-ledger.v1",
  "assets": {
    "tgg.studio-monolith": {
      "current": { "version": "1.0.1", "profile": "pc", "root": "lod/pc/lod0.glb", "levels": 4,
                   "packageSha256": "…", "manifestSha256": "…", "recordedAt": "…" },
      "previous": { "version": "1.0.0", "…": "the entry this one replaced, or null" }
    }
  }
}
```

One entry per asset id: the new delivery becomes `current` and the version it
replaces is kept as `previous`, which is what a rollback needs. Recording the
same version and bytes twice changes nothing; the same version with different
bytes is refused as a ledger conflict and the file is left untouched. A ledger
is written to a temporary file and renamed, so a failed write cannot leave a
half-updated ledger. The `profile` recorded is the chain the verification used.

A consumer that only wants one file can skip the package wrapper:
`deserialisePackage(text)` returns `{ ok, manifest, files }` with
`files[].buffer` as a `Uint8Array`, then `validatePackage` re-checks the digests.
That is the file-based import path; there is no network endpoint in v1.

What a consumer must not do:

- do not write a package over an existing World asset; keep both and switch the
  scene's reference by `assetId@version`
- do not trust a manifest value it can measure itself (triangles, meshes,
  texture size, byte length) — measure it from the buffer
- do not treat `IMPORTED` as "in the game": it is "verified and staged"

## 8. Producer procedure (TGG Graphics Studio)

The Studio's **World handoff** card in `graphics.html`:

1. load the source GLB; `source.glb` is kept byte-for-byte
2. *Build package (both chains)* — exports the current profile's optimized GLB
   and both LOD chains (PC and Mobile/Android), hashes every file and builds the
   manifest (`DRAFT`)
3. *Validate & mark ready* — runs every check; on success the delivery is
   recorded (`READY`) with its version, digests and totals
4. *Download package* — writes `<assetId>-<version>.tggworld.json`
5. *Preview chain* — renders the re-imported levels of either chain for
   inspection, with a PC vs Android comparison table
6. *Import a delivered package* — runs the consumer path on a chosen file and
   moves the delivery to `IMPORTED` (or `REJECTED`)

The delivery history stores metadata and digests only, never payloads, so it
cannot grow into a second copy of the asset library.

## 9. Profiles and LOD distances

| Profile | Levels | Switch distances (m) | Texture cap |
| --- | --- | --- | --- |
| `pc` | 4 | 0, 14, 32, 70 | 1024 |
| `android` (`mobile` alias) | 3 | 0, 9, 22 | 512 |

Level 0 is the optimized export. Each later level is a clone whose static meshes
are collapsed on a grid sized from the mesh's mean triangle edge length; skinned,
instanced and morph-target meshes are preserved and counted, and a fully
collapsed mesh becomes a 12-triangle proxy so a coarser level is never heavier.

## 10. Guarantees and non-goals

Guarantees: source preserved; every delivery digest-verified; chain ordering
enforced; no silent overwrite of an existing World asset; deterministic manifest
from measured bytes.

Not in v1: Unreal import or uasset generation, a hosted transfer endpoint,
package signing, streaming in-engine, per-platform device certification. The
`android` profile is a budget, not a device certification.

## 11. Local proof

| Evidence | Where |
| --- | --- |
| Handoff contract tests (15) | `test/graphics-handoff.test.js` |
| CLI certification: build → validate → write → re-import, monolith | `node scripts/certify-handoff.mjs` → `public/assets/studio/handoff-report.json` |
| Browser certification: textured block, both chains, ready, import, tamper rejection | `docs/acceptance/TGG-WORLD-HANDOFF-2026-11-28.json` |
| Textured block package rebuilt on demand in the studio page (Node cannot decode its PNGs) | `scripts/browser/certify-textured-block.js` |
| World-side import CLI: verified package, tampered package, wrong profile | `scripts/world-import.mjs` |
| CLI tests: reference shape, exit codes, ledger record/rollback/conflict | `test/world-import.test.js` |
| Both deliveries verified and recorded in a ledger, plus the World runtime map | `docs/acceptance/TGG-WORLD-ASSET-DELIVERY-2026-11-29.json`, `docs/engineering/TGG-WORLD-RUNTIME-ASSET-LOADER-2026-11-29.md` |
| Measured LOD exports | `public/assets/studio/lod-report.json`, `docs/acceptance/TGG-GRAPHICS-LOD-2026-11-28.json` |
