# TGG Graphics Studio — Runtime Matrix

Date: 2026-11-29 · Branch `recovery/tgg-graphics-studio-1deb130`
Starting checkpoint: `04c1679`; simplified in `6ca0585`; rooftop layer added in this revision
Scope: TGG Graphics Studio browser world only. Unreal TGG World is a separate
project and is not touched here.

This is the single status surface for the district runtime. It exists because
several recent batches produced the same failure: code existed, tests passed,
and QA still could not tell what the game was doing. The columns separate four
different claims, and a green cell never borrows evidence from the cell beside
it.

## 1. How to read it

| Column | Means |
| --- | --- |
| Implemented | The code exists and is reachable. |
| Active | It is attached to the live district session, not a library waiting for a caller. |
| Unit | A `node:test` suite exercises the module's own decisions. |
| Browser | Observed in the running game through the QA hook, with the value recorded. |
| Not tested | No evidence of that class. Say so rather than implying it. |

A unit test certifies logic. It cannot certify that a skinned mesh was drawn, a
route was followed on screen, or a texture decoded. Browser evidence below was
taken from `window.__TGG_WORLD__.session` in the cloud browser on the local Vite
server (`world.html#debug`); it is not a physical-handset certification.

## 2. Matrix

Statuses in rows not touched by this checkpoint come from their own suites and
the documents named beside them; they were not re-certified in this batch.

| System | Module(s) | Implemented | Active | Unit | Browser | Evidence / notes |
| --- | --- | --- | --- | --- | --- | --- |
| Engine, profiles, renderer stats | `src/world/game/engine.js` | yes | yes | — | measured | `graphics()` at `pc-high`: 5 dynamic lights, 2048 shadow map, draw distance 220, 867 draw calls, 516,897 triangles, 1,354 meshes (497 batched), 46 textures, 40 programs. Draw calls and triangles are camera-relative snapshots at the QA teleport, not a budget. |
| District construction | `src/world/game/city.js`, `src/world/data/district.js` | yes | yes | `world-district` | yes, prior | 20 buildings, 10 pedestrian routes, 5 traffic lanes, 6 intersections. |
| Roads, kerbs, sidewalks | `city.js`, `data/district.js` | yes | yes | `world-district` | prior | `SIDEWALK_WIDTH` 4.5; frontage routing reads the same footprints. |
| Facades, storefronts, signs | `city.js`, `midtown-art.js` | yes | yes | `world-district-events` | prior | Defect D-1 (reversed fascia) is contained; see §5. |
| Rooftops / HVAC / services | `rooftop-kit.js`, `city.js` | yes | yes | `rooftop.test.js` (9) | yes, pixels | `planRooftops` over `DISTRICT_BUILDINGS`: `pc-high` 19 roofs / 187 units, `mobile` 7 roofs / 14 units. Stats name the budget (`profile` + caps). 397 source meshes fold into the district's static batch. No unit intersects a rooftop billboard, and two roofs were inspected in captures (§3). |
| Street furniture / props | `street-kit.js`, `street-life-layer.js` | yes | yes | `world-street-life` | prior | Budgeted by profile. |
| Pedestrian population manager | `pedestrian-population.js` | yes | yes | `population.test.js` (10) | yes | `pc` profile: resident 8, active 4, mid 2, hidden 2, despawned 4, capped 0. |
| Pedestrian behaviour | `pedestrian-behaviour.js` | yes | yes | `pedestrian-behaviour.test.js` (8) | yes | Walk styles active; clip time advances (0.10 → 0.25 over 2.5 s in a prior batch). |
| Sidewalk routing | `pedestrian-routes.js` | yes | yes | `pedestrian-routes.test.js` (7) | yes | All four venues report a real frontage route; see §3. |
| District cast | `district-cast.js` | yes | yes | `world-district-events` | yes | `loaded: 8`, `ready: true`, `error: null`. |
| Character loading | `characters.js` | yes | yes | `pedestrian-rig` | yes | Four outfits + shared clip library; 45 s per-outfit deadline; per-outfit rejections are reported. |
| Cast LOD, drawn-level report | `character-catalog.js`, `pedestrian-population.js`, `district-cast.js`, `session.js` | yes | yes | `population.test.js` | yes | Both directions certified; see §3. |
| Population profile caps (mobile) | `pedestrian-population.js` | yes | yes | `population.test.js` | prior | `mobile` cap 8 observed against `pc` cap 24; cap pressure only unit-tested. |
| Traffic and signals | `game/traffic.js`, `traffic-ai.js` | yes | yes | `world-traffic` | prior | Not re-driven this checkpoint. |
| Street life model and layer | `street-life.js`, `street-life-layer.js` | yes | yes | `world-street-life` (10) | prior | Hour, rain and profile budgets are real inputs. |
| Venues and interiors | `venues.js`, `buildInterior` | yes | yes | `world-production` | prior | — |
| Save / persistence | `src/world/save.js` | yes | yes | `world-*` | prior | Version 1, three slots, revision write guard. |
| Asset staging and provenance | `game/asset-staging.js` | yes | yes | `world-asset-*` | prior | Studio asset path; not the district cast path. |
| Debug surface | `session.js` `debug*`, `district-cast.debug()` | yes | yes | partially | yes | Cast reports intent (`tier`) and fact (`drawn`) separately; scene name reports the attached scene; `debugObserve` pins an exact camera pose for inspection shots. |
| Unified performance budget object | — | **no** | no | no | no | Profiles carry budgets; there is no single budget object or adaptive controller. Next wave. |
| Unified navigation graph | — | **partial** | no | — | — | Pedestrian frontage routes, NPC routes and traffic lanes are separate and share no graph. Next wave. |

