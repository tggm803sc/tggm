# TGG Reality Engine — 2027 environment pass

Branch: `feat/world-environment-reality-2027`
Base: `96a7bef9 feat(world): ship the 2027 interface redesign for the world build`

This branch adds an additive environment layer on top of the existing district
builder: real architectural surrounds in front of the painted facades, planting
at street level, and rain that lands on the road. It changes no gameplay
coordinate, collider, spawn, save format, HUD or menu, and it does not touch
`session.js`, `entry.js` or any `ui/` file.

## What changed

| File | Change |
| --- | --- |
| `src/world/reality/profiles.js` | New. Per-quality geometry/instance budgets and a strict resolver. |
| `src/world/reality/surfaces.js` | New. Shared PBR finishes (reusing `street-kit.js` textures) and a reversible wetness/reflection controller. |
| `src/world/reality/architecture.js` | New. Window surrounds, sills, lintels, mullions, window boxes, service doors, cornice brackets, chimneys — planned to the painter's grid, rendered as 8 instanced meshes. |
| `src/world/reality/vegetation.js` | New. Grass tufts (alpha-tested cross planes), shrubs and park trees as 4 instanced meshes. |
| `src/world/reality/weather.js` | New. Rain ripples on the carriageway as 1 instanced mesh, driven by the same wetness as the road. |
| `src/world/reality/geo-tiles.js` | New. Joins the existing licensed-GeoJSON importer to the existing tile-residency planner. |
| `src/world/reality/index.js` | New. `applyReality()` entry point; returns stats, `setWetness()`, `update()` and `dispose()`. |
| `src/world/game/city.js` | 3 small additions: import, one `applyReality()` call after the static merge, one per-frame `reality.update()` inside the existing `animate()`. Skyline ring rebuilt as stepped towers with crowns and spires. |
| `test/reality.test.js` | New. 15 contract tests. |
| `scripts/measure-reality.mjs` | New. Hardware-independent draw-call/triangle measurement. |
| `scripts/capture-reality.mjs` | New. Matched fixed-camera screenshot harness. |

## How the facade detail aligns

`midtown-art.js` paints the window grid from

```
floors  = max(3, round(height / 3.4))
columns = max(3, round(width  / 4.2))
pane    = { u: (col + 0.2) / columns, w: 0.6 / columns,
            v: (row + 0.16)…,        h: 0.56 }
```

`architecture.js` mirrors those constants (`FACADE_FLOOR_HEIGHT`,
`FACADE_BAY_WIDTH`, `PANE_*`) and places each surround at the painted pane's
centre. The atlas tile is mapped whole onto every face of the box, so the same
`columns` count applies to all four elevations; the module uses that rather than
re-deriving a second grid. This is asserted in the tests: every surround centre
recovers the painted pane's row height.

## Coverage of the 20 requested systems

| # | System | State in this branch |
| --- | --- | --- |
| 1 | Family homes + neighbourhoods | **Reused.** `family-home.js`, `life/neighborhood.js` and `apartment-scene.js` already model these; not rebuilt here. New planting and window detail apply to the district only. |
| 2 | Chester streets + businesses | **Reused.** `chester.js` is the authored Chester slice; untouched. |
| 3 | I-77, ramps, bridges, rest areas | **Reused data, not rebuilt.** `interstate-network.js` carries the topological I-77 corridor (Chester→Columbia, Rock Hill, Fort Mill, Charlotte). No new bridge/rest-area geometry in this pass. |
| 4 | Rock Hill + Fort Mill | **Reused.** Present as interstate nodes and district presets (`district-config.js`), not bespoke streetscapes. |
| 5 | Charlotte buildings + streets | **Partial, visible.** District skyline ring rebuilt with stepped towers, crowns, lit floor bands and spires; the authored Meridian avenue remains the playable street. |
| 6 | 721 East Apartments | **Reused.** `apartment-scene.js` already models lobby, hallway, unit 2B, laundry, courtyard, lot and roof. Untouched. |
| 7 | Meridian downtown architecture | **New + improved.** 3D window surrounds/sills/lintels, service doors, cornice brackets, chimneys across 19 buildings. |
| 8 | Studios + venues | **Reused.** `studio-row.js`, `crown-venue.js`, `interiors.js`; the district's venue frontages gain the new surrounds. |
| 9 | Furniture, appliances, props | **Reused.** `signature-furniture.js`, `interior-dressing.js`, `street-furniture.js`; new window boxes are the addition. |
| 10 | Trees, grass, vegetation | **New layer.** 226 grass tufts, 120 shrubs, 12 park trees on PC High (alpha-tested, instanced). Existing street trees reused. |
| 11 | Physically based materials | **Reused + extended.** The six CC0 Poly Haven sets load through `street-kit.pbr()`; the new layer uses shared PBR finishes and adds a reversible wetness/reflection response. |
| 12 | Lighting, shadows, reflections | **Reused.** Engine already has HDR sky, PMREM, PCF soft shadows, GTAO and four profiles. New detail casts shadows and lifts `envMapIntensity` when wet. |
| 13 | Day/night atmosphere | **Reused.** `lighting.js` clock drives sky/fog/exposure; the new layer follows the same hour and `nightFactor`. |
| 14 | Rain, wet roads, weather | **Extended.** Existing streaks + puddle decals + session road response are joined by animated ripples on the carriageway. |
| 15 | Terrain, elevation, waterways | **Not in this pass.** The district remains a flat authored plane with the walkable-surface solver; no terrain or water system added. |
| 16 | Windows, doors, roofs, details | **New.** See above. |
| 17 | Licensed geographic datasets | **Gate + loader.** Provenance is mandatory (`source`, `license`, `version`); no dataset is bundled because a fixture claiming a real place without a licence is exactly what the gate forbids. |
| 18 | Geographic tile streaming | **New join.** `reality/geo-tiles.js` maps licensed GeoJSON onto the existing `planGeoTiles` residency planner, with per-profile budgets. |
| 19 | Mobile graphics optimisation | **New profile rows.** Mobile Balanced/Low cap windows (54/26 per building), planting and ripples; instancing keeps draw calls flat. |
| 20 | PC high-quality profile | **New profile row.** 132 windows per building, 12 dressed floors, 520 grass tufts, 190 ripples, shadows on. |

