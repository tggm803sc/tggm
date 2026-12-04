/**
 * Character Identity 2.0 — the player identity library.
 *
 * Three genuinely different body sources are selectable:
 *
 *   Casual Man        one licensed CC0 GLB, 54-joint Mixamo-style rig
 *   Quaternius Male   CC0 modular male body on a 62-joint rig
 *   Quaternius Female CC0 modular female body on the same 62-joint rig
 *   Studio 2026       procedural body with a real pivot-based face rig
 *
 * The two Quaternius bodies are different meshes and proportions, not one mesh
 * duplicated under two names. Each licensed file has its own SHA-256. The two
 * male/female entries also expose the outfits that belong to their body, so a
 * wardrobe change swaps a real authored file rather than recolouring the old
 * one.
 *
 * Face scope: Casual Man and the Quaternius bodies have an authored head bone
 * but no facial bones or blendshapes. Studio 2026 is the identity with a face
 * rig (jaw, lids, gaze and brow pivots). That distinction is carried in
 * `faceRig` on every entry instead of pretending every head can emote.
 */
import * as THREE from 'three';
import {
  PLAYER_IDENTITY,
  createPlayerIdentityFigure,
  loadPlayerIdentity,
} from './player-identity.js';
import { createAuthoredFigure, loadAuthoredCharacter } from './characters.js';
import { AUTHORED_CHARACTERS } from './character-catalog.js';

const CAST_CLIP_LIBRARY = Object.freeze({
  file: 'cast/cast-clips.glb',
  sha256: '045344e403a61a5be8f07d05cd5ae9b7834e6bef4340fc269bd1dfe508d7ebc7',
  bytes: 685344,
});

/**
 * Metadata for every selectable identity. `assets` is the real file table:
 * choosing an outfit changes the file, checksum and triangle budget together.
 */
