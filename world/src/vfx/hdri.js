/**
 * Radiance HDRI import and export.
 *
 * Import reads a `.hdr` panorama, validates its Radiance header and applies it
 * as the scene environment through the environment module's PMREM path.
 * Export renders the live sky/ground into a cube, samples that cube along an
 * equirectangular grid and writes an uncompressed Radiance RGBE file. The
 * exported panorama is display-referred (it is built from the rendered sky, not
 * from a physical camera capture), which the UI states.
 */
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { view } from '../core/scene.js';
import { recordDiagnostic } from '../core/diagnostics.js';
import { applyEquirectEnvironment, environmentPanoramaScene } from './environment.js';

export const HDRI_FORMAT = 'tgg-hdri';
export const HDRI_VERSION = 1;
export const HDRI_LIMITS = Object.freeze({
  maxEncodedBytes: 48 * 1024 * 1024,
  maxWidth: 8192,
  maxHeight: 4096,
  defaultWidth: 1024,
  defaultHeight: 512,
  defaultCubeSize: 256,
});

const RADIANCE_MAGIC = '#?';

/* ------------------------------------------------------------------ *
 * Radiance header and document
 * ------------------------------------------------------------------ */

/** Parse the text header of a Radiance `.hdr` file (the first 1 KiB). */
export function parseRadianceHeader(bytes) {
  if (!bytes || !bytes.length) return { ok: false, errors: ['HDR file is empty.'] };
  const head = bytes.slice(0, Math.min(bytes.length, 1024));
  const text = new TextDecoder('ascii').decode(head);
  const lines = text.split(/\r?\n/);
  if (!lines[0] || !lines[0].startsWith(RADIANCE_MAGIC)) {
    return { ok: false, errors: ['This is not a Radiance HDR file.'] };
  }
  const format = lines.find((line) => line.startsWith('FORMAT='))?.slice(7).trim() || '';
  const resolution = lines.find((line) => /^[-+][XY]\s+\d+\s+[-+][XY]\s+\d+\s*$/.test(line.trim()));
  if (!resolution) return { ok: false, errors: ['HDR resolution line is missing.'] };
  const match = resolution.trim().match(/^([-+])([XY])\s+(\d+)\s+([-+])([XY])\s+(\d+)$/);
  if (!match) return { ok: false, errors: ['HDR resolution line is malformed.'] };
  const [, , axisA, countA, , axisB, countB] = match;
  if (axisA === axisB) return { ok: false, errors: ['HDR resolution needs one X and one Y axis.'] };
  return {
    ok: true,
    errors: [],
    signature: lines[0].trim(),
    format,
    width: Number(axisA === 'X' ? countA : countB),
    height: Number(axisA === 'Y' ? countA : countB),
  };
}

export function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64Bytes(dataUrl) {
  const comma = typeof dataUrl === 'string' ? dataUrl.indexOf(',') : -1;
  if (comma < 0 || !dataUrl.slice(0, comma).includes(';base64')) return 0;
  return Math.floor((dataUrl.slice(comma + 1).replace(/=+$/, '').length * 3) / 4);
}

export function hdriDocument({ name, dataUrl, width, height, exposure = 1 } = {}) {
  return {
    format: HDRI_FORMAT,
    version: HDRI_VERSION,
    name: String(name || 'Imported HDRI'),
    dataUrl: String(dataUrl || ''),
    width: Number(width) || 0,
    height: Number(height) || 0,
    exposure: Number(exposure) || 1,
    bytes: base64Bytes(dataUrl),
  };
}