## 3. Browser evidence for this checkpoint

All values below were read from the live game in this batch, on the simplified
code that is committed with this document.

| Evidence | Observed |
| --- | --- |
| Cast load | `loaded: 8`, `ready: true`, `error: null` |
| Population profile | `pc`, cap 24, resident 8, active 4, mid 2, hidden 2, despawned 4, capped 0 |
| Sidewalk routes in use | `neon-room:frontage`, `the-vault:frontage`, `the-crown:frontage`, `meridian-festival:frontage` |
| Route progression | Neon Room walker distance 16.93 → 17.74 → 18.44 m, position x 41.93 → 43.44 at z −35.8 (the real north pavement lane) |
| Named destination | `stop: corner-b` while walking; other walkers report `door`, `corner-a` |
| LOD near (≈5 m) | `tier: 0`, `drawn: "authored"`, `drawnTier: 0`, `levelVisible: [true,false,false]`, `lodAuto: true` |
| LOD mid (≈50 m) | `tier: 1`, `drawn: "proxy"`, `drawnTier: 1`, `levelVisible: [false,true,false]`, `lodAuto: false` |
| LOD hidden | `tier: 2`, `drawn: "none"`, `drawnTier: null`, `visible: false` while `levelVisible` is still `[true,true,true]` |
| Session scene | `sceneName: "district"` while the district cast is attached |
| Rooftop plan at `pc-high` | `buildings: 19`, `total: 187` — 57 condensers, 38 vents, 19 ducts, 17 access doors, 11 tanks, 7 masts, 38 pipes |
| Rooftop plan at `mobile` | `buildings: 7`, `total: 14` — 7 condensers, 7 vents; no tank, duct, mast or access door |
| Rooftop budget reported | `debugState().rooftops.profile: "pc"` with caps `{buildings: 1, units: 3, vents: 2, ducts: 1, tank: true, access: true, mast: true, pipes: 2}` at `pc-high`; `"mobile"` with `{buildings: 0.35, units: 1, vents: 1, ducts: 0, tank: false, access: false, mast: false, pipes: 0}` at `mobile-low` |
| Roof captures at `pc-high` (visual inspection) | `artifacts/rooftops/roof-east-tower-pc.png`, `east-tower-roof.png`, `neon-room-roof.png`, `crown-heights-roof.png` — captured with `debugObserve`. East Tower (31 m) shows condensers with fan plates, vent stacks, duct runs, a leg-mounted water tank, a mast and the billboard standing clear beyond the north wall at 40 m. The Neon Room (15 m) roof shows the same vocabulary at roof height; Crown Heights (44 m) reads plant at skyline distance. Plant is legible and sits inside the parapet on every capture; none of it touches a billboard. |
| Roof captures at `mobile-low` (visual inspection) | `artifacts/rooftops/roof-current-mobile.png`, `roof-harborline-mobile.png` — the mobile budget as pixels. The Current's roof carries one condenser and one vent stack on an otherwise bare deck; Harborline shows the same pair, one at each end of the roof. Budgeted density is visibly lower than `pc-high`, not just numerically lower. Both sit inside the parapet. |
| Billboard facing | The four boards sit on the north walls of the landmark roofs, and the gateway (z = −82) and free-roam spawn (0, −114, heading 0) are north of them, so the readable face points at the approach. Confirmed in captures: `board-approach-fixed.png` and `board-front-close.png` read `EAST END · OFFICES · RETAIL · NIGHT` from the gateway side. |
| Billboard back | `board-back-close-fixed.png`: from the south the board is a plain dark panel — no mirrored lettering. Roof boards are one-sided (`back: false`) with a metal backing panel, which is correct for a roof sign, but it was containment rather than a cure: the mirroring came from the rear plane's own UVs, not from the board's facing (see the street row below). |
| Studio Row 2026 bay blade (before/after) | The `SIGNAL & TAPE` bay's projecting blade at (-103.9, 5.15, -85.15), captured from the pavement at (-107.9, 5.3, -87.6). Before: `street-row2026-blade-before.png`, `ꙄI⅁N∀Ꙅ`. After: `street-row2026-blade-after.png`, `SIGNAL`. The blade is named `studio-row-2026-bay-blade` now so a pick can confirm which face a capture sees. |
| The Crown `QUEUE` sign rear (before/after) | `signBoard()` in `meshes.js` — the producer behind The Crown, the airport and every interior sign — carried the same flipped rear. Its back is exposed at the venue forecourt, so it could be judged as pixels: captured from (19.6, 3.0, 185.2) looking at (16.2, 2.8, 185.2). Before: `crown-queue-rear-before.png`, `Ꙅ ᙠOOꟽ ꟽIN∀ꟽ`. After: `crown-queue-rear-after.png`, `QUEUE` / `DOORS 8 · MAIN ROOM · GUEST LIST`. |

