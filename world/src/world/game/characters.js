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
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { disposeSkinnedFigure } from './skinned-figure.js';
import { characterLoadCache } from './character-load-cache.js';
import { createCrowd } from './crowd-figures.js';
import { AUTHORED_CHARACTERS, CHARACTER_LOD } from './character-catalog.js';
import { calibrationFor, groundOffsetFor, liftFor } from './cast-calibration.js';
import { finishAuthoredCastFigure } from './cast-visual-finish.js';
// Resolved as URLs, not imported: the assets are fetched by GLTFLoader and the
// module graph stays testable in Node.
// Literal URLs keep nested cast files in Vite 6's static asset graph.

const SOURCES = {
  'cesium-man': new URL('../assets/characters/cesium-man.glb', import.meta.url).href,
  'quaternius-hero': new URL('../assets/characters/quaternius-hero.glb', import.meta.url).href,
  'male-suit': new URL('../assets/characters/cast/male-suit.glb', import.meta.url).href,
  'female-suit': new URL('../assets/characters/cast/female-suit.glb', import.meta.url).href,
  'male-hoodie': new URL('../assets/characters/cast/male-hoodie.glb', import.meta.url).href,
  'female-punk': new URL('../assets/characters/cast/female-punk.glb', import.meta.url).href,
};
/**
 * One shared clip library. The clips are pure FK, so the same joint angles put
 * the longer-legged female rigs ~5.5 cm lower. `cast-calibration.js` carries the
 * measured per-outfit, per-clip correction and the loader writes it into the
 * root bone track, so there is no second copy of the library and no measuring
 * pass on load.
 */
const CLIP_LIBRARIES = {
  cast: new URL('../assets/characters/cast/cast-clips.glb', import.meta.url).href,
};

const loadOutfitOnce = characterLoadCache();
const loadClipsOnce = characterLoadCache();

function clipLibrary(source, { retryFailed = false } = {}) {
  const url = CLIP_LIBRARIES[source];
  if (!url) return Promise.reject(new Error(`unknown clip library: ${source}`));
  return loadClipsOnce(source, async () => {
    const gltf = await new GLTFLoader().loadAsync(url);
    const clips = new Map((gltf.animations || []).map((clip) => [clip.name, clip]));
    if (!clips.size) throw new Error(`clip library ${source} is empty`);
    return clips;
  }, { retryFailed });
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
      // Authored palette slots share PBR materials. Let the face take a soft
      // highlight, distinguish hair and leather from fabric, and preserve the
      // underlying skin/wardrobe colour and any licensed textures.
      const skin = /^(skin|body skin)$/i.test(material.name || '');
      const fibre = /hair|brow/i.test(material.name || '');
      if (material.isMeshStandardMaterial) {
        const authored = Number.isFinite(material.roughness) ? material.roughness : .76;
        material.roughness = skin ? .68 : fibre ? .66 : Math.max(authored, .75);
        material.metalness = skin || fibre ? 0 : Math.min(material.metalness, .08);
        if (skin) material.envMapIntensity = .52;
      }
    });
  });
  scene.updateMatrixWorld(true);
  return scene;
}