export const PLAYER_IDENTITIES = Object.freeze([
  Object.freeze({
    id: 'casual-man-cc0',
    label: 'Casual Man',
    kind: 'casual',
    gender: 'male',
    assetId: 'casual-man-cc0',
    file: PLAYER_IDENTITY.file,
    sha256: PLAYER_IDENTITY.sha256,
    bytes: PLAYER_IDENTITY.bytes,
    license: PLAYER_IDENTITY.license,
    credit: PLAYER_IDENTITY.credit,
    source: PLAYER_IDENTITY.source,
    rig: '54-joint Mixamo-style armature',
    height: PLAYER_IDENTITY.height,
    triangles: 244259,
    wear: 'bomber jacket, sweater, jeans, sneakers',
    fixedFace: true,
    faceRig: false,
    outfits: Object.freeze([{ id: 'casual', label: 'Bomber jacket' }]),
    defaultOutfit: 'casual',
    notes: Object.freeze([
      'authored walk/run; idle, talk, perform and sit are generated',
      'no facial bones or blendshapes',
    ]),
  }),
  Object.freeze({
    id: 'quaternius-male',
    label: 'Quaternius Male',
    kind: 'authored',
    gender: 'male',
    assetId: 'male-hoodie',
    file: 'cast/male-hoodie.glb',
    license: 'CC0-1.0',
    credit: 'Quaternius — Ultimate Modular Men Pack (CC0)',
    source: 'https://quaternius.com/packs/ultimatemodularcharacters.html',
    rig: 'CharacterArmature · 62 joints',
    height: AUTHORED_CHARACTERS['male-hoodie'].height,
    triangles: AUTHORED_CHARACTERS['male-hoodie'].triangles,
    fixedFace: true,
    faceRig: false,
    outfits: Object.freeze([
      { id: 'male-hoodie', label: 'Hoodie and jeans', sha256: '0c8086e98592236829ee104a9a52444cfbc50934258d1d6a33ca91b687dda1cf', bytes: 921608, triangles: 6206 },
      { id: 'male-suit', label: 'Two-piece suit', sha256: 'ca006381fbc30a5e9fc9041116d59edf5a5bb9bca8455e8cf8cfe6187be37771', bytes: 955164, triangles: 7674 },
    ]),
    defaultOutfit: 'male-hoodie',
    notes: Object.freeze([
      'distinct male mesh and proportions from the female entry, not a recolour of it',
      'flat palette materials; no facial bones or blendshapes',
    ]),
  }),
  Object.freeze({
    id: 'quaternius-female',
    label: 'Quaternius Female',
    kind: 'authored',
    gender: 'female',
    assetId: 'female-suit',
    file: 'cast/female-suit.glb',
    license: 'CC0-1.0',
    credit: 'Quaternius — Ultimate Modular Women Pack (CC0)',
    source: 'https://quaternius.com/packs/ultimatemodularwomen.html',
    rig: 'CharacterArmature · 62 joints',
    height: AUTHORED_CHARACTERS['female-suit'].height,
    triangles: AUTHORED_CHARACTERS['female-suit'].triangles,
    fixedFace: true,
    faceRig: false,
    outfits: Object.freeze([
      { id: 'female-suit', label: 'Tailored suit', sha256: 'b898f1a7175c26992307dac5af99f2b7504a8020561d7d687b32eac9c77ec0db', bytes: 935584, triangles: 6482 },
      { id: 'female-punk', label: 'Punk jacket and boots', sha256: '805828669af182f60ab909f709bb09eb357fc7f0a917869d060c06dc24822ab9', bytes: 906776, triangles: 5956 },
    ]),
    defaultOutfit: 'female-suit',
    notes: Object.freeze([
      'female mesh and proportions; the shared clip library is calibrated per body',
      'flat palette materials; no facial bones or blendshapes',
    ]),
  }),
  Object.freeze({
    id: 'studio-2026',
    label: 'Studio 2026',
    kind: 'procedural',
    gender: 'custom',
    assetId: null,
    file: null,
    sha256: null,
    bytes: null,
    license: 'Original procedural geometry',
    credit: 'TGG World',
    source: 'built at runtime by character-2026.js',
    rig: 'Parametric body · pivot-based face rig',
    height: 1.8,
    triangles: null,
    wear: 'parameter-built face, hair and wardrobe',
    fixedFace: false,
    faceRig: true,
    outfits: Object.freeze([]),
    defaultOutfit: null,
    lodFiles: [],
    notes: Object.freeze([
      'jaw, eyelid, gaze and brow pivots — no blendshapes or lip sync',
      'generated at runtime, so it has no file checksum',
    ]),
  }),
  Object.freeze({
    id: 'tgg-humanoid-base',
    label: 'TGG Humanoid',
    // This model and its LOD/outfit files are not in the shipped asset tree yet.
    // Keep the metadata for the future import, but do not offer a broken picker entry.
    available: false,
    kind: 'authored',
    gender: 'custom',
    assetId: 'tgg-humanoid-base',
    file: 'identity/tgg-humanoid-base.glb',
    sha256: 'PLACEHOLDER_SHA256_TO_BE_UPDATED_ON_ASSET_COMMIT',
    bytes: 0,
    license: 'CC0-1.0',
    credit: 'TGG World',
    source: 'https://tgg.world/avatar-studio/tgg-humanoid-base',
    rig: 'Custom 68-joint + 52 ARKit-compatible blendshapes',
    height: 1.8,
    triangles: 68000,
    wear: 'skinned body, hair cards, facial blendshapes, swappable wardrobe',
    fixedFace: false,
    faceRig: true,
    blendshapes: 52,
    lodFiles: Object.freeze([
      'identity/tgg-humanoid-base-lod1.glb',
      'identity/tgg-humanoid-base-lod2.glb',
      'identity/tgg-humanoid-base-lod3.glb',
    ]),
    outfits: Object.freeze([
      { id: 'street', label: 'Street Layer', sha256: 'PLACEHOLDER', bytes: 0, triangles: 0 },
      { id: 'studio', label: 'Studio Fit', sha256: 'PLACEHOLDER', bytes: 0, triangles: 0 },
      { id: 'stage', label: 'Stage Wear', sha256: 'PLACEHOLDER', bytes: 0, triangles: 0 },
      { id: 'suit', label: 'Tailored Suit', sha256: 'PLACEHOLDER', bytes: 0, triangles: 0 },
      { id: 'casual', label: 'Casual Wear', sha256: 'PLACEHOLDER', bytes: 0, triangles: 0 },
    ]),
    defaultOutfit: 'street',
    notes: Object.freeze([
      'ARKit 52 blendshapes + joint-based jaw/eyelids',
      'Hair card system with 22 styles',
      'Skinned clothing with LODs',
      'Fallback: Studio 2026 procedural body',
      'Asset pending — procedural Studio 2026 used until GLB committed',
    ]),
  }),
]);