### Mirrored-rear sweep

Every producer of a textured plane in the world was checked, not just the ones
already known:

- **Rear faces (fixed).** Three producers build a front and a rear from one
tile: `midtown-art.board()` (city fascias, blade signs, roof billboards),
`street-kit.board({ doubleSided })` (Studio Row bay blades) and
`meshes.signBoard()` (The Crown, the airport, every interior sign). All three
now turn the front geometry by π and reuse its UVs. Under the old code all three
were mirrored, on every board rotation, because the extra U flip mirrored a
second time. Street captures: `street-blade-rear-before/after.png` (NIGHT OWL),
`street-row2026-blade-before/after.png` (SIGNAL), `crown-queue-rear-before/after.png`
(QUEUE).
- **Double-sided materials with no lettering (no defect possible).**
`street-kit.glass()`, the awning glass in `street-2026`, the lamp and searchlight
cones and stage beams in `crown-venue`, the objective rings and pickup beams in
`meshes`/`studio`, the spawn markers in `game/`, the sky dome (`BackSide`) and
the steam sprites in `city`. Mirroring a gradient or a tint has no readable
consequence.
- **Single-sided textured planes (no rear to read).** The airport departures
board (`airport.js`), the studio monitor (`studio.js`), the facade and shopfront
atlases in `midtown-art`, and the road/asphalt canvases. These are `FrontSide`,
so their back is invisible rather than reversed.
- **Not the street world.** `src/create`, `src/forge`, `src/scan` and the
`builder/templates` scenes choose `DoubleSide` per material or per asset, so a
back face there is a modelling choice on a user's own mesh, not a shipped sign.
| Sign rear face from the street (before/after) | The rear face of the `NIGHT OWL NOODLES` blade at (25.54, 6.05, −85.25), captured from `debugObserve` at (29.6, 5.9, −85.6). Before: `street-blade-rear-before.png`, lettering reversed (`ИOꟼꟼON ꟼWO ꟻꓓIN`). After: `street-blade-rear-after.png`, `OWL NOODLES` reading left to right, and `street-blade-rear-wide.png` from the pavement at (32.5, 6.8, −89.5). Both captures are the rear plane: `board()` pushes the rear mesh first, so the even quads `debugSignBoxes` reports are rears. `debugSignBoxes` reports each quad's centre, size and winding normal, which is how the pose was aimed at a specific face instead of a batch bounding box. |
| Rooftop batching | No rooftop material appears in the scene's top material buckets (`b98a4a` 74, `brushed trim` 25, `1c2026` 17 are all pre-existing); the 397 planned meshes draw from the district's batched props |
| Render cost (cloud browser) | 867 draw calls, 516,897 triangles, 46 textures, 40 programs at `pc-high`; `mobile` 718 calls, 250,682 triangles. Both are snapshots at the QA teleport, not a budget |

The cloud browser renders through a software rasteriser at roughly 1 fps
(`frameMs` ≈ 700). That is an artifact of this environment, not a game frame-rate
claim, and it is not reported as a performance result.

