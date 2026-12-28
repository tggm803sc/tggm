# Studio 808 — Live Session Set (2027)

Original TGG World recording room visual upgrade for both `scene-studio` and
`scene-venue-studio-808`. Shared geometry, procedural timber, inset acoustic
panels, real open booth doorway and collider-bearing glass, physical console
fader/knob batches, outboard rack, lounge, and two synchronized TGG Sound
displays. The two displays read the existing room mix values and supplied
live input samples; a silent/idle display explicitly says no input.
Keon and Skye use existing cast IDs; Maya and Nia retain their roles. No
external game's models, layout, textures, music, or user accounts are used.

## Compatibility
- Based on protected Chester review head 1ae1816f17333ed199b1dde72661be435d0b514e (draft #1373).
- Existing mission spawn, console interaction, venue activity, shift,
  Build/Buy, door-exit destination, grounds and weather protection retained.
- Actual sound recording and save behavior remain owned by the existing
  session / Studio 808 audio console. No permissions or save schema changed.
- Existing signature debug name retained. Studio-specific overhead/beam
  cleanup leaves other venues' default details unchanged.

## Local validation
- 16/16 targeted Node tests passed: studio live set (mission and free-roam,
  PC and mobile-low), interior detail/dressing and venue repair regressions.
- Tests check spawn/booth/console/exit reachability using the real capsule
  collision function, correct room bounds, crew placement, signal/fader
  values and shared display texture.
- Isolated Chromium/SwiftShader WebGL renders succeeded with zero page
  errors for both actual scene builders. Harness views used authored
  geometry and procedural cast fallback with fixed review camera/light.
  Mission 174 draw calls / 15,328 triangles; walk-in venue 145 draw calls /
  10,218 triangles in those views. These figures are NOT full game FPS.
- Full browser playtest matrix, recording permission workflow, physical
  Android/Xbox/TV, native Unreal, and hosted runtime remain unverified.
  The initial set is procedural art, not photoreal character/asset certification.

No production merge, deployment, paid music generation, or player save changes.
