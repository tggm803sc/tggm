/**
 * Asset name/tag normalization shared by the library editor and the
 * duplicate action. Pure so both paths enforce the same limits.
 */

export const ASSET_NAME_MAX = 120;
export const ASSET_TAG_MAX = 32;
export const ASSET_TAGS_MAX = 12;

export function normaliseAssetName(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ASSET_NAME_MAX);
}

export function normaliseAssetTags(tags) {
  const seen = new Set();
  const list = [];
  for (const raw of Array.isArray(tags) ? tags : []) {
    const tag = String(raw ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, ASSET_TAG_MAX);
    const key = tag.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    list.push(tag);
    if (list.length >= ASSET_TAGS_MAX) break;
  }
  return list;
}

export function parseAssetTags(value) {
  return normaliseAssetTags(String(value ?? '').split(','));
}

export function validateAssetMetadata({ name, tags } = {}) {
  const nextName = normaliseAssetName(name);
  if (!nextName) return { ok: false, message: 'An asset name is required.' };
  return { ok: true, name: nextName, tags: normaliseAssetTags(tags) };
}

export function uniqueCopyName(name, items) {
  const base = `${normaliseAssetName(name) || 'Untitled'} copy`;
  const names = new Set((items || []).map((asset) => String(asset.name || '').toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let index = 2; index < 999; index += 1) {
    const candidate = `${base} ${index}`;
    if (!names.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} ${Date.now()}`;
}

/**
 * Build the arguments for `saveAsset` without carrying the source id or
 * creation time. Payload is cloned so editing one asset cannot mutate another.
 */
export function duplicateAssetDraft(asset, { name, items = [] } = {}) {
  if (!asset) return null;
  return {
    kind: asset.kind,
    name: uniqueCopyName(name || asset.name, items),
    payload: clonePayload(asset.payload),
    thumb: asset.thumb ?? null,
    tags: normaliseAssetTags(asset.tags),
  };
}

function clonePayload(payload) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(payload);
    } catch {
      /* Fall through for values structuredClone cannot copy. */
    }
  }
  if (payload && typeof payload === 'object') {
    try {
      return JSON.parse(JSON.stringify(payload));
    } catch {
      return payload;
    }
  }
  return payload;
}
