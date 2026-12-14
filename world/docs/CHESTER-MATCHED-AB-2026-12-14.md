# Chester matched A/B — same session, frozen traffic, exact-head verification

This is a **disposable QA-only render benchmark**, stacked on Chester PR #634 at
`f5b9f87fa03ff5f6867b3510a5dfbbd692e9ea92`. It does not modify the
production UI, live saves, actual first-night navigation, studio computer,
hardware graphics settings, or active deployment.

## What is actually held constant

- One **real** Three.js `buildNeighbourhood` scene is constructed once and
  reused throughout the entire browser session.
- The same 18 clumps / 216 source cylinder blades are retained behind
  `benchmarkGrassToggle: true` in this QA fixture **only**. The original
  `batchChesterGrassBlades(root)` production path still removes and
  disposes the 216 source geometries exactly as before.
- The browser URL displays `?tggChesterGrassBatch=0` for uninstanced and
  `?tggChesterGrassBatch=1` for instanced drawing. This flag belongs to
  the separate `chester-perf.html` test page; **no game-save or gameplay
  feature flag** is activated. The toggle only swaps which representation
  is visible without rebuilding a scene or re-randomizing grass.
- Three local Chester traffic vehicles are constructed at their exact
  authored initial positions but never advanced; their snapshots must
  remain identical in both states. The same actual family sedan mesh is
  placed at each fixed benchmark vehicle coordinate and held stationary.
- The **camera** is fixed for each paired capture at a benchmark-specific
  offset from the corresponding vehicle; exact position and quaternion
  are required to match between the two captures. These are controlled
  benchmark camera poses, **not claims about the player's real drive
  camera**.
- Handoff: vehicle `x=42.88,z=12.01`; frontage:
  `x=3.64,z=11.80`, one page/tab and scene, two 240-rendered-frame windows
  at each checkpoint. Renderer size/profile, lighting, and software
  SwiftShader context remain unchanged between A/B.
- The benchmark is separate from the full 164-step **normal-touch** first-night
  route, which still runs independently on the same head and retains its
  existing three 240-frame capture points. No shortcut teleport or live
  save edit is introduced into that route.

## Honest acceptance

The prior #634 failed run had handoff **616→754** draw calls, frontage
**486→480**, uncontrolled scene/camera/traffic and **+59,102** handoff
triangles. Those measurements must not be used as an apples-to-apples
baseline. This new benchmark uses a controlled static scene, so **its
absolute draw counts are not directly equivalent to the live gameplay
draw counts**. It measures the number of genuine render submissions
caused by the fixed grass representations in that controlled scene.

The pure comparison gate requires:
- exactly 240 real browser WebGL frames each;
- same exact build SHA, browser session, scene identity and checkpoint;
- camera and vehicle coordinates/quaternion matched to tight tolerance;
- frozen identical traffic and unchanged 0.75 render scale/renderer settings;
- an actual PNG and amplified difference PNG on disk;
- **at least 215 fewer actual renderer draw calls** with the grass batched;
- no more than a 2% changed-pixel fraction at the documented pixel
  difference threshold (additional owner visual review still mandatory).

**The 215-call target may fail honestly** if some of the 216 source blades
are outside the actual camera frustum: a structural mesh reduction of 215
does *not* guarantee 215 rendered draw calls for any particular camera.
Do not reduce the threshold or call this result passed simply because
the mesh census is smaller. If it fails, inspect the captured draw calls,
triangle totals, visible grass, pose metadata, and PNGs.

## Evidence-first failure behavior

`acceptance-chester-perf.mjs` writes all four original/candidate
JSONs and screenshots, both amplified PNG diffs, two comparison
JSON reports, and one summary JSON before applying the strict
performance gate. On any failure or browser error it also writes
`chester-matched-failure.json` and exits nonzero. The GitHub-hosted
artifact uploads with `if: always()`, preserving failed proof.

No GitHub workflow writes to any branch. No tokens are shipped to
the benchmark browser. The-Studio remains offline in Safe Recovery
Mode. Android, Samsung TV and the owner security gate remain separate.
