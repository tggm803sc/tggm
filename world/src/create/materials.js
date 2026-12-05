/**
 * Material presets and helpers. Standard PBR only here; shader/VFX materials
 * are layered on by vfx/shaders.js and serialized by their preset name.
 */
import * as THREE from 'three';
import { installTerrainLayerShader } from './terrain-layers.js';

export const TEXTURE_SLOTS = [
  { id: 'map', label: 'Base color', short: 'COLOR', srgb: true },
  { id: 'normalMap', label: 'Normal', short: 'NORMAL', srgb: false },
  { id: 'roughnessMap', label: 'Roughness', short: 'ROUGH', srgb: false },
  { id: 'metalnessMap', label: 'Metalness', short: 'METAL', srgb: false },
  { id: 'aoMap', label: 'Ambient occlusion', short: 'AO', srgb: false },
  { id: 'emissiveMap', label: 'Emissive', short: 'GLOW', srgb: true },
];

export const TEXTURE_LIMITS = Object.freeze({
  maxEncodedBytes: 8 * 1024 * 1024,
  maxDimension: 4096,
  warningDimension: 2048,
});

const HEAD_BYTES = 256 * 1024;

function decodeBase64Head(base64) {
  const take = Math.min(base64.length, Math.ceil(HEAD_BYTES / 3) * 4);
  const slice = base64.slice(0, take);
  try {
    if (typeof atob === 'function') {
      const binary = atob(slice);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return bytes;
    }
    return new Uint8Array(Buffer.from(slice, 'base64'));
  } catch {
    return null;
  }
}

/**
 * Read pixel dimensions from the PNG IHDR or JPEG SOF header. Only the first
 * 256 KiB is decoded, so checking a large texture does not copy the whole map.
 */
function imageDimensions(bytes) {
  if (!bytes || bytes.length < 24) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, 24);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if (length < 2) break;
      const sof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (sof) {
        return { height: (bytes[offset + 5] << 8) | bytes[offset + 6], width: (bytes[offset + 7] << 8) | bytes[offset + 8] };
      }
      offset += 2 + length;
    }
  }
  return null;
}

/** Metadata for one texture data URL; dimensions are null when unreadable. */
export function textureDataUrlInfo(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return { ok: false };
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return { ok: false };
  const header = dataUrl.slice(5, comma);
  const mime = header.split(';')[0];
  const base64 = header.includes(';base64') ? dataUrl.slice(comma + 1) : '';
  const bytes = base64 ? Math.floor((base64.replace(/=+$/, '').length * 3) / 4) : 0;
  if (!bytes) return { ok: false };
  const dimensions = imageDimensions(base64 ? decodeBase64Head(base64) : null);
  return { ok: true, mime, bytes, width: dimensions?.width ?? null, height: dimensions?.height ?? null };
}

/** Validate one texture data URL against the size guard. */
export function validateTextureDataUrl(dataUrl, id = 'texture', limits = TEXTURE_LIMITS) {
  const info = textureDataUrlInfo(dataUrl);
  if (!info.ok) return { ok: false, errors: [`Texture “${id}” must be an image data URL.`], warnings: [], info: null };
  const errors = [];
  const warnings = [];
  if (info.bytes > limits.maxEncodedBytes) {
    errors.push(`Texture “${id}” is ${(info.bytes / 1048576).toFixed(1)} MB; the limit is ${limits.maxEncodedBytes / 1048576} MB.`);
  }
  if ((info.width && info.width > limits.maxDimension) || (info.height && info.height > limits.maxDimension)) {
    errors.push(`Texture “${id}” is ${info.width}×${info.height}; the limit is ${limits.maxDimension}px per side.`);
  } else if ((info.width && info.width > limits.warningDimension) || (info.height && info.height > limits.warningDimension)) {
    warnings.push(`Texture “${id}” is ${info.width}×${info.height}, above the ${limits.warningDimension}px comfort size.`);
  }
  return { ok: errors.length === 0, errors, warnings, info };
}

