/**
 * Phase 4.0 — portable character boundary.
 *
 * The studio's authoritative character format is defined by
 * `src/character/asset.js` and `src/core/contracts.js`. This module adds a
 * builder-safe validator and a small reference document for placing a
 * character in a world without importing the studio's app state.
 */
import { CHARACTER_FORMAT, CHARACTER_VERSION } from '../../core/contracts.js';

export { CHARACTER_FORMAT, CHARACTER_VERSION };

export const CHARACTER_REFERENCE_FORMAT = 'tgg-character-reference';
export const CHARACTER_REFERENCE_VERSION = 1;

const plain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value, fallback = '', max = 120) => String(value ?? fallback).trim().slice(0, max);

export function validateCharacterDocument(document) {
  const errors = [];
  const warnings = [];
  if (!plain(document)) return { ok: false, errors: ['Character document must be an object.'], warnings };
  if (document.format !== CHARACTER_FORMAT) errors.push(`Unsupported character format "${document.format ?? 'missing'}".`);
  if (document.version !== CHARACTER_VERSION) errors.push(`Unsupported character version "${document.version ?? 'missing'}". Only version ${CHARACTER_VERSION} is supported.`);
  if (!text(document.name) && !text(document.params?.name)) errors.push('Character name is required.');
  if (!plain(document.params)) errors.push('Character params are required.');
  if (document.pose != null && !plain(document.pose)) errors.push('Character pose must be an object when present.');
  if (document.rig != null && !plain(document.rig)) errors.push('Character rig must be an object when present.');
  if (document.rig && !Array.isArray(document.rig.bones)) warnings.push('Character rig has no bone list; the world will use the character document as-is.');
  return { ok: errors.length === 0, errors, warnings };
}

export function createCharacterReference({ id = '', name = '', assetId = '', clips = [], rig = null } = {}) {
  return {
    format: CHARACTER_REFERENCE_FORMAT,
    version: CHARACTER_REFERENCE_VERSION,
    id: text(id, 'character-1', 100),
    name: text(name, 'Character', 120),
    assetId: text(assetId, '', 100) || null,
    clips: Array.isArray(clips) ? clips.slice(0, 50).map((clip) => text(clip, 'Clip', 100)) : [],
    rig: rig && typeof rig === 'object' ? {
      version: Number(rig.version) || 1,
      boneCount: Math.max(0, Number(rig.boneCount) || 0),
    } : null,
  };
}

export function validateCharacterReference(reference) {
  const errors = [];
  if (!plain(reference)) return { ok: false, errors: ['Character reference must be an object.'] };
  if (reference.format !== CHARACTER_REFERENCE_FORMAT) errors.push('Character reference format is invalid.');
  if (reference.version !== CHARACTER_REFERENCE_VERSION) errors.push(`Unsupported character reference version "${reference.version ?? 'missing'}".`);
  if (!text(reference.id)) errors.push('Character reference id is required.');
  if (!text(reference.name)) errors.push('Character reference name is required.');
  if (reference.assetId != null && typeof reference.assetId !== 'string') errors.push('Character reference assetId must be a string.');
  if (!Array.isArray(reference.clips)) errors.push('Character reference clips must be an array.');
  return { ok: errors.length === 0, errors };
}
