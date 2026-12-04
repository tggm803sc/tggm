/**
 * Authored character pipeline.
 *
 * Licensed skinned glTF outfits are loaded once, then cloned per character with
 * its own AnimationMixer. An outfit is real clothing on a real rig — no
 * geometry is derived at runtime. Behaviour comes from a shared clip library,
 * so one animation set drives every outfit and a new outfit costs one file.
 *
 * Each character is a THREE.LOD: the authored skinned mesh up close, the cheap
 * instanced crowd figure through the middle distance, and nothing at all far
 * away. The procedural rig stays where it belongs — filling a room or a queue
 * at a scale no authored cast could afford.
 *
 * Licences, credits and the honest gaps are in character-catalog.js and
 * assets/characters/LICENSE.md.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createCrowd } from './crowd-figures.js';
import { AUTHORED_CHARACTERS, CHARACTER_LOD } from './character-catalog.js';
import { calibrationFor, groundOffsetFor, liftFor } from './cast-calibration.js';
// Keep every asset URL statically analyzable. Vite cannot reliably emit a
// `new URL(templateLiteral, import.meta.url)` whose path is assembled at
// runtime; that worked in the dev server but left production avatar GLBs
// pointing at files that were never copied into dist. Explicit URLs make the
// four selectable premade outfits and shared animation library part of the
// production bundle.
export const CHARACTER_ASSET_URLS = Object.freeze({
  'cesium-man': new URL('../assets/characters/cesium-man.glb', import.meta.url).href,
  'quaternius-hero': new URL('../assets/characters/quaternius-hero.glb', import.meta.url).href,
  'male-suit': new URL('../assets/characters/cast/male-suit.glb', import.meta.url).href,
  'female-suit': new URL('../assets/characters/cast/female-suit.glb', import.meta.url).href,
  'male-hoodie': new URL('../assets/characters/cast/male-hoodie.glb', import.meta.url).href,
  'female-punk': new URL('../assets/characters/cast/female-punk.glb', import.meta.url).href,
});

export const CHARACTER_CLIP_URLS = Object.freeze({
  cast: new URL('../assets/characters/cast/cast-clips.glb', import.meta.url).href,
});

const SOURCES = CHARACTER_ASSET_URLS;
/**
 * One shared clip library. The clips are pure FK, so the same joint angles put
 * the longer-legged female rigs ~5.5 cm lower. `cast-calibration.js` carries the
 * measured per-outfit, per-clip correction and the loader writes it into the
 * root bone track, so there is no second copy of the library and no measuring
 * pass on load.
 */
const CLIP_LIBRARIES = CHARACTER_CLIP_URLS;

const CACHE = new Map();
const CLIP_CACHE = new Map();

function clipLibrary(source) {
  if (!CLIP_CACHE.has(source)) {
    const url = CLIP_LIBRARIES[source];
    if (!url) return Promise.reject(new Error(`unknown clip library: ${source}`));
    CLIP_CACHE.set(
      source,
      new GLTFLoader().loadAsync(url).then((gltf) => {
        const clips = new Map((gltf.animations || []).map((clip) => [clip.name, clip]));
        if (!clips.size) throw new Error(`clip library ${source} is empty`);
        return clips;
      }),
    );
  }
  return CLIP_CACHE.get(source);
}

/**
 * How far a bind pose sits below y=0. The female outfits are authored with their
 * soles about 6 cm under the origin, so they sank into the pavement on every
 * clip; lifting each figure by its own measured offset plants the whole cast.
 */
function groundOffsetOf(scene) {
  const box = new THREE.Box3();
  let lowest = Infinity;
  scene.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    node.computeBoundingBox();
    box.copy(node.boundingBox).applyMatrix4(node.matrixWorld);
    lowest = Math.min(lowest, box.min.y);
  });
  return Number.isFinite(lowest) && Math.abs(lowest) > 0.002 ? -lowest : 0;
}

/**
 * The skeleton root. Both the spine (`Body`) and the feet (`FootL/R`) hang off
 * `Root`, so it is the only bone whose translation moves the whole figure 1:1 —
 * shifting the pelvis instead leaves the feet anchored and just squashes the
 * legs.
 */
function rootBoneOf(scene) {
  let bone = null;
  scene.traverse((node) => {
    if (!bone && node.isBone && node.name === 'Root') bone = node;
  });
  return bone;
}

/**
 * Apply the baked per-clip correction for one outfit.
 *
 * The correction is a constant on the skeleton root's Y, which the mixer blends
 * with the clip weight — so a host switching from idle to dancing settles into
 * the new height instead of popping. Only the shared modular library is
 * calibrated; clips that ship inside a model are already authored for its rig.
 */