/** Validate every map on a material descriptor, naming the slot that failed. */
export function validateTextureSlots(textures = {}) {
  const errors = [];
  const warnings = [];
  const slots = [];
  if (textures == null) return { ok: true, errors, warnings, slots };
  if (typeof textures !== 'object' || Array.isArray(textures)) {
    return { ok: false, errors: ['Texture maps must be an object keyed by slot id.'], warnings, slots };
  }
  const known = new Set(TEXTURE_SLOTS.map((slot) => slot.id));
  for (const [id, dataUrl] of Object.entries(textures)) {
    if (!known.has(id)) {
      errors.push(`Unknown texture slot “${id}”.`);
      continue;
    }
    const check = validateTextureDataUrl(dataUrl, id);
    errors.push(...check.errors);
    warnings.push(...check.warnings);
    if (check.info) slots.push({ slot: id, ...check.info });
  }
  return { ok: errors.length === 0, errors, warnings, slots };
}

/** Encoded and estimated GPU bytes for a descriptor's texture maps. */
export function textureMemoryReport(textures = {}) {
  const slots = [];
  let totalEncodedBytes = 0;
  let totalEstimatedBytes = 0;
  for (const [slot, dataUrl] of Object.entries(textures || {})) {
    const info = textureDataUrlInfo(dataUrl);
    if (!info.ok) continue;
    const estimatedBytes = info.width && info.height ? Math.ceil(info.width * info.height * 4 * (4 / 3)) : 0;
    slots.push({ slot, mime: info.mime, width: info.width, height: info.height, encodedBytes: info.bytes, estimatedBytes });
    totalEncodedBytes += info.bytes;
    totalEstimatedBytes += estimatedBytes;
  }
  return {
    slots,
    count: slots.length,
    totalEncodedBytes,
    totalEstimatedBytes,
    unknownDimensions: slots.filter((entry) => entry.width == null).length,
  };
}

/**
 * Physical shading extensions (W2-23…W2-25). Each entry is the value range a
 * descriptor may carry; defaults match Three.js so a plain standard material
 * describes identically before and after these were added.
 */
export const PHYSICAL_LIMITS = Object.freeze({
  anisotropy: [0, 1],
  anisotropyRotation: [-Math.PI, Math.PI],
  clearcoat: [0, 1],
  clearcoatRoughness: [0, 1],
  transmission: [0, 1],
  thickness: [0, 10],
  ior: [1, 2.333],
});

const PHYSICAL_DEFAULTS = Object.freeze({
  anisotropy: 0,
  anisotropyRotation: 0,
  clearcoat: 0,
  clearcoatRoughness: 0,
  transmission: 0,
  thickness: 0,
  ior: 1.5,
});

/** Features that need `MeshPhysicalMaterial`; rotation/roughness/IOR do not. */
const PHYSICAL_FEATURES = ['anisotropy', 'clearcoat', 'transmission'];

export function hasPhysicalShading(desc = {}) {
  return PHYSICAL_FEATURES.some((key) => Number(desc?.[key]) > 0);
}

function applyPhysicalProps(material, desc = {}) {
  if (!material?.isMeshPhysicalMaterial) return;
  for (const key of Object.keys(PHYSICAL_DEFAULTS)) {
    if (desc[key] != null) material[key] = desc[key];
  }
}

/**
 * Promote a standard material to a physical one so clearcoat, anisotropy or
 * transmission can be edited in place. Texture objects are shared with the old
 * material and it is not disposed, because other meshes may still reference it.
 */
export function physicalMaterialFrom(material) {
  if (!material || material.isShaderMaterial || material.isMeshPhysicalMaterial) return material;
  const next = new THREE.MeshPhysicalMaterial({
    color: material.color?.clone?.() ?? new THREE.Color('#c8c2b6'),
    roughness: material.roughness ?? 0.75,
    metalness: material.metalness ?? 0.02,
    emissive: material.emissive?.clone?.() ?? new THREE.Color('#000000'),
    emissiveIntensity: material.emissiveIntensity ?? 1,
    transparent: !!material.transparent,
    opacity: material.opacity ?? 1,
    flatShading: !!material.flatShading,
    side: material.side,
    vertexColors: !!material.vertexColors,
    wireframe: !!material.wireframe,
    depthWrite: material.depthWrite,
  });
  next.name = material.name;
  next.userData = { ...material.userData, textures: { ...(material.userData?.textures || {}) } };
  TEXTURE_SLOTS.forEach((slot) => {
    if (material[slot.id]) next[slot.id] = material[slot.id];
  });
  return next;
}

