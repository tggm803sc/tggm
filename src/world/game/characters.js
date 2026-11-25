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
  'female-suit': ASSET('cast/female-suit.glb'),
  'male-hoodie': ASSET('cast/male-hoodie.glb'),
  'female-punk': ASSET('cast/female-punk.glb'),
};
/**
 * Shared clip libraries. The native clips bake hip travel, so a library authored
 * on the male rig drops the taller female rigs ~5.5 cm through the pavement;
 * each body type gets the library authored on its own proportions. The dance is
 * rotation-only, so one retargeted copy serves both.
 */
const CLIP_LIBRARIES = {
  cast: ASSET('cast/cast-clips.glb'),
  'cast-female': ASSET('cast/cast-clips-female.glb'),
};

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
    const clips = CLIP_LIBRARIES[entry.clipSource]
      ? await clipLibrary(entry.clipSource)
      : new Map((gltf.animations || []).map((clip) => [clip.name, clip]));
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
      groundOffset: groundOffsetOf(scene),
      roleClip: (role) => clips.get(roles[role]) || null,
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

  const figure = { lod, model, mixer, setRole, outfit: resource.id, role, action };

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
