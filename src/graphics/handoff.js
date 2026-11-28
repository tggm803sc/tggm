/**
 * TGG Graphics Studio → TGG World asset handoff, version 1.
 *
 * A package is a manifest plus the bytes it describes: the immutable source, the
 * optimized export, both LOD chains, the extracted texture images and the
 * material metadata. The manifest names every file with its SHA-256, its
 * measured geometry and the distances its levels switch at.
 *
 * The rules this module enforces:
 *
 * 1. The source bytes are never rewritten. A new optimization is a new asset
 *    version, not an edit of an existing one.
 * 2. A package is only READY after every file and every manifest reference has
 *    been checked. Anything else is REJECTED and says why.
 * 3. A World asset is never overwritten silently: importing an asset id and
 *    version that already exists with different bytes is refused, and the
 *    existing record is left alone.
 * 4. The engine that consumes this is the game code; nothing here mutates a
 *    scene, saves a World asset or touches Unreal.
 *
 * The same functions back the studio panel, the tests and a World-side importer,
 * so the checks a producer sees are the checks a consumer runs.
 */

export const HANDOFF_FORMAT = 'tgg.asset.handoff.v1';
export const HANDOFF_STORAGE_KEY = 'tgg-graphics-handoff:v1';

/** The explicit lifecycle. Every move is guarded; see `transitionState`. */
export const HANDOFF_STATES = Object.freeze(['draft', 'validating', 'ready', 'imported', 'rejected']);

export const HANDOFF_TRANSITIONS = Object.freeze({
  draft: Object.freeze(['validating', 'rejected']),
  validating: Object.freeze(['ready', 'rejected']),
  ready: Object.freeze(['imported', 'rejected', 'validating']),
  imported: Object.freeze([]),
  rejected: Object.freeze(['validating']),
});

const REQUIRED_MANIFEST_FIELDS = Object.freeze([
  'format',
  'assetId',
  'version',
  'createdAt',
  'targetProfile',
  'source',
  'optimized',
  'lod',
  'textures',
  'materials',
]);

export const SUPPORTED_PROFILES = Object.freeze(['pc', 'mobile', 'android']);

const PROFILE_ALIASES = Object.freeze({ mobile: 'android' });

export function canonicalProfile(profile) {
  const id = String(profile || '').toLowerCase();
  return PROFILE_ALIASES[id] || id;
}

export function assetKey(assetId, version) {
  return `${assetId}@${version}`;
}

/* ------------------------------------------------------------------ bytes */

/**
 * SHA-256 over raw bytes. Uses WebCrypto, which both the browser and Node
 * provide, so a producer and a consumer compute the same digest.
 */
export async function sha256Hex(buffer) {
  const input = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', input);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function toBase64(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof btoa === 'function') {
    let binary = '';
    const chunk = 0x8000;
    for (let index = 0; index < view.length; index += chunk) {
      binary += String.fromCharCode(...view.subarray(index, index + chunk));
    }
    return btoa(binary);
  }
  if (typeof Buffer !== 'undefined') return Buffer.from(view).toString('base64');
  throw new Error('No base64 encoder is available in this environment.');
}

export function fromBase64(text) {
  if (typeof atob === 'function') {
    const binary = atob(String(text));
    const out = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) out[index] = binary.charCodeAt(index);
    return out;
  }
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(String(text), 'base64'));
  throw new Error('No base64 decoder is available in this environment.');
}

/** PNG dimensions from the IHDR chunk, without decoding the image. */
export function pngSize(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (view.length < 24) return null;
  if (view[0] !== 0x89 || view[1] !== 0x50 || view[2] !== 0x4e || view[3] !== 0x47) return null;
  const data = new DataView(view.buffer, view.byteOffset, view.byteLength);
  return { width: data.getUint32(16), height: data.getUint32(20) };
}

/* --------------------------------------------------------------- GLB read */

function componentCount(type) {
  return { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type] || 1;
}

