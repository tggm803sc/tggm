/**
 * Import file-size guard (W1-23) and extension/MIME check (W1-24).
 *
 * Files are checked before any read or parse. Size limits are generous; the
 * extension/MIME check keeps executables and unknown documents out, while
 * tolerating browsers that report an empty or generic MIME type.
 */
export const IMPORT_LIMITS = Object.freeze({
  project: 16 * 1024 * 1024,
  library: 16 * 1024 * 1024,
  glb: 64 * 1024 * 1024,
  gltf: 64 * 1024 * 1024,
  obj: 32 * 1024 * 1024,
  image: 20 * 1024 * 1024,
  other: 32 * 1024 * 1024,
});

const EXTENSIONS = [
  ['.glb', 'glb'],
  ['.gltf', 'gltf'],
  ['.obj', 'obj'],
  ['.png', 'image'],
  ['.jpg', 'image'],
  ['.jpeg', 'image'],
  ['.webp', 'image'],
];

const MIME_BY_KIND = Object.freeze({
  glb: ['model/gltf-binary'],
  gltf: ['model/gltf+json', 'application/json'],
  obj: ['text/plain', 'model/obj'],
  image: ['image/png', 'image/jpeg', 'image/webp'],
  project: ['application/json', 'text/json'],
  library: ['application/json', 'text/json'],
});

const GENERIC_MIME = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

export function importKindForName(name, fallback = 'other') {
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.json')) return fallback === 'library' ? 'library' : 'project';
  return EXTENSIONS.find(([extension]) => lower.endsWith(extension))?.[1] || 'other';
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export function checkImportFile(file, { kind } = {}) {
  const name = String(file?.name || 'file');
  const size = Number(file?.size);
  if (!Number.isFinite(size) || size < 0) return { ok: false, message: `${name} has no readable size.` };
  const resolved = kind || importKindForName(name);
  if (resolved === 'other' || (!EXTENSIONS.some(([, entryKind]) => entryKind === resolved) && !['project', 'library'].includes(resolved))) {
    return { ok: false, kind: resolved, message: `${name} is not a supported import type.` };
  }
  const limit = IMPORT_LIMITS[resolved] ?? IMPORT_LIMITS.other;
  if (size > limit) {
    return {
      ok: false,
      kind: resolved,
      limit,
      message: `${name} is ${formatBytes(size)}; the import limit is ${formatBytes(limit)}.`,
    };
  }
  const type = String(file?.type || '').split(';')[0].trim().toLowerCase();
  const allowed = MIME_BY_KIND[resolved] || [];
  if (!GENERIC_MIME.has(type) && allowed.length && !allowed.includes(type)) {
    return {
      ok: false,
      kind: resolved,
      message: `${name} reports “${type}”, which does not match a ${resolved} import.`,
    };
  }
  return { ok: true, kind: resolved, limit, size };
}
