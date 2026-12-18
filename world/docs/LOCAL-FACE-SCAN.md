# Character Studio: private Face Scan & Sculpt
In Step 01 open **Face Scan & Sculpt**. Manual sliders, hair, beard, and skin
work without the scan kit. A capture or chooser is never available until the
kit fingerprint check succeeds. Only explicit Camera → Capture and Analyze
or a file selection analyzes an image; close the section, press Escape, change
steps, or leave the page to stop camera access. The preview is the editable
procedural sculpt, not the locked licensed gameplay body. Apply saves only
the ordinary appearance choices and bounded face rig sliders when the profile
is saved. No reference image, raw landmarks, capture metadata or IDs are written.

## Optional kit, prepared privately
The app ships **no** third-party face weights or runtimes by default. Install
only in a reviewed local build. Use the unmodified JS and no-SIMD WASM from
[MediaPipe Tasks Vision 0.10.21](https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.21.tgz)
and the [float16 v1 Face Landmarker weights](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task).
Put the four flat files in a review folder: `vision_bundle.mjs`,
`vision_wasm_nosimd_internal.js`, `vision_wasm_nosimd_internal.wasm` and
`face_landmarker.task`. From `world/` run
`node scripts/prepare-local-face-kit.mjs /path/to/review-folder`. This command
does not download anything. It validates every file before placing the copies
in the ignored `public/face-scan-kit/` directory for a private localhost
session. Packaged builds exclude this directory; a separate private test
server may explicitly serve only the reviewed four files.
This requires a secure browser origin (localhost or HTTPS). The app verifies
size and SHA-256 (see `src/world/avatar/local-face-runtime.js`) before enabling
capture. Inference runs in an opaque sandbox with network policy allowing only
blob URLs; the only site fetches are the four verified static files before a
capture. Do not enable unexpected or separately sourced kit builds.

MediaPipe source/models are described as Apache 2.0 unless otherwise noted by
[the project maintainer](https://github.com/google-ai-edge/mediapipe/issues/6355).
The project did not provide complete per-binary notices or a covered-source
manifest in that thread. Before any redistribution, review the exact SDK
WASM dependencies, [upstream license](https://github.com/google-ai-edge/mediapipe/blob/v0.10.21/LICENSE),
included component notices and exact model terms; do not publish this optional
private kit as a production asset by default.

The dimensionless sculpt defaults use only neutral 2D proportions derived from
[the MediaPipe v0.10.21 canonical topology](https://github.com/google-ai-edge/mediapipe/blob/v0.10.21/mediapipe/modules/face_geometry/data/canonical_face_model.obj)
(Apache 2.0 upstream; no canonical mesh is distributed). The scan provides an
approximation, not photo texturing, identity recognition, or a full head scan.
