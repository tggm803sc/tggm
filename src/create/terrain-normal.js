/**
 * Terrain normal maps (W2-48).
 *
 * A heightfield already carries the slope data a normal map needs, so baking
 * one from the authoritative geometry gives sculpted detail responsive
 * lighting without adding triangles. The map is generated as a real PNG data
 * URL (pure JS, no canvas) so the existing texture pipeline persists it in the
 * material descriptor and embeds it in GLB exports.
 *
 * Convention: tangent = +X (u), bitangent = +Z (v), normal = +Y. Textures load
 * with `flipY`, so image row 0 is written for v = 1.
 */
import { setMaterialTexture } from './materials.js';
import { terrainHeightAt } from './terrain.js';

export const TERRAIN_NORMAL_RESOLUTIONS = Object.freeze([64, 128, 256]);
export const TERRAIN_NORMAL_DEFAULTS = Object.freeze({ resolution: 128, strength: 1 });

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes, start, end) {
  let c = 0xffffffff;
  for (let i = start; i < end; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; ) {
    const end = Math.min(i + 5552, bytes.length);
    for (; i < end; i += 1) {
      a += bytes[i];
      b += a;
    }
    a %= 65521;
    b %= 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/**
 * zlib stream of uncompressed deflate blocks. Stored blocks keep the encoder
 * dependency-free; normal maps compress poorly anyway, so the size cost is
 * small next to the interoperability win.
 */
function zlibStored(raw) {
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  out[0] = 0x78;
  out[1] = 0x01;
  let offset = 2;
  for (let block = 0; block < blocks; block += 1) {
    const start = block * 65535;
    const end = Math.min(start + 65535, raw.length);
    const length = end - start;
    const nlen = ~length & 0xffff;
    out[offset] = block === blocks - 1 ? 1 : 0;
    out[offset + 1] = length & 0xff;
    out[offset + 2] = (length >>> 8) & 0xff;
    out[offset + 3] = nlen & 0xff;
    out[offset + 4] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(start, end), offset + 5);
    offset += 5 + length;
  }
  const adler = adler32(raw);
  out[offset] = (adler >>> 24) & 0xff;
  out[offset + 1] = (adler >>> 16) & 0xff;
  out[offset + 2] = (adler >>> 8) & 0xff;
  out[offset + 3] = adler & 0xff;
  return out;
}

function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}