function calibratedClips(outfitId, source, scene, clips) {
  const calibration = source === 'cast' ? calibrationFor(outfitId) : null;
  const bone = calibration ? rootBoneOf(scene) : null;
  if (!calibration || !bone) return clips;
  const fitted = new Map();
  for (const [name, clip] of clips) {
    const lift = liftFor(outfitId, name);
    if (lift <= 0.0002) {
      fitted.set(name, clip);
      continue;
    }
    const next = clip.clone();
    liftClipRoot(next, calibration.root || bone.name, lift, bone.position);
    fitted.set(name, next);
  }
  return fitted;
}

/**
 * Pure part of the calibration, so the mechanism is testable without a GPU:
 * shift a clip's root-bone Y, or pin a rotation-only clip to rest + lift.
 */
export function liftClipRoot(clip, boneName, lift, rest) {
  const trackName = `${boneName}.position`;
  const track = clip.tracks.find((entry) => entry.name === trackName);
  if (track) {
    for (let i = 1; i < track.values.length; i += 3) track.values[i] += lift;
    return clip;
  }
  const base = rest || { x: 0, y: 0, z: 0 };
  clip.tracks.push(
    new THREE.VectorKeyframeTrack(trackName, [0, clip.duration], [
      base.x, base.y + lift, base.z,
      base.x, base.y + lift, base.z,
    ]),
  );
  return clip;
}

function prepareScene(scene) {
  scene.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    node.frustumCulled = false;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      if (!material) return;
      if (material.map) material.map.anisotropy = 4;
      // The modular outfits ship as flat palette colours; keep them matte so
      // the neon street reads on cloth rather than as plastic.
      if (typeof material.roughness === 'number') material.roughness = Math.max(material.roughness, 0.72);
      if (typeof material.metalness === 'number') material.metalness = Math.min(material.metalness, 0.08);
    });
  });
  scene.updateMatrixWorld(true);
  return scene;
}

export function loadAuthoredCharacter(id = 'male-suit') {
  if (CACHE.has(id)) return CACHE.get(id);
  const entry = AUTHORED_CHARACTERS[id];
  if (!entry || !SOURCES[id]) return Promise.reject(new Error(`unknown authored character: ${id}`));

  // Special handling for TGG Humanoid Base — supports blendshapes and authored LODs
  const isHumanoidBase = id === 'tgg-humanoid-base';

  const promise = (async () => {
    const gltf = await new GLTFLoader().loadAsync(SOURCES[id]);
    const scene = prepareScene(gltf.scene);
    const shared = CLIP_LIBRARIES[entry.clipSource]
      ? await clipLibrary(entry.clipSource)
      : new Map((gltf.animations || []).map((clip) => [clip.name, clip]));

    const calibrated = entry.clipSource === 'cast' && calibrationFor(id);
    const groundOffset = calibrated ? groundOffsetFor(id) : groundOffsetOf(scene);
    const clips = CLIP_LIBRARIES[entry.clipSource]
      ? calibratedClips(id, entry.clipSource, scene, shared)
      : shared;
    const roles = entry.clipRoles || {};
    const target = entry.height || 1.8;
    const measured = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y || target;

    // Extract blendshape/morph target dictionary if present
    let morphTargets = null;
    let skinnedMesh = null;
    scene.traverse((node) => {
      if (node.isSkinnedMesh && !skinnedMesh) {
        skinnedMesh = node;
        if (node.morphTargetDictionary && Object.keys(node.morphTargetDictionary).length > 0) {
          morphTargets = node.morphTargetDictionary;
        }
      }
    });

    // Load LOD meshes for humanoid base
    let lodScenes = null;
    if (isHumanoidBase && entry.lodFiles?.length) {
      lodScenes = [];
      for (const lodFile of entry.lodFiles) {
        try {
          const lodUrl = new URL(`../assets/characters/${lodFile}`, import.meta.url).href;
          const lodGltf = await new GLTFLoader().loadAsync(lodUrl);
          const lodScene = prepareScene(lodGltf.scene);
          lodScenes.push(lodScene);
        } catch (e) {
          console.warn(`[tgg-humanoid-base] Failed to load LOD ${lodFile}:`, e.message);
        }
      }
    }

    return {
      id,
      entry,
      scene,
      clips,
      scale: entry.nativeScale ? 1 : target / measured,
      groundOffset,
      calibration: calibrated ? { ...calibrationFor(id).lifts } : {},
      roleClip: (role) => clips.get(roles[role]) || null,
      clip: (name) => clips.get(name) || null,
      clipNames: () => [...clips.keys()],
      // Humanoid base extensions
      morphTargets,
      skinnedMesh,
      lodScenes,
      isHumanoidBase: true,
    };
  })();
  CACHE.set(id, promise);
  // A transient 404/network failure must not poison this outfit for the rest
  // of the session. A later selection/retry should attempt the real asset again.
  promise.catch(() => {
    if (CACHE.get(id) === promise) CACHE.delete(id);
  });
  return promise;
}

