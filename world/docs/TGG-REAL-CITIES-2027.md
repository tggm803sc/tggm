# TGG REAL CITIES — PHASE 23

Real, licensed geography is now in the world. Chester, 721 East in Charlotte and
the I-77 corridor all carry the actual street network, building footprints,
waterways and elevation of their real places, loaded from data committed under
`world/public/geo/` and composited into the authored scenes.

This document states exactly what is surveyed data, what is authored game
geometry, and what was measured. Nothing here claims a frame rate that was not
measured on hardware.

## 1. The data

All six extracts were downloaded from this machine with
`world/scripts/fetch-geo.mjs` and are committed with the game, so the world does
not need a network at run time.

| Dataset | Roads | Buildings | Waterways | Terrain range | File |
| --- | --- | --- | --- | --- | --- |
| `chester` | 236 | 123 | 0 | 139–182 m | 126 KB |
| `rock-hill` | 861 | 614 | 26 | 179–210 m | 352 KB |
| `fort-mill` | 409 | 480 | 67 | 168–210 m | 233 KB |
| `charlotte` | 2,651 | 1,186 | 31 | 190–235 m | 929 KB |
| `721-east` | 451 | 1,672 | 48 | 207–236 m | 473 KB |
| `i77` (corridor) | 6,417 | 5,683 | 1,281 | 148–220 m | 2.7 MB |

**Licences.** Features: © OpenStreetMap contributors, **ODbL 1.0**, fetched via
the Overpass API. Elevation: the AWS `elevation-tiles-prod` Terrarium tiles
(Mapzen/Amazon, built from SRTM and GMTED), **CC-BY 4.0**. Both are recorded in
every file's `provenance` block, and `validateGeoDataset()` refuses any dataset
whose licence is not ODbL or whose source/version is missing — the runtime
cannot present unlicensed or invented geometry as real.

The fetch is reproducible:

```
node scripts/fetch-geo.mjs            # every place
node scripts/fetch-geo.mjs chester    # one place
```

Projection is local equirectangular metres around each place's origin (+x east,
+z south), quantised to 0.5 m and simplified (RDP 0.35 m for roads, 0.4 m for
footprints, 1.0–1.2 m for land and water) so the browser never handles lat/lon.

## 2. What the runtime builds

New module family, `world/src/world/geo/`:

| Module | Builds | Notes |
| --- | --- | --- |
| `dataset.js` | loader, provenance gate, bilinear elevation sampler | clamps outside the grid; `terrainDatum` keeps scenes at y≈0 |
| `terrain.js` | shaded terrain mesh from the DEM **plus walkable ground tiles** | flatten zones under authored pavement; slope filter at 0.42 so a cliff is visible but not standable |
| `streets.js` | asphalt ribbons, kerbs, sidewalks, lane markings, bridge decks and rails | widths from OSM tags, else road class; follows the terrain sampler |
| `buildings.js` | real footprints extruded to tagged heights, merged into three height bands | glazing strips on tall walls; colliders per footprint |
| `water.js` | rivers/streams as ribbons, ponds as polygons | 33 streams and 4 ponds around 721 East, 52 streams along I-77 |
| `residential.js` | porches, gables, garages, driveways, fences, mailboxes, trees on real house footprints | deterministic per building id |
| `interstate.js` | real I-77 carriageways, 44 real bridge ways, ramps, gore/chevrons, signage, fuel, rest area, guardrails, trees | 16 bridges and 42 ramps within the built radius |
| `interiors.js` | kitchen, bedroom, bathroom, studio, living-room kits | 5–96 draws per kit, tested, **not yet placed** (see limits) |
| `lod.js` | distance LOD, frustum cull, triangle/draw budget, adaptive quality with hysteresis | `DEVICE_PROFILES` for `rtx-4060` and `android` |
| `district.js` | assembles a place for a scene, with flatten zones and clearings | `attachRealPlace` resolves asynchronously into a live scene root |

## 3. Where it is used

| Scene | Dataset | Placement | Measured layer cost |
| --- | --- | --- | --- |
| `scene-neighborhood` (Downtown Chester) | `chester` | 70 m north of the authored block, flattened under Main Street, clearings over the playable street | 7 draws · 9,012 tris · 1,800 m span · **34.4 m real relief** · 170 roads / 14,860 m · 120 buildings |
| `scene-apartments` (721 East) | `721-east` | around the building, 46 m clearing, flattened pad | 11 draws · 22,082 tris · 1,600 m span · **25.9 m relief** · 700 buildings · 33 streams · 4 ponds |
| `scene-corridor` (I-77) | `i77` | along the compressed carriageway, corridor kept clear | 6 draws · 8,166 tris · 2,800 m span · **40.4 m relief** · 310 buildings · 52 streams |

