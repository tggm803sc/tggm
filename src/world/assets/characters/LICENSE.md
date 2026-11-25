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
