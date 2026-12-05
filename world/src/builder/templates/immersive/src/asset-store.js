/**
 * __PROJECT_NAME__ — asset bundle rules.
 *
 * Pure helpers shared by the Asset Lab and the placed-asset runtime. A bundle
 * contains the real source files for a glTF/GLB import, so external .bin and
 * texture references can be resolved from the same local selection.
 */

export const ASSET_KEY_PREFIX = 'tgg-asset-world:';
export const SUPPORTED_ASSET_EXTENSIONS = Object.freeze(['glb', 'gltf']);

export function assetStorageKey(slug = '__PROJECT_SLUG__') {
  return `${ASSET_KEY_PREFIX}${slug}`;
}

export function extensionOf(name = '') {
  return String(name).toLowerCase().split('.').pop() || '';
}

export function basenameOf(name = '') {
  return String(name).split(/[\\/]/).pop() || '';
}

export function encodeBase64(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof Buffer !== 'undefined') return Buffer.from(data).toString('base64');
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < data.length; index += chunk) {
    binary += String.fromCharCode(...data.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function decodeBase64(value = '') {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(String(value), 'base64'));
  const binary = atob(String(value));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function assetFilesFromInput(files = []) {
  return Promise.all(files.map(async (file) => ({
    name: basenameOf(file.name),
    type: file.type || 'application/octet-stream',
    bytes: new Uint8Array(await file.arrayBuffer()),
  })));
}

function externalUris(json) {
  const uris = [];
  for (const buffer of json.buffers || []) {
    if (buffer.uri && !String(buffer.uri).startsWith('data:')) uris.push(buffer.uri);
  }
  for (const image of json.images || []) {
    if (image.uri && !String(image.uri).startsWith('data:')) uris.push(image.uri);
  }
  return [...new Set(uris)];
}

/**
 * Validate a complete selection before parsing. This deliberately rejects an
 * incomplete .gltf selection instead of silently creating a broken scene.
 */
export function validateAssetFiles(files = []) {
  const entries = files.map((file) => ({
    ...file,
    name: basenameOf(file.name),
    extension: extensionOf(file.name),
  }));
  const mains = entries.filter((file) => SUPPORTED_ASSET_EXTENSIONS.includes(file.extension));
  if (!mains.length) {
    return { ok: false, error: 'Choose a .glb or .gltf file. Other model formats are not supported by this loader.', entries };
  }
  if (mains.length > 1) {
    return { ok: false, error: 'Choose one root .glb or .gltf file. Supporting .bin and texture files may accompany it.', entries };
  }
  const main = mains[0];
  if (main.extension === 'glb') {
    const bytes = main.bytes || new Uint8Array();
    const magic = bytes.length >= 12 ? new TextDecoder().decode(bytes.subarray(0, 4)) : '';
    if (magic !== 'glTF') return { ok: false, error: 'The selected .glb does not have a valid glTF binary header.', entries };
    const version = bytes.length >= 8 ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true) : 0;
    if (version !== 2) return { ok: false, error: `Unsupported GLB version ${version || 'unknown'}. Only glTF 2.0 is supported.`, entries };
    return { ok: true, kind: 'glb', main, entries };
  }
  let json;
  try {
    json = JSON.parse(new TextDecoder().decode(main.bytes || new Uint8Array()));
  } catch (error) {
    return { ok: false, error: `The .gltf file is not valid JSON: ${error.message}`, entries };
  }
  if (String(json.asset?.version || '') !== '2.0') {
    return { ok: false, error: `Unsupported glTF version ${json.asset?.version || 'missing'}. Only 2.0 is supported.`, entries };
  }
  if (!Array.isArray(json.meshes) || !json.meshes.length) {
    return { ok: false, error: 'The glTF has no meshes to place in the scene.', entries };
  }
  const available = new Set(entries.map((file) => basenameOf(file.name)));
  const missing = externalUris(json).filter((uri) => !available.has(basenameOf(decodeURIComponent(uri))));
  if (missing.length) {
    return {
      ok: false,
      error: `Missing external asset file${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}. Select the .bin and texture files together with the .gltf.`,
      entries,
      missing,
    };
  }
  return { ok: true, kind: 'gltf', main, entries, json };
}

export function makeBundle({ name = 'Imported asset', kind = 'glb', main = 'scene.glb', files = [], savedAt = Date.now(), transform = null } = {}) {
  return {
    version: 1,
    kind,
    name,
    main,
    files: files.map((file) => ({
      name: basenameOf(file.name),
      type: file.type || 'application/octet-stream',
      base64: file.base64 || encodeBase64(file.bytes || new Uint8Array()),
    })),
    transform,
    savedAt,
  };
}

export function readBundle(storage, key) {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 1 || !parsed.main || !Array.isArray(parsed.files) || !parsed.files.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeBundle(storage, key, bundle) {
  try {
    storage?.setItem(key, JSON.stringify(bundle));
    return true;
  } catch {
    return false;
  }
}

export function bundleBytes(bundle) {
  return (bundle?.files || []).map((file) => ({
    ...file,
    bytes: decodeBase64(file.base64),
  }));
}

/* ------------------------------------------------------------- identity --- */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (value, bits) => ((value >>> bits) | (value << (32 - bits))) >>> 0;

/**
 * SHA-256 in plain JavaScript. The same bytes must produce the same asset id
 * in every context, including a LAN page served over plain HTTP where
 * `crypto.subtle` is unavailable, so the implementation cannot depend on the
 * platform crypto API.
 */
export function sha256Hex(input = new Uint8Array()) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || new Uint8Array());
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const buffer = new Uint8Array(paddedLength);
  buffer.set(bytes);
  buffer[bytes.length] = 0x80;
  const view = new DataView(buffer.buffer);
  const bitLength = bytes.length * 8;
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(paddedLength - 4, bitLength >>> 0);
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const schedule = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) schedule[index] = view.getUint32(offset + index * 4);
    for (let index = 16; index < 64; index += 1) {
      const s0 = rotr(schedule[index - 15], 7) ^ rotr(schedule[index - 15], 18) ^ (schedule[index - 15] >>> 3);
      const s1 = rotr(schedule[index - 2], 17) ^ rotr(schedule[index - 2], 19) ^ (schedule[index - 2] >>> 10);
      schedule[index] = (schedule[index - 16] + s0 + schedule[index - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let index = 0; index < 64; index += 1) {
      const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temp1 = (h + sum1 + choose + SHA256_K[index] + schedule[index]) >>> 0;
      const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((value) => value.toString(16).padStart(8, '0')).join('');
}

/** Asset ids are the encoded content hash, so equal bytes always dedupe. */
export function assetIdForHash(hash = '') {
  return `sha256-${String(hash).toLowerCase()}`;
}

/**
 * Build the world's asset reference from the bytes themselves. Two imports of
 * the same model produce the same id, hash and byte length.
 */
export function assetEntryForBytes(bytes, { name = 'Asset', kind = 'glb' } = {}) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || new Uint8Array());
  const hash = sha256Hex(data);
  return {
    id: assetIdForHash(hash),
    kind,
    name: String(name || 'Asset').slice(0, 160),
    byteLength: data.byteLength,
    hash,
  };
}

/** The main model file inside an Asset Lab bundle, ready for the world store. */
export function bundleMainBytes(bundle) {
  if (!bundle?.main || !Array.isArray(bundle.files) || !bundle.files.length) return null;
  const file = bundle.files.find((entry) => entry?.name === bundle.main) || bundle.files[0];
  if (!file?.base64) return null;
  const bytes = decodeBase64(file.base64);
  if (!bytes.length) return null;
  return { name: file.name || bundle.main, bytes };
}
