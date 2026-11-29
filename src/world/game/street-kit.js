/**
 * Studio Row street kit — the primitives and signs the authored streets share.
 *
 * `street-2026.js` (the block east of the studio) and `studio-row.js` (the
 * Studio 808 frontage) dress the same road with the same building blocks. One
 * copy here means one texture cache, one PBR recipe and one sign renderer, so
 * the two blocks cannot drift apart or load the same JPEG twice.
 *
 * Textures are Poly Haven CC0-1.0, files in `src/world/assets/2026/`.
 */
import * as THREE from 'three';

const ASSET = (file) => new URL(`../assets/2026/${file}`, import.meta.url).href;

export const STREET_TEXTURES = {
  asphalt: { map: 'asphalt_02_diff_1k.jpg', normal: 'asphalt_02_nor_1k.jpg', rough: 'asphalt_02_rough_1k.jpg' },
  concrete: { map: 'concrete_floor_02_diff_1k.jpg', normal: 'concrete_floor_02_nor_1k.jpg', rough: 'concrete_floor_02_rough_1k.jpg' },
  brick: { map: 'red_brick_03_diff_1k.jpg', normal: 'red_brick_03_nor_1k.jpg', rough: 'red_brick_03_rough_1k.jpg' },
};

/**
 * Texture loading is browser-only; Node tests build the layout, not pixels. The
 * headless DOM has a canvas shim but no image factory.
 */
function canLoadTextures() {
  return (
    typeof document !== 'undefined' &&
    typeof window !== 'undefined' &&
    typeof document.createElementNS === 'function' &&
    typeof Image !== 'undefined'
  );
}

const TEXTURE_CACHE = new Map();

export function loadTexture(file, { srgb = false, repeat = [1, 1], anisotropy = 4 } = {}) {
  if (!canLoadTextures()) return null;
  const key = `${file}:${srgb}:${repeat.join('x')}:${anisotropy}`;
  if (TEXTURE_CACHE.has(key)) return TEXTURE_CACHE.get(key);
  const texture = new THREE.TextureLoader().load(ASSET(file));
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = anisotropy;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  TEXTURE_CACHE.set(key, texture);
  return texture;
}

/** A PBR material from the shared texture set, tiled `repeat` times. */
export function pbr(key, repeat, { roughness = 1, metalness = 0.04, color = '#ffffff', anisotropy = 4 } = {}) {
  const files = STREET_TEXTURES[key];
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const map = loadTexture(files.map, { srgb: true, repeat, anisotropy });
  if (map) material.map = map;
  const normal = loadTexture(files.normal, { repeat, anisotropy });
  if (normal) {
    material.normalMap = normal;
    material.normalScale = new THREE.Vector2(0.7, 0.7);
  }
  const rough = loadTexture(files.rough, { repeat, anisotropy });
  if (rough) material.roughnessMap = rough;
  return material;
}

export function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function cylinder(rTop, rBottom, h, material, x, y, z, segments = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function plane(w, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

/** Shop and studio lettering, drawn once into a canvas. Null when there is no canvas. */
export function signTexture(title, sub, { accent = '#f0a35e', background = '#0a0c11', width = 512, height = 128 } = {}) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  let canvas;
  try {
    canvas = document.createElement('canvas');
  } catch {
    return null;
  }
  const ctx = canvas?.getContext?.('2d');
  if (!ctx) return null;
  canvas.width = width;
  canvas.height = height;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 3;
  ctx.strokeRect(5, 5, width - 10, height - 10);
  ctx.globalAlpha = 1;
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(height * 0.42)}px "Helvetica Neue", Arial, sans-serif`;
  ctx.fillText(title, width / 2, height * (sub ? 0.4 : 0.5), width - 24);
  if (sub) {
    ctx.font = `500 ${Math.round(height * 0.16)}px "Helvetica Neue", Arial, sans-serif`;
    ctx.globalAlpha = 0.85;
    ctx.fillText(sub, width / 2, height * 0.72, width - 24);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** An unlit sign board. Falls back to a flat accent panel without a canvas. */
export function board(
  title,
  sub,
  { accent = '#f0a35e', background = '#0a0c11', width = 5.4, height = 1.15, canvasWidth = 512, canvasHeight = 128 } = {},
) {
  const texture = signTexture(title, sub, { accent, background, width: canvasWidth, height: canvasHeight });
  const material = texture
    ? new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    : new THREE.MeshBasicMaterial({ color: accent, toneMapped: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
}
