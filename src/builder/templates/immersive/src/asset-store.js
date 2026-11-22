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
    return { ok: true, kind: 'glb', main, entries, resources: [] };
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
  return { ok: true, kind: 'gltf', main, entries, json, resources: externalUris(json) };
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

export function assetSummary(kind, files = []) {
  return {
    kind,
    files: files.length,
    resources: files.filter((file) => !SUPPORTED_ASSET_EXTENSIONS.includes(extensionOf(file.name))).map((file) => basenameOf(file.name)),
  };
}
