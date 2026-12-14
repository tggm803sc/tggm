# Chester per-clump instancing — three-way experimental draft

**Parent:** Chester [PR #648](https://github.com/tggm803sc/tggm/pull/648) exact head
`fd9502c1503a89f6bc7aebffee207534b30bbf1f`.
**Status:** isolated, GitHub-only performance experiment; no deployment or
owner acceptance. The original production call to
`batchChesterGrassBlades(root)` **still uses ONE global 216-instance batch**.

## Why this experiment exists

The fixed driving checkpoint view from the parent [PR #644](https://github.com/tggm803sc/tggm/pull/644)
measured **11** draw calls saved at handoff and **47** at frontage, with
global batching drawing **3,264** and **2,688** additional triangles,
respectively. This matches the geometry of 204/168 previously invisible
blades forced into a whole-scene batch. [PR #648](https://github.com/tggm803sc/tggm/pull/648)
separately verified the one-batch maximum: **216/216 blades in an overhead
frustum, 758→543 (215 saved), unchanged 84,890 triangles and 0% pixel diff**.
That maximum is NOT a valid driving-performance claim.

## Actual isolated implementation

The QA fixture retains the original source blades and the real global batch.
It now builds **18 extra InstancedMeshes × 12 blades each**, reusing the
EXACT source instance transforms, shared cylinder geometry and shared material
with spatially separated bounding spheres. No reshuffle/randomization of
source clumps. Mode `?tggChesterGrassBatch=0` displays 216 source blades,
`=1` displays the original 1×216 global batch and `=2` displays
18×12 local batches. Every mode exists in the **same static scene and tab**,
with the same stationary traffic and stationary sedan.

The real browser tests capture 3 modes × 240 rendered frames at BOTH
`handoff (x=42.88,z=12.01)` and `family-frontage (x=3.64,z=11.80)`.
A direct per-checkpoint frustum census records exact geometric blade and clump
inclusions in EACH mode; renderer.info outputs actual draws, triangles and
frame pacing. PNG screenshot differences (original→local and global→local)
are written **before** analysis, along with all six JSONs and images,
both comparison receipts and full summary. Failures preserve evidence.

The diagnostics compare three strategies on these **driving-like static
cameras**, not the actual gameplay renderer. Per-clump culling should
reduce faraway geometry, but **it does not guarantee zero excess triangles**:
a partially visible clump still submits all 12 blades. The real CI evidence
is the only permissible basis for claimed results.

## Distinct, unchanged owner acceptance gates

The original `CHESTER_AB_REQUIRED_DRAW_SAVINGS = 215` remains untouched
in `chester-matched-gate.mjs`. A 216-blade scene batched into 18 units
can save at most **198 draw calls when all 18 groups are visible**, so
per-clump batching cannot satisfy an unconditional 215-call
all-visible requirement. The three-way diagnostic **does not pass or
replace that gate**; it instead compares realistic draw/triangle tradeoffs
and tests a fixed 17-call maximum extra overhead against the global
batch and no per-clump triangle regression.

The parent #644 normal-touch CI passed **164/164 functional steps** and is
**not rerun or re-certified** by this QA-only branch. The current PR does
not change gameplay route, local saves, native Android, Samsung TV,
The-Studio, CONNECT, Ollama, production deployment or `main`.

## Interpretation for owner decision

Compare the actual six screenshots/JSONs:
- global vs source: real saved draws + extra triangles,
- local vs source: real saved draws + extra triangles,
- local vs global: extra draws paid to save triangles,
- pixel difference / geometry visibility / p95 frame time.

An owner may then choose to create a separate, fully-gated production
optimization draft and rerun the full 164-step route and device checks.
The-Studio remains offline in Safe Recovery Mode; the CONNECT
disposable private Docker sandbox is still a separate owner-gated task.
