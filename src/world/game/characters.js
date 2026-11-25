/**
 * Authored character pipeline.
 *
 * A licensed skinned glTF is loaded once, then cloned per character with its
 * own AnimationMixer. Each character is a THREE.LOD: the authored skinned mesh
 * up close, the cheap instanced crowd figure through the middle distance, and
 * nothing at all far away. The procedural rig stays where it belongs — filling
 * a room or a queue at a scale no authored cast could afford.
 *
 * Cesium Man is CC-BY-4.0 (Cesium, Khronos glTF Sample Assets). See
 * assets/characters/LICENSE.md. It is a pipeline proof, not a finished
 * character: the catalogue lists exactly what it lacks.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createCrowd } from './crowd-figures.js';
import { AUTHORED_CHARACTERS, CHARACTER_LOD } from './character-catalog.js';
// Resolved as a URL, not imported: the asset is fetched by GLTFLoader and the
// module graph stays testable in Node.
const cesiumManUrl = new URL('../assets/characters/cesium-man.glb', import.meta.url).href;
const quaterniusHeroUrl = new URL('../assets/characters/quaternius-hero.glb', import.meta.url).href;

/**
 * The Quaternius free base body ships without clothing. Rather than show a
 * half-dressed cast, the push pipeline derives garment shells from the body's
 * own skinned geometry: triangles in the torso and leg bands are re-indexed,
 * offset along their normals and given a fabric material, so the clothes deform
 * with the skeleton instead of being a separate static prop.
 */
const WARDROBE = {
  'quaternius-hero': {
    top: '#1a2231',
    bottom: '#2a2f3a',
    shoes: '#14161c',
    roughness: 0.74,
  },
};

const SOURCES = {
  'cesium-man': cesiumManUrl,
  'quaternius-hero': quaterniusHeroUrl,
};
const CACHE = new Map();

export function loadAuthoredCharacter(id = 'cesium-man') {
  if (CACHE.has(id)) return CACHE.get(id);
  const entry = AUTHORED_CHARACTERS[id];
  if (!entry || !SOURCES[id]) return Promise.reject(new Error(`unknown authored character: ${id}`));
  const promise = new GLTFLoader().loadAsync(SOURCES[id]).then((gltf) => {
    gltf.scene.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.frustumCulled = false;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => {
        if (material?.map) material.map.anisotropy = 4;
      });
    });
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    const clips = new Map((gltf.animations || []).map((clip) => [clip.name, clip]));
    const roles = entry.clipRoles || {};
    const roleClip = (role) => clips.get(roles[role]) || gltf.animations?.[0] || null;
    return {
      id,
      entry,
      scene: gltf.scene,
      clip: gltf.animations?.[0] || null,
      clips,
      roles,
      roleClip,
      height: size.y || entry.height || 1.8,
    };
  });
  CACHE.set(id, promise);
  return promise;
}

function largestSkinnedMesh(model) {
  let best = null;
  model.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    if (!best || node.geometry.attributes.position.count > best.geometry.attributes.position.count) best = node;
  });
  return best;
}

function garmentShell(body, { from, to, color, roughness }) {
  const geometry = body.geometry;
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const height = max.y - min.y;
  const low = min.y + height * from;
  const high = min.y + height * to;
  const sourceIndex = geometry.index ? geometry.index.array : null;
  const count = sourceIndex ? sourceIndex.length : position.count;
  const kept = [];
  for (let i = 0; i < count; i += 3) {
    const a = sourceIndex ? sourceIndex[i] : i;
    const b = sourceIndex ? sourceIndex[i + 1] : i + 1;
    const c = sourceIndex ? sourceIndex[i + 2] : i + 2;
    const ys = [position.getY(a), position.getY(b), position.getY(c)];
    if (ys.every((y) => y >= low && y <= high)) kept.push(a, b, c);
  }
  if (!kept.length) return null;
  const shellGeometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'skinIndex', 'skinWeight', 'uv']) {
    if (geometry.attributes[name]) shellGeometry.setAttribute(name, geometry.attributes[name].clone());
  }
  const shellPosition = shellGeometry.attributes.position;
  const shellNormal = shellGeometry.attributes.normal;
  for (let i = 0; i < shellPosition.count; i += 1) {
    shellPosition.setXYZ(
      i,
      shellPosition.getX(i) + shellNormal.getX(i) * 0.014,
      shellPosition.getY(i) + shellNormal.getY(i) * 0.014,
      shellPosition.getZ(i) + shellNormal.getZ(i) * 0.014,
    );
  }
  shellGeometry.setIndex(kept);
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.04 });
  const shell = new THREE.SkinnedMesh(shellGeometry, material);
  shell.name = 'garment-shell';
  shell.castShadow = true;
  shell.receiveShadow = true;
  // The shell geometry is in the body's own local space, so it binds with an
  // identity matrix and hangs off the body: no duplicated world transforms.
  shell.bind(body.skeleton, new THREE.Matrix4());
  return shell;
}

function dressBody(model, wardrobe) {
  if (!wardrobe) return;
  const body = largestSkinnedMesh(model);
  if (!body) return;
  const layers = [
    { from: 0.5, to: 0.88, color: wardrobe.top, roughness: wardrobe.roughness },
    { from: 0.02, to: 0.5, color: wardrobe.bottom, roughness: wardrobe.roughness },
    { from: 0, to: 0.06, color: wardrobe.shoes, roughness: 0.5 },
  ];
  layers.forEach((layer) => {
    const shell = garmentShell(body, layer);
    if (shell) body.add(shell);
  });
}

/**
 * One authored figure with its LOD chain. Returns handles the caller needs to
 * drive the mixer and to move the figure.
 */
export function createAuthoredFigure({ resource, x = 0, z = 0, heading = 0, proxySeed = 3, role = 'idle' }) {
  const model = cloneSkinned(resource.scene);
  // Normalise to the catalogue height once, from the model's real bounding box,
  // instead of hand-tuning a scale per asset.
  const target = resource.entry?.height || 1.8;
  model.scale.setScalar(target / (resource.height || target));
  dressBody(model, WARDROBE[resource.id]);
  const mixer = new THREE.AnimationMixer(model);
  let action = (() => {
    const clip = resource.roleClip?.(role) || resource.clip;
    if (!clip) return null;
    const next = mixer.clipAction(clip);
    next.play();
    return next;
  })();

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

  /** Swap an animation role (idle -> perform) without rebuilding the figure. */
  function setRole(nextRole, { fade = 0.35 } = {}) {
    const clip = resource.roleClip?.(nextRole);
    if (!clip) return false;
    const next = mixer.clipAction(clip);
    if (next === action) return false;
    next.reset().setEffectiveWeight(1).play();
    if (action) next.crossFadeFrom(action, fade, false);
    action = next;
    return true;
  }

  return { lod, model, mixer, action, setRole, role };
}
