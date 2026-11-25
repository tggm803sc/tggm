/**
 * Authored character catalogue.
 *
 * Metadata only, so it can be imported by tests and by the loader. Every entry
 * must name its license, credit and source: no asset ships in this repo without
 * them. `gaps` is the honest list of what the sample does NOT have yet.
 */
export const CHARACTER_LOD = [
  { distance: 0, level: 'authored' },
  { distance: 16, level: 'proxy' },
  { distance: 42, level: 'hidden' },
];

export const AUTHORED_CHARACTERS = {
  'cesium-man': {
    id: 'cesium-man',
    label: 'Cesium Man',
    license: 'CC-BY-4.0',
    credit: 'Cesium Man — Cesium (Khronos glTF Sample Assets)',
    source: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan',
    rig: 'Armature · 19 joints',
    material: 'pbrMetallicRoughness · baseColor JPEG',
    clips: 1,
    height: 1.63,
    gaps: [
      'no normal, roughness or AO maps',
      'no face, eyes or blendshapes',
      'one walk clip, no idle or performance set',
      'no authored LOD meshes (proxy LOD is the procedural figure)',
    ],
  },
};

export function characterLodFor(distance) {
  const clamped = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  let level = CHARACTER_LOD[0].level;
  for (const step of CHARACTER_LOD) {
    if (clamped >= step.distance) level = step.level;
  }
  return level;
}
