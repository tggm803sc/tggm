# Pass 6 — Chester graphics FPS regression profile and optimization

Date: 2027-01-02. Scope: isolated experiment only
(`TGG-World-Cinematic-Chester-20270102-isolated-asset-pass/world`).
Baseline candidate, pass-5 evidence, saves and lockfile stay frozen.

## Verdict

The reported 2x FPS drop is **not a true 2x frame-time regression**. The matched
captures flip between two headless Chrome frame-pacing plateaus:

- about **6.1 ms / 163.9 fps**
- about **12.1 ms / 82.6 fps** (or 18.1 ms / 55.2 fps on a slower plateau)

Uncapped matched runs on the RTX 4060 with the same camera, time, weather,
PC-high profile and buffer scale show:

| View | Baseline uncapped median | Optimized uncapped median |
| --- | --- | --- |
| Gameplay (two passes) | 8.4 ms / 119.0 fps; 7.8 ms / 128.2 fps | 8.3 ms / 120.5 fps; 8.0 ms / 125.0 fps |
| House elevation, 0.75 scale | 10.0 ms / 100.0 fps; 10.0 ms / 100.0 fps | 10.4 ms / 96.2 fps; 10.2 ms / 98.0 fps |

No reliable median speedup is claimed: the difference is within run-to-run
noise. The optimization cuts hidden shadow-pass and grass triangles without
lowering resolution or removing visible detail.

## Cost breakdown from the profile

| Item | Measured cost | Finding |
| --- | --- | --- |
| Dense grass | 1,500 tufts x 18 blades = 108,000 tris; hiding lawn/groundcover (-216k tris) left gameplay at 8.7 ms vs 8.4-8.7 ms full | Below noise |
| Geometry/frontage | Hiding frontage (-7.2k tris) moved gameplay 8.7 -> 8.5 ms and house 11.2 -> 10.9 ms | Small/noisy |
| Character point light | Removing `player-face-fill` PointLight moved gameplay 8.4-8.7 -> 8.1-9.2 ms (earlier 0.3-0.4 ms) | Real but small |
| Car | Hiding the car moved gameplay 8.3-8.7 -> 6.4-7.1 ms and house 10.5-11.5 -> 9.5-10.1 ms | Largest controllable cost |
| Car shadow casters | 204-mesh car casts into shadow pass; shadow refresh every 0.4 s when still | Added shadow hits in captured frames |
| Materials | 2,576 meshes / 1,211 materials in scene; car ~204 meshes / 385 draws | No new material regression found |

## Smallest reversible graphics-only change

Five source files, `asset-pass-evidence/perf-pass6/optimization.patch`
(5,397 bytes; forward and reverse verified byte-for-byte with
`patch --binary -p1`):

1. **Grass LOD (instancing)** — `chester.js` / `chester-vegetation.js`:
   split the front lawn into near (18-blade) and far (10-blade) InstancedMesh
   batches. Same material, mown height and placement; 10-blade far geometry is
   used only outside 8.2 m from the lawn centre. Two draw calls instead of one.
2. **Car shadow culling** — `sedan.js` / `vehicle-lighting.js`:
   only painted bodywork and tyres cast shadows. Glass, cabin, trim, lamps and
   seals keep all visible geometry but skip the shadow pass.
3. **Material character fill** — `session.js`:
   removed the global `player-face-fill` PointLight (1.75 intensity, 3.8 m) and
   lifted character diffuse maps through `emissiveMap` at 0.12 intensity. The
   face keeps its read without a per-fragment point light on every material.

Invariants: `package-lock.json` hash unchanged
(`03387cb7...`), no resolution/quality reduction, no save changes, no edits
outside the isolated world, no changes to LITO's Columbia, Bonnie's Charleston
or Dot.

## Matched before/after evidence

Captures: `asset-pass-evidence/perf-pass6/captures-opt/`
(baseline label `baseline`, optimized label `optimized`; RTX 4060 ANGLE D3D11;
PC-high; day 14, hour 17.8, weather seed 0). Screenshots and side-by-side
contact sheets (`downscaled/compare-*.jpg`) show the pass-5 visible detail
(shutters, window boxes, gutters, car detail, dense grass) is retained. The
lawn keeps dense coverage and the face/character read is preserved.