/**
 * One authored figure with its LOD chain. Returns handles the caller needs to
 * drive the mixer and to move the figure.
 */
export function createAuthoredFigure({ resource, x = 0, z = 0, heading = 0, proxySeed = 3, role = 'idle' }) {
  const isHumanoidBase = resource.isHumanoidBase === true;

  // Clone the main model (LOD0)
  const model = cloneSkinned(resource.scene);
  model.scale.setScalar(resource.scale || 1);
  model.position.y = resource.groundOffset || 0;

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();
  const actionFor = (nextRole) => {
    const clip = resource.roleClip?.(nextRole);
    if (!clip) return null;
    if (!actions.has(clip)) actions.set(clip, mixer.clipAction(clip));
    return actions.get(clip);
  };
  const action = actionFor(role);
  action?.setEffectiveWeight(1).play();

  // Blendshape controls for humanoid base
  const blendshapeControls = {};
  if (isHumanoidBase && resource.morphTargets) {
    // Initialize all blendshapes to 0
    Object.keys(resource.morphTargets).forEach(name => {
      blendshapeControls[name] = 0;
    });
  }

  const lod = new THREE.LOD();
  lod.position.set(x, 0, z);
  lod.rotation.y = heading;

  if (isHumanoidBase && resource.lodScenes && resource.lodScenes.length > 0) {
    // Use authored LOD meshes
    lod.addLevel(model, CHARACTER_LOD[0].distance);
    resource.lodScenes.forEach((lodScene, index) => {
      const lodModel = cloneSkinned(lodScene);
      lodModel.scale.setScalar(resource.scale || 1);
      lodModel.position.y = resource.groundOffset || 0;
      const distance = index === 0 ? CHARACTER_LOD[1].distance : CHARACTER_LOD[2].distance;
      lod.addLevel(lodModel, distance);
    });
    lod.addLevel(new THREE.Object3D(), CHARACTER_LOD[2].distance + 10);
  } else {
    // Standard LOD chain with crowd proxy
    lod.addLevel(model, CHARACTER_LOD[0].distance);
    const proxy = createCrowd({ count: 1, seed: proxySeed });
    const proxyGroup = new THREE.Group();
    proxy.place(0, { x: 0, z: 0, heading: 0 });
    proxy.setVisible(1);
    proxy.flush();
    proxy.addTo(proxyGroup);
    lod.addLevel(proxyGroup, CHARACTER_LOD[1].distance);
    lod.addLevel(new THREE.Object3D(), CHARACTER_LOD[2].distance);
  }

  const figure = {
    lod,
    model,
    mixer,
    setRole,
    outfit: resource.id,
    role,
    action,
    // Humanoid base extensions
    isHumanoidBase,
    morphTargets: resource.morphTargets,
    blendshapeControls,
    skinnedMesh: resource.skinnedMesh,
  };

  /** Swap an animation role (idle -> perform) without rebuilding the figure. */
  function setRole(nextRole, { fade = 0.35 } = {}) {
    const next = actionFor(nextRole);
    if (!next || next === figure.action) return false;
    next.reset().setEffectiveWeight(1).play();
    figure.action?.crossFadeTo(next, fade, false);
    figure.action = next;
    figure.role = nextRole;
    return true;
  }

  /** Apply blendshape weights to the humanoid base. */
  figure.setBlendshape = (name, weight) => {
    if (!isHumanoidBase || !resource.morphTargets || !(name in resource.morphTargets)) return false;
    const index = resource.morphTargets[name];
    if (model.morphTargetInfluences) {
      model.morphTargetInfluences[index] = Math.max(0, Math.min(1, weight));
      blendshapeControls[name] = weight;
      return true;
    }
    return false;
  };

  /** Apply multiple blendshapes at once. */
  figure.setBlendshapes = (weights) => {
    if (!isHumanoidBase) return;
    Object.entries(weights).forEach(([name, weight]) => {
      figure.setBlendshape(name, weight);
    });
  };

  /** Get current blendshape weights. */
  figure.getBlendshapes = () => ({ ...blendshapeControls });

  return figure;
}