export function loadAuthoredCharacter(id = 'male-suit', { retryFailed = false, parallelClips = false } = {}) {
  const entry = AUTHORED_CHARACTERS[id];
  if (!entry || !SOURCES[id]) return Promise.reject(new Error(`unknown authored character: ${id}`));
  return loadOutfitOnce(id, async () => {
    // The household has visible characters on its first frame. Fetch their
    // small shared animation clip library alongside the outfits, not after
    // three GLBs have finished arriving and validating.
    const [gltf, earlyClips] = await Promise.all([
      new GLTFLoader().loadAsync(SOURCES[id]),
      parallelClips && CLIP_LIBRARIES[entry.clipSource]
        ? clipLibrary(entry.clipSource, { retryFailed }) : null,
    ]);
    const scene = prepareScene(gltf.scene);
    // Validate before mounting: a rig with no bones, mismatched inverse-bind
    // matrices or unweighted vertices renders as a collapsed or detached body,
    // and the failure is far cheaper to catch here than on the street. A rejection
    // is cached, so the cast falls back to the crowd figure for this outfit
    // instead of retrying a broken file every frame.
    // Imported here, not at module top: the pipeline pulls the procedural
    // builder and the avatar palette, and a static edge from the cast loader back
    // into that chain reorders their initialisation (the palette const lands in
    // its temporal dead zone). A dynamic import resolves after every module is
    // initialised, which is exactly when a validator is useful.
    const { validateCharacter } = await import('./character-pipeline.js');
    const verdict = validateCharacter(scene, { animations: gltf.animations || [] });
    // Only structural defects block the mount: no skeleton, mismatched inverse-bind
    // matrices, unweighted vertices. A slot-name mismatch is a vocabulary gap —
    // the Quaternius modular rigs ship `Body`/`FootL` names rather than `spine` /
    // `handL` — and rejecting those would delete the entire authored cast. They
    // are logged once so the mapping can be finished rather than hidden.
    const structural = verdict.errors.filter((error) => !error.startsWith('missing required humanoid bones'));
    if (structural.length) {
      throw new Error(`${id}: invalid rig — ${structural.slice(0, 3).join('; ')}`);
    }
    if (verdict.errors.length) {
      // This optional naming mismatch does not block the measured fallback.
      console.info(`[TGG cast] ${id}: ${verdict.errors.join('; ')} — mounted on measurements`);
    }
    const shared = CLIP_LIBRARIES[entry.clipSource]
      ? earlyClips || await clipLibrary(entry.clipSource, { retryFailed })
      : new Map((gltf.animations || []).map((clip) => [clip.name, clip]));
    // The modular outfits carry a baked ground offset and per-clip lifts; the
    // single-model characters are planted by measuring their bind pose once.
    const calibrated = entry.clipSource === 'cast' && calibrationFor(id);
    const groundOffset = calibrated ? groundOffsetFor(id) : groundOffsetOf(scene);
    const clips = CLIP_LIBRARIES[entry.clipSource]
      ? calibratedClips(id, entry.clipSource, scene, shared)
      : shared;
    const roles = entry.clipRoles || {};
    const target = entry.height || 1.8;
    const measured = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y || target;
    return {
      id,
      entry,
      scene,
      clips,
      // Some rigs ship at human scale already; a skinned bounding box is not
      // reliable enough to rescale them, so the catalogue decides.
      scale: entry.nativeScale ? 1 : target / measured,
      groundOffset,
      calibration: calibrated ? { ...calibrationFor(id).lifts } : {},
      roleClip: (role) => clips.get(roles[role]) || null,
      clip: (name) => clips.get(name) || null,
      clipNames: () => [...clips.keys()],
    };
  }, { retryFailed });
}

/**
 * One authored figure with its LOD chain. Returns handles the caller needs to
 * drive the mixer and to move the figure.
 */
export function createAuthoredFigure({ resource, x = 0, z = 0, heading = 0, proxySeed = 3, role = 'idle' }) {
  const model = cloneSkinned(resource.scene);
  finishAuthoredCastFigure(model,resource.id);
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

  const lod = new THREE.LOD();
  lod.position.set(x, 0, z);
  lod.rotation.y = heading;
  lod.addLevel(model, CHARACTER_LOD[0].distance);

  const proxy = createCrowd({ count: 1, seed: proxySeed });
  const proxyGroup = new THREE.Group();
  proxy.place(0, { x: 0, z: 0, heading: 0 });
  proxy.setVisible(1);
  proxy.flush();
  proxy.addTo(proxyGroup);
  lod.addLevel(proxyGroup, CHARACTER_LOD[1].distance);
  lod.addLevel(new THREE.Object3D(), CHARACTER_LOD[2].distance);

  const figure = { lod, model, mixer, setRole, dispose, outfit: resource.id, role, action };
  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeSkinnedFigure({ lod, model, mixer, proxyMeshes: proxy.meshes });
  }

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

  return figure;
}
