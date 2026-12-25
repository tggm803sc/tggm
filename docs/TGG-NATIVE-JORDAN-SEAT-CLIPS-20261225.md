# Jordan four-clip native review handoff (source-only)

This is a **Blender export and independent glTF reimport** receipt for the exact reviewed #1206 Jordan sequence, SHA-256 `b5526eb15f1e44e1d5be431ad66a4a5994fb34ffd6db26320f799ba157aebcef`. It does not certify Unreal import, native animation binding, seating collision, controller/input, remote socket binding, native gameplay, or texture fidelity. The actual GLBs are deliberately not committed here.

| Explicit output filename | Source frames (inclusive) | Frames at 30 fps | Local independent reimport |
| --- | ---: | ---: | --- |
| TGG_Jordan_SitEntry.glb | 1–36 | 36 | hips 0.9733 → 0.6192 m |
| TGG_Jordan_SeatedHold.glb | 36–55 | 20 | hips hold 0.6192 m; no auto-stand in this clip |
| TGG_Jordan_RemoteGesture.glb | 55–100 | 46 | seated; right hand 0.6486 → 0.8753 → 0.6486 m |
| TGG_Jordan_Stand.glb | 100–150 | 51 | hips 0.6192 → 0.9733 m |

All four local clip GLBs reimported separately into Blender with 52 bones and 7 skinned mesh parts, valid sampled foot heights, and shared transition endpoint continuity. The source and file SHA-256 receipts are recorded in `game/unreal/qa/jordan-seat-clips-review.json`. These are the observed local output hashes, not a promise that different exporter versions reproduce identical GLB bytes. Reimport action labels `Animation.001` through `Animation.004` are observations only, **not Unreal asset names**.

## Reproduce safely (requires already-installed Blender and approved exact source)

Use a fresh background factory process, the approved #1206 exported GLB, and an explicit new output directory whose parent exists. Never point the command at the live game, an existing QA output, or personal saves.

```
blender --background --factory-startup --python-exit-code 1 --python game/unreal/scripts/split_jordan_seat_clips.py -- SOURCE_GLB NEW_REVIEW_DIRECTORY
```

The script checks the exact pinned source hash before any output writes, refuses existing output directories and interactive/currently loaded Blender projects, exports four independent actions, performs a separate glTF reimport for each, checks skeleton/frame/sample contracts, verifies the source hash again, and writes a new receipt only after all checks pass. Failed output folders are not deleted or overwritten; choose a fresh directory for another attempt.

Hosted tests validate the observed receipt and guards without Blender, assets, GPU or network. Actual local Blender results predate the portable wrapper. The portable wrapper is not claimed locally rerun by hosted CI.

### Material caveat

Exporter warning observed during the actual local run:

> WARNING: More than one shader node tex image used for a texture. The resulting glTF sampler will behave like the first shader node tex image.

Do not treat a passed animation reimport as proof of textures/materials, native skeleton binding or actual seat collision. A runtime state machine must explicitly loop SeatedHold, transition to RemoteGesture when requested and transition to Stand only on the intended exit command. Native sequence names and the remote socket must be verified in a disposable native QA project before any runtime use.
