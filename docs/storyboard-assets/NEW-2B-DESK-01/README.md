# NEW-2B-DESK-01 · Recording desk study

Child of **AS-2B** in [master storyboard](../../TGG-WORLD-MASTER-STORYBOARD.md), shot **NL-04-S03**. An original reference from the New Life 2B concept frame, built as a real 3D asset and rendered from the same Blender scene. This is preproduction and is **not installed in or shipped with the game**.

![3D prototype turntable still](tgg-2b-recording-desk-render.jpg)

- **Scale:** desktop 1.18 × 0.56 meters, working height 0.75 m. Export coordinates at floor center.
- **Model:** `tgg-2b-recording-desk.glb`, 180,148 bytes, 2,644 triangles, six material groups, no image textures. SHA-256 `7ee3a83722dab24a3840d6c2906fa0e31167ae845609e14111c09131303da17b`.
- **Reproduction:** `blender -b --python tgg_reference_2b_recording_desk.py -- <output-directory>`. Studio lighting and backdrop are render-only.
- **Game integration gate:** measure existing console and stand point, preserve its collision and clearances, compare actual in-game framing and rendering cost on Android. Material groups must be batched or budgeted before game integration. The studio screen is geometry only, not an interactive UI, and this prototype has no collision or LODs yet.
