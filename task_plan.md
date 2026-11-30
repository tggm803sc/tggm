# TGG World — task plan

Standing backlog for the browser world (`world.html` / `src/world`). Seeded from
`docs/engineering/TGG-GRAPHICS-STUDIO-RUNTIME-MATRIX-2026-11-29.md` §7 and its
defect register.

## How to continue without a prompt per step

1. Read this file first, then `docs/engineering/TGG-GRAPHICS-STUDIO-RUNTIME-MATRIX-2026-11-29.md`.
2. Take the top unchecked item in **Now**, finish it end to end (code, test, browser
   evidence, matrix row), then update **Progress** here and the matrix, and commit.
3. Do not stop after an audit, a plan or a single fix: after the commit, take the next
   unchecked item in the same session.
4. Pause only for: a destructive or external action (push, deploy, deleting data),
   a missing credential, or a decision only the owner can make. Everything else is
   covered by the item's "done when" line.
5. Never mark an item done without its evidence line filled in — a command and its
   exit status, a browse query result, or a capture path.

## Now

- [x] **Navigation graph — cover the district.** Done: one graph over pedestrian
      beats, venue frontages, kerbside pavement links, forecourts and traffic lanes;
      overlapping collinear pavement merged to one edge carrying every route name.
      Measured at `pc-high`: 356 nodes, 539 edges, 9,323.8 m, **1 component**,
      largest walkable 312, 0 isolated, 17/17 doors, 39 connectors; spawn approach
      to The Neon Room door 117.6 m; Studio 808 kerb to door 8.8 m.
- [x] **Navigation graph — venue walkers on it.** `graphLoopRoute()` + `venueWalkRoute()`;
      4/4 walkers at `pc-high` report `routeSource: 'graph'`, positions 0.000 m off
      their route polyline, distance advancing; authored frontage is the fallback.
- [x] **Navigation graph — pedestrian crowd on it.** `graphBeatRoute()` +
      `pedestrianWalkRoute()`; every beat's authored waypoints are snapped and each
      leg walked through `findPath`, with the authored loop as the fallback. Measured
      headlessly through `createTraffic()` over the real graph: 14 pedestrians / 10
      beats, all `routeSource: 'graph'`, bodies within 1.03 m of their polyline (the
      separation push), `navGraph: null` reports `'authored'`. Full-cycle check: 300 s
      at 60 Hz at hours 12, 16 and 21 covers every one of the 10 beats on a walking
      schedule — 0.00 s stalled while walking, 1.46–7.52 laps each, 0 backwards
      steps; the only still figures are inside authored `work`/`idle` windows.
      Also cut the collinear
      road guard: measured with and without it, the graph is identical (353 nodes /
      533 edges / 9,303.4 m, road 148), because the avenue lanes meet at T-junctions
      rather than lying over one another.
- [x] **Navigation graph — traffic on it.** `graphLaneRoute()` composes each lane
      from road-layer nodes (closing leg included) and `createTraffic()` builds its
      lanes from that, reporting `routeSource` per car and per lane; the authored
      lane is the fallback. Evidence: `npm run movement:check` (300 s at 60 Hz,
      hours 12/16/21) — 12/12 vehicles `'graph'`, 2.91–4.30 laps each, 0 s still
      without waiting, 0.00 m off lane; every lane within 0.5 m of its authored
      length; nav tests assert every lane step is a `road` edge. The first run found
      the load-in crew standing in the avenue's inner lane (anchor −4,−86, 0.6 m from
      the centre) with the avenue queued behind them all night; anchor moved to the
      kerb at (16, −85.8), and the check now refuses any anchor within 3.5 m of a
      lane centre.
- [x] **Movement diagnostic in CI habit.** `npm run movement:check` is the
      reusable 300 s headless check (crowd + traffic, stated tolerances in
      `scripts/movement-cycle-check.mjs`), and it now also runs on every
      `npm test`: the script exports `buildGraph`, `run`, `checkAnchors` and
      `checkFallback`, and `test/movement-check.test.js` drives them over 20 s and
      two 15 s spans at hours 12, 16 and 21. Done: `node --test
      test/movement-check.test.js` **4/4 pass** (1.94 s) with every walker, car and
      lane `'graph'`, no stall over tolerance, every walker lapping, anchors 3.5 m
      clear and the authored fallback moving; `npm run movement:check` still
      **PASS**, exit 0 after the refactor; `npm test` 1,473 passed, 0 failed.
- [ ] **Publish the Sites preview (blocked on the account).** The build and the
      Workers path are ready (`freebuff-sites-build/manifest.json`, workerd serves
      every page and the 13 MB GLB), but the account holds 10 saved sites and
      6 published, so `sites_create` is refused. Surveyed 2026-11-30: only
      **TGG Suno** (`5ce4452c…`) has no bindings in either environment, so it is
      the one site whose deletion loses code and nothing else; TGG Monopoly,
      TGG Suno Preview and Reel Studio — Project Hub each own D1 databases.
      Resume when a slot exists.