export const PLAYER_IDENTITY_IDS = Object.freeze(PLAYER_IDENTITIES.map((entry) => entry.id));
export const PLAYER_IDENTITY_OPTIONS = Object.freeze(
  PLAYER_IDENTITIES.filter((entry) => entry.available !== false).map((entry) => ({
    id: entry.id,
    label: entry.label,
    kind: entry.kind,
    faceRig: entry.faceRig,
    license: entry.license,
    gender: entry.gender,
  })),
);

export function identityById(id) {
  return PLAYER_IDENTITIES.find((entry) => entry.id === id) || null;
}

export const CAST_CLIP_LIBRARY_META = CAST_CLIP_LIBRARY;

/**
 * Resolve the identity a save should render.
 *
 * `bodySource` is the pre-2.0 switch and still wins when it says procedural;
 * this keeps every old save and the existing fallback path working. Otherwise
 * `identityId` selects a real library entry. Unknown ids fall back to Casual
 * Man rather than rendering a blank body.
 */
export function resolvePlayerIdentity(avatar = {}) {
  if (avatar?.bodySource === 'procedural' || avatar?.identityId === 'studio-2026') {
    return identityById('studio-2026');
  }
  const requested = identityById(avatar?.identityId);
  const entry = requested && requested.available !== false && requested.kind !== 'procedural'
    ? requested
    : identityById('casual-man-cc0');
  if (entry.kind !== 'authored') return entry;
  const outfit = entry.outfits.find((option) => option.id === avatar?.castOutfit) || entry.outfits.find((option) => option.id === entry.defaultOutfit) || entry.outfits[0];
  // Determine file path based on identity kind
  const isHumanoidBase = entry.id === 'tgg-humanoid-base';
  const filePrefix = isHumanoidBase ? 'identity/' : 'cast/';
  return Object.freeze({ ...entry, assetId: outfit.id, file: `${filePrefix}${outfit.id}.glb`, sha256: outfit.sha256, bytes: outfit.bytes, triangles: outfit.triangles, selectedOutfit: outfit, lodFiles: entry.lodFiles });
}

export function identityAssetFor(identity) {
  if (!identity) return null;
  if (identity.kind !== 'authored') return null;
  return identity.selectedOutfit || identity.outfits?.[0] || null;
}

/**
 * Turn a shared cast clip into a seated variant for the 62-joint rig.
 *
 * The library has no sit clip. This is an explicitly generated pose over the
 * authored idle track, not an authored driving animation: it plants the hips,
 * folds the knees and keeps the rest of the idle pose. The identity remains
 * seated when it is parented to the van.
 */
