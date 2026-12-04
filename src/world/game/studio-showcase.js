/**
 * The Graphics Studio's output, standing on the street.
 *
 * Two real GLBs ship in `public/assets/studio`: the authored source and the
 * file the studio exported after optimization. The source is the control; the
 * optimized file is what the player sees. A chip in the corner reports measured
 * draw calls and triangles for whichever variant is showing, and G (or a tap on
 * the chip) swaps them, so the difference is visible and countable.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { formatBytes, formatCount, inspectObject } from '../../graphics/inspect.js';

const PLACEMENT = Object.freeze({
  x: 44.4,
  z: -34.6,
  heading: -0.34,
  scale: 1.12,
});

const FILES = Object.freeze({
  source: 'studio-monolith-source.glb',
  pc: 'studio-monolith-pc.glb',
  mobile: 'studio-monolith-mobile.glb',
});

/**
 * Resolve showcase assets against the page URL. A real browser document always
 * has a base URI, but lightweight DOM test harnesses may leave it empty; use a
 * deterministic local origin there instead of throwing "Invalid URL".
 */
export function studioAssetUrl(
  file,
  baseURI = typeof document !== 'undefined' ? document.baseURI : '',
) {
  const browserFallback =
    typeof window !== 'undefined' && window.location?.href
      ? window.location.href
      : 'http://localhost/';
  const base = typeof baseURI === 'string' && baseURI.trim() ? baseURI : browserFallback;
  return new URL(`assets/studio/${file}`, base).href;
}

function assetUrl(file) {
  return studioAssetUrl(file, document.baseURI);
}

/** Fetch the GLB ourselves so the chip can report the real file size. */
function loadScene(file) {
  return fetch(assetUrl(file))
    .then((response) => {
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return response.arrayBuffer();
    })
    .then((buffer) => new GLTFLoader().parseAsync(buffer, '').then((gltf) => ({ scene: gltf.scene, bytes: buffer.byteLength })));
}

function wrap(scene, name) {
  const group = new THREE.Group();
  group.name = name;
  group.add(scene);
  return group;
}

function disposeObject(root) {
  root?.traverse?.((node) => {
    if (!node.isMesh) return;
    node.geometry?.dispose?.();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      if (!material) return;
      Object.values(material).forEach((value) => {
        if (value?.isTexture) value.dispose?.();
      });
      material.dispose?.();
    });
  });
}

/**
 * Load, place and wire the showcase. Resolves to a handle; rejects only if the
 * files cannot be fetched, which the session treats as "no showcase" rather than
 * a broken district.
 */
export async function mountStudioShowcase({
  root,
  profile = 'pc',
  placement = PLACEMENT,
  chipHost = document.body,
} = {}) {
  if (!root || typeof document === 'undefined') return null;
  const optimizedFile = profile === 'mobile' ? FILES.mobile : FILES.pc;
  const [sourceAsset, optimizedAsset] = await Promise.all([
    loadScene(FILES.source),
    loadScene(optimizedFile),
  ]);
  const sourceScene = sourceAsset.scene;
  const optimizedScene = optimizedAsset.scene;

  const container = new THREE.Group();
  container.name = 'TGG Studio showcase';
  container.position.set(placement.x, 0, placement.z);
  container.rotation.y = placement.heading;
  container.scale.setScalar(placement.scale);
  const source = wrap(sourceScene, 'showcase-source');
  const optimized = wrap(optimizedScene, 'showcase-optimized');
  container.add(source, optimized);
  root.add(container);

  const stats = {
    source: inspectObject(sourceScene, { bytes: sourceAsset.bytes }),
    optimized: inspectObject(optimizedScene, { bytes: optimizedAsset.bytes }),
    file: optimizedFile,
    profile,
  };

  let mode = 'optimized';
  let disposed = false;
  container.traverse((node) => {
    if (node.isMesh) node.castShadow = false;
  });

  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'w-studio-chip';
  chip.title = 'TGG Graphics Studio asset · press G to compare with the source';
  chip.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    toggle();
  });
  chipHost.appendChild(chip);

  function render() {
    source.visible = mode === 'source';
    optimized.visible = mode === 'optimized';
    const active = mode === 'source' ? stats.source : stats.optimized;
    chip.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'w-studio-chip-label';
    label.textContent = mode === 'source' ? 'STUDIO · SOURCE' : 'STUDIO · OPTIMIZED';
    const numbers = document.createElement('span');
    numbers.className = 'w-studio-chip-stats';
    numbers.textContent = `${active.drawCalls} draws · ${formatCount(active.triangles)} tris · ${formatBytes(active.bytes)}`;
    const hint = document.createElement('span');
    hint.className = 'w-studio-chip-hint';
    hint.textContent = 'G';
    chip.append(label, numbers, hint);
    chip.dataset.mode = mode;
  }

  function show(next = 'optimized') {
    mode = next === 'source' ? 'source' : 'optimized';
    render();
    return mode;
  }

  function toggle() {
    return show(mode === 'source' ? 'optimized' : 'source');
  }

  function onKey(event) {
    if (event.key !== 'g' && event.key !== 'G') return;
    const tag = event.target?.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || event.target?.isContentEditable) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    toggle();
  }

  window.addEventListener('keydown', onKey);
  render();

  return {
    container,
    stats,
    get mode() {
      return mode;
    },
    show,
    toggle,
    dispose() {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('keydown', onKey);
      chip.remove();
      container.parent?.remove(container);
      disposeObject(container);
    },
  };
}
