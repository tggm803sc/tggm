/**
 * __PROJECT_NAME__ — load an edited Asset Lab GLB into the generated world.
 * This is a real GLTFLoader path; no placeholder transform or fake mesh.
 */
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { assetStorageKey, bundleBytes, readBundle, validateAssetFiles } from './asset-store.js';

export async function loadPlacedAsset(scene, { storage = globalThis.localStorage, slug = '__PROJECT_SLUG__' } = {}) {
  const bundle = readBundle(storage, assetStorageKey(slug));
  if (!bundle) return null;
  const entries = bundleBytes(bundle);
  const validation = validateAssetFiles(entries);
  if (!validation.ok) throw new Error(validation.error);

  const resources = new Map(entries.map((file) => [file.name, file]));
  const urls = new Map();
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
    const name = decodeURIComponent(String(url).split('/').pop());
    const file = resources.get(name);
    if (!file) return url;
    if (!urls.has(name)) urls.set(name, URL.createObjectURL(new Blob([file.bytes], { type: file.type || 'application/octet-stream' })));
    return urls.get(name);
  });

  const loader = new GLTFLoader(manager);
  try {
    const main = validation.main;
    let gltf;
    if (validation.kind === 'glb') {
      const bytes = main.bytes;
      gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    } else {
      gltf = await loader.parseAsync(new TextDecoder().decode(main.bytes), '');
    }
    const group = gltf.scene;
    group.name = bundle.name || 'Placed asset';
    group.userData.tggPlacedAsset = true;
    scene.add(group);
    let mixer = null;
    if (gltf.animations?.length) {
      mixer = new THREE.AnimationMixer(group);
      const action = mixer.clipAction(gltf.animations[0]);
      action.play();
    }
    return { group, mixer, clips: gltf.animations || [], name: group.name };
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url);
  }
}