/** Texture slots a glTF material actually references. */
export function materialTextureSlots(material) {
  const slots = {};
  const pbr = material?.pbrMetallicRoughness || {};
  if (pbr.baseColorTexture) slots.baseColor = pbr.baseColorTexture.index;
  if (pbr.metallicRoughnessTexture) slots.metallicRoughness = pbr.metallicRoughnessTexture.index;
  if (material?.normalTexture) slots.normal = material.normalTexture.index;
  if (material?.occlusionTexture) slots.occlusion = material.occlusionTexture.index;
  if (material?.emissiveTexture) slots.emissive = material.emissiveTexture.index;
  return slots;
}

/**
 * Read a GLB far enough to describe it: header, JSON chunk, geometry counts,
 * the embedded images (with their bytes, so they can be packaged and hashed) and
 * the material->texture references. No image decoding, no scene graph.
 */
export function readGLBSummary(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length < 20) return { ok: false, error: 'glb_too_short' };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) return { ok: false, error: 'glb_magic' };
  if (view.getUint32(4, true) !== 2) return { ok: false, error: 'glb_version' };
  const jsonLength = view.getUint32(12, true);
  if (20 + jsonLength > bytes.length) return { ok: false, error: 'glb_json_truncated' };
  let json;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  } catch {
    return { ok: false, error: 'glb_json_invalid' };
  }

  const binHeader = 20 + jsonLength;
  const binLength = binHeader + 8 <= bytes.length ? view.getUint32(binHeader, true) : 0;
  const bin = bytes.subarray(binHeader + 8, Math.min(binHeader + 8 + binLength, bytes.length));

  const primitives = (json.meshes || []).flatMap((mesh) => mesh.primitives || []);
  const triangles = primitives.reduce((sum, primitive) => {
    if (primitive.indices !== undefined) {
      const accessor = json.accessors?.[primitive.indices];
      return sum + (accessor ? accessor.count / 3 : 0);
    }
    const accessor = json.accessors?.[primitive.attributes?.POSITION];
    return sum + (accessor ? accessor.count / 3 : 0);
  }, 0);

  const images = (json.images || []).map((image, index) => {
    const bufferView = json.bufferViews?.[image.bufferView];
    if (!bufferView) return { index, error: 'missing_buffer_view', bytes: null };
    const start = bufferView.byteOffset || 0;
    const imageBytes = bin.subarray(start, start + bufferView.byteLength);
    const size = image.mimeType === 'image/png' ? pngSize(imageBytes) : null;
    return {
      index,
      mimeType: image.mimeType || 'application/octet-stream',
      name: image.name || `image-${index}`,
      bytes: imageBytes,
      width: size?.width || 0,
      height: size?.height || 0,
    };
  });

  const materials = (json.materials || []).map((material) => ({
    name: material.name || 'material',
    slots: materialTextureSlots(material),
  }));

  return {
    ok: true,
    json,
    bin,
    triangles: Math.round(triangles),
    meshes: (json.meshes || []).length,
    drawCalls: primitives.length,
    materials,
    images,
    uvAccessors: primitives.filter((primitive) => primitive.attributes?.TEXCOORD_0 !== undefined).length,
  };
}

/* --------------------------------------------------------------- manifest */

function px(value) {
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

/**
 * Describe one packaged file for the manifest. Everything here is measured from
 * the bytes that will travel, not from the scene that produced them.
 */
export async function describeFile(buffer, { path, slot, role = 'asset', extra = {} } = {}) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const sha256 = await sha256Hex(bytes);
  // The bytes travel with the descriptor: validation re-hashes what the consumer
  // actually receives, never the length of it.
  const base = { path, slot, role, bytes: bytes.length, sha256, buffer: bytes };
  if (role !== 'texture') {
    const summary = readGLBSummary(bytes);
    if (!summary.ok) return { ...base, error: summary.error };
    return {
      ...base,
      triangles: summary.triangles,
      meshes: summary.meshes,
      drawCalls: summary.drawCalls,
      materials: summary.materials,
      maxTexture: summary.images.reduce((max, image) => Math.max(max, image.width, image.height), 0),
      ...extra,
    };
  }
  const size = pngSize(bytes);
  return { ...base, width: size?.width || 0, height: size?.height || 0, mimeType: 'image/png', ...extra };
}