export const MATERIAL_PRESETS = {
  studio: { label: 'Studio Clay', color: '#c8c2b6', roughness: 0.78, metalness: 0.02 },
  porcelain: { label: 'Porcelain', color: '#f2ede2', roughness: 0.28, metalness: 0.0 },
  skin: { label: 'Skin', color: '#8d5524', roughness: 0.62, metalness: 0.0 },
  fabric: { label: 'Fabric', color: '#2dd4bf', roughness: 0.92, metalness: 0.0 },
  denim: { label: 'Denim', color: '#2b3a55', roughness: 0.95, metalness: 0.0 },
  leather: { label: 'Leather', color: '#3b2416', roughness: 0.55, metalness: 0.05 },
  metal: { label: 'Brushed Metal', color: '#9aa4b2', roughness: 0.35, metalness: 0.95 },
  chrome: { label: 'Chrome', color: '#e8edf5', roughness: 0.03, metalness: 1.0 },
  gold: { label: 'Gold', color: '#e6b34a', roughness: 0.22, metalness: 1.0 },
  copper: { label: 'Copper', color: '#b87333', roughness: 0.3, metalness: 1.0 },
  obsidian: { label: 'Obsidian', color: '#0b0d12', roughness: 0.15, metalness: 0.4 },
  jade: { label: 'Jade', color: '#2f9e78', roughness: 0.22, metalness: 0.1 },
  clay: { label: 'Terracotta', color: '#b2583a', roughness: 0.9, metalness: 0.0 },
  wood: { label: 'Walnut', color: '#5b3a24', roughness: 0.7, metalness: 0.0 },
  glass: {
    label: 'Glass',
    color: '#bfe8ff',
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    opacity: 0.28,
  },
  neon: {
    label: 'Neon',
    color: '#f5b544',
    roughness: 0.3,
    metalness: 0.0,
    emissive: '#f5b544',
    emissiveIntensity: 2.4,
  },
  ember: {
    label: 'Ember',
    color: '#1a0d08',
    roughness: 0.55,
    metalness: 0.1,
    emissive: '#ff5a1f',
    emissiveIntensity: 1.2,
  },
  hologram: { label: 'Hologram', color: '#4fd1c5', roughness: 0.1, metalness: 0.35 },
  rubber: { label: 'Rubber', color: '#14161c', roughness: 0.98, metalness: 0.0 },
  concrete: { label: 'Concrete', color: '#7c808a', roughness: 0.95, metalness: 0.0 },
  asphalt: { label: 'Asphalt', color: '#22252c', roughness: 0.98, metalness: 0.0 },
  sand: { label: 'Sand', color: '#d9c19a', roughness: 1.0, metalness: 0.0 },
  leaf: { label: 'Leaf', color: '#3f8f4a', roughness: 0.8, metalness: 0.0 },
  bark: { label: 'Bark', color: '#4a3326', roughness: 0.95, metalness: 0.0 },
};

export function presetMaterial(name = 'studio', overrides = {}) {
  const preset = MATERIAL_PRESETS[name] || MATERIAL_PRESETS.studio;
  return makeMaterial({ ...preset, ...overrides, name });
}

function loadTexture(dataUrl, { srgb = false } = {}) {
  if (!dataUrl || typeof document === 'undefined') return null;
  const texture = new THREE.TextureLoader().load(dataUrl);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.flipY = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.userData.dataUrl = dataUrl;
  return texture;
}

