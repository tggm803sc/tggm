/**
 * Portable character documents.
 *
 * A character is stored as editable parameters plus a bone pose, never as a
 * baked mesh. That keeps a character small enough to move through the shared
 * library and rebuilds it with the exact same rig on the other side.
 */
import { CHARACTER_FORMAT, CHARACTER_VERSION } from '../core/contracts.js';
import { createCharacter } from './humanoid.js';

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export function createCharacterDocument(char, { name } = {}) {
  if (!char?.params) return { ok: false, message: 'Select a character first.' };
  const pose = char.capturePose?.() || null;
  return {
    ok: true,
    document: {
      format: CHARACTER_FORMAT,
      version: CHARACTER_VERSION,
      name: name || char.params.name || 'Character',
      params: clonePlain(char.params),
      pose: pose ? clonePlain(pose) : null,
      rig: char.getRigDescriptor?.() || null,
    },
  };
}

export function validateCharacterDocument(doc) {
  const errors = [];
  if (!doc || doc.format !== CHARACTER_FORMAT) {
    return { ok: false, errors: ['This is not a TGG character document.'] };
  }
  if (!doc.params || typeof doc.params !== 'object' || Array.isArray(doc.params)) {
    errors.push('Character needs a params object.');
  }
  if (!doc.name && !doc.params?.name) errors.push('Character needs a name.');
  if (doc.pose != null) {
    if (typeof doc.pose !== 'object' || Array.isArray(doc.pose)) errors.push('Character pose must be an object.');
    else if (doc.pose.quat != null && (typeof doc.pose.quat !== 'object' || Array.isArray(doc.pose.quat))) {
      errors.push('Character pose quaternions must be an object keyed by bone.');
    }
  }
  if (doc.rig != null && !Array.isArray(doc.rig.bones) && typeof doc.rig !== 'object') {
    errors.push('Character rig descriptor is invalid.');
  }
  return { ok: errors.length === 0, errors };
}

/** Rebuild a live character with a fresh identity; the pose is reapplied. */
export function characterFromDocument(doc) {
  const check = validateCharacterDocument(doc);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors };
  const params = { ...clonePlain(doc.params), name: doc.name || doc.params.name };
  delete params.id;
  const char = createCharacter(params);
  if (doc.pose) char.applyPose(clonePlain(doc.pose));
  if (params.expression) char.setExpression(params.expression);
  return { ok: true, char, message: `Built “${char.params.name}” from a character document.` };
}
