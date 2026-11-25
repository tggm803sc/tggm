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

const SOURCES = { 'cesium-man': cesiumManUrl };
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
    return { id, entry, scene: gltf.scene, clip: gltf.animations?.[0] || null };
  });
  CACHE.set(id, promise);
  return promise;
}

/**
 * One authored figure with its LOD chain. Returns handles the caller needs to
 * drive the mixer and to move the figure.
 */
export function createAuthoredFigure({ resource, x = 0, z = 0, heading = 0, proxySeed = 3 }) {
  const model = cloneSkinned(resource.scene);
  // The sample is 1.63 m; the district's rig is a hair under 1.8 m, so the
  // authored cast is scaled once here rather than fought per placement.
  model.scale.setScalar(1.1);
  const mixer = new THREE.AnimationMixer(model);
  const action = resource.clip ? mixer.clipAction(resource.clip) : null;
  action?.play();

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

  return { lod, model, mixer, action };
}