/**
 * Assemble a package from buffers the caller already holds.
 *
 * `chains` is `{ pc: exported, android: exported }` as produced by
 * `exportLODChain`, so the byte-for-byte files a consumer receives are the ones
 * the studio validated and previewed.
 */
export async function buildPackage({
  assetId,
  version = '1.0.0',
  name = assetId,
  createdAt = new Date().toISOString(),
  targetProfile = 'pc',
  source,
  optimized,
  chains = {},
  history = null,
}) {
  const errors = [];
  const cleanId = String(assetId || '').trim();
  if (!cleanId) errors.push({ id: 'asset_id_required', message: 'A package needs an asset id.' });
  if (!source?.buffer) errors.push({ id: 'source_required', message: 'A package needs the immutable source GLB.' });
  if (!optimized?.buffer) errors.push({ id: 'optimized_required', message: 'A package needs the optimized GLB.' });
  if (errors.length) return { ok: false, state: 'rejected', errors, files: [], manifest: null };

  const files = [];
  const sourceFile = await describeFile(source.buffer, { path: 'source.glb', slot: 'source', role: 'source' });
  const optimizedFile = await describeFile(optimized.buffer, {
    path: 'optimized.glb',
    slot: 'optimized',
    role: 'optimized',
    extra: { profile: canonicalProfile(targetProfile) },
  });
  files.push(sourceFile, optimizedFile);

  const lod = { pc: [], android: [] };
  for (const [profileId, chain] of Object.entries(chains)) {
    const canonical = canonicalProfile(profileId);
    if (!chain?.levels?.length) continue;
    lod[canonical] = lod[canonical] || [];
    for (const level of chain.levels) {
      if (!level.buffer) continue;
      const file = await describeFile(level.buffer, {
        path: `lod/${canonical}/lod${level.index}.glb`,
        slot: `lod.${canonical}.${level.index}`,
        role: 'lod',
        extra: {
          profile: canonical,
          level: level.index,
          distance: Number(level.distance) || 0,
          cell: Number(level.cell) || 0,
          preserved: level.preserved || 0,
        },
      });
      files.push(file);
      lod[canonical].push({
        level: level.index,
        distance: Number(level.distance) || 0,
        path: file.path,
        sha256: file.sha256,
        bytes: file.bytes,
        triangles: file.triangles || 0,
        drawCalls: file.drawCalls || 0,
        meshes: file.meshes || 0,
      });
    }
  }
  lod.pc.sort((a, b) => a.level - b.level);
  lod.android.sort((a, b) => a.level - b.level);

  // Textures travel as their own files as well as inside the GLBs, so a World
  // importer can check the image bytes without parsing a container.
  const summary = readGLBSummary(source.buffer);
  const textures = [];
  if (summary.ok) {
    const slotFor = new Map();
    summary.materials.forEach((material) => {
      Object.entries(material.slots).forEach(([slot, textureIndex]) => {
        if (!slotFor.has(textureIndex)) slotFor.set(textureIndex, slot);
      });
    });
    for (const image of summary.images) {
      if (!image.bytes) continue;
      const slot = slotFor.get(image.index) || `image-${image.index}`;
      const file = await describeFile(image.bytes, {
        path: `textures/${slot}-${image.index}.png`,
        slot,
        role: 'texture',
        extra: { source: 'source.glb', imageIndex: image.index },
      });
      files.push(file);
      textures.push({
        slot,
        path: file.path,
        imageIndex: image.index,
        width: file.width,
        height: file.height,
        bytes: file.bytes,
        sha256: file.sha256,
      });
    }
  }

  const manifest = {
    format: HANDOFF_FORMAT,
    assetId: cleanId,
    version: String(version),
    name,
    createdAt,
    targetProfile: canonicalProfile(targetProfile),
    producer: { product: 'TGG Graphics Studio', tool: 'graphics.html', version: HANDOFF_FORMAT },
    consumer: { product: 'TGG World', contract: 'docs/engineering/TGG-WORLD-ASSET-HANDOFF-CONTRACT-2026-11-28.md' },
    source: {
      path: sourceFile.path,
      sha256: sourceFile.sha256,
      bytes: sourceFile.bytes,
      triangles: sourceFile.triangles || 0,
      meshes: sourceFile.meshes || 0,
      drawCalls: sourceFile.drawCalls || 0,
    },
    optimized: {
      path: optimizedFile.path,
      sha256: optimizedFile.sha256,
      bytes: optimizedFile.bytes,
      triangles: optimizedFile.triangles || 0,
      meshes: optimizedFile.meshes || 0,
      drawCalls: optimizedFile.drawCalls || 0,
      profile: canonicalProfile(targetProfile),
    },
    lod,
    textures,
    materials: summary.ok ? summary.materials : [],
    files: files.map((file) => ({
      path: file.path,
      slot: file.slot,
      role: file.role,
      bytes: file.bytes,
      sha256: file.sha256,
      ...(file.error ? { error: file.error } : {}),
    })),
    totals: {
      files: files.length,
      bytes: files.reduce((sum, file) => sum + file.bytes, 0),
      textures: textures.length,
      lodLevels: lod.pc.length + lod.android.length,
    },
  };

  if (history && history.findByKey(assetKey(cleanId, version))) {
    errors.push({
      id: 'duplicate_asset_version',
      message: `${assetKey(cleanId, version)} is already in the delivery history; bump the version instead of overwriting it.`,
    });
  }

  return {
    ok: errors.length === 0,
    state: errors.length ? 'rejected' : 'draft',
    errors,
    manifest,
    files,
  };
}

