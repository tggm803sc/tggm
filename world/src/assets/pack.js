/**
 * Asset-library pack validation.
 *
 * This module is deliberately free of IndexedDB and scene access so both the
 * live library and the host adapters validate a pack the same way.
 */
import { ASSET_LIBRARY_FORMAT, ASSET_LIBRARY_VERSION } from '../core/contracts.js';
import { validateClip } from '../anim/timeline.js';
import { validateMaterialAsset } from '../create/material-assets.js';
import { validateShaderGraphAsset } from '../vfx/shader-graph.js';
import { validateEffectAsset, validateLightRig } from '../vfx/effect-assets.js';
import { validateCharacterDocument } from '../character/asset.js';
import { validatePoseDocument } from '../character/pose.js';
import { validateHdriAsset } from '../vfx/hdri.js';

export const LIBRARY_KINDS = Object.freeze([
  'object',
  'character',
  'pose',
  'scan',
  'clip',
  'film',
  'material',
  'shader',
  'effect',
  'light-rig',
  'hdri',
  'video',
]);

export function assetPackError(pack) {
  if (!pack || pack.format !== ASSET_LIBRARY_FORMAT) {
    return 'That file is not a TGG asset library.';
  }
  const version = Number(pack.version ?? ASSET_LIBRARY_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    return `Unsupported asset library version "${pack.version}".`;
  }
  if (version > ASSET_LIBRARY_VERSION) {
    return `This library uses version ${version}; this studio supports version ${ASSET_LIBRARY_VERSION}.`;
  }
  if (!Array.isArray(pack.assets)) return 'The asset library has no assets array.';
  return null;
}

/** Validate one library entry, including the payload its kind requires. */
export function validateLibraryItem(item) {
  const errors = [];
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return { ok: false, errors: ['Asset entry is missing.'] };
  }
  if (!LIBRARY_KINDS.includes(item.kind)) errors.push(`Unknown asset kind "${item.kind}".`);
  if (typeof item.name !== 'string' || !item.name.trim()) errors.push('Asset needs a name.');
  if (item.payload == null) errors.push('Asset needs a payload.');
  if (errors.length) return { ok: false, errors };

  const payload = item.payload;
  const firstError = (result, fallback) => {
    if (!result.ok) errors.push(result.errors?.[0] || fallback);
  };

  if (item.kind === 'clip') firstError(validateClip(payload), 'Clip is invalid.');
  else if (item.kind === 'film') {
    if (!Array.isArray(payload?.shots)) errors.push('Film needs a shots array.');
  } else if (item.kind === 'material') firstError(validateMaterialAsset(payload), 'Material is invalid.');
  else if (item.kind === 'shader') firstError(validateShaderGraphAsset(payload), 'Shader graph is invalid.');
  else if (item.kind === 'effect') firstError(validateEffectAsset(payload), 'Effect is invalid.');
  else if (item.kind === 'light-rig') firstError(validateLightRig(payload), 'Light rig is invalid.');
  else if (item.kind === 'pose') firstError(validatePoseDocument(payload), 'Pose is invalid.');
  else if (item.kind === 'hdri') firstError(validateHdriAsset(payload), 'HDRI is invalid.');
  else if (item.kind === 'character') {
    if (payload?.format) firstError(validateCharacterDocument(payload), 'Character is invalid.');
    else if (!payload?.type) errors.push('Character payload needs a type.');
  } else if ((item.kind === 'object' || item.kind === 'scan') && !payload?.type) {
    errors.push('Object payload needs a type.');
  }
  return { ok: errors.length === 0, errors };
}

/** Validate a complete pack; item failures name the entry that broke it. */
export function validateLibraryPack(pack) {
  const packError = assetPackError(pack);
  if (packError) return { ok: false, errors: [packError] };
  const errors = [];
  pack.assets.forEach((item, index) => {
    const check = validateLibraryItem(item);
    if (!check.ok) errors.push(`Asset ${index + 1} (${item?.name || 'untitled'}): ${check.errors[0]}`);
  });
  return { ok: errors.length === 0, errors };
}

/**
 * Split live library records into JSON-safe pack entries. Blob-backed videos
 * cannot survive JSON, so the caller reports them as skipped instead of
 * silently exporting empty objects.
 */
export function serializeLibraryPack(assets = []) {
  const packable = [];
  const skipped = [];
  assets.forEach((asset) => {
    if (!asset) return;
    if (asset.kind === 'video' || (typeof Blob !== 'undefined' && asset.payload instanceof Blob)) {
      skipped.push(asset);
      return;
    }
    packable.push({
      kind: asset.kind,
      name: asset.name,
      payload: asset.payload,
      thumb: asset.thumb ?? null,
      tags: asset.tags || [],
      createdAt: asset.createdAt,
    });
  });
  return {
    pack: { format: ASSET_LIBRARY_FORMAT, version: ASSET_LIBRARY_VERSION, assets: packable },
    skipped,
  };
}
