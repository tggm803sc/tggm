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