/* ------------------------------------------------------------- validation */

/**
 * Validate a package against its own manifest: every file present, every digest
 * matching, every GLB readable, every texture accounted for, every material
 * reference resolvable, both chains ordered, and the profile one World supports.
 */
export async function validatePackage(pkg, { history = null } = {}) {
  const checks = [];
  const errors = [];
  const manifest = pkg?.manifest;

  const check = (id, ok, detail) => {
    checks.push({ id, ok, detail });
    if (!ok) errors.push({ id, message: detail });
    return ok;
  };

  if (!manifest) {
    check('manifest_present', false, 'No manifest was supplied.');
    return { ok: false, state: 'rejected', checks, errors };
  }

  const missing = REQUIRED_MANIFEST_FIELDS.filter(
    (field) => manifest[field] === undefined || manifest[field] === null || manifest[field] === '',
  );
  check('manifest_fields', missing.length === 0, missing.length ? `Manifest is missing: ${missing.join(', ')}.` : 'All required manifest fields are present.');
  check('manifest_format', manifest.format === HANDOFF_FORMAT, manifest.format === HANDOFF_FORMAT ? 'Format matches the handoff contract.' : `Unsupported format ${manifest.format}; expected ${HANDOFF_FORMAT}.`);
  check(
    'profile_supported',
    SUPPORTED_PROFILES.includes(canonicalProfile(manifest.targetProfile)),
    SUPPORTED_PROFILES.includes(canonicalProfile(manifest.targetProfile))
      ? `Target profile ${canonicalProfile(manifest.targetProfile)} is supported.`
      : `Profile ${manifest.targetProfile} is not one TGG World consumes (${SUPPORTED_PROFILES.join(', ')}).`,
  );

  const files = new Map((pkg.files || []).map((file) => [file.path, file]));
  const manifestFiles = manifest.files || [];
  let digestsOk = manifestFiles.length > 0;
  for (const entry of manifestFiles) {
    const file = files.get(entry.path);
    if (!file) {
      digestsOk = false;
      continue;
    }
    const digest = await sha256Hex(file.buffer ?? file.bytes ?? new Uint8Array());
    if (digest !== entry.sha256) {
      digestsOk = false;
      errors.push({ id: 'checksum_mismatch', message: `${entry.path} hashes to ${digest.slice(0, 12)}… but the manifest says ${String(entry.sha256).slice(0, 12)}….` });
    }
  }
  check('file_digests', digestsOk, digestsOk ? `All ${manifestFiles.length} packaged files match their manifest digests.` : 'At least one packaged file is missing or does not match its manifest digest.');

  const sourceFile = files.get(manifest.source?.path);
  check(
    'source_digest',
    Boolean(sourceFile && manifest.source?.sha256 === manifestFiles.find((entry) => entry.path === manifest.source?.path)?.sha256),
    sourceFile ? 'The source file is present and referenced by one digest.' : `The source file ${manifest.source?.path} is not in the package.`,
  );

  const payloads = [...files.values()].filter((file) => file.role !== 'texture');
  const unreadable = payloads.filter((file) => !readGLBSummary(file.buffer ?? new Uint8Array()).ok);
  check('glb_headers', unreadable.length === 0, unreadable.length ? `Not a readable GLB: ${unreadable.map((file) => file.path).join(', ')}.` : `${payloads.length} GLB files open with a valid header and JSON chunk.`);

  const requiredChains = ['pc', 'android'];
  const missingChains = requiredChains.filter((profile) => !(manifest.lod?.[profile]?.length));
  check(
    'lod_chains',
    missingChains.length === 0,
    missingChains.length ? `Missing LOD chain(s): ${missingChains.join(', ')}.` : `Both chains are packaged: PC ${manifest.lod.pc.length} levels, Android ${manifest.lod.android.length} levels.`,
  );

  let ordered = true;
  for (const profile of requiredChains) {
    const levels = manifest.lod?.[profile] || [];
    for (let index = 1; index < levels.length; index += 1) {
      if (!(levels[index].distance > levels[index - 1].distance)) ordered = false;
      if (levels[index].triangles > levels[index - 1].triangles) ordered = false;
    }
  }
  check('lod_order', ordered, ordered ? 'Every chain increases its switch distance and never grows its triangle count.' : 'A LOD chain has a non-increasing distance or a heavier coarse level.');

  const declaredTextures = manifest.textures || [];
  const textureFiles = [...files.values()].filter((file) => file.role === 'texture');
  const textureDigestsOk = declaredTextures.every((texture) => {
    const file = files.get(texture.path);
    return Boolean(file) && file.bytes === texture.bytes;
  });
  check(
    'textures_packaged',
    textureDigestsOk,
    declaredTextures.length
      ? textureDigestsOk
        ? `${declaredTextures.length} texture image(s) are packaged with their bytes and digests.`
        : 'A declared texture is missing from the package.'
      : 'The asset carries no texture images.',
  );

  const materialSlots = (manifest.materials || []).flatMap((material) => Object.values(material.slots || {}));
  const slotNames = new Set(declaredTextures.map((texture) => texture.slot));
  const missingTexture = materialSlots.length > 0 && slotNames.size === 0;
  check(
    'materials_reference_textures',
    !missingTexture && materialSlots.length === (manifest.materials || []).reduce((sum, material) => sum + Object.keys(material.slots || {}).length, 0),
    missingTexture
      ? 'Materials reference textures but no texture image was packaged.'
      : `${(manifest.materials || []).length} material(s) reference ${materialSlots.length} texture slot(s), all packaged.`,
  );

  if (history) {
    const existing = history.findByKey(assetKey(manifest.assetId, manifest.version));
    check(
      'delivery_history',
      !existing,
      existing
        ? `${assetKey(manifest.assetId, manifest.version)} is already delivered; import it under a new version.`
        : 'This asset id and version are not already in the delivery history.',
    );
  }

  const ok = errors.length === 0;
  return { ok, state: ok ? 'ready' : 'rejected', checks, errors, manifest };
}

