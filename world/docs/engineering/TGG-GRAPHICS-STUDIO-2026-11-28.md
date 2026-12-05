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

## 8. Texture certification

The first pass had no textured asset, so the texture path was unproven. This
pass closes that gap with an authored, genuinely textured GLB rather than a
synthetic stand-in.

### The asset

`scripts/build-textured-prop.mjs` authors a weathered concrete block: an
indexed `BoxGeometry` with 24×14×12 segments, a few millimetres of
displacement, recomputed normals, the box UVs kept from 0 to 1, and three
embedded PNG maps written by `scripts/lib/png.mjs` (a dependency-free encoder,
because Node has no canvas):

| Map | Size | PNG bytes | Role |
| --- | --- | --- | --- |
| Base colour | 1024×1024 | 754,072 | stains, aggregate speckle, hairline cracks |
| Normal | 512×512 | 821,589 | tangent-space detail from the same height field |
| ORM | 512×512 | 260,036 | R occlusion, G roughness, B metalness |

`scripts/lib/glb.mjs` packs the mesh and images into a real GLB container. The
material references the base-colour texture, the normal texture, and the ORM
texture twice (metallic-roughness and occlusion), which is how glTF expects a
packed map to be shared.

### Browser evidence

Loaded with **Load textured sample** in `graphics.html`:

| Profile | Result |
| --- | --- |
| PC · High | 1,913,876 B imported → 2.22 MB exported · largest texture 1024 px (cap 2048) · 4/4 budgets pass |
| Mobile · Fast | 1,913,876 B imported → **1.40 MB** exported (−23.1%) · `Textures capped at 512 px: weathered concrete.map 1024×1024 → 512×512` · all five slots report 512×512 after re-import · 4/4 budgets pass |

Both runs end with `GLB validated … re-imported with 1 mesh`, and the inspector
shows `map 512×512, normalMap 512×512, roughnessMap 512×512, metalnessMap
512×512, aoMap 512×512` on the optimized result. UVs survive the merge: the
regression test asserts `TEXCOORD_0` has one entry per vertex and that the
texture indices are unchanged.

The desktop export is *larger* than its input (1.83 → 2.22 MB). That is a real
finding, not a rounding artefact: `GLTFExporter` redraws every image through a
canvas and re-encodes the PNG, and the canvas encoder is less efficient than the
level-9 deflate used to author the file. The mobile profile more than pays for
it by capping the base colour at 512 px. A future pass should skip re-encoding
maps that no step touched.

### Fresh-eyes simplification

Removed in this pass:

- `statsSummary` had no consumer outside its own test; deleted with the test line.
- `materialMaps` was exported but only used inside `inspect.js`; now local.
- `state.materialPreset` and `viewTransform.fitted` were written and never read.
- `applyViewTransform` set `grid.visible = true` on a grid that is never hidden.
- The showcase handle exposed `setVisible` that no caller used.
- `scripts/lib/glb.mjs` had a `viewIndexFor` helper that searched an array it
  had just built; the image view index is simply `4 + i`.

Checks after the pass: **18 graphics tests**, **1245 total**, build 5.88 s.
