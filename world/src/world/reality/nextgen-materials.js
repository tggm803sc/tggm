/** Desktop-only material detail, layered onto authored surfaces without changing
 * scene geometry or using downloaded textures. All tiles are deterministic and
 * seamless, shared by active compatible materials, and freed when the final
 * user returns to a lower profile or disposes its scene. */
import * as THREE from 'three';

const SURFACES = Object.freeze({
  'oak-planks': { paint: true, repeat: [3, 4], kind: 'wood', tint: 0xb99573, bump: 0.035, roughness: 0.6 },
  'marble-slabs': { paint: true, repeat: [3, 2], kind: 'marble', tint: 0xb6a99b, bump: 0.013, roughness: 0.39 },
  'brick-facade': { paint: true, repeat: [2, 1], kind: 'brick', bump: 0.048 },
  'osm-brick': { paint: true, repeat: [0.48, 0.32], kind: 'brick', bump: 0.032 },
  'osm-panel': { paint: true, repeat: [0.21, 0.24], kind: 'panel', bump: 0.027 },
  'city-atlas-masonry': { repeat: [29, 29], kind: 'aggregate', bump: 0.006 },
  'city-atlas-panel': { repeat: [25, 25], kind: 'aggregate', bump: 0.003 },
  'metallic-coat': { repeat: [5, 5], kind: 'flake', bump: 0.0018 },
});
const recipeKey = 'tggNextgenSurface';
const maps = new Map();
const bindings = new WeakMap();
const clamp8 = n => Math.min(255, Math.max(0, Math.round(n)));
const fract = n => n - Math.floor(n);
const smooth = n => n * n * (3 - 2 * n);
const between = (a, b, t) => a + (b - a) * t;

