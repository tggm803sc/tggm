/**
 * Auth-ready user-scoping contract (W4-22).
 *
 * Documents may name their owner without requiring an account yet. A scope id
 * is normalised to a stable token; the anonymous/local scope is explicit, and
 * ownership checks are pure so a host can adopt them before auth exists.
 */
export const USER_SCOPE_VERSION = 1;
export const ANONYMOUS_USER = 'local';

export function normaliseUserId(value) {
  if (value == null || value === '') return ANONYMOUS_USER;
  const id = String(value).trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id)) return null;
  return id;
}

export function scopedStorageKey(base, userId) {
  const id = normaliseUserId(userId);
  if (!id) return null;
  return `${String(base || 'tggcu')}:user:${id}`;
}

export function stampOwner(document, userId) {
  if (!document || typeof document !== 'object') return null;
  const id = normaliseUserId(userId);
  if (!id) return null;
  return { ...document, owner: { version: USER_SCOPE_VERSION, id } };
}

export function documentOwner(document) {
  return document?.owner?.version === USER_SCOPE_VERSION ? document.owner.id : null;
}

export function assertDocumentOwner(document, userId) {
  const owner = documentOwner(document);
  const id = normaliseUserId(userId);
  if (!id) return { ok: false, message: 'That user scope is not valid.' };
  if (!owner) return { ok: true, owner: id, adopted: true, message: 'Document has no owner yet; scope adopted.' };
  if (owner !== id) return { ok: false, owner, message: 'This document belongs to another user scope.' };
  return { ok: true, owner, adopted: false, message: 'Document belongs to this user scope.' };
}
