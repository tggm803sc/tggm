# Pass 6 (trimmed and frozen) — Chester graphics optimization

Date: 2027-01-02. Frozen state of the trimmed pass-6 experiment in
`TGG-World-Cinematic-Chester-20270102-isolated-asset-pass/world`.
The earlier untrimmed pass-6 evidence (with grass near/far LOD) is preserved
unchanged in `asset-pass-evidence/perf-pass6-untrimmed-archive/`.

## Kept optimization (3 source files)

1. **Car shadow culling** — `sedan.js` / `vehicle-lighting.js`:
   only painted bodywork and tyres cast shadows. Glass, cabin, trim, lamps and
   seals keep all visible geometry but skip the shadow pass.
2. **Material character fill** — `session.js`:
   removed the global `player-face-fill` PointLight and lifted character diffuse
   maps through `emissiveMap` at 0.12 intensity.

## Dropped

- **Grass near/far LOD split** — `chester.js` and `chester-vegetation.js` are
  reverted to the pass-5 state (1,500 dense 18-blade tufts, one InstancedMesh).
  Reason: the pass-6 uncapped ablation and repeated matched runs showed grass
  cost below frame-time noise, so there is no repeatable frame-time gain.

## Invariants

- `package-lock.json` unchanged: `03387cb7...` in both isolated candidate and
  untouched baseline.
- Baseline candidate tree unchanged (all 24 baseline hashes match the frozen
  pass-5 manifest).
- No resolution or quality reduction; full-quality settings unchanged.
- Known pre-existing frontage assertion still fails on the untouched baseline
  (`frontage-baseline-test.log`: 1 pass, 1 fail, `cladding never reaches the
  interior rooms`). The test was not weakened or edited.

## Build and checks

- Rebuilt with
  `TGG_CHESTER_CINEMATIC_BUILD=1 VITE_TGG_BUILD_SHA=perf-pass6-trimmed-20270102 npx vite build --config vite.chester-cinematic.config.mjs`.
- `dist/world.html` `67a5d5fb...`; chunk `dist/assets/world-8uQJ89A9.js`
  `e04c9b9f...`; `public/game-runtime.js` `72fc8d93...` (unchanged).
- Built chunk checks: `vehicleShadowCaster` present, `tggFaceFill` present,
  far-grass LOD batch absent.
- Car-focused set: **16/16 passed** (`focused-tests-opt-cars.log`).
- Focused car/character/environment set: **91 passed, 1 failed**
  (`focused-tests-opt.log`), the known pre-existing frontage annex assertion.
- `optimization.patch` (2,246 bytes, SHA256 `cdf7b85b...`) applies forward and
  reverses byte-for-byte with `patch --binary -p1` on Windows CRLF sources.

## Freeze

`FREEZE-RECEIPT.json` and `SHA256SUMS.txt` list every frozen file and hash.
No pass-6 evidence is to be modified after this freeze.