## 4. Simplification pass

Reviewing the drawn-level and routing work with fresh eyes removed:

- `lineRoute` had a `stops` parameter that both callers overrode and one caller
  passed a wrong distance into: the fallback's far stop was authored at 6 m on a
  24 m loop instead of 12 m. The parameter is gone and the loop computes its own
  stops.
- `frontageRoute` stored `door` and `lane` on the route; nothing read them. Both
  callers and both test files use `stops` and `length`.
- `walker.destination` duplicated `walker.stop.along` and was written from two
  places. The stop is now the single source of the destination.
- `advanceRoute` returned `destination`, which no caller read.
- `tierForDistance` had a default of the pc profile's radii in a module that also
  exports those radii, so the numbers lived twice. Callers pass their own.
- `TIER_LEVELS` was exported but only used inside its own module.
- `session.debugCast().levels` called its field `drawnName` while `cast.debug()`
  called the same fact `drawn`. Both now use `drawn` / `drawnTier`.
- `session.sceneName` derived a label from the mission id and answered
  `"airport"` while the district cast was walking. It now reports the attached
  scene (`"district"`). This is the same defect class as the stale `lodLevel`: a
  debug field reporting intent instead of state.

The build's world chunk moved from 1,288.83 kB to 1,288.46 kB (gzip 412.58 →
412.50 kB), consistent with deleting dead fields rather than adding anything.

## 5. Defect register

| Id | Severity | Status | Owner | Next action |
| --- | --- | --- | --- | --- |
| D-1 reversed retail fascia | minor visual | fixed in this checkpoint | city/signs | The row was the board's rear plane: it flipped its own tile U on top of the π turn that already un-mirrors it. Rotating the board could never have helped, because the face and the observer turn together. `board()` now clones the front geometry for the rear, so every board reads on both faces; proven from the street on a projecting blade (`street-blade-rear-before/after.png`). |
| Authored character loading regression (8 s deadline cancelled real loads) | critical | recovered (`ea6e111`) | cast | Re-checked this checkpoint: 8/8 outfits, ready, no rejections. |
| Debug read `getCurrentLevel()` under a pinned level | major (misleading QA) | fixed (`04c1679`) | cast/population | Certified both directions in the browser (§3). |
| `sceneName` reported the mission, not the scene | minor (misleading QA) | fixed in this checkpoint | session | Browser read returns `"district"`. |
| Mobile cap under population pressure | unknown | open, low | population | Unit test covers 13 candidates against a cap of 8; the browser has only had 8 residents. Needs a scenario with more residents than the cap. |
| Proxy LOD appearance never inspected as pixels | minor visual | open, low | cast | Capture a tier-1 frame before changing proxy art. |
| Rooftop plant never inspected as pixels | minor visual | fixed in this checkpoint | city | Three captures inspected; plant reads as plant and clears the parapet and billboards. |
| Rooftop billboard read from the south showed mirrored text | minor visual | fixed | city/signs | Facing was correct (gateway/north approach). Cause corrected: the rear plane mirrored its own tile with an extra U flip, so it read reversed from any side that could see it, at any board rotation. Fixed once in `board()` (`back: false` still applies to roof boards, which carry a metal panel). Street before/after evidence below. |
| Studio Row bay blade read its name backwards from the pavement | minor visual | fixed in this checkpoint | street/2026 | `street-kit.board({ doubleSided: true })` built one plane with a `DoubleSide` material, so the reverse sampled the map reversed. `doubleSided` now adds a rear plane (front geometry turned by π, same UVs, shared material) as a child of the same `Mesh`, so call sites keep `.material` and the two faces batch together. Captured at `(-107.9, 5.3, -87.6)` aimed at `(-103.9, 5.15, -85.15)`: `street-row2026-blade-before.png` reads `ꙄI⅁N∀Ꙅ`, `street-row2026-blade-after.png` reads `SIGNAL`. |
| `meshes.signBoard()` rear read reversed | minor visual | fixed in this checkpoint | city/venue | The Crown's `QUEUE` sign read backwards from its own forecourt. Same construction as the other two producers: a U flip on top of the π turn. The rear is now the front geometry turned by π with the front's UVs; `test/sign-reading.test.js` projects it from all four rotations. Captured before and after. |
| No unified navigation graph | architectural | started in this checkpoint | world | `nav-graph.js` + `debugNavGraph()` answer reachability over pedestrian beats, lanes and doors. Remaining work is in `task_plan.md`. |
| Ten venue doors had no pavement within 6 m | content gap | fixed in this checkpoint | world/data | Adding the venue frontage routes the cast already walks put a pavement in front of all 17 doors; `venuesUnconnected` is now `[]`. |
| Pavements did not join each other | content gap | fixed in this checkpoint | world/data | 17 walkable components before the kerbside links, 2 after: one 304-node network plus Studio 808's isolated forecourt. |
| Studio 808 was past the kerb | content gap | fixed in this checkpoint | world/data | Its frontage ran at z −117.8 and the Studio Row south pavement at z −106.2, an 11.6 m gap past the 6 m door connector. `FORECOURT_LINKS` now runs that path; the door is 8.8 m from the kerb and the whole pavement network is one component. |
| The forecourt link crossed the carriageway | defect | fixed in this checkpoint | world/data | The Studio 808 forecourt was drawn to the *far* kerb (z −85.8), so it ran across Studio Row's both lanes — which is why the road edge count went 148 → 150 with no lane edited. It now starts at the south kerb (z −106.2); road edges are back to 148 and a test fails if any road edge is split at the forecourt line. |
| Pedestrians and traffic do not use the graph | gap | fixed in this checkpoint | world/game | Both populations now read the same graph on separate layers. `graphBeatRoute()`/`pedestrianWalkRoute()` route the crowd over `WALKABLE_LAYERS`; `graphLaneRoute()` routes each lane over `DRIVABLE_LAYERS` (`['road']`), composed from the graph's own nodes so a junction is one shared node and the lane keeps its authored length within 0.5 m. 14/14 pedestrians and 12/12 vehicles report `routeSource: 'graph'`; with no graph both report `'authored'`. |
| A beat's work anchor stood in the avenue's northbound lane | defect | fixed in this checkpoint | world/data | `studio-row-loadin` stood its crew at `(-4, -86)` for the whole 20:00–03:00 shift — 0.6 m from the `meridian-inner` lane centre, inside the carriageway. Cars correctly refused to drive through them, so the avenue queued all night: at 21:00 the two avenue lanes covered 0.22–0.88 laps and spent 219–284 s of 300 s stopped. The anchor is now `(16, -85.8)` on the south kerb east of the avenue, and the same run covers 3.26–4.30 laps with 0 s stopped. `movement:check` now fails if any loiter anchor is within 3.5 m of a lane centre. |

