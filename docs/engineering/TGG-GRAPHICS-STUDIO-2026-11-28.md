# TGG Graphics Studio — asset production

Date: 2026-11-28 · Branch `freebuff/767dbf7e4a43a86e1d6056d8`
Baseline: `4d8cbd1` (Chapter 5 acceptance checkpoint)
Scope: a new workspace. Workbench was not reopened, Unreal was not touched, and
nothing was pushed, deployed or provisioned.

## 1. What this workspace is

`graphics.html` is a standalone asset-production page, not another inspector
panel. It takes a real GLB or glTF through one loop:

**import → inspect → optimize → apply presets → export → validate → re-import**

The inspector and the diff are measured from the file that was just exported and
parsed again. If the exporter silently drops a mesh, the report says so.

| Module | Responsibility |
| --- | --- |
| `src/graphics/inspect.js` | meshes, draw calls, triangles, vertices, materials, texture dimensions, bones, animations, bounds, bytes |
| `src/graphics/optimize.js` | merge by material, grid simplification, texture budget; skinned/morph/instanced meshes are skipped |
| `src/graphics/presets.js` | six TGG material presets, four lighting presets, PC/mobile budgets, budget report |
| `src/graphics/pipeline.js` | GLB parse → optimize → export → `validateGLBBuffer` → re-import → diff |
| `src/graphics-app.js` | the page: drop zone, viewport, inspectors, profile switch, presets, export |
| `scripts/build-studio-showcase.mjs` | authors the shipped showcase source GLB and runs it through the pipeline for both profiles |

Draw calls count a single-material mesh as one draw even though a
`BoxGeometry` carries six vertex groups; groups only split draws when the mesh
has a material array.

## 2. Optimization, precisely

- **Merge by material.** Static meshes are cloned, stripped to
  position/normal/uv, converted to non-indexed, baked into world space and
  merged per material with `mergeGeometries`. Skinned, instanced and
  multi-material meshes are counted as skipped, never silently changed.
- **Grid simplification.** Vertices in the same cell collapse to their average
  and triangles that lose a corner disappear. The cell is scale-aware:
  `max(budget.simplifyCell, largest dimension × cellRatio)` — 2 cm is coarse on
  a door handle and invisible on a ten-metre sign. PC uses 0.004 of the asset's
  largest dimension, mobile 0.01.
- **Texture budget.** Maps larger than the profile cap are redrawn into a canvas
  at the cap (PC 2048 px, mobile 512 px) and swapped in. This runs only in a
  browser; in Node the step reports nothing rather than pretending.
- **Budgets.** PC: 120k triangles, 40 draws, 2048 px, 4 MB. Mobile: 40k, 16,
  512 px, 1.5 MB.

## 3. Presets

Material presets are PBR values: TGG Neon Sign, Painted Steel, Brushed
Aluminium, Wet Asphalt, Dark Glass, Studio Canvas. Lighting presets are data
plus a rig: TGG Night Street, TGG Neon Forecourt, TGG Studio Key + Fill, TGG
Overcast Day. `applyLightingPreset` returns a handle that removes its lights and
restores the previous background and fog, so switching looks never stacks rigs.
Presets can be applied to one material, to every material, or by material name.

## 4. The showcase asset

`scripts/build-studio-showcase.mjs` authors a real GLB — a neon monolith for The
Neon Room forecourt — with deliberately flat grey materials and far more tube
segments than it needs. The pipeline then optimizes it and applies the TGG look
to the optimized copy only, so the A/B in the game shows both a cheaper file and
a different one.

| File | Draws | Triangles | Bytes |
| --- | --- | --- | --- |
| `studio-monolith-source.glb` | 35 | 21,360 | 521,248 |
| `studio-monolith-pc.glb` | 3 | 8,712 | 198,440 |
| `studio-monolith-mobile.glb` | 3 | 3,152 | 75,636 |

Both optimized files pass their profile budgets. `studio-monolith-report.json`
records the measured before/after, the actions taken and GLB validation.

`src/world/game/studio-showcase.js` places the PC file (mobile file on a mobile
profile) on the forecourt at `(44.4, −34.6)`, heading −0.34. A chip reports the
active variant's draws, triangles and bytes; **G** or a tap swaps optimized and
source. A failed fetch leaves the district untouched.

## 5. Evidence

Browser, cloud browser on the Vite server, `graphics.html`:

| Step | Observed |
| --- | --- |
| Load studio sample | `TGG Studio Monolith (source) · 509.0 kB` imported |
| PC optimize | draws 35 → 3 (−91.4%), tris 21,360 → 8,712 (−59.2%), file 509.0 → 193.6 kB |
| Mobile profile | draws 35 → 3, tris 21,360 → 3,152 (−85.2%), file 73.7 kB; all four budget rows pass |
| Actions | “Merged meshes by material: 35 meshes → 3 draw batches”, “Simplified geometry (0.020 m grid)” |
| Validation | `GLB validated · 193.6 kB · re-imported with 3 meshes` |
| A/B toggle | source row shows 35 draws · 21.4k tris · 509.0 kB |
| Material preset | “Applied TGG Neon Sign to 3 materials”; material rows update to emissive `#37e6ff` |
| Layout | three columns on desktop; single column under 760 px |

Browser, TGG World (`world.html#debug`, district):

| Step | Observed |
| --- | --- |
| Showcase load | chip `STUDIO · OPTIMIZED · 3 draws · 8.7k tris · 193.8 kB` |
| QA stats | `debugShowcase()` → source 35 draws / 21,360 tris / 521,440 B, optimized 3 / 8,712 / 198,440 |
| A/B | G (and the chip) switch to `STUDIO · SOURCE · 35 draws · 21.4k tris · 509.2 kB`; the monolith loses its neon and reads flat grey |

In-browser exports are about 200 bytes smaller than the script's files (the
exporter's JSON layout differs slightly); the tables in §4 are the canonical
script output, and the world loads those files.

Screenshots: `artifacts/studio/graphics-studio.png`,
`artifacts/studio/world-optimized.png`, `artifacts/studio/world-source.png`.

## 6. Checks

| Check | Command | Result |
| --- | --- | --- |
| Graphics suite | `node --test test/graphics-studio.test.js` | **15 passed, 0 failed** |
| Full suite | `npm test` | **1242 passed, 0 failed** (16.6 s) |
| Build | `npm run build` | exit 0, 5.29 s |
| Showcase artifacts | report test re-parses both shipped GLBs | report numbers match the files |

The shipped-asset test parses `studio-monolith-source.glb` and
`studio-monolith-pc.glb` again and fails if their measured draw calls,
triangles or preset actions drift from `studio-monolith-report.json`, so the
evidence cannot go stale silently.

## 7. Limits

- **No textured asset was exercised end to end.** The texture cap is implemented
  and unit-covered at the budget level, but the showcase has no image maps, so
  the canvas downscale path has not been driven in a browser.
- **Skinned assets are inspected, not optimized.** Merging would break bone
  binding, so cast characters pass through unchanged and are reported as
  skipped.
- **Simplification is a grid collapse, not a quadric decimator.** It removes
  tessellation and keeps the silhouette within a cell; it does not preserve
  hand-authored edge flow.
- **World placement is screenshot-verified**, not collision-verified: the
  monolith adds no collider, so it cannot create a street-life placement
  violation, but the van can drive through it.
- **The studio layout targets desktop.** The cloud browser's panel is about
  350 px tall, where the left rail scrolls; the page is verified at desktop and
  narrow widths, not at that height.
- **Not pushed, not deployed.** Nothing leaves this worktree.