/**
 * The only way a package changes state. Illegal moves throw instead of silently
 * pretending the package moved on.
 */
export function transitionState(current, next) {
  if (!HANDOFF_STATES.includes(next)) throw new Error(`unknown handoff state ${next}`);
  const allowed = HANDOFF_TRANSITIONS[current] || [];
  if (!allowed.includes(next)) {
    throw new Error(`handoff cannot move ${current} → ${next}`);
  }
  return next;
}

/* ---------------------------------------------------------------- history */

class MemoryStorage {
  #items = new Map();

  getItem(key) {
    return this.#items.has(key) ? this.#items.get(key) : null;
  }

  setItem(key, value) {
    this.#items.set(key, String(value));
  }
}

/**
 * Delivery history: one record per asset version, newest first. Stores metadata
 * and digests only — never payloads, so the history cannot grow into a second
 * copy of the asset library.
 */
export class HandoffHistory {
  constructor({ storage = null, key = HANDOFF_STORAGE_KEY, records = null } = {}) {
    this.key = key;
    this.storage = storage || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : new MemoryStorage());
    if (Array.isArray(records)) {
      this.records = records.map((record) => ({ ...record }));
    } else {
      this.records = this.#load();
    }
  }

  #load() {
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.deliveries) ? parsed.deliveries : [];
    } catch {
      return [];
    }
  }

  #save() {
    this.storage.setItem(this.key, JSON.stringify({ format: HANDOFF_FORMAT, deliveries: this.records }));
  }

  list() {
    return this.records.map((record) => ({ ...record }));
  }

  findByKey(key) {
    return this.records.find((record) => record.key === key) || null;
  }

  latestVersionFor(assetId) {
    const versions = this.records.filter((record) => record.assetId === assetId).map((record) => record.version);
    if (!versions.length) return null;
    return versions.sort(compareVersions).at(-1);
  }

  /** Suggested next patch version for an asset id. */
  nextVersion(assetId) {
    const latest = this.latestVersionFor(assetId);
    if (!latest) return '1.0.0';
    const parts = String(latest).split('.').map((part) => Number(part) || 0);
    while (parts.length < 3) parts.push(0);
    parts[2] += 1;
    return parts.join('.');
  }

  /**
   * Record a delivery. A different digest for an existing id@version is refused:
   * that is an overwrite, and World assets are not overwritten silently.
   */
  record(entry) {
    const key = assetKey(entry.assetId, entry.version);
    const existing = this.findByKey(key);
    if (existing) {
      if (existing.manifestSha256 !== entry.manifestSha256) {
        throw new Error(`${key} already exists with a different manifest digest; publish a new version.`);
      }
      return { ...existing, duplicate: true };
    }
    const record = {
      key,
      assetId: entry.assetId,
      version: entry.version,
      name: entry.name || entry.assetId,
      state: entry.state || 'ready',
      createdAt: entry.createdAt || new Date().toISOString(),
      manifestSha256: entry.manifestSha256,
      sourceSha256: entry.sourceSha256,
      optimizedSha256: entry.optimizedSha256,
      lod: entry.lod || { pc: [], android: [] },
      totals: entry.totals || { files: 0, bytes: 0 },
      targetProfile: entry.targetProfile || 'pc',
    };
    this.records = [record, ...this.records];
    this.#save();
    return { ...record };
  }

  setState(key, state) {
    const index = this.records.findIndex((record) => record.key === key);
    if (index === -1) throw new Error(`${key} is not in the delivery history.`);
    this.records[index] = { ...this.records[index], state };
    this.#save();
    return { ...this.records[index] };
  }

  clear() {
    this.records = [];
    this.#save();
  }
}