function applyTextureMaps(material, textures = {}) {
  if (!material) return;
  material.userData.textures = { ...(textures || {}) };
  if (typeof document === 'undefined') return;
  TEXTURE_SLOTS.forEach((slot) => {
    const dataUrl = material.userData.textures[slot.id];
    const previous = material[slot.id];
    if (!dataUrl) {
      if (previous && previous.userData?.dataUrl) {
        previous.dispose?.();
        material[slot.id] = null;
      }
      return;
    }
    if (previous?.userData?.dataUrl === dataUrl) return;
    previous?.dispose?.();
    const texture = loadTexture(dataUrl, { srgb: slot.srgb });
    if (texture) material[slot.id] = texture;
  });
  material.needsUpdate = true;
}

/** Attach a data-URL texture to a standard material and keep the source for persistence. */
export function setMaterialTexture(material, slotId, dataUrl) {
  if (!material || !TEXTURE_SLOTS.some((slot) => slot.id === slotId)) return false;
  applyTextureMaps(material, { ...(material.userData.textures || {}), [slotId]: dataUrl });
  return true;
}

export function clearMaterialTextures(material) {
  if (!material) return;
  applyTextureMaps(material, {});
}

export function readTextureFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const check = validateTextureDataUrl(dataUrl, file.name || 'texture');
      if (!check.ok) {
        reject(new Error(check.errors[0]));
        return;
      }
      resolve(dataUrl);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read the texture file.'));
    reader.readAsDataURL(file);
  });
}

export function makeMaterial(desc = {}) {
  const color = new THREE.Color(desc.color || '#c8c2b6');
  const Material = hasPhysicalShading(desc) ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mat = new Material({
    color,
    roughness: desc.roughness ?? 0.75,
    metalness: desc.metalness ?? 0.02,
    emissive: new THREE.Color(desc.emissive || '#000000'),
    emissiveIntensity: desc.emissiveIntensity ?? 1,
    transparent: !!desc.transparent,
    opacity: desc.opacity ?? 1,
    flatShading: !!desc.flatShading,
    side: desc.side === 'double' ? THREE.DoubleSide : THREE.FrontSide,
    vertexColors: !!desc.vertexColors,
    wireframe: !!desc.wireframe,
    depthWrite: desc.transparent ? desc.depthWrite ?? false : true,
  });
  mat.name = desc.name || 'TGG Material';
  mat.userData.preset = desc.preset || null;
  if (desc.procedural) mat.userData.procedural = { ...desc.procedural };
  if (desc.asset) mat.userData.asset = { ...desc.asset };
  mat.userData.baseColor = color.getHexString();
  applyPhysicalProps(mat, desc);
  applyTextureMaps(mat, desc.textures || {});
  if (desc.terrain?.textures && Object.keys(desc.terrain.textures).length) {
    installTerrainLayerShader(mat, {
      maps: desc.terrain.textures,
      tiling: desc.terrain.tiling,
      layers: desc.terrain.layers,
      range: desc.terrain.range,
    });
  }
  if (desc.terrain?.normal) {
    mat.userData.terrainNormal = { ...desc.terrain.normal };
    const strength = Number(desc.terrain.normal.strength);
    if (Number.isFinite(strength)) mat.normalScale?.set(strength, strength);
  }
  return mat;
}

