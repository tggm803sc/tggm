# Pass 7 — Chester Family House frontage surface set

Date: 2027-01-02. Built on the frozen trimmed pass-6 candidate in the isolated
workspace (`TGG-World-Cinematic-Chester-20270102-isolated-asset-pass/world`).
Baseline, lockfile, saves, live game and production are untouched.

## Surface set improved

Chester Family House frontage painted timber surfaces: clapboard siding, trim,
shutters and window boxes.

- Existing verified Poly Haven CC0-1.0 `wood_planks` normal and roughness maps
  (already shipped in `public/assets/2026/web` and documented in
  `street-kit.js`) are now applied as detail maps on the frontage material.
- The original `wornPaint` albedo and vertex colours are kept, so every colour,
  geometry, UV and collider stays the same.
- Desktop full detail loads the CC0 normal (scale 0.58) and roughness detail.
  Mobile/low detail keeps the original single-map material, so the low-end
  budget does not change.
- Both the family-home scene and the neighbourhood Stackhouse exterior pass
  profile settings, so the surface is consistent across scene handoff.
- No download, no new asset file, no paid content, no new texture request at
  runtime (the wood maps were already in the scene texture cache).

Patch: `family-frontage-surface.patch` (4,930 bytes, SHA256 `7140da77...`),
verified forward and reverse byte-for-byte with `patch --binary -p1`.
Files: `family-exterior-textures.js`, `family-frontage.js`, `family-home.js`,
`chester.js`.

## Matched captures

RTX 4060 ANGLE D3D11, PC-high, day 14, hour 17.8, weather seed 0.
Before = frozen pass-6 trimmed build (`perf-pass6-trimmed-20270102`);
after = pass-7 build (`pass7-family-frontage-20270102`).

`capture-match-check.json` covers 8 views (5 batch views + 3 close-ups):
pose diff 0, camera diff 0, quality equal, time/weather/renderer equal, zero
console/page/request errors. Draw calls, triangles and texture counts are
identical before and after in every view.

Visual comparison (downscaled sheets + full PNGs in `captures/`):
`compare-frontage-closeup.jpg`, `compare-frontage-left-closeup.jpg`,
`compare-house-porch.jpg`, `crop-compare-frontage.jpg`.
The change is a subtle but visible fine wood-grain normal/roughness read on the
siding, trim and shutters; colours, silhouette and all other surfaces match.

## Uncapped frame-time comparison

2 passes x 240 frames per view, uncapped RTX (see `frame-time-summary.json`,
`compare-before.json`, `compare-after.json`):

| View | Before median | After median | Before p95 | After p95 |
| --- | --- | --- | --- | --- |
| gameplay | 8.0–8.2 ms | 8.1–8.2 ms | 9.2–9.6 ms | 9.5 ms |
| house-elevation | 10.0–10.2 ms | 9.9–10.3 ms | 11.3–11.6 ms | 11.4–11.5 ms |
| house-porch | 7.5–8.1 ms | 7.6–7.9 ms | 8.6–9.3 ms | 9.0–9.1 ms |
| frontage-closeup | 7.3–7.4 ms | 7.3 ms | 8.5–8.6 ms | 8.3–8.4 ms |

No frame-time gain or loss is claimed: the difference is within run-to-run
noise and draw/triangle/texture counts are unchanged.

## Build, tests and gameplay checks

- Build: `TGG_CHESTER_CINEMATIC_BUILD=1 VITE_TGG_BUILD_SHA=pass7-family-frontage-20270102 npx vite build --config vite.chester-cinematic.config.mjs`.
  `dist/world.html` `aeb179c4...`; chunk `world-DzbubxKk.js` `7c32e263...`;
  `package-lock.json` `03387cb7...` unchanged; public runtime unchanged.
- Focused car/character/environment set: **91 passed, 1 failed** — only the
  known pre-existing frontage annex assertion (`focused-tests-after.log`).
- Relevant family/Chester set: **29/29 passed** (`relevant-tests-after.log`).
- Live functional browser regression on the rebuilt preview: **PASS**, zero
  errors (`live-functional-regression-after.log`,
  `live-regression/live-functional-regression-report.json`). Walk 3.18 m,
  turn 1.23 rad, house front stops at z 7.72, drive 13.53 m/s / 17.35 m, exit,
  Atlas/Life/Studio 808 open/close, scene round-trip, save/continue gap 0,
  owner sentinel and career/garage preserved.

## GitHub review branches

- Pass-6 trimmed port branch (source + pass-6 evidence):
  `review/chester-graphics-perf-pass6-trimmed-20270102`, commit
  `e54f2c19e3e7a44e214eacf59e69b2de908db0f3`. Source changes are the three
  compatible graphics files only; upstream lockfile blob unchanged; upstream
  checks: patch applies, syntax check passes, 12/12 relevant tests pass.
- Pass-7 evidence branch:
  `review/chester-family-frontage-pass7-20270102`. Because
  `family-exterior-textures.js` is a pass-5 addition that is absent on
  `tggm803sc/tggm` `main`, pass-7 is stored as a verified patch and evidence
  against the isolated candidate rather than overwriting diverged upstream
  source. Main is not merged, changed or deployed.

## Files

Evidence: `asset-pass-evidence/pass7-family-house-surface/`
- `family-frontage-surface.patch`, `surface-manifest.json`,
  `build-manifest.json`, `capture-match-check.json`, `frame-time-summary.json`
- `captures/` before/after PNGs, metrics, downscaled contact sheets
- `compare-before.json`, `compare-after.json`
- `logs/` build, capture, perf, focused, relevant and live regression logs
- `live-regression/live-functional-regression-report.json`
- `github-branch-receipt.json`