Each scene still owns its authored playable set: the family home's block, the
721 East building and its courtyard, and the drivable 900 m corridor. The real
fabric is the town, the block and the land around them, and the flatten zones
guarantee it never lifts or intersects the ground the player walks on.

## 4. Measurements

Live renderer counters, read from `window.__TGG_WORLD__.graphics().stats` after
each scene finished loading its fabric:

| Scene | Draw calls | Triangles |
| --- | --- | --- |
| Chester | 562 | 390,328 |
| 721 East | 729 | 461,371 |
| I-77 corridor | 539 | 364,317 |

The geography layer itself is 6–11 draw calls and 8k–22k triangles per scene —
merged, not one draw per building.

**Frame rate was not measured on hardware.** Every capture on this machine runs
under SwiftShader (ANGLE/Vulkan software), which reported 1–2 fps and 421–1,245
ms frames. Those numbers say nothing about an RTX 4060 or a phone, so none are
reported as performance. `world/scripts/measure-gpu.mjs` exists to produce that
measurement on a real GPU: it tries hardware WebGL first, records renderer
string, mean/p50/p95/p99 frame times, `renderer.info` memory and the JS heap,
and marks the report `software: true` when it could not get off SwiftShader.

## 5. Evidence

Matched pairs in `screenshots/reality-2027/`, captured by
`world/scripts/capture-real-cities.mjs` from one build with one camera set. The
`nogeo` run sets `window.__TGG_GEO__ = false` before any scene loads, so the two
halves differ only by the geography layer.

| Frame | Sampled pixels changed |
| --- | --- |
| `chester-aerial` | 52.5 % |
| `apartments-rooftop` | 34.0 % |
| `interstate-verge` | 33.2 % |
| `interstate-verge-low` | 17.3 % |
| `chester-street` | 12.9 % |
| `interstate-drive` | 7.3 % |
| `apartments-courtyard` | 1.3 % |

## 6. Tests

`node --test test/*.test.js` → **2,227 passing, 0 failing, 3 skipped** (2,179
before this phase). The new suites are `geo-real`, `geo-district`,
`geo-residential`, `geo-interstate`, `geo-interiors` and `geo-lod`: 48 tests
covering provenance refusal, real feature counts, elevation continuity and
apron slope limits, street/footprint merging, determinism, collider shape,
LOD and budget maths and interiors.

## 7. Limits — read these before quoting the work

* **Not a survey.** Footprints are OSM contributions, not cadastral data; heights
  are tags or area-based estimates; elevation is a 96×96 DEM grid, about 24 m per
  cell. Real metres are used in the fabric, but the playable scenes remain
  compressed game space.
* **Fog shortens the view.** The session draws to about 220 m, so real buildings
  beyond roughly 150 m read as pale masses. This is why the fabric is placed
  close to the playable areas.
* **Steep ground is not walkable.** Terrain collision is a slope-filtered apron;
  a riverbank or a rail cut is visible but cannot be climbed. Real driving on
  real grades is not simulated.
* **The real I-77 is not overlaid on the corridor.** The corridor scene keeps its
  authored carriageway so its anchors, fuel stop and arrival gate stay valid.
  `interstate.js` builds the real alignment (16 bridges, 42 ramps) and is tested,
  but wiring it in would duplicate the authored roadway and break the prompts.
* **Interior kits are built and tested but not placed.** The 721 East unit
  already carries hand-authored kitchen, bath, bedroom and studio furniture from
  an earlier phase; replacing it risks regressions that were not worth the
  remaining time this batch.
* **No hardware FPS.** See §4.

## 8. Phase 24 — all six places, one road graph

Rock Hill now surrounds Exit 82 on the corridor, Fort Mill sits by the state
line, and downtown Charlotte surrounds the Meridian district, so all six
datasets are live in a scene.

`geo/route.js` builds a navigable graph from the same data and `geo/navigation.js`
places the six places in one compressed world frame joined by I-77. Three
topology repairs make routing possible at all, because the fetch simplifies
polylines and loses the shared vertex at a junction:

1. crossings split segments into shared nodes;
2. a road end within 3 m of another segment splits it (T junctions);
3. components that nearly touch at 30 m are stitched together.

Largest connected component: **25 % → 94 %** of nodes. `planJourney(graph,
'family-home', '721-east')` returns one route over 40 km with named steps, and
each city is reachable from the family home.

Limits added by this phase: the journey is navigable and measured but not yet
driven end to end in-world (scene entry still happens at scene boundaries), and
traffic signals, the map UI, interiors placement and streaming LOD are not in
this increment.

## 9. Phase 25 — the graph drives the car