export function buildSeatedCastClip(resource) {
  const base = resource?.clips?.get?.('Idle') || resource?.clips?.get?.('Idle_Neutral');
  if (!base || !base.tracks.length) return null;
  const basePose = new Map();
  base.tracks.forEach((track) => {
    basePose.set(track.name, Array.from(track.values.slice(0, track.getValueSize())));
  });
  const baseQuat = (name) => {
    const values = basePose.get(name);
    if (!values || values.length !== 4) return null;
    return new THREE.Quaternion(values[0], values[1], values[2], values[3]);
  };
  const overrides = new Map();
  const hold = (name, delta) => {
    const baseRotation = baseQuat(name);
    if (!baseRotation) return;
    const next = baseRotation.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(delta[0], delta[1], delta[2], 'XYZ')));
    overrides.set(name, new THREE.QuaternionKeyframeTrack(name, [0, 1], [next.x, next.y, next.z, next.w, next.x, next.y, next.z, next.w]));
  };
  hold('UpperLegL.quaternion', [-1.25, 0, 0]);
  hold('UpperLegR.quaternion', [-1.25, 0, 0]);
  hold('LowerLegL.quaternion', [1.12, 0, 0]);
  hold('LowerLegR.quaternion', [1.12, 0, 0]);
  hold('FootL.quaternion', [0.38, 0, 0]);
  hold('FootR.quaternion', [0.38, 0, 0]);
  hold('Chest.quaternion', [0.035, 0, 0]);
  hold('Head.quaternion', [-0.025, 0, 0]);
  const tracks = base.tracks.map((track) => {
    const replacement = overrides.get(track.name);
    if (replacement) return replacement;
    const size = track.getValueSize();
    const values = Array.from(track.values.slice(0, size));
    return new track.constructor(track.name, [0, 1], [...values, ...values]);
  });
  return new THREE.AnimationClip('sit', 1, tracks);
}

function withSeatedClip(resource) {
  const seated = buildSeatedCastClip(resource);
  if (!seated) return resource;
  const clips = new Map(resource.clips);
  clips.set('sit', seated);
  return {
    ...resource,
    clips,
    roleClip: (role) => clips.get(role === 'sit' ? 'sit' : resource.entry?.clipRoles?.[role]) || null,
    clipNames: () => [...clips.keys()],
  };
}

const RESOURCE_CACHE = new Map();

export function resetIdentityLibraryCache() {
  RESOURCE_CACHE.clear();
}

/** Load the real asset behind an identity, once per file. */
export async function loadIdentityResource(identity) {
  if (!identity || identity.kind === 'procedural') return null;
  const key = identity.kind === 'authored' ? identity.assetId : identity.id;
  if (!RESOURCE_CACHE.has(key)) {
    const promise = identity.kind === 'authored'
      ? loadAuthoredCharacter(identity.assetId).then(withSeatedClip)
      : loadPlayerIdentity();
    RESOURCE_CACHE.set(key, promise);
    // Let the player retry after an asset/network failure instead of retaining
    // a rejected promise forever under this identity key.
    promise.catch(() => {
      if (RESOURCE_CACHE.get(key) === promise) RESOURCE_CACHE.delete(key);
    });
  }
  return RESOURCE_CACHE.get(key);
}

/** Create a live player/NPC figure for an identity. */
export function createIdentityFigure({ identity, resource, role = 'idle' } = {}) {
  if (!identity) throw new Error('identity is required');
  if (identity.kind === 'procedural') throw new Error('procedural identities are built by buildStudioCharacter');
  if (identity.kind === 'authored') {
    const figure = createAuthoredFigure({ resource, role: role === 'sit' ? 'sit' : role });
    figure.identity = identity.id;
    figure.source = 'authored-asset';
    figure.dispose = () => {
      figure.mixer.stopAllAction();
      figure.mixer.uncacheRoot(figure.model);
    };
    return figure;
  }
  const figure = createPlayerIdentityFigure({ resource, role });
  figure.identity = identity.id;
  return figure;
}

export async function loadIdentityFigure(identity, { role = 'idle' } = {}) {
  const resource = await loadIdentityResource(identity);
  return createIdentityFigure({ identity, resource, role });
}