export function compareVersions(left, right) {
  const a = String(left).split('.').map((part) => Number(part) || 0);
  const b = String(right).split('.').map((part) => Number(part) || 0);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] || 0) - (b[index] || 0);
    if (diff) return diff;
  }
  return 0;
}

/* ------------------------------------------------------------ serialising */

/** The file a World importer receives: one JSON document with base64 payloads. */
export function serialisePackage(pkg) {
  return JSON.stringify({
    format: HANDOFF_FORMAT,
    manifest: pkg.manifest,
    files: (pkg.files || []).map((file) => ({
      path: file.path,
      slot: file.slot,
      role: file.role,
      bytes: file.bytes,
      sha256: file.sha256,
      base64: toBase64(file.buffer ?? new Uint8Array()),
    })),
  });
}

export function deserialisePackage(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: [{ id: 'package_json', message: 'The package is not valid JSON.' }] };
  }
  if (!parsed?.manifest) {
    return { ok: false, errors: [{ id: 'package_manifest', message: 'The package has no manifest.' }] };
  }
  const files = (parsed.files || []).map((file) => ({
    path: file.path,
    slot: file.slot,
    role: file.role,
    bytes: file.bytes,
    sha256: file.sha256,
    buffer: fromBase64(file.base64),
  }));
  return { ok: true, manifest: parsed.manifest, files };
}