`geo/guidance.js` turns the graph into instructions: the spine is the longest
road polyline a scene already publishes, so guidance can only ever name a street
that scene built. Each frame reports the next named milestone ahead, the
distance to the destination anchor, the lateral offset (45 m off the spine is
`offRoute`) and whether the car has arrived.

The corridor HUD now reads from it instead of from hardcoded z-offsets:
`Exit 82 · Rock Hill in 475 m · 905 m to Charlotte · 721 East`.

Scene edges are gates, and a gate is a handoff: crossing it loads the next built
place with the speed and heading carried across, no menu and no keypress.

| Gate | Crossing | Carries |
| --- | --- | --- |
| Chester | Main Street `x ≥ 52` (`gte`) | into `scene-corridor`, speed preserved |
| Charlotte | corridor `z ≥ 908` (`gte`) | into `scene-apartments`, trip recorded, parked |
| Chester (return) | corridor `z ≤ 12` (`lte`) | into `scene-neighborhood`, speed preserved |

Direction comes from the journey: `session.setJourney('chester')` swaps the
gates, so the same corridor is the drive home rather than a second road. Each
gate declares its `sense` (`gte` / `lte`) instead of inferring it from the sign
of the threshold: a southbound gate at `z 12` used to fire anywhere up the
corridor, which teleported the car the moment the phone routed home.

A leg ends at the gate it leaves through, measured on that gate's axis, so the
drive home counts down to Chester (`Chester in 290 m`) instead of to the far end
of the northbound carriageway. Arrival anchors are tagged with the destination
they belong to (`corridor.arrival.destination = 'charlotte'`), so the return leg
ignores Charlotte's gate, and entering the scene the journey ends in reads as
`Arrived · Chester · family home` with 0 m remaining.

A divided carriageway publishes both lanes as polylines of the same length, so
`polylineCandidates` keeps every road within 2 % of the longest and the guide
follows the lane the car is actually in: driving back down the southbound lane
is on route, not 18 m off it.

Verified in the running build, not only in tests: outbound gate
(neighborhood → corridor), Charlotte gate (corridor → 721 East parking lot,
player on foot beside the car) and the inbound gate (corridor → Main Street),
with the HUD reading `Main Street · I-77 on-ramp in 47 m` on arrival in Chester.

The corridor's milestones are its own landmarks: `CORRIDOR_LANDMARKS` in
`corridor-scene.js` holds Exit 82, the state line, Fort Mill and the arrival
gate once, and the sign, the map zone, the arrival anchor and the guidance read
the same numbers. A scene that publishes `milestones` drives the HUD;
`SCENE_MILESTONES` in `guidance.js` is only the fallback for a place with no
landmark of its own, so an instruction can no longer name a z the scene never
built.

The phone's Map app is the destination picker: `session.journeyPhoneView()`
feeds a `journey` block into the same data the minimap and the HUD read, so the
phone shows the route polyline, the current instruction, the remaining scene
metres and an `Arrived` state. Tapping a destination calls
`navigateTo('journey:chester')`, which swaps the gates through `setJourney` and
closes the phone; the drive home is a tap rather than a QA hook.

Verified in the running build through the phone itself: in the corridor the
Map app read `Charlotte · 721 East — Exit 82 · Rock Hill in 186 m · 616 m
remaining — LIVE ROUTE` with a `Drive` button on Chester. Tapping it switched
the destination (`Chester in 290 m`) without changing scene; routing to
Charlotte and driving to `z 906` made the same row read `Arrived · Charlotte ·
721 East`; crossing the return gate landed in Chester with `Arrived · Chester ·
family home · 0 m remaining`.

The way home has its own road. Exit 84 (`CORRIDOR_LANDMARKS.exit84`) diverges
from the southbound carriageway at `z 150` and runs as a paved, edge-lined,
barrier-railed ramp down to the SC-9 pavement, where it merges and continues to
the Chester gate: the last 62 m are built ground with matching `grounds`
surfaces, road polylines in `map.roads`, collider posts and the `EXIT 84 /
Chester · SC-9` sign, so the return drive is never on the verge.

Straying more than 45 m for 45 consecutive frames is now a re-plan, not only a
warning: `updateAt` rebuilds the route onto the nearest published road
(`REJOIN_FRAMES`, `guidance.replans`) and the instruction reads
`Re-route · …` on that frame.

The city junction is #300's: the 721 East lot links east to Meridian Avenue and
back, so `meridian` is a phone destination reached through Charlotte's lot and
the picker says so (`via`). Road links and gates share a 1.5 s transition
cooldown, and a link spawn outside its target scene's authored bounds is
discarded in favour of the scene's own spawn, so a crossing can neither fire
twice nor drop the car into the void.

Not yet: the airport still has no drivable road from the interstate net, and
there are no signal heads on the SC-9 junction, so those two remain open.
