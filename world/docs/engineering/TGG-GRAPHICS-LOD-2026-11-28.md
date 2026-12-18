# TGG Graphics Studio — LOD milestone

**Date:** 2026-11-28
**Baseline:** `1deb130` (the recovered studio, texture certification included)
**Code:** `0677dee` — 8 files, +1,416 / −32
**Record:** `docs/acceptance/TGG-GRAPHICS-LOD-2026-11-28.json`

## Scope

Resume the studio from `1deb130` and add the missing LOD stage: generation,
distance-based switching, PBR/ORM handling and per-device profiles, verified
against the studio's real GLB assets. TGG Cloud is parked at `e9c917f` and is not
touched by this work.

## What was built

| File | Role |
| --- | --- |
| `src/graphics/lod.js` | `LOD_PROFILES` (pc, android), `buildLODChain`, `selectLODLevel`, `createLODSwitcher`, `meanEdgeLength`, `levelCell`, `lodTable`, `lodReduction` |
| `src/graphics/optimize.js` | `planTextureBudget` groups material slots by the image they share, so glTF ORM is resized once and `aoMap`/`roughnessMap`/`metalnessMap` all receive the same texture; `simplifyGeometry` gained an explicit `fallback: 'empty'` for callers that would rather substitute a proxy |
| `src/graphics/pipeline.js` | `exportLODChain` writes each level as a GLB, validates it and re-imports it |
| `src/graphics-app.js` | LOD card: generate, level table (distance, triangles, draws, GLB size, validation, saved %), distance slider, and a viewport that shows the **re-imported** exports |
| `test/graphics-lod.test.js` | 12 tests: ordering, UV/material preservation, protected meshes, thresholds, switching, export/re-import, ORM grouping |
| `scripts/certify-lod.mjs` | measures the shipped GLBs from their bytes and aborts if any level fails to reduce triangles |
| `public/assets/studio/lod-report.json` | measured chains and SHA-256 values |

### How a level is made

Level 0 is the asset. Each later level clones the hierarchy and collapses the
static geometry into a grid whose cell is `cellRatio ×` that mesh's **mean
triangle edge length**. Sizing against the asset or the mesh bounds produced
cells finer than the vertex spacing, so nothing merged — the first two attempts
are recorded as defects, not quietly dropped.

Collapsed meshes are the interesting case: when the grid eats every triangle,
returning the original geometry makes the coarser level *heavier*. It now
returns `null`, and the chain substitutes a 12-triangle proxy box at the mesh's
footprint, so the triangle count falls monotonically. `certify-lod.mjs` enforces
that monotonicity and fails the run if it breaks.

### What a level never touches

Skinned meshes (bones), instanced/batched meshes (shared per-instance geometry)
and any mesh carrying morph targets are skipped and counted in `preserved`. The
studio reports "kept N skinned/instanced/morph mesh(es) unmodified" rather than
claiming an optimization that would have broken them.

## Measured results

From `scripts/certify-lod.mjs` over the shipped assets:

| Asset | Source tris | PC | Android |
| --- | --- | --- | --- |
| `textured-block-source.glb` (3,168 tris, 3 PNGs) | 3,168 | 3,168 → 576 → 176 → 48 (98.5% off) | 3,168 → 320 → 80 (97.5% off) |
| `studio-monolith-source.glb` (20,256 tris) | 20,256 | 20,256 → 1,684 → 516 → 192 (99.1% off) | 20,256 → 706 → 352 (98.3% off) |

Checksums (full values in the acceptance record and `lod-report.json`):

| Artifact | SHA-256 |
| --- | --- |
| textured block GLB | `acdd8f69fda0a4c3…` |
| base colour PNG 1024² | `6be95345cbcf1d70…` |
| normal PNG 512² | `48603f2da05e3ee9…` |
| ORM PNG 512² | `e079725136fecced…` |
| monolith GLB | `8cd484249c07cad6…` |

## Browser verification

Full cloud browser, `/graphics.html`, 1440×900, one session.

| Check | Result |
| --- | --- |
| PC chain (textured block) | 4 levels: 3,168 / 576 / 176 / 48 tris · 2.22 / 2.16 / 2.15 / 2.15 MB · every level **valid** after export + re-import, 1 draw call each |
| Android chain | 3 levels: 3,168 / 320 / 80 tris · 1.40 / 1.34 / 1.34 MB · all valid |
| Distance switching | 40 m → LOD2 (176 tris); 75 m → LOD3 (48 tris); Android at 12 m → LOD1 (320 tris); exactly one level visible each time |
| Textures after PC import | base 1024, normal 512, ORM 512 on roughness/metalness/ao |
| Textures after Mobile pass | all slots 512, action `weathered concrete.map 1024×1024 → 512×512`, file 1.83 → 1.40 MB (−23.1%) |
| Console / page errors | 0 / 0 |

Screenshots are in `artifacts/graphics-lod/`, which is gitignored — they exist in
this workspace only.

## What the browser run caught

1. **A coarser level could come out heavier** (2,616 tris at LOD3 against 552 at
   LOD2 on the monolith). Fixed with the empty-collapse + proxy path.
2. **The Android button produced a PC chain.** The studio's selector uses
   `mobile`; the chain table keyed the family as `android`, so `lodProfile`
   silently fell back to PC. `PROFILE_ALIASES` fixes it and a test pins it.
3. **The grid was finer than the geometry** on both shipped assets for the first
   two cell formulas. Cells are now a multiple of the mean edge length.

## Honest limits

- The studio previews re-imported **files**, but nothing was handed to TGG World
  in this pass: Phase E (versioned asset handoff) is still open, and no Unreal
  integration exists.
- Skinned/morph/instanced preservation is proven with generated meshes, not with
  a rigged GLB loaded from disk.
- In Node the loader cannot decode embedded PNGs, so the certification script
  measures PNG headers and geometry rather than decoded images; the browser run
  is what shows decoded texture sizes.
- The shipped ORM map is already 512 px, so the 512 px mobile cap never resizes
  it; the ORM grouping is proven by unit test on a 1024 px ORM, not by this
  asset. A denser ORM asset would close that gap.
- "Android · Fast" is a budget profile, not a device certification. No phone,
  tablet or console was used.
- File size barely moves between LOD levels (2.22 → 2.15 MB) because the textures
  dominate and the exporter re-encodes them per level; this is the same
  PNG-re-encoding finding recorded at `1deb130`, still unfixed.

## Next

1. A versioned Studio → World handoff manifest (asset id, checksum, LOD
   distances, profile budgets) so the game can consume an approved chain without
   the two products merging.
2. A rigged and an instanced asset through the preservation path, with the
   skipped counts asserted from a real file.
3. An asset with a 1024 px ORM map to prove the grouped downscale in the browser.
4. Then the parked TGG Cloud checks: mobile viewport, restore into a new volume,
   probe/promote lifecycle.
