/**
 * Authored character catalogue.
 *
 * Metadata only, so it can be imported by tests and by the loader. Every entry
 * must name its license, credit and source: no asset ships in this repo without
 * them. `gaps` is the honest list of what the sample does NOT have yet.
 */
import { tierForDistance, tierName } from './pedestrian-population.js';

export const CHARACTER_LOD = [
  { distance: 0, level: 'authored' },
  { distance: 16, level: 'proxy' },
  { distance: 42, level: 'hidden' },
];

/** The outfits the district cast cycles through, one per figure. */
export const CAST_OUTFITS = ['male-suit', 'female-suit', 'male-hoodie', 'female-punk'];

/**
 * Shared clip library loaded once and played on every outfit. The outfits and
 * the clips are separate files on purpose: outfits are interchangeable visual
 * identity, clips are behavioural vocabulary, and neither needs the other's
 * geometry.
 */
export const CAST_CLIPS = {
  idle: 'Idle',
  talk: 'Interact',
  walk: 'Walk',
  jog: 'Run',
  perform: 'Dance_Loop',
};

/**
 * Every clip in the shared library, in the order the avatar creator offers them.
 * `Idle_Neutral` and `Wave` are kept for inspection even though no role uses
 * them yet.
 */
export const CAST_CLIP_LIBRARY = [
  { clip: 'Idle', label: 'Idle' },
  { clip: 'Idle_Neutral', label: 'Idle · neutral' },
  { clip: 'Interact', label: 'Interact' },
  { clip: 'Walk', label: 'Walk' },
  { clip: 'Run', label: 'Run' },
  { clip: 'Wave', label: 'Wave' },
  { clip: 'Dance_Loop', label: 'Dance' },
];

const modular = (id, label, { height, triangles, wear }) => ({
  id,
  label,
  license: 'CC0-1.0',
  credit: 'Quaternius — Ultimate Modular Men/Women Pack (CC0)',
  source: 'https://github.com/LuanDucate/Ducz.CharacterCreator (Quaternius CC0 pack, GLB conversion)',
  upstream: 'https://quaternius.com/packs/ultimatemodularcharacters.html',
  rig: 'CharacterArmature · 62 joints, separate head / torso / legs / feet meshes',
  material: 'flat palette materials, no textures',
  wear,
  triangles,
  clips: 7,
  height,
  // The modular packs are authored at human scale already; measuring them from
  // a skinned bounding box is unreliable, so the figure is not rescaled.
  nativeScale: true,
  clipSource: 'cast',
  clipRoles: { ...CAST_CLIPS },
  gaps: [
    'flat colour materials — no normal, roughness or albedo texture maps',
    'stylised low-poly proportions, not a scan and not photoreal',
    'the dance clip is retargeted from the Universal Animation Library, not authored for this rig',
    'no facial blendshapes or lip sync; eyes and brows are geometry',
    '7 of the pack’s 24 clips are kept',
  ],
});

export const AUTHORED_CHARACTERS = {
  'male-suit': modular('male-suit', 'Male · Suit', { height: 1.76, triangles: 7674, wear: 'two-piece suit, shirt and tie' }),
  'female-suit': modular('female-suit', 'Female · Suit', { height: 1.68, triangles: 6482, wear: 'tailored suit, shirt and trousers' }),
  'male-hoodie': modular('male-hoodie', 'Male · Hoodie', { height: 1.76, triangles: 6206, wear: 'hoodie and jeans' }),
  'female-punk': modular('female-punk', 'Female · Punk', { height: 1.68, triangles: 5956, wear: 'punk jacket, boots' }),
  'quaternius-hero': {
    id: 'quaternius-hero',
    label: 'Quaternius Hero',
    license: 'CC0-1.0',
    credit: 'Quaternius — Universal Base Characters + Universal Animation Library (CC0)',
    source: 'https://github.com/NafisRayan/Animate-Rigged-Humanoid-No-Blender (merge of Quaternius CC0 packs)',
    upstream: 'https://quaternius.com',
    rig: 'Armature · 65 joints, separate face / eyes / hair meshes',
    material: 'baseColor + normal + metallicRoughness textures at 1024 px',
    clips: 5,
    height: 1.8,
    clipSource: 'model',
    clipRoles: {
      idle: 'Idle_Loop',
      talk: 'Idle_Talking_Loop',
      walk: 'Walk_Loop',
      jog: 'Jog_Fwd_Loop',
      perform: 'Dance_Loop',
    },
    gaps: [
      'stylised proportions — not a scan and not photoreal',
      'normal maps re-encoded as JPEG in the trimmed build',
      'the free base body ships unclothed — it is kept as the source of the dance clip and the PBR material reference, not cast on the street',
      'no facial blendshapes or lip sync',
      '5 of the source pack’s 86 clips are kept',
    ],
  },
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
    clipSource: 'model',
    gaps: [
      'no normal, roughness or AO maps',
      'no face, eyes or blendshapes',
      'one walk clip, no idle or performance set',
      'no authored LOD meshes (proxy LOD is the procedural figure)',
    ],
  },
  'tgg-humanoid-base': {
    id: 'tgg-humanoid-base',
    label: 'TGG Humanoid Base',
    license: 'CC0-1.0',
    credit: 'TGG World',
    source: 'https://tgg.world/avatar-studio/tgg-humanoid-base',
    upstream: 'TGG World',
    rig: 'Custom 68-joint + 52 ARKit-compatible blendshapes',
    material: 'PBR skin/hair/clothing textures, 2K/1K LOD sets',
    clips: 0,
    height: 1.8,
    nativeScale: true,
    clipSource: 'model',
    clipRoles: {
      idle: 'Idle',
      talk: 'Talk',
      walk: 'Walk',
      jog: 'Run',
      perform: 'Perform',
    },
    gaps: [
      'asset pending — procedural Studio 2026 used until GLB committed',
      'blendshape mapping to 24 face controls not yet implemented',
      'hair card system with 22 styles pending',
      'skinned clothing with LODs pending',
      'LOD meshes (lod1/lod2/lod3) pending',
    ],
  },
};

/**
 * The player's wardrobe: the same modular outfits the district cast wears, so
 * what the creator saves is exactly what the street renders. Male and female
 * entries are separate files because they are different rigs.
 */
export const AVATAR_OUTFITS = CAST_OUTFITS.map((id) => {
  const entry = AUTHORED_CHARACTERS[id];
  return {
    id,
    label: entry.label,
    wear: entry.wear,
    height: entry.height,
    body: id.startsWith('female') ? 'female' : 'male',
  };
});

export function avatarOutfitById(id) {
  return AVATAR_OUTFITS.find((entry) => entry.id === id) || null;
}

/** The chain's own thresholds, read once from the table above. */
const LOD_AT = Object.fromEntries(CHARACTER_LOD.map((step) => [step.level, step.distance]));

/**
 * The level name for a distance. The mapping is the population's tier function,
 * so the authored-figure chain and the crowd tiers cannot disagree.
 */
export function characterLodFor(distance) {
  return tierName(
    tierForDistance(distance, { nearRadius: LOD_AT.proxy, midRadius: LOD_AT.hidden }),
  );
}
