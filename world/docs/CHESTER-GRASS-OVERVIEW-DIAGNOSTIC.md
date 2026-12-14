# Chester 216-blade overview diagnostic — isolated child of PR #644

**Purpose:** measure *why* whole-neighborhood instancing performed poorly
in realistic checkpoint views before choosing a production change.

## Earlier exact-head evidence: #644 at 472b6b5

- Original Chester handoff: uninstanced 252 -> globally-instanced 241,
  **11 real draw calls saved**; +3,264 triangles under the global mesh.
- Family frontage: uninstanced 336 -> globally-instanced 289,
  **47 real draw calls saved**; +2,688 triangles under the global mesh.
- Each checkpoint: exactly 240 rendered frames per mode in one scene,
  traffic static, camera and vehicle fixed, and 0% screenshot difference.
- There are **18 clumps x 12 blades**. Each blade is 16 triangles.
  Because 3,264 / 16 = 204, the handoff triangle delta is
  consistent with 204 extra off-frustum blades being drawn in the
  single global batch; i.e. just 12 source blades/frustum, 1 clump.
  Frontage 2,688 / 16 = 168 -> 48 source blades/frustum, 4 clumps.
  This is an inference from geometry totals, not a direct previous
  frustum census.
- Full first-night normal-touch functional CI at exact GitHub checkout
  head #644 passed **164 steps, 0 failures**, three 240-frame windows;
  downloadable evidence artifact #16732001490. Physical devices not run.
  The `batch17-acceptance.json` `buildRef` is the GitHub pull-request
  merge SHA because its script prioritizes `GITHUB_SHA` over
  `TGG_BUILD_REF` in that CI environment. The workflow itself checked
  out `github.event.pull_request.head.sha` exactly; do not mistake
  JSON `buildRef` for verified in-app source-head identity.

## Follow-up diagnostic, NOT a gameplay claim

This child branch adds only a new **grass-overview** QA camera and
actual 216-original-blade Three.js frustum census at each mode.
It uses the existing `chester-perf.html` disposable same-scene
renderer and no save or game session.

- Camera x=0,y=285,z=-15, looking almost vertically downward,
  original 72-degree vertical FoV, 390x844 portrait at 0.75 render scale,
  same Three.js scene and frozen traffic. The camera height is deliberately
  unrealistic for normal gameplay: the 18 authored clumps are spread from
  x=-60.5 to +60.5, z=-60 to +30. This stress viewpoint is to establish
  the theoretical maximum global-batching savings, not typical
  car-driving performance or meaningful grass-pixel visual quality.
- Exact source blade `THREE.Frustum.intersectsObject()` census must show
  216/216 for BOTH original and instanced 240-frame captures. This
  measures **geometric frustum intersection**, not occlusion or
  visibility to a human in the final rendered pixels.
- Strict actual saved draw-call requirement remains **215**, original
  `CHESTER_AB_REQUIRED_DRAW_SAVINGS=215` constant unchanged.
  Same SHA, scene UUID, camera quaternion, vehicle, traffic, renderer
  scale and 2% pixel-difference ceiling still apply. An all-frustum
  result with fewer than 215 saved calls FAILS; no backfilling with
  theoretical structural counts.
- The two original handoff/frontage failures are **not revoked or
  reclassified** when this overhead stress test succeeds.
- Diagnostic artifacts include original/instanced full JSONs,
  screenshots, amplified PNG differences and comparison JSON before
  strict pass/fail. No protected or parent branch mutations.

## Per-clump alternative (for separate owner review)

A potential 18-instance strategy (12 blades per clump) would allow
frustum culling at clump granularity, preserving ~16 triangles per
visible blade, at the cost of up to 18 batch submissions instead of
the global mesh's 1. The expected draw-call savings under the
*inferred* visibility are 11 at handoff and 44 at frontage rather than
11/47, but it should prevent 3,264/2,688 extra triangles from the
global mesh. These figures are **predictions, not measured runtime
results**. Do not implement or merge this alternative without a
separate exact-head visual+frame pacing and normal-touch acceptance.

## Source safety

The-Studio offline in Safe Recovery Mode; no local CONNECT, paid
provider, production saves, merges, deployments, or device acceptance.
Only isolated free GitHub-hosted test workers run the new QA fixture.