export function validateHdriAsset(payload) {
  if (!payload || typeof payload !== 'object' || payload.format !== HDRI_FORMAT) {
    return { ok: false, errors: ['This is not a TGG HDRI asset.'] };
  }
  const errors = [];
  const version = Number(payload.version ?? HDRI_VERSION);
  if (!Number.isInteger(version) || version < 1) errors.push(`Unsupported HDRI version “${payload.version}”.`);
  else if (version > HDRI_VERSION) {
    errors.push(`This HDRI uses version ${version}; this studio supports version ${HDRI_VERSION}.`);
  }
  if (typeof payload.name !== 'string' || !payload.name.trim()) errors.push('HDRI needs a name.');
  if (typeof payload.dataUrl !== 'string' || !payload.dataUrl.startsWith('data:image/')) {
    errors.push('HDRI needs an image data URL.');
  }
  const bytes = base64Bytes(payload.dataUrl);
  if (!bytes) errors.push('HDRI data URL is not base64.');
  else if (bytes > HDRI_LIMITS.maxEncodedBytes) {
    errors.push(`HDRI is ${(bytes / 1048576).toFixed(1)} MB; the limit is ${HDRI_LIMITS.maxEncodedBytes / 1048576} MB.`);
  }
  const width = Number(payload.width);
  const height = Number(payload.height);
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    errors.push('HDRI needs a width and height in pixels.');
  } else if (width > HDRI_LIMITS.maxWidth || height > HDRI_LIMITS.maxHeight) {
    errors.push(`HDRI is ${width}×${height}; the limit is ${HDRI_LIMITS.maxWidth}×${HDRI_LIMITS.maxHeight}.`);
  }
  if (payload.exposure != null && (!Number.isFinite(Number(payload.exposure)) || Number(payload.exposure) <= 0)) {
    errors.push('HDRI exposure must be a positive number.');
  }
  return { ok: errors.length === 0, errors };
}

/* ------------------------------------------------------------------ *
 * RGBE encoding
 * ------------------------------------------------------------------ */

const clampByte = (value) => Math.min(255, Math.max(0, Math.round(value)));