No defect monopolises this batch. D-1 stays contained by policy.

## 6. Checks run

| Check | Command | Result |
| --- | --- | --- |
| Focused suites (glob includes `pedestrian-rig`) | `node --test test/pedestrian-*.test.js test/population.test.js test/world-district-events.test.js` | **39/39 pass** (0.24 s) |
| Rooftop plan | `node --test test/rooftop.test.js` | **11/11 pass** (0.27 s) — budget identity, billboard clearance, plus the measured mobile cost budget and the per-profile cost ordering |
| Rooftop plant cost | `node scripts/rooftop-lod-measure.mjs` (real footprints, the city's own `mergeStaticProps`, no renderer) | post-merge cost per profile: ultra 20 draw calls / 11,252 triangles, pc 20 / 8,972, medium 16 / 4,704, low 12 / 1,768, **mobile 9 / 672** (28 source meshes → 3 material batches, 75 triangles per call). **Decision: no proxy LOD tier** — a mobile proxy could save only 9 calls and 672 triangles, less than a single storefront, so the budgeted plan stays |
| Sign reading | `node --test test/sign-reading.test.js` | **6/6 pass** — all three producers read on both faces at 0/±π/2/π, `back: false` yields one face, shopfront batch reads on both frontages |
| Navigation graph | `node --test test/nav-graph.test.js` | **19/19 pass** — every source present by route id, lane traversal on the road layer, shared junctions, door claims verified against real pavement distance, beat→door walk, a door bridging two pavements, the two avenue kerbs walkable from each other, overlapping pavement drawn once, the Studio 808 forecourt reaching its door, the forecourt not crossing a carriageway, a walker route following only graph edges, the authored-frontage fallback, kerbside links joining the beats into one network, every pedestrian beat walked on graph edges and never on a carriageway, the authored-loop fallback, **every traffic lane driven on road edges only with its authored length kept**, a lane route refused rather than guessed when the graph cannot answer, layer-restricted lookups, connectivity reported |
| Full suite | `npm test` | **1,475 passed, 0 failed** (exit 0) |
| Movement diagnostic in the suite | `node --test test/movement-check.test.js` | **4/4 pass** (1.94 s) — a 20 s and two 15 s headless runs of the real crowd and traffic assert the same tolerances as the 300 s command (graph source for every walker, car and lane; no stall while walking; no car off lane; every walker laps; anchors 3.5 m clear), plus the authored fallback. The command stays the long check; the suite now fails first if routing regresses |
| Build | `npm run build` | exit 0 (5.39 s) |
| World chunk | `dist/assets/main-BZSDfnBL.js` | 1,304.60 kB (gzip 419.24 kB) |
| Movement diagnostic | `npm run movement:check` (300 s at 60 Hz, hours 12, 16 and 21) | **PASS**, exit 0. 14/14 pedestrians and 12/12 vehicles `routeSource: 'graph'`; the 23 pedestrian runs that were walking show 0.00 s stalled, ≤ 0.40 m off route and 1.46–7.52 laps (the other 19 stand inside authored `work`/`idle` windows); vehicle 0.00 s still without waiting, 0.00 m off lane outside the blend, 2.91–4.30 laps; every routed lane within 0.5 m of its authored length; fallback without a graph reports `'authored'` and still moves. Tolerances printed by the run: body ≤ 2 m off route, ≤ 1.5 s still while walking; vehicle ≤ 0.5 m off lane, ≤ 2 s still without waiting; loiter anchor ≥ 3.5 m from a lane centre. The script is importable (`buildGraph`, `run`, `checkAnchors`, `checkFallback`) and `test/movement-check.test.js` drives it on every test run |
| Pedestrian crowd on the graph | headless `createTraffic()` over the real graph, 1 s of 60 Hz steps | 14 pedestrians across 10 beats, all `routeSource: 'graph'` (neon 201.6 m, current 201.6 m, meridian 109.6 m, vault 209.6 m, studio-row 76 m, diner 44 m, crown 46 m, 8th 112 m, depot 207.6 m, harborline 157.6 m); every body stays within 1.03 m of its own polyline, which is the pedestrian separation push, not a detour; `navGraph: null` reports `'authored'` |
| Pedestrian full route cycle | headless `createTraffic()`, 300 s at 60 Hz, hours 12, 16 and 21 (all 10 beats walking in one run) | 14 pedestrians, every one `routeSource: 'graph'`; **0.00 s** stalled while in `walk` state in all six runs, including at graph corners; laps walked 1.46–7.52 for every beat that is on a walking schedule (neon 1.71/1.82, current 1.50/1.66, meridian 3.40, vault 1.58, studio-row 3.98/4.25, diner 7.52, crown 6.90, 8th 3.20, depot 1.46/1.56, harborline 2.10); every step advances `distance` along the loop (0 backwards steps); worst body-to-polyline gap 1.69 m, which is a `work` anchor plus separation, never a detour. Pedestrians that stand still are inside an authored `work`/`idle` window (diner 07–14, crown 10–21, depot 08–20, harborline 09–19), not stalled |
| Browser | cloud browser, `world.html#debug`, local Vite | **blocked this checkpoint**: the stale `pv-*.freebuff.site` preview proxy answers 502 `container_unreachable` and the current `*.agent37.app` host asks for sign-in, so the pedestrian read was taken headlessly instead of in the tab |
| Sites preview deploy | `sites_deploy` preview, `freebuff-sites-build/manifest.json`, site `4f8b2c1e…` | **refused, not deployed**: the bundler allows 10 MiB for modules plus all assets combined for a non-OpenNext Worker (`remaining` in `common/src/sites/local-files.ts`), and this build is 65.5 MiB (40.0 GLB, 14.7 JPG, 4.4 HDR, 4.25 JS, 0.31 CSS, 145 files). Validation stopped on the 13 MB avatar, then on a 4.7 MB quantized copy, then on a 146 KB texture as the cumulative budget ran out; `activity.operations` is empty on the preview environment, so nothing reached the platform |
| Navigation graph in the browser | `debugNavGraph()` at `pc-high` | 353 nodes / 533 edges / 9,303.4 m, road 148, **1 component**, largest walkable 309, 0 isolated, 17/17 doors; across the avenue 40 m of kerb; Studio 808 kerb→door 8.8 m |
| Venue walkers on the graph | `debugCast()` at `pc-high` | 4/4 walkers `routeSource: 'graph'` (75.2 / 83.2 / 79.2 / 119.2 m, 5 graph nodes each); positions 0.000 m off their route polyline at three samples; distance advancing, stops rotating; capture `artifacts/rooftops/walker-graph-route.png` shows the Meridian Festival walker and host on the venue pavement |
| Browser | cloud browser, `world.html#debug`, local Vite | cast ready, routes advancing, LOD both directions, `sceneName: "district"`, rooftop layer 187 units at `pc-high` (`profile: "pc"`) and 14 at `mobile-low` (`profile: "mobile"`); three roof captures inspected; blade rear captured before and after the `board()` fix from the street |

Files in this checkpoint: new `src/world/game/rooftop-kit.js` and
`test/rooftop.test.js`; touched `src/world/game/city.js` (rooftop layer added,
inline per-building rooftop boxes removed, `roofBillboardBox` exported from the
placement constants, one-sided billboards with metal backs, D-1 comment corrected),
`src/world/game/midtown-art.js` (`board()` takes `back: false` for a solid-backed
sign, and its rear face now reuses the front geometry instead of flipping its own
tile U; the shopfront batch's rear plane got the same correction) and
`src/world/game/session.js` (`debugState().rooftops` with its budget, material
colours in `debugRenderAudit`, `debugObserve`, `debugSignBoxes` reporting every
sign quad with its facing), `src/world/game/street-kit.js` (`doubleSided` now
builds a real rear plane instead of a `DoubleSide` material) and
`src/world/game/street-2026.js` (the bay blade is named for picking),
`src/world/game/meshes.js` (`signBoard()` rear face, the third producer). Dead
`flipU` plumbing was removed from `midtown-art.board()` once the rear stopped
using it. New `src/world/game/nav-graph.js`, wired into `city.js`
(`sceneInfo.nav` / `navGraph`) and `session.js` (`debugNavGraph`).
`pedestrian-routes.js` gained `venueFrontageRoutes()`, which is what put a
pavement in front of every door, and `district.js` gained `PAVEMENT_LINKS` plus
`FRONTAGE_LANE` (the single 2.2 m offset both the kerbside links and the venue
frontages use). `nav-graph.js` lost the unused `crossing` layer,
the `sidewalkNodes` set and the `nearbyNode` helper when the door connector
started landing on pavement edges. New `task_plan.md` at the repo root carries the
standing backlog so the next session continues from the file instead of a prompt. New
`test/sign-reading.test.js` projects the real boards' corners through a camera on
each face's visible side. The roof and street
captures live under `artifacts/rooftops/`, which is git-ignored, so they are
evidence for this batch rather than committed assets.

Correction: the earlier revision of this table said the focused command covered
"33 tests" while running the glob that includes `pedestrian-rig`. The glob is 39
tests (33 pedestrian/population/district plus 6 rig); the row now records the
command and the count that command actually produces. The full suite had also run
before the `sceneName` fix landed, so it was re-run on the code committed here.

Known gaps in this certification: the browser check reads state, not pixels. No
screenshot was captured, the proxy's visual appearance was not inspected, and the
dwell→idle transition was only exercised in unit tests.

## 7. Next wave — TGG City Ecosystem

The consolidation target for the next batch is one connected city rather than
five systems that happen to run in the same scene:

1. **Rooftops — delivered, including pixel inspection.** `rooftop-kit.js` plans
   HVAC, vents, ducts, access bulkheads, tanks, masts and pipes from the existing
   building footprints, seeded per building and budgeted per profile; stats name
   the budget, the plan is proved clear of rooftop billboards, the boards read
   from the gateway with a solid back, and both the `pc` and `mobile` layers
   have been inspected as pixels. Next: decide whether plant needs its own proxy
   LOD now that the mobile layer is visible.
2. **Navigation graph — all three sources are in, and it measures the remaining
   gap.** `nav-graph.js` builds one node/edge graph over the pedestrian beats
   (`PED_ROUTES`), the venue frontages the cast actually walks
   (`venueFrontageRoutes()` in `pedestrian-routes.js`) and the traffic lanes
   (`TRAFFIC_LANES`), splits polylines where they cross (so lanes that meet share
   a junction) and lands each door on every pavement within 6 m — recomputed per
   route, because a door often stands between its own frontage and the beat beside
   it. `debugNavGraph()` reports it and answers a walk between two points.
   Measured: 356 nodes, 539 edges, 9,323.8 m, **1 component**, largest walkable 312,
   0 isolated, 17 of 17 doors connected through 39 connectors.
   `PAVEMENT_LINKS` (derived from `DISTRICT_ROADS`, both kerbs of every road at
   `FRONTAGE_LANE` out from the carriageway) joined the network, and because the
   avenue offset lands on exactly x ±14.2 it drew the same line the authored
   avenue beats already drew. `collinearOverlap()` now splits collinear segments at
   each other's ends and coincident pavement edges are merged: 13 edges covering
   236 m carry both route names (`routes: [...]`) and one length, which is why the
   total fell from 9,579.8 m rather than growing. This is the honest number, not a
   smaller district.
   `FORECOURT_LINKS` adds the one path the network was missing: Studio 808's
   frontage is 11.6 m behind the Studio Row kerb, past the 6 m door connector, so a
   forecourt link runs from the kerb to the frontage and the venue's door is now
   8.8 m from the pavement. A walk from the free-roam spawn approach to The Neon
   Room door is 117.6 m and chains `studio-row:north-pavement` →
   `meridian-ave:east-pavement` → `neon-walk` → `neon-room:entrance`.

   **First consumer: the venue walkers.** `graphLoopRoute()` turns a graph path into
   the closed out-and-back loop a walker already understands (corner → door → corner,
   then the same pavement home, listed explicitly so `sampleRoute`'s closing segment
   is not a line through the block). `venueWalkRoute()` asks the graph first and falls
   back to the authored frontage when there is no answer, so a walker never stands
   still. At `pc-high` all four cast walkers report `routeSource: 'graph'` with five
   graph nodes — Neon Room 75.2 m, The Vault 83.2 m, The Crown 79.2 m, Meridian
   Festival 119.2 m — and their rendered positions sit 0.000 m off the route polyline
   across repeated samples, with distance advancing and the stop rotating
   `corner-a → door → corner-b → door-return`. Rate in the captured tab was
   ~0.1 m/s because it renders at a couple of frames a second; that is the capture
   environment, not the walk speed.
   Pedestrians and traffic: the crowd walks the graph too. `graphBeatRoute()` snaps
   each authored waypoint of a beat and walks every leg — including the closing one
   — through `findPath`, dropping a return to the start node so the loop closes
   implicitly; `pedestrianWalkRoute()` returns the authored loop when any leg cannot
   be walked. At 22:00 all 14 pedestrians across the 10 beats report
   `routeSource: 'graph'`, and `navGraph: null` reports `'authored'`. The guard that
   skipped collinear merging for roads was cut in the same pass: it was added on the
   belief that collinear splitting caused the 148 → 150 road edge count, but the
   forecourt crossing did. Measured both ways, the district graph is identical —
   353 nodes / 533 edges / 9,303.4 m, road 148 — because the avenue lanes meet at
   T-junctions (the outer U-turn is split where the inner lane's corner lands on it)
   rather than lying collinearly over one another.
   Traffic: the lanes drive the graph too. `graphLaneRoute()` composes each
   authored lane out of road-layer nodes (waypoint → `findPath` → next waypoint,
   closing leg included), so an intersection is a node the avenue and the cross
   street share instead of two loops crossing in empty space. The layer is the wall
   between the populations: vehicles path over `DRIVABLE_LAYERS` only, and the
   nav-graph test asserts every step of every routed lane is a `road` edge and that
   the routed lane keeps its authored length within 0.5 m — routing composes the
   same loop, it does not find a new way round the block. `createTraffic()` builds
   its lanes from that result, `vehicleSnapshot()` reports `routeSource` per car and
   `laneSnapshot()` reports it per lane. The authored lane is the fallback when a
   leg cannot be driven. Measured at hours 12, 16 and 21 over 300 s: 12/12 vehicles
   `'graph'`, 2.91–4.30 laps per car, 0 s standing still without an excuse, 0.00 m
   off their lane outside the lane-change blend.
   The first run of that check found the whole avenue stopped at 21:00 and traced it
   to the load-in crew's loiter anchor standing 0.6 m from the inner lane's centre:
   the cars were right, the anchor was in the road. It now stands on the kerb at
   `(16, -85.8)`, the avenue keeps moving, and the check refuses any anchor within
   3.5 m of a lane centre.
3. **Population pressure.** A scenario with more candidate residents than the
   profile cap, certified in the browser, so mobile caps are observed rather than
   inferred.
4. **Performance budget object.** A single measured budget (draw calls,
   triangles, textures, mixers, actors) consumed by the adaptive-quality path,
   with every field sourced from a real counter.
5. **District variation.** Reusable district configuration for building mix,
   storefront density, furniture and lighting character, so the next district is
   a configuration rather than a copied block.
