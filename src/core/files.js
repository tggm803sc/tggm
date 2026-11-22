/**
 * Filename hygiene for downloads.
 *
 * Exports are built from user-visible names (project names, asset names, model
 * file names), so a name can contain path separators, reserved device names or
 * characters that are illegal on common filesystems. Everything that reaches a
 * download goes through `sanitizeFilename` first.
 */

const INVALID_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g;
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

export function sanitizeFilename(input, { fallback = 'tgg-export', maxLength = 120 } = {}) {
  const raw = String(input ?? '').trim();
  // Keep only the last path segment: names are labels, never paths.
  const leaf = raw.split(/[\\/]/).filter(Boolean).pop() || '';
  let name = leaf
    .replace(INVALID_CHARS, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (!name) name = fallback;
  if (RESERVED_NAMES.test(name)) name = `_${name}`;
  if (name.length > maxLength) {
    const dot = name.lastIndexOf('.');
    const extension = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : '';
    const stem = name.slice(0, Math.max(1, maxLength - extension.length)).replace(/[.\s]+$/g, '') || fallback;
    name = `${stem}${extension}`;
  }
  return name;
}