- [ ] **Rooftop plant proxy LOD decision.** The mobile roof layer is now visible
      (7 roofs / 14 units). Decide whether plant needs its own proxy LOD, and if
      yes add it to `rooftop-kit.js` with a budget row per profile.
      Done when: either a measured reason not to (draw calls / triangles of the
      layer at `mobile-low`) or a proxy tier with a browser capture.
- [ ] **Population pressure scenario.** More candidate residents than the cap,
      certified in the browser, so mobile caps are observed rather than inferred.
      Done when: `debugPopulation()` at `mobile-low` reports residents at the cap
      with a non-zero `capped` count, captured in the browser.
- [ ] **Performance budget object.** One measured budget (draw calls, triangles,
      textures, mixers, actors) consumed by the adaptive-quality path, every field
      from a real counter.
      Done when: `debugState()` exposes the budget object and the adaptive path
      reads it; the numbers match `debugRenderAudit()`.
- [ ] **District variation.** Reusable district configuration for building mix,
      storefront density, furniture and lighting character, so a second district
      is a configuration rather than a copied block.
      Done when: a second district builds from config alone and a test asserts two
      configurations produce different building mixes from the same builder.
- [ ] **Proxy LOD appearance as pixels** (open, low). Capture a tier-1 pedestrian
      frame before changing proxy art.
      Done when: `artifacts/rooftops/cast-lod1.png` exists and is inspected.
- [ ] **Street-kit bay blade double-sided audit** (closed by `7d5d689`; keep the
      regression): `node --test test/sign-reading.test.js` must stay green and
      cover every sign producer that grows a rear face.

## Later

- Weather foundations: rain/snow particles reacting to the existing `weather` plan.
- Venue interiors on the shared graph (interior waypoints, not just doors).
- Asset library entries for the rooftop kit and the district props.

## Progress

| Date | Checkpoint | What landed |
| --- | --- | --- |
| 2026-11-29 | `9585fd8` | Rooftop plant planned per profile; billboards one-sided with metal backs. |
| 2026-11-29 | `0d5609f` | Every `midtown-art.board()` rear face reads correctly; sign-reading projection test; `debugSignBoxes`. |
| 2026-11-29 | `7d5d689` | `street-kit` `doubleSided` boards get a real rear face; Studio Row bay blade captured. |
| 2026-11-29 | `9065394` | `meshes.signBoard()` rear fixed (The Crown `QUEUE`); world swept for mirrored backs; dead `flipU` removed. |
| 2026-11-29 | `9b2b4bf` | Navigation graph module over pedestrian beats, traffic lanes and venue doors; district wiring; `debugNavGraph()`; 7 tests. |
| 2026-11-29 | `905f387` | Venue frontage routes added to the graph; every door connected (17/17); `crossing` layer and dead helpers removed; 8 tests. |
| 2026-11-29 | `b9953f3` | Kerbside `PAVEMENT_LINKS` joined the pavements (17 walkable components → 2); projection maths collapsed into `projectOnEdge`/`landingOn`; 10 tests. |
| 2026-11-29 | `b9d834a` | Collinear pavement merged (236 m shared, length no longer double-counted); Studio 808 forecourt link (1 walkable component); 12 tests. |
| 2026-11-29 | `db09929` | Venue walkers routed through `findPath` with frontage fallback (4/4 on graph); forecourt moved to the near kerb so it no longer crosses Studio Row (road edges 150 → 148); 15 tests. |
| 2026-11-30 | `399aab8` | Pedestrian crowd routed through `graphBeatRoute()` with the authored loop as fallback (14/14 on graph, `'authored'` without a graph); collinear road guard cut after measuring the graph identical with and without it; 17 tests. |
| 2026-11-30 | `42ced5d` | Full pedestrian cycle certified over three 300 s runs (10/10 beats, 0.00 s Walk-state stalls, 1.46–7.52 laps, monotonic distance); dead fallback object and split route identity removed. |
| 2026-11-30 | `acce2d2` | `movement:check` imported by the suite: the script is importable and `test/movement-check.test.js` asserts the same tolerances on 20 s / 15 s headless runs across hours 12, 16 and 21 (4 tests); 1,473 tests, diagnostic PASS, build exit 0. |
| 2026-11-30 | `a6f37f2` | Traffic routed on the graph's road layer (`graphLaneRoute`, `DRIVABLE_LAYERS`, per-car/per-lane source, authored-lane fallback, 19 nav tests); `movement:check` kept as the reusable 300 s diagnostic with stated tolerances; load-in anchor moved out of the avenue's lane after the check caught the nightly queue; 1,469 tests, build exit 0. |