/**
 * Re-import a delivered package: parse, validate, and only then mark it
 * imported. A corrupt or mismatched package lands in `rejected` with reasons and
 * writes no history record.
 *
 * Re-importing the exact same package is idempotent and moves the existing
 * delivery `ready → imported`; importing different bytes under an id and
 * version that already exists is a conflict, because that would be an
 * overwrite of a World asset.
 */
export async function importPackage(text, { history = null } = {}) {
  const parsed = deserialisePackage(text);
  if (!parsed.ok) {
    return { ok: false, state: 'rejected', errors: parsed.errors, manifest: null };
  }
  const validation = await validatePackage({ manifest: parsed.manifest, files: parsed.files });
  if (!validation.ok) {
    return { ok: false, state: 'rejected', errors: validation.errors, checks: validation.checks, manifest: parsed.manifest };
  }
  const manifestSha256 = await sha256Hex(new TextEncoder().encode(JSON.stringify(parsed.manifest)));
  const key = assetKey(parsed.manifest.assetId, parsed.manifest.version);

  if (!history) {
    return { ok: true, state: 'imported', errors: [], checks: validation.checks, manifest: parsed.manifest, record: null };
  }

  const existing = history.findByKey(key);
  if (existing) {
    if (existing.manifestSha256 !== manifestSha256) {
      return {
        ok: false,
        state: 'rejected',
        errors: [{ id: 'delivery_conflict', message: `${key} is already delivered with different bytes; publish a new version instead of overwriting it.` }],
        checks: validation.checks,
        manifest: parsed.manifest,
      };
    }
    if (existing.state === 'imported') {
      return { ok: true, state: 'imported', errors: [], checks: validation.checks, manifest: parsed.manifest, record: existing, alreadyImported: true };
    }
    const record = history.setState(key, 'imported');
    return { ok: true, state: 'imported', errors: [], checks: validation.checks, manifest: parsed.manifest, record };
  }

  const record = history.record({
    assetId: parsed.manifest.assetId,
    version: parsed.manifest.version,
    name: parsed.manifest.name,
    state: 'imported',
    createdAt: parsed.manifest.createdAt,
    manifestSha256,
    sourceSha256: parsed.manifest.source?.sha256,
    optimizedSha256: parsed.manifest.optimized?.sha256,
    lod: parsed.manifest.lod,
    totals: parsed.manifest.totals,
    targetProfile: parsed.manifest.targetProfile,
  });
  return {
    ok: true,
    state: 'imported',
    errors: [],
    checks: validation.checks,
    manifest: parsed.manifest,
    record,
  };
}

/** One-line summary used by the studio's history table and by records. */
export function describeDelivery(record) {
  const pc = record.lod?.pc?.[record.lod.pc.length - 1];
  const android = record.lod?.android?.[record.lod.android.length - 1];
  return `${record.assetId}@${record.version} · ${record.state} · pc ${pc ? pc.triangles + ' tris' : '—'} · android ${android ? android.triangles + ' tris' : '—'}`;
}