## Measured cost

Hardware-independent counters from `node scripts/measure-reality.mjs`, district
only, `propDensity 1`, 5 dynamic lights, hour 21, wetness 0.7:

| Metric | Before (96a7bef9) | After | Delta |
| --- | --- | --- | --- |
| PC High · meshes (≈ draw calls) | 1,218 | 1,237 | +19 |
| PC High · triangles | 401,222 | 637,162 | +235,940 (+58.8%) |
| PC High · instances | 280 | 8,509 | +8,229 |
| PC High · unique materials | 818 | 825 | +7 |
| PC High · lights | 21 | 21 | 0 |
| Mobile Low · meshes | 1,207 | 1,225 | +18 |
| Mobile Low · triangles | 391,842 | 453,826 | +61,984 (+15.8%) |
| Mobile Low · instances | 280 | 2,559 | +2,279 |

Reality layer on PC High: 1,755 window surrounds, 3,510 sill/lintel pieces,
1,755 mullions, 146 planted boxes, 342 brackets, 22 chimneys, 226 grass tufts,
120 shrubs, 12 park trees, 182 ripples — in **13 draw calls**.

Reality layer on Mobile Low: 494 surrounds, 988 sill/lintel pieces, 76 brackets,
90 grass tufts, 24 shrubs, 2 park trees, 28 ripples — in **12 draw calls**.

Build time for the full district in Node: 430 ms.

Frame rate is **not** claimed. The harness runs under a software rasteriser and
`debugFrameStats` p50/p95 sat at the 50 ms frame cap on both builds, so it cannot
distinguish them. The triangle and draw-call counters above are the honest
hardware-independent comparison.

## Evidence

* `node --test test/*.test.js` → **2,143 tests, 2,140 pass, 0 fail, 3 skipped**.
* `node --test test/reality.test.js` → **15 pass, 0 fail**.
* `npm run build:runtime` → exit 0 (`Built public/game-runtime.js`).
* Matched screenshots in `screenshots/reality-2027/`:
  `before-*` from `96a7bef9` on port 5174, `after-*` from this branch on 5175,
  same script, same camera, same hour.
  * `facade-day` — surrounds, sills, lintels and planted boxes on The Current;
  * `facade-rain` — same elevation at hour 9, the wettest hour this save's
    weather seed produces (wetness 0.27);
  * `facade-night` — same elevation at 22:00;
  * `avenue-wet` — carriageway at road level in the same damp hour;
  * `avenue-dusk` — full block at 18:30;
  * `warmup` — discarded settling frame.
* Pixel diff of the matched day pair: **50,631 sampled pixels changed**, bounding
  box covering the elevation and the planting strip.

## Licensing

* Textures: six Poly Haven sets (`asphalt_02`, `concrete_floor_02`,
  `concrete_wall_004`, `red_brick_03`, `metal_plate`, `wood_planks`), CC0-1.0,
  already shipped in `src/world/assets/2026` and reused, not re-downloaded.
* Character assets already carry their own licence files under
  `src/world/assets/characters/`.
* Geography: only data with explicit `source`, `license` and `version` is
  accepted; the importer throws otherwise.

## Known limits

* The avenue arcade hides the ground floor of the avenue frontages, so the new
  detail reads best on cross-street elevations and above 4.5 m on the avenue.
* Ripples are flat additive rings on the carriageway. Verified active and
  positioned on the road (182 instances at PC High), but at a 1.5–2 m camera
  they foreshorten to a sliver and are not readable in the wide `avenue-wet`
  frame; they read only within roughly 10 m of the camera. The session's weather
  seed also tops out at 0.27 wetness for this save, so no storm frame exists
  without changing session weather.
* No terrain, waterways, bridges or rest-area geometry was added in this pass.
* The skyline is a silhouette, not a surveyed Charlotte skyline.