/** Encode raw RGBA bytes as an 8-bit truecolour-alpha PNG. */
export function encodePngRgba(rgba, width, height) {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let row = 0; row < height; row += 1) {
    // Filter type 0: filtering would need a real deflate pass to pay off.
    raw.set(rgba.subarray(row * stride, (row + 1) * stride), row * (stride + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width);
  header.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const parts = [PNG_SIGNATURE, pngChunk('IHDR', ihdr), pngChunk('IDAT', zlibStored(raw)), pngChunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

function bytesToBase64(bytes) {
  if (typeof btoa === 'function') {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function snapResolution(value) {
  const target = Number(value);
  if (!Number.isFinite(target)) return TERRAIN_NORMAL_DEFAULTS.resolution;
  return TERRAIN_NORMAL_RESOLUTIONS.reduce(
    (best, entry) => (Math.abs(entry - target) < Math.abs(best - target) ? entry : best),
    TERRAIN_NORMAL_RESOLUTIONS[0],
  );
}

function dataUrlBytes(url) {
  const comma = typeof url === 'string' ? url.indexOf(',') : -1;
  if (comma < 0) return 0;
  return Math.floor((url.slice(comma + 1).replace(/=+$/, '').length * 3) / 4);
}

/**
 * Cheap geometry fingerprint so a normal map can report itself stale after a
 * sculpt, regenerate or mobile reduction instead of silently mis-shading.
 */
export function terrainHeightSignature(mesh) {
  const position = (mesh?.userData?.terrainLod?.base || mesh?.geometry)?.attributes?.position;
  if (!position) return 0;
  let hash = 2166136261;
  for (let i = 0; i < position.count; i += 1) {
    hash ^= Math.round(position.getY(i) * 1000) | 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Tangent-space normal pixels for a terrain's authoritative heightfield. */
export function terrainNormalPixels(mesh, { resolution = TERRAIN_NORMAL_DEFAULTS.resolution } = {}) {
  const meta = mesh?.userData?.terrain;
  if (!meta) return null;
  const size = Math.max(1, Number(meta.size) || 1);
  const res = snapResolution(resolution);
  const step = size / res;
  const pixels = new Uint8Array(res * res * 4);
  let p = 0;
  for (let row = 0; row < res; row += 1) {
    const z = ((1 - (row + 0.5) / res) - 0.5) * size;
    for (let col = 0; col < res; col += 1) {
      const x = ((col + 0.5) / res - 0.5) * size;
      const slopeX = ((terrainHeightAt(mesh, x + step, z) ?? 0) - (terrainHeightAt(mesh, x - step, z) ?? 0)) / (2 * step);
      const slopeZ = ((terrainHeightAt(mesh, x, z + step) ?? 0) - (terrainHeightAt(mesh, x, z - step) ?? 0)) / (2 * step);
      // Object-space normal of y = h(x, z) is (-dh/dx, 1, -dh/dz).
      const nx = -slopeX;
      const nz = -slopeZ;
      const inv = 1 / Math.hypot(nx, 1, nz);
      pixels[p] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      pixels[p + 1] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      pixels[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      pixels[p + 3] = 255;
      p += 4;
    }
  }
  return { pixels, resolution: res };
}

/** PNG data URL of the baked normal map. */
export function terrainNormalDataUrl(mesh, { resolution = TERRAIN_NORMAL_DEFAULTS.resolution } = {}) {
  const baked = terrainNormalPixels(mesh, { resolution });
  if (!baked) return null;
  return `data:image/png;base64,${bytesToBase64(encodePngRgba(baked.pixels, baked.resolution, baked.resolution))}`;
}

/** Bake and attach the map; `strength` becomes the material's normal scale. */
export function setTerrainNormalMap(mesh, {
  resolution = TERRAIN_NORMAL_DEFAULTS.resolution,
  strength = TERRAIN_NORMAL_DEFAULTS.strength,
} = {}) {
  if (!mesh?.userData?.terrain || !mesh.material) {
    return { ok: false, message: 'Select a terrain first.' };
  }
  const res = snapResolution(resolution);
  const dataUrl = terrainNormalDataUrl(mesh, { resolution: res });
  if (!dataUrl || !setMaterialTexture(mesh.material, 'normalMap', dataUrl)) {
    return { ok: false, message: 'The normal map could not be applied.' };
  }
  const scale = Math.max(0, Math.min(4, Number(strength) || 0));
  mesh.material.normalScale?.set(scale, scale);
  mesh.material.userData.terrainNormal = { resolution: res, strength: scale, signature: terrainHeightSignature(mesh) };
  const report = terrainNormalReport(mesh);
  return {
    ok: true,
    message: `Normal map baked at ${res}×${res} · ${Math.max(1, Math.round(report.bytes / 1024))} KiB.`,
    ...report,
  };
}

/** Live strength adjustment; the map itself stays at unit slope. */
export function setTerrainNormalScale(mesh, strength) {
  const params = mesh?.material?.userData?.terrainNormal;
  if (!params) return null;
  const scale = Math.max(0, Math.min(4, Number(strength) || 0));
  params.strength = scale;
  mesh.material.normalScale?.set(scale, scale);
  return terrainNormalReport(mesh);
}

export function clearTerrainNormalMap(mesh) {
  const material = mesh?.material;
  if (!material?.userData?.terrainNormal) return { ok: false, message: 'This terrain has no normal map.' };
  setMaterialTexture(material, 'normalMap', null);
  if (material.userData.textures) delete material.userData.textures.normalMap;
  delete material.userData.terrainNormal;
  material.normalScale?.set(1, 1);
  return { ok: true, message: 'Terrain normal map cleared.' };
}

/** Inspector/diagnostics facts, including whether the heights moved since baking. */
export function terrainNormalReport(mesh) {
  const params = mesh?.material?.userData?.terrainNormal;
  if (!params) return { active: false, resolution: null, strength: 1, stale: false, bytes: 0 };
  return {
    active: true,
    resolution: params.resolution,
    strength: mesh.material.normalScale?.x ?? params.strength,
    stale: terrainHeightSignature(mesh) !== params.signature,
    bytes: dataUrlBytes(mesh.material.userData?.textures?.normalMap),
  };
}
