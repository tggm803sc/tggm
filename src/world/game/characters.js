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
// Resolved as URLs, not imported: the assets are fetched by GLTFLoader and the
// module graph stays testable in Node.
const ASSET = (path) => new URL(`../assets/characters/${path}`, import.meta.url).href;

const SOURCES = {
  'cesium-man': ASSET('cesium-man.glb'),
  'quaternius-hero': ASSET('quaternius-hero.glb'),
  'male-suit': ASSET('cast/male-suit.glb'),
  'female-formal': ASSET('cast/female-formal.glb'),
  'male-hoodie': ASSET('cast/male-hoodie.glb'),
  'female-punk': ASSET('cast/female-punk.glb'),
};
const CLIPS_URL = ASSET('cast/cast-clips.glb');

const CACHE = new Map();
let clipsPromise = null;

/** The shared clip library: loaded once, played on every outfit. */
export function loadCastClips() {
  if (!clipsPromise) {
    clipsPromise = new GLTFLoader().loadAsync(CLIPS_URL).then((gltf) => {
      const clips = new Map((gltf.animations || []).map((clip) => [clip.name, clip]));
      if (!clips.size) throw new Error('cast clip library is empty');
      return clips;
    });
  }
  return clipsPromise;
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
  const promise = (async () => {
    const gltf = await new GLTFLoader().loadAsync(SOURCES[id]);
    const scene = prepareScene(gltf.scene);
    const clips =
      entry.clipSource === 'cast'
        ? await loadCastClips()
        : new Map((gltf.animations || []).map((clip) => [clip.name, clip]));
    const roles = entry.clipRoles || {};
    const roleClip = (role) => clips.get(roles[role]) || null;
    const box = new THREE.Box3().setFromObject(scene);
    return {
      id,
      entry,
      scene,
      clips,
      roles,
      roleClip,
      height: entry.height || box.getSize(new THREE.Vector3()).y || 1.8,
      scale: entry.nativeScale ? 1 : (entry.height || 1.8) / (box.getSize(new THREE.Vector3()).y || entry.height || 1.8),
    };
  })();
  CACHE.set(id, promise);
  return promise;
}

/**
 * One authored figure with its LOD chain. Returns handles the caller needs to
 * drive the mixer and to move the figure.
 */
export function createAuthoredFigure({ resource, x = 0, z = 0, heading = 0, proxySeed = 3, role = 'idle' }) {
  const model = cloneSkinned(resource.scene);
  model.scale.setScalar(resource.scale || 1);
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();
  const actionFor = (nextRole) => {
    const clip = resource.roleClip?.(nextRole);
    if (!clip) return null;
    if (!actions.has(clip)) actions.set(clip, mixer.clipAction(clip));
    return actions.get(clip);
  };
  let action = actionFor(role);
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

  const figure = { lod, model, mixer, setRole, outfit: resource.id, role };

  /** Swap an animation role (idle -> perform) without rebuilding the figure. */
  function setRole(nextRole, { fade = 0.35 } = {}) {
    const next = actionFor(nextRole);
    if (!next || next === action) return false;
    next.reset().setEffectiveWeight(1).play();
    if (action) next.crossFadeFrom(action, fade, false);
    action = next;
    figure.role = nextRole;
    figure.action = next;
    return true;
  }

  figure.action = action;
  return figure;
}