/** Display byte (sRGB) to linear, so the exported file is physically ordered. */
export function srgbToLinear(value) {
  const c = Math.min(1, Math.max(0, Number(value)));
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Linear RGB to the four Radiance bytes (mantissa, mantissa, mantissa, exponent). */
export function rgbeFromRgb(r, g, b) {
  const max = Math.max(r, g, b);
  if (!(max > 0)) return [0, 0, 0, 0];
  const exponent = Math.floor(Math.log2(max)) + 1;
  const scale = 256 / 2 ** exponent;
  return [clampByte(r * scale), clampByte(g * scale), clampByte(b * scale), clampByte(exponent + 128)];
}

/** Uncompressed Radiance file: header plus one RGBE quad per pixel. */
export function buildRadianceFile(width, height, rgba) {
  const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`;
  const headerBytes = new TextEncoder().encode(header);
  const bytes = new Uint8Array(headerBytes.length + width * height * 4);
  bytes.set(headerBytes, 0);
  let offset = headerBytes.length;
  for (let i = 0; i < width * height; i += 1) {
    const pixel = i * 4;
    const rgbe = rgbeFromRgb(
      srgbToLinear(rgba[pixel] / 255),
      srgbToLinear(rgba[pixel + 1] / 255),
      srgbToLinear(rgba[pixel + 2] / 255),
    );
    bytes.set(rgbe, offset);
    offset += 4;
  }
  return bytes;
}

/* ------------------------------------------------------------------ *
 * Cube to equirectangular
 * ------------------------------------------------------------------ */

/** Direction for texture coordinates; v = 0 is the top of the panorama. */
export function equirectDirection(u, v) {
  const phi = (Number(u) * 2 - 1) * Math.PI;
  const theta = (0.5 - Number(v)) * Math.PI;
  const cos = Math.cos(theta);
  return [Math.cos(phi) * cos, Math.sin(theta), Math.sin(phi) * cos];
}

/** Cube face (px, nx, py, ny, pz, nz) and face-local coordinates for a direction. */
export function cubeFaceCoords(direction) {
  const [x, y, z] = direction;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ax >= ay && ax >= az) return { face: x >= 0 ? 0 : 1, sc: x >= 0 ? -z : z, tc: -y, ma: ax };
  if (ay >= az) return { face: y >= 0 ? 2 : 3, sc: x, tc: y >= 0 ? z : -z, ma: ay };
  return { face: z >= 0 ? 4 : 5, sc: z >= 0 ? x : -x, tc: -y, ma: az };
}

/** Nearest-pixel cube lookup; pixels arrive bottom-up from readRenderTargetPixels. */
export function sampleCubePixel(faces, direction) {
  const { face, sc, tc, ma } = cubeFaceCoords(direction);
  const image = faces?.[face];
  if (!image?.pixels || !image.size || !(ma > 0)) return [0, 0, 0];
  const u = Math.min(1, Math.max(0, (sc / ma + 1) / 2));
  const v = Math.min(1, Math.max(0, (tc / ma + 1) / 2));
  const x = Math.min(image.size - 1, Math.floor(u * image.size));
  const y = Math.min(image.size - 1, Math.floor((1 - v) * image.size));
  const i = (y * image.size + x) * 4;
  return [image.pixels[i] || 0, image.pixels[i + 1] || 0, image.pixels[i + 2] || 0];
}

/* ------------------------------------------------------------------ *
 * Import and export
 * ------------------------------------------------------------------ */

export async function importHdriFile(file) {
  if (!file?.arrayBuffer) return { ok: false, message: 'Choose a Radiance .hdr file.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > HDRI_LIMITS.maxEncodedBytes) {
    return { ok: false, message: `That HDR is ${(bytes.length / 1048576).toFixed(1)} MB; the limit is ${HDRI_LIMITS.maxEncodedBytes / 1048576} MB.` };
  }
  const header = parseRadianceHeader(bytes);
  if (!header.ok) return { ok: false, message: header.errors[0] };
  const document = hdriDocument({
    name: String(file.name || 'Imported HDRI').replace(/\.[^.]+$/, ''),
    dataUrl: `data:image/vnd.radiance;base64,${bytesToBase64(bytes)}`,
    width: header.width,
    height: header.height,
  });
  const check = validateHdriAsset(document);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors };
  return { ok: true, asset: document, message: `Read ${header.width}×${header.height} HDRI “${document.name}”.` };
}

/** Decode an HDRI asset and make it the scene environment and backdrop. */
export async function applyHdriAsset(payload) {
  const check = validateHdriAsset(payload);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors };
  try {
    const texture = await new RGBELoader().loadAsync(payload.dataUrl);
    const applied = applyEquirectEnvironment(texture);
    if (!applied.ok) return { ok: false, message: applied.message };
    return { ok: true, message: `Applied HDRI “${payload.name}”.`, revision: applied.revision };
  } catch (err) {
    recordDiagnostic('hdri', 'HDR decode failed', err);
    return { ok: false, message: `HDR decode failed: ${err.message}` };
  }
}

/** Render the live sky into an equirectangular Radiance panorama. */
export async function exportEnvironmentHdri({ width = HDRI_LIMITS.defaultWidth, height = HDRI_LIMITS.defaultHeight, cubeSize = HDRI_LIMITS.defaultCubeSize } = {}) {
  const renderer = view.renderer;
  if (!renderer) return { ok: false, message: 'HDRI export needs a WebGL renderer.' };
  const scene = environmentPanoramaScene();
  const target = new THREE.WebGLCubeRenderTarget(cubeSize, {
    type: THREE.UnsignedByteType,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  let faces;
  try {
    new THREE.CubeCamera(0.1, 400, target).update(renderer, scene);
    faces = [];
    const buffer = new Uint8Array(cubeSize * cubeSize * 4);
    for (let face = 0; face < 6; face += 1) {
      renderer.readRenderTargetPixels(target, 0, 0, cubeSize, cubeSize, buffer, face);
      faces.push({ size: cubeSize, pixels: Uint8Array.from(buffer) });
    }
  } catch (err) {
    recordDiagnostic('hdri', 'HDRI capture failed', err);
    return { ok: false, message: `HDRI capture failed: ${err.message}` };
  } finally {
    target.dispose();
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = sampleCubePixel(faces, equirectDirection((x + 0.5) / width, (y + 0.5) / height));
      const i = (y * width + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
  const file = buildRadianceFile(width, height, rgba);
  return {
    ok: true,
    width,
    height,
    file,
    bytes: file.length,
    dataUrl: `data:image/vnd.radiance;base64,${bytesToBase64(file)}`,
    message: `Exported ${width}×${height} HDRI (${Math.round(file.length / 1024)} KB).`,
  };
}
