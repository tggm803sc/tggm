# TGG Scene Package v1 — isolated review only

This continues #1195's current Build/Buy blueprint contract without modifying its editor, saves, GLB exporter or native project. It is not an Unreal importer. The catalog's real item definitions and swatches are the source, and the renderer reference is the existing `makeFurnitureVisual`. Each native actor binding remains HOLD until a separately verified native asset mapping exists. No guessed Blueprint classes or fallback actors.

## Browser-side deterministic document

`createScenePackage(detachedRoom, {reviewBudget: 1000, reviewEdges: []})` in `world/src/world/studio/tgg-scene-package.js` returns the exact UTF-8 JSON string and SHA-256 receipt. Keep the document bytes unchanged, with no added newline or pretty-printing. The API accepts one detached v1/v2 room blueprint, never a career save. Budget is a caller-supplied hypothetical fresh-purchase budget, checked against actual catalog prices — not actual player cash or purchase/refund authorization. The current blueprint's exact unit, whole-unit finishes, furnishing bounds, rotated furniture locations in centimetres and swatches are included. Source record IDs are stripped and no generated timestamps, save IDs, music, player profiles, or arbitrary asset URLs are included. IDs are content-order deterministic.

Optional draft edge input is an array of objects like `{a:[-8,4],b:[-6,4]}`, with endpoints in browser world metres. Reverse and overlapping collinear segments collapse into a canonical union. These are *review lines*, not physical building walls. Current v2 stores no persistent wall/door/floor-tile geometry. The package intentionally contains no floor tiles and marks every wall segment as review-only. For physical authored Chester walls use the existing detached house GLB pipeline and validate the separate #1181 collision candidate receipts, not these estimates.

Browser basis is (X, Y-up, Z) metres to Unreal review basis (X, Z, Y) centimetres, with negated heading yaw so directions remain consistent in the specified map. The actual native Interchange importer may apply its own basis transform; native parity remains unverified. Do not re-apply manifest actor placement to an already world-positioned GLB.

## Review handoff — no Unreal launch required

Only an independently chosen disposable new project is accepted. The project root and `.uproject` must both be named `TGGSceneReview_<32-lower-hex-run-id>`; Content must be empty; Saved must not exist. In that explicitly disposable project root a marker named `.tgg-scene-review.json` must contain precisely:

    {"schema":"tgg.scene.review.target.v1","run_id":"<same 32-lower-hex-run-id>","purpose":"review-only"}

The package and receipt are separate files. Invoke the ordinary Python preflight with explicit absolute paths, the independently supplied expected SHA-256 from the export receipt, matching run ID and target map path:

    python scripts/unreal/tgg_scene_package_preflight.py --package <absolute-scene-json> --receipt <absolute-receipt-json> --project <absolute-qa-uproject> --run-id <run-id> --expected-sha256 <sha> --target-map /Game/TGGSceneReview/Review_<run-id> --confirm isolated_review_no_write

The preflight returns `HOLD_NO_NATIVE_IMPORT` even when every review check succeeds; it cannot create a map, modify the current level, spawn an actor, download or import a model, alter project config, or write a receipt. It does not access a personal save, launch Unreal or modify the selected filesystem. A read-only optional `preflight_in_editor` verifies current editor project identity and refuses non-disposable contexts; no actual UE runtime evidence is claimed by portable checks. Existing authored House/Car GLB exporter still handles model files separately.

Review-only draft. No main merge, deployment, private save access, native project changes, generated placeholder classes or paid services.