const noise = (x, y, salt = 201) => {
  let h = Math.imul(x + salt, 0x165667b1) ^ Math.imul(y + 11, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae3d);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

function lattice(u, v, count, salt) {
  const x = u * count;
  const y = v * count;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const a = (i + 1) % count;
  const b = (j + 1) % count;
  return between(
    between(noise(i, j, salt), noise(a, j, salt), smooth(fract(x))),
    between(noise(i, b, salt), noise(a, b, salt), smooth(fract(x))),
    smooth(fract(y)),
  );
}

/** High-frequency hand-authored material structure on a bounded repeating tile.
 * The optional color map and packed linear height/roughness data are separate. */
function makeTile(kind, size, colorWanted) {
  const linear = new Uint8Array(size * size * 4);
  const color = colorWanted ? new Uint8Array(linear.length) : null;
  const S = new Float32Array(2048);
  for (let n = 0; n < S.length; n++) S[n] = Math.sin(2 * Math.PI * n / S.length);
  const wave = x => S[(Math.round(x * S.length)) & 2047];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pixel = noise(x, y);
      let h = 132;
      let r = 228;
      let shade = 212;
      let green = 0;
      let blue = 0;
      if (kind === 'wood') {
        const row = Math.floor(v * 12);
        const grainJitter = lattice(u, v, 4, 7);
        const board = noise(row, 18, 9);
        const seam = Math.min(fract(v * 12), 1 - fract(v * 12)) < 0.016 ||
          Math.min(fract(u * 3 + board), 1 - fract(u * 3 + board)) < 0.012;
        const lines = wave(v * 92 + 2.2 * grainJitter + 0.38 * wave(u * 3)) +
          0.34 * wave(v * 233 + 3 * grainJitter);
        h = seam ? 49 : 157 + lines * 17 + pixel * 8;
        r = seam ? 255 : 213 + lines * 12;
        shade = seam ? 112 : 216 + (board - 0.5) * 38 + lines * 13 + pixel * 5;
        green = -13;
        blue = -26;
      } else if (kind === 'marble') {
        const grout = Math.min(fract(u * 2), 1 - fract(u * 2), fract(v * 2), 1 - fract(v * 2)) < 0.013;
        const broad = lattice(u, v, 4, 46);
        const drift = broad * 0.82 + lattice(u, v, 11, 17) * 0.15;
        const main = Math.abs(wave(u * 2 + v - drift));
        const branch = Math.abs(wave(u * 3 - 2 * v + drift * 1.9));
        const vein = Math.max(0, 1 - main * 9) * 0.78 + Math.max(0, 1 - branch * 12) * 0.23;
        h = grout ? 45 : 154 - vein * 21 + pixel * 6;
        r = grout ? 255 : 224 + vein * 18;
        shade = grout ? 147 : 236 + broad * 12 - vein * 61;
        green = -3;
        blue = -7;
      } else if (kind === 'brick') {
        const row = Math.floor(v * 12);
        const stagger = u * 5 + (row % 2) * 0.5;
        const brick = Math.floor(stagger) % 5;
        const edge = Math.min(fract(v * 12), 1 - fract(v * 12)) < 0.037 ||
          Math.min(fract(stagger), 1 - fract(stagger)) < 0.032;
        const clay = noise(brick, row, 52);
        h = edge ? 46 : 146 + pixel * 31;
        r = edge ? 247 : 205 + clay * 45;
        shade = edge ? 219 : 180 + clay * 62 + (pixel - 0.5) * 14;
        green = edge ? -3 : -9;
        blue = edge ? -4 : -13;
      } else if (kind === 'panel') {
        const joint = Math.min(fract(u * 4), 1 - fract(u * 4), fract(v * 3), 1 - fract(v * 3));
        const brushed = lattice(u, v, 6, 17) * 16 + wave(u * 64) * 2;
        h = joint < 0.016 ? 71 : 159 + brushed;
        r = joint < 0.016 ? 247 : 204 + brushed;
        shade = joint < 0.016 ? 144 : 228 + brushed;
        green = 3;
        blue = 7;
      } else if (kind === 'aggregate') {
        const pores = lattice(u, v, 18, 4);
        h = 106 + pixel * 55 + pores * 42;
        r = 207 + pores * 48;
      } else {
        // Tiny sparse flakes interrupt broad reflections without a costly
        // sparkly procedural fragment shader or a full-resolution normal map.
        const flake = pixel > 0.94;
        h = flake ? 162 : 130 + pixel * 9;
        r = flake ? 184 : 228 + pixel * 24;
      }
      const offset = (y * size + x) * 4;
      linear[offset] = clamp8(h);
      linear[offset + 1] = clamp8(r);
      linear[offset + 2] = 0;
      linear[offset + 3] = 255;
      if (color) {
        color[offset] = clamp8(shade);
        color[offset + 1] = clamp8(shade + green);
        color[offset + 2] = clamp8(shade + blue);
        color[offset + 3] = 255;
      }
    }
  }
  return { linear, color };
}

function createTexture(bytes, size, name, colorSpace, repeat) {
  const texture = new THREE.DataTexture(bytes, size, size);
  texture.name = 'tgg-nextgen-' + name;
  texture.colorSpace = colorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.repeat.set(...repeat);
  texture.needsUpdate = true;
  return texture;
}

export function markNextgenMaterial(material, kind) {
  if (material?.isMeshStandardMaterial && Object.hasOwn(SURFACES, kind)) material.userData[recipeKey] = kind;
  return material;
}

/** A desktop profile opts in explicitly; never infer from a numeric setting. */
export function nextgenResolutionFor(profile, maxTextureSize = 4096) {
  const id = typeof profile === 'string' ? profile : (profile?.id || profile?.name);
  if (profile?.mobile === true) return 0;
  if (id === 'pc-ultra' || id === 'ultra-realistic') {
    return maxTextureSize >= 1024 ? 1024 : maxTextureSize >= 512 ? 512 : 0;
  }
  if (id === 'pc-high' || id === 'high') return maxTextureSize >= 512 ? 512 : 0;
  return 0;
}

