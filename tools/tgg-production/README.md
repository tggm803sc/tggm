# TGG Game Studio 2027 — free production lane

This is a read-only service in the existing TGG Creative Universe integration manifest. The new
production registry describes six upgrade targets and references the existing player, life,
wrestling, bridge and asset-handoff contracts. It is not a second asset history, save store,
or playable game. The four unexported targets are not claimed as built. Source versions remain
immutable; use the existing tgg.asset.handoff.v1 versioned packaging before publishing assets.

## Real Blender conversion

Original sources: PR #1175, commit 815ade86bd2d09410bfad70dec081d3f0f85b259,
artifact 17745820867 (zip SHA-256 2bf739716d722d09530af693d0b273835bb95460ce0bbfda7edfd27a9abb3e7b).
Verify the archive and the per-file hashes in assets/manifest.v1.json before use.
Run from the isolated Studio branch checkout, with Blender installed and a disposable
output directory outside live saves:

    blender --background --factory-startup --python-exit-code 1 --python tools/tgg-production/validate_and_export_tgg.py -- --manifest assets/manifest.v1.json --asset-id chester-family-house --source /path/to/chester-family-house.glb --qa-root /path/to/isolated_qa --run-id 0123456789abcdef0123456789abcdef

Repeat with meridian-horizon and its GLB. Use a fresh random 32-hex run ID for every run;
the script refuses overwriting candidate output. It accepts only registered static original
GLBs. It deliberately preserves those exact GLB bytes; Draco/KTX2 and new authored .blend
exports are future steps requiring separate decoder and visual parity checks. FBX uses
X forward/Z up and scene metric units; re-import checks geometry, not Unreal conventions
or visual equivalence. The output contains both files and a SHA-256, bounds and geometry receipt.
The measured Blender 4.3.2 candidate receipts are in assets/production-evidence.

Both geometries round-trip with matching object and triangle counts. However, both exceed
provisional mobile triangle budgets, lack authored UCX meshes, have missing UVs, and lose
some embedded images in FBX. Do not replace original GLBs with these FBXs in production.
The image counts are an observed material compatibility warning, not proof that other
material properties are preserved. Budgets are proposals, not measured device limits.

## Native and editorial gates

1. On The-Studio, use a new isolated worktree, PR #1170 startup safety and #1178 source repair.
   Compile the actual editor target with UBT; do not alter live career saves or main.
2. Follow PR #1179's verified-archive and isolated native importer. Use its original GLBs,
   layout JSON and Interchange scene path; enable Python only in that worktree after initial
   compilation and rebuild. Verify transforms, materials, walkable floor, capsule clearance,
   roof/rain collision and vehicle collision before setting an entry point. The FBX is a
   geometry candidate only.
3. Verify visible Family House, Meridian Horizon, Moving Day, Chester and Exit 65 gameplay
   before claiming native play-tested. Re-run the browser matrix on the integrated commit.
4. Later asset passes: LODs and UV/collision review, PBR fidelity, warm interiors, wet-road
   reflections, arena beams, LED volume. Blender shader nodes/compositor and Material Maker
   are free options. Use DaVinci Resolve Free for offline editing of exported image sequences;
   no paid features/API, no automatic application install or editing invocation in this draft.

## Star AI receipt handoff

The service exposes listProductionTargets, validateProductionManifest,
validateBlenderCandidate, evaluateProductionGate. Call with candidate, context
(branch, commit, runId, fence, qaRoot), and five independent pass/fail receipts and raw log
bytes: native_build, native_import, browser_playtest, native_gameplay, asset_review.
The receipt fields are defined in production-pipeline.js. Preserve logs for failures too.
All hash, branch, run, fence and asset identities must match. The service never executes,
retries, persists, or publishes; even complete receipts return EVIDENCE_COMPLETE_REVIEW_REQUIRED.
A hash is not proof of authentic execution. Integrate the real Star AI recovery controller
only once its source and fencing/checkpoint API are available. No recovery-state.mjs was
located on the referenced recovery branch; no fake checkpoint or competing controller added.
No main/master commits, production merges, or personal save operations performed by this lane.
