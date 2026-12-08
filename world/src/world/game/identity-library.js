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
    notes: Object.freeze([
      'jaw, eyelid, gaze and brow pivots — no blendshapes or lip sync',
      'generated at runtime, so it has no file checksum',
    ]),
  }),
]);

export const PLAYER_IDENTITY_IDS = Object.freeze(PLAYER_IDENTITIES.map((entry) => entry.id));
export const PLAYER_IDENTITY_OPTIONS = Object.freeze(
  PLAYER_IDENTITIES.map((entry) => ({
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
  const entry = requested && requested.kind !== 'procedural' ? requested : identityById('casual-man-cc0');
  if (entry.kind !== 'authored') return entry;
  const outfit = entry.outfits.find((option) => option.id === avatar?.castOutfit) || entry.outfits.find((option) => option.id === entry.defaultOutfit) || entry.outfits[0];
  return Object.freeze({ ...entry, assetId: outfit.id, file: `cast/${outfit.id}.glb`, sha256: outfit.sha256, bytes: outfit.bytes, triangles: outfit.triangles, selectedOutfit: outfit });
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

/**
 * The waking clip: lying, sitting up, standing.
 *
 * Authored bodies ship only walk and run, so a pose has to be composed onto the
 * rest pose as quaternion tracks — the same mechanism the seated clip uses.
 * Writing `bone.rotation.x` fights the skeleton's rest orientations and swings
 * the whole figure off the bed instead of curling it.
 *
 * The clip is sampled at 0, 0.2 … 1 and then held. It runs from lying flat to
 * standing, and the session plays it while the cinematic owns the body.
 */

/**
 * A waking clip for an authored (non-player) cast body: lying to standing,
 * composed onto the skeleton's rest pose as quaternion tracks.
 */
export function buildWakingCastClip(resource) {
  const base = resource?.clip?.('walk') || resource?.clips?.get?.('walk');
  if (!base || !base.tracks.length) return null;
  const basePose = new Map();
  base.tracks.forEach((track) => {
    const size = track.getValueSize();
    basePose.set(track.name, Array.from(track.values.slice(0, size)));
  });
  const smooth = (a, b, x) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  const curlAt = (t) => smooth(0.05, 0.55, t);
  const swingAt = (t) => smooth(0.5, 1, t);
  const tuckAt = (t) => 1.02 * smooth(0, 0.5, t) * (1 - smooth(0.5, 1, t));
  const deltasAt = (t) => ({
    Hips: [-0.95 * curlAt(t), 0, 0],
    Spine: [0.3 * curlAt(t), 0, 0],
    Spine01: [0.16 * curlAt(t), 0, 0],
    Spine02: [0.12 * curlAt(t), 0, 0],
    neck: [0.1 * curlAt(t) * (1 - swingAt(t)), 0, 0],
    Head: [0.16 * curlAt(t) * (1 - swingAt(t)), 0, 0],
    LeftUpLeg: [-1.05 * swingAt(t), 0, 0],
    RightUpLeg: [-1.05 * swingAt(t), 0, 0],
    LeftLeg: [tuckAt(t), 0, 0],
    RightLeg: [tuckAt(t), 0, 0],
    LeftFoot: [-0.35 * tuckAt(t), 0, 0],
    RightFoot: [-0.35 * tuckAt(t), 0, 0],
    LeftArm: [-0.45 * curlAt(t) * (1 - swingAt(t)), 0, -0.18 * curlAt(t) * (1 - swingAt(t))],
    RightArm: [-0.45 * curlAt(t) * (1 - swingAt(t)), 0, 0.18 * curlAt(t) * (1 - swingAt(t))],
    LeftForeArm: [0.4 * curlAt(t) * (1 - swingAt(t)), 0, 0],
    RightForeArm: [0.4 * curlAt(t) * (1 - swingAt(t)), 0, 0],
  });
  const STEPS = Array.from({ length: 21 }, (_, i) => i / 20);
  const tracks = [];
  base.tracks.forEach((track) => {
    const name = track.name;
    const rest = basePose.get(name);
    if (!rest) return;
    if (rest.length === 4) {
      const match = /^([A-Za-z0-9_]+)\.quaternion$/.exec(name);
      const bone = match ? match[1] : null;
      const values = [];
      STEPS.forEach((t) => {
        const delta = bone ? deltasAt(t)[bone] : null;
        const q = new THREE.Quaternion(rest[0], rest[1], rest[2], rest[3]);
        if (delta) {
          q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(delta[0], delta[1], delta[2], 'XYZ')));
        }
        values.push(q.x, q.y, q.z, q.w);
      });
      tracks.push(new THREE.QuaternionKeyframeTrack(name, [...STEPS], values));
      return;
    }
    const values = [];
    STEPS.forEach(() => values.push(...rest));
    tracks.push(new track.constructor(name, [...STEPS], values));
  });
  return new THREE.AnimationClip('wake', 1, tracks);
}

function withSeatedClip(resource) {
  const seated = buildSeatedCastClip(resource);
  if (!seated) {
    const wakeOnly = buildWakingCastClip(resource);
    if (!wakeOnly) return resource;
    const only = new Map(resource.clips);
    only.set('wake', wakeOnly);
    return { ...resource, clips: only, roleClip: (role) => only.get(role) || null, clipNames: () => [...only.keys()] };
  }
  const clips = new Map(resource.clips);
  clips.set('sit', seated);
  const wake = buildWakingCastClip(resource);
  if (wake) clips.set('wake', wake);
  return {
    ...resource,
    clips,
    roleClip: (role) => clips.get(role === 'sit' ? 'sit' : role === 'wake' ? 'wake' : resource.entry?.clipRoles?.[role]) || null,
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
  }
  return RESOURCE_CACHE.get(key);
}

/** Create a live player/NPC figure for an identity. */
export function createIdentityFigure({ identity, resource, role = 'idle', avatar = {} } = {}) {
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
  const figure = createPlayerIdentityFigure({ resource, role, avatar });
  figure.identity = identity.id;
  return figure;
}

export async function loadIdentityFigure(identity, { role = 'idle', avatar = {} } = {}) {
  const resource = await loadIdentityResource(identity);
  return createIdentityFigure({ identity, resource, role, avatar });
}