Run: `opt-build.log` (`perf-pass6-20270102`), `dist/world.html`
`bd7fecb0...`, chunk `dist/assets/world-CcXsxbID.js`
`ca6e7bd2...`, same Horizon GLB `113c7e90...`, same lockfile.

### Draw/triangle receipts (capped matched captures)

- Pre-opt pass-5 vs optimized, non-shadow-refresh views: **-46,464 to
  -46,488 triangles** (e.g. house elevation 1,548,173 -> 1,501,709;
  grass macro 1,517,687 -> 1,471,223; photo overview 1,496,097 -> 1,449,609).
- Gameplay captured on a shadow-refresh frame: **1,853,606 tris / 1,263 calls
  -> 1,409,461 tris / 937 calls** (-444,145 tris; -326 calls) from car shadow
  culling plus grass LOD.
- Compared with untouched baseline, optimized still carries +195,520 visible
  pass-5 triangles at house elevation (1,306,189 -> 1,501,709). This is the
  visible grass, car and frontage detail, not a pass-6 regression.

### Frame-time receipts

- Full matched capped captures: `capture-baseline-opt.log`,
  `capture-optimized.log`; zero console/page/request errors.
- Uncapped matched comparison: `compare-baseline-opt.json`,
  `compare-optimized-opt.json`; medians in the table above.
- Capped pacing flips: pass-5 house elevation read 55.2 fps, optimized read
  82.0 fps; photo-character-back flipped 82.6 -> 55.2 fps. Same scene, same
  camera/quality, so this is pacing variation, not a proven speedup.
- Full profile and ablation receipts: `ablation-uncapped.json`,
  `ablation-targeted.json`, `compare-baseline-uncapped.json`,
  `compare-final-current-uncapped.json`, `discovery.json`.

## Tests and preview verification

- Car-focused set: **16/16 passed** (`focused-tests-opt-cars.log`).
- Broad car/character/environment set: **91 passed, 1 failed**
  (`focused-tests-opt.log`). The only failure is the known pre-existing frontage
  annex assertion; frontage source/thresholds were not touched.
- Functional regression suite: **123/123 passed**
  (`regression-func-tests-opt.log`).
- Live browser regression on the rebuilt preview
  (`http://127.0.0.1:4198/world.html`, compiled `world/dist`):
  **PASS**, zero console/page/request errors; walk 3.21 m, turn 1.26 rad,
  turned walk 2.14 m, house front stopped at z 7.72, drive 13.5 m/s / 17.87 m,
  brake 0, exit to foot, Atlas/Life/Studio 808 opened/closed, scene round-trip
  passed, reload gap 0, owner sentinel preserved, career/garage preserved
  (`live-functional-regression-opt.log`, `live-regression/`).

## GitHub draft branch

Authenticated writer: `tggm803sc` (`gh`). `tggm803sc/tggm` `main` has moved
since the isolated baseline (different `session.js`, `sedan.js`, `chester.js`,
`chester-vegetation.js`, `package-lock.json` blob hashes), so overwriting its
source from this isolated tree would risk unrelated changes. Instead, the
review branch `review/chester-graphics-perf-pass6-20270102` is cut from `main`
and carries only the reversible patch, manifest, summary and this report under
`reviews/chester-graphics-perf-pass6-20270102/`. Main is not merged or
modified. Receipt: `perf-pass6/github-branch-receipt.json`.

## Files

Evidence: `asset-pass-evidence/perf-pass6/`
- `optimization.patch`, `final-change-manifest.json`,
  `final-build-manifest.json`, `optimization-summary.json`
- `captures-opt/` (baseline + optimized PNGs and metrics,
  `downscaled/compare-*.jpg`)
- `capture-baseline-opt.log`, `capture-optimized.log`, `opt-build.log`
- `focused-tests-opt-cars.log`, `focused-tests-opt.log`,
  `regression-func-tests-opt.log`, `live-functional-regression-opt.log`
- `compare-baseline-opt.json`, `compare-optimized-opt.json`
- `profile-findings.json` / ablation JSONs