export function describeMaterial(material) {
  if (!material) return null;
  // Shader graphs are serialized as their full descriptor so applying one is
  // undoable and survives project save/load, not just the asset library.
  if (material.userData?.shaderGraph) {
    return {
      kind: 'shader-graph',
      name: material.name,
      graph: JSON.parse(JSON.stringify(material.userData.shaderGraph)),
      opacity: material.opacity ?? 1,
      transparent: !!material.transparent,
      depthWrite: !!material.depthWrite,
      side: material.side === THREE.DoubleSide ? 'double' : 'front',
      blending: material.blending === THREE.AdditiveBlending ? 'additive' : 'normal',
    };
  }
  if (material.userData?.shaderPreset) {
    return {
      kind: 'shader',
      preset: material.userData.shaderPreset,
      color: `#${material.color?.getHexString?.() || '4fd1c5'}`,
      opacity: material.opacity ?? 1,
      transparent: !!material.transparent,
    };
  }
  const textures = {};
  // Terrain layer maps are stored once under `descriptor.terrain`; the base
  // layer is also the live material's map carrier, so skip it here instead of
  // writing the same data URL into two descriptor slots.
  const layeredTextures = Object.values(material.userData?.terrainTextures || {});
  TEXTURE_SLOTS.forEach((slot) => {
    const explicit = material.userData?.textures?.[slot.id];
    const map = material[slot.id];
    const imageSource = map?.userData?.dataUrl || (typeof map?.image?.src === 'string' && map.image.src.startsWith('data:') ? map.image.src : null);
    const source = explicit || imageSource;
    if (source && !layeredTextures.includes(source)) textures[slot.id] = source;
  });
  const descriptor = {
    kind: 'standard',
    name: material.name,
    preset: material.userData?.preset || null,
    color: `#${material.color?.getHexString?.() || 'c8c2b6'}`,
    roughness: material.roughness ?? 0.75,
    metalness: material.metalness ?? 0.02,
    emissive: `#${material.emissive?.getHexString?.() || '000000'}`,
    emissiveIntensity: material.emissiveIntensity ?? 1,
    transparent: !!material.transparent,
    opacity: material.opacity ?? 1,
    depthWrite: !!material.depthWrite,
    flatShading: !!material.flatShading,
    wireframe: !!material.wireframe,
    vertexColors: !!material.vertexColors,
    side: material.side === THREE.DoubleSide ? 'double' : 'front',
    textures: Object.keys(textures).length ? textures : undefined,
    procedural: material.userData?.procedural || undefined,
    asset: material.userData?.asset || undefined,
  };
  if (material.isMeshPhysicalMaterial) {
    for (const [key, fallback] of Object.entries(PHYSICAL_DEFAULTS)) {
      const value = material[key];
      if (typeof value === 'number' && Math.abs(value - fallback) > 1e-6) descriptor[key] = value;
    }
  }
  const terrainMaps = Object.keys(material.userData?.terrainTextures || {});
  const terrainNormal = material.userData?.terrainNormal;
  if (terrainMaps.length || terrainNormal) {
    descriptor.terrain = {
      ...(terrainMaps.length
        ? {
            textures: { ...material.userData.terrainTextures },
            tiling: { ...(material.userData.terrainTiling || {}) },
            layers: { ...(material.userData.terrainLayers || {}) },
            range: { ...(material.userData.terrainRange || {}) },
          }
        : {}),
      ...(terrainNormal ? { normal: { ...terrainNormal } } : {}),
    };
  }
  return descriptor;
}

export function applyMaterial(mesh, material) {
  if (!mesh) return;
  const previous = mesh.material;
  mesh.material = material;
  if (Array.isArray(previous)) previous.forEach((m) => m?.dispose?.());
  else previous?.dispose?.();
}

export function updateMaterialFromDesc(material, desc) {
  if (!material) return;
  if (desc.color != null) material.color?.set(desc.color);
  if (desc.roughness != null && 'roughness' in material) material.roughness = desc.roughness;
  if (desc.metalness != null && 'metalness' in material) material.metalness = desc.metalness;
  if (desc.emissive != null && material.emissive) material.emissive.set(desc.emissive);
  if (desc.emissiveIntensity != null && 'emissiveIntensity' in material) {
    material.emissiveIntensity = desc.emissiveIntensity;
  }
  if (desc.opacity != null) {
    material.opacity = desc.opacity;
    material.transparent = material.opacity < 1 || !!desc.transparent;
    material.depthWrite = !material.transparent;
  }
  if (desc.wireframe != null && 'wireframe' in material) material.wireframe = desc.wireframe;
  if (desc.flatShading != null && 'flatShading' in material) {
    material.flatShading = desc.flatShading;
    material.needsUpdate = true;
  }
  if (desc.side) material.side = desc.side === 'double' ? THREE.DoubleSide : THREE.FrontSide;
  applyPhysicalProps(material, desc);
  if (desc.textures) applyTextureMaps(material, desc.textures);
  material.needsUpdate = true;
}
