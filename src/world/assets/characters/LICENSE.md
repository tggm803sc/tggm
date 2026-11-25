# Character assets

## Cesium Man (`cesium-man.glb`)

- Source: Khronos Group glTF Sample Assets — `Models/CesiumMan`
  <https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan>
- License: **CC-BY-4.0** (Creative Commons Attribution 4.0 International)
  <https://creativecommons.org/licenses/by/4.0/legalcode>
- Attribution: Cesium Man, © Cesium. Distributed by the Khronos Group as a glTF
  sample asset. Cesium logos/trademarks are excluded from the license.
- Contents: one skinned mesh, 19-joint armature, one walk animation clip, one
  base-colour JPEG via `pbrMetallicRoughness` (metallic 0, roughness 1).

This asset is shipped as **pipeline proof** — the loader, skinning, animation
mixer and LOD chain are real, but the character itself is a low-poly sample with
no normal/roughness maps, no face and a single walk clip. The catalogue in
`src/world/game/character-catalog.js` records the same gaps in code.

### Attribution in product

Any published build that includes `cesium-man.glb` must credit Cesium under
CC-BY-4.0. Keep this file with the asset and include the credit in the game's
credits screen before shipping.

## Quaternius Hero (`quaternius-hero.glb`)

- Base bodies: Quaternius — *Universal Base Characters* (standard/free edition), CC0 1.0.
- Animation clips: Quaternius — *Universal Animation Library 1 + 2* (standard/free editions), CC0 1.0.
- Merge / GLB used here: `NafisRayan/Animate-Rigged-Humanoid-No-Blender` (CC0 packs merged into one file) — <https://github.com/NafisRayan/Animate-Rigged-Humanoid-No-Blender>
- Upstream author: <https://quaternius.com> · licence: <https://creativecommons.org/publicdomain/zero/1.0/>
- Contents as shipped: male base body with separate face, eyes, eyebrows and hair meshes;
  65-joint armature; base-colour, **normal** and **metallicRoughness** textures; 8,483 vertices.
- Trimmed for runtime with `@gltf-transform` (textures 1024 px, JPEG) and re-packed to 5 clips:
  `Idle_Loop`, `Idle_Talking_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Dance_Loop`.
  1.5 MB instead of 35 MB.
- **Not photoreal.** Stylised proportions, no facial blendshapes or lip sync, and the free base
  body ships without clothing, so the runtime derives garment shells from the body geometry.
  A clothed PBR pack with authored outfits is still the next art step.

## Cast outfits (`cast/*.glb`) and the shared clip library (`cast/cast-clips.glb`)

- Outfits: Quaternius — *Ultimate Modular Men Pack* and *Ultimate Modular Women Pack*, CC0 1.0.
  GLB conversions taken from `LuanDucate/Ducz.CharacterCreator` (CC0 packs, MIT tooling) —
  <https://github.com/LuanDucate/Ducz.CharacterCreator>
- Upstream: <https://quaternius.com/packs/ultimatemodularcharacters.html> ·
  <https://quaternius.com/packs/ultimatemodularwomen.html> · licence <https://creativecommons.org/publicdomain/zero/1.0/>
- Each outfit is a complete clothed character on the 62-joint Quaternius modular rig:
  head, torso, legs and feet as separate skinned meshes, 5.2k–7.7k triangles, flat palette
  materials (this pack ships no textures at all — no normal, roughness or albedo maps).
- One library serves every outfit. Its clips are pure FK authored on the male rig, so
  the longer-legged female figures landed about 5.5 cm under the pavement; the loader
  measures that shortfall per clip on each rig and writes it into the skeleton root's Y
  track (`Root`, the parent of both spine and feet), which the mixer blends during a
  crossfade. Worst remaining sole penetration across 4 outfits × 7 clips: 4 mm. Plus
  **`Dance_Loop` retargeted from the Universal Animation Library** (also CC0, Quaternius)
  onto this rig by a name-mapped rotation retarget: per-bone world-rotation deltas with a
  rest-pose correction. Hip translation is deliberately not carried across — the two rigs
  express the hips' rest offset in different parent spaces and the source translation lifted
  the figure off the pavement. The cost is less vertical bounce; the gain is planted feet.
  This clip is not authored for this rig, so it is the weakest part of the set.
- The male suit carries a pistol prop in the source file; it is removed from the shipped
  outfit so the cast is unarmed.
- The cast is four outfits of the same pack: male suit, female suit, male hoodie, female
  punk. All four wear trousers, because a rigid skirt cannot follow a dance without the
  thigh punching through it.
- The female outfits are authored with their soles a couple of millimetres under the
  origin; the same load-time calibration absorbs that offset, so nothing trusts the file.
- The UAL hero (`quaternius-hero.glb`) stays in the repo as the PBR material reference and
  the source of `Dance_Loop`; it is no longer cast on the street, because the free base body
  ships without clothing.