function ensureMaps(kind, size) {
  const key = kind + ':' + size;
  if (maps.has(key)) return maps.get(key);
  const recipe = SURFACES[kind];
  const pixels = makeTile(recipe.kind, size, recipe.paint);
  const entry = {
    key,
    refs: 0,
    detail: createTexture(pixels.linear, size, key + '-relief', THREE.NoColorSpace, recipe.repeat),
    color: pixels.color ? createTexture(pixels.color, size, key + '-color', THREE.SRGBColorSpace, recipe.repeat) : null,
  };
  maps.set(key, entry);
  return entry;
}

function dropMaps(entry) {
  if (--entry.refs > 0) return;
  maps.delete(entry.key);
  entry.detail.dispose();
  entry.color?.dispose();
}

export function releaseNextgenMaterialDetail(material) {
  const previous = bindings.get(material);
  if (!previous) return false;
  bindings.delete(material);
  const { base, entry } = previous;
  const { color, ...props } = base;
  Object.assign(material, props);
  if (color) material.color.copy(color);
  material.needsUpdate = true;
  dropMaps(entry);
  return true;
}

/** Call from the existing material/texture pass. No pixels allocated for Mobile
 * or untouched materials. Return true when the visible material changed. */
export function applyNextgenMaterialDetail(material, profile, options = {}) {
  if (!material?.isMeshStandardMaterial) return false;
  const kind = material.userData[recipeKey];
  if (!Object.hasOwn(SURFACES, kind)) return false;
  let size = nextgenResolutionFor(profile, options.maxTextureSize);
  if (!size) return releaseNextgenMaterialDetail(material);
  if (kind === 'metallic-coat') size /= 4;
  const key = kind + ':' + size;
  const old = bindings.get(material);
  const entry = old?.entry.key === key ? old.entry : ensureMaps(kind, size);
  const anisotropy = Math.min(16, Math.max(1, Number(options.anisotropy) || 1));
  for (const texture of [entry.color, entry.detail]) {
    if (!texture || texture.anisotropy === anisotropy) continue;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }
  if (old?.entry === entry) return false;

  const fields = ['map', 'bumpMap', 'bumpScale', 'roughnessMap', 'roughness', 'metalness', 'envMapIntensity'];
  if (material.isMeshPhysicalMaterial) fields.push('clearcoat', 'clearcoatRoughness');
  const recipe = SURFACES[kind];
  const base = old?.base || Object.fromEntries([...fields.map(field => [field, material[field]]), ['color', recipe.tint ? material.color.clone() : null]]);
  // Do not replace an existing authored facade map or its emissive companion.
  material.map = base.map || entry.color;
  material.bumpMap = base.bumpMap || entry.detail;
  material.bumpScale = base.bumpMap ? base.bumpScale : recipe.bump;
  material.roughnessMap = base.roughnessMap || entry.detail;
  material.roughness = recipe.roughness ?? base.roughness;
  if (recipe.tint) material.color.setHex(recipe.tint);
  if (kind === 'metallic-coat' && material.isMeshPhysicalMaterial) {
    material.metalness = Math.min(0.78, base.metalness + 0.09);
    material.roughness = Math.max(0.16, base.roughness * 0.84);
    material.clearcoat = Math.min(1, base.clearcoat + 0.18);
    material.clearcoatRoughness = Math.min(base.clearcoatRoughness, size >= 256 ? 0.045 : 0.065);
    material.envMapIntensity = Math.min(1.85, base.envMapIntensity * 1.08);
  }
  entry.refs++;
  bindings.set(material, { entry, base });
  material.needsUpdate = true;
  if (old) dropMaps(old.entry);
  return true;
}

/** Runtime/test health: counts generated data only, not authored atlases. */
export function nextgenMaterialCacheStats() {
  let bytes = 0;
  let refs = 0;
  let textures = 0;
  for (const entry of maps.values()) {
    refs += entry.refs;
    [entry.detail, entry.color].filter(Boolean).forEach(texture => {
      textures++;
      bytes += texture.image.data.byteLength;
    });
  }
  return { tiles: maps.size, textures, bytes, refs };
}
