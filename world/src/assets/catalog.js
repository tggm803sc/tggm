/**
 * Library catalog filtering and thumbnail fallback (W1-28, W1-38).
 *
 * Filtering is pure so the catalog can switch tabs without another IndexedDB
 * read, and every asset has a readable glyph even when its thumbnail is absent
 * or fails to load.
 */
export const ASSET_GLYPHS = Object.freeze({
  character: '☺',
  object: '◇',
  prop: '❖',
  scan: '◎',
  pose: '◑',
  clip: '▶',
  film: '▤',
  video: '◉',
  hdri: '☀',
  game: '⬢',
  effect: '✦',
});

export function assetTags(asset) {
  const seen = new Set();
  return (asset?.tags || [])
    .map((tag) => String(tag || '').trim())
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function filterLibraryAssets(items, { query = '', kind = '', tag = '' } = {}) {
  const text = String(query || '').trim().toLowerCase();
  const wantedTag = String(tag || '').trim().toLowerCase();
  return (items || []).filter((asset) => {
    if (kind && asset.kind !== kind) return false;
    if (wantedTag && !assetTags(asset).some((entry) => entry.toLowerCase() === wantedTag)) return false;
    if (!text) return true;
    const haystack = [
      asset.name || '',
      asset.kind || '',
      asset.provenance?.source || '',
      asset.provenance?.projectName || '',
      ...assetTags(asset),
    ].join(' ');
    return haystack.toLowerCase().includes(text);
  });
}

export const LIBRARY_PAGE_SIZE = 8;

/** Clamp a catalog page and return the visible slice plus pager metadata. */
export function paginateLibraryAssets(items, { page = 1, pageSize = LIBRARY_PAGE_SIZE } = {}) {
  const list = Array.isArray(items) ? items : [];
  const size = Math.max(1, Math.trunc(Number(pageSize) || LIBRARY_PAGE_SIZE));
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(pages, Math.max(1, Math.trunc(Number(page) || 1)));
  const start = (current - 1) * size;
  const visible = list.slice(start, start + size);
  return {
    items: visible,
    page: current,
    pages,
    from: visible.length ? start + 1 : 0,
    to: start + visible.length,
  };
}

export const ASSET_SORTS = Object.freeze([
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'kind', label: 'Kind' },
]);

export function sortLibraryAssets(items, sort = 'newest') {
  const list = [...(items || [])];
  if (sort === 'oldest') return list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (sort === 'name') return list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  if (sort === 'kind') {
    return list.sort(
      (a, b) =>
        String(a.kind || '').localeCompare(String(b.kind || '')) ||
        String(a.name || '').localeCompare(String(b.name || '')),
    );
  }
  return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function assetTagOptions(items) {
  const tags = new Set();
  (items || []).forEach((asset) => assetTags(asset).forEach((tag) => tags.add(tag)));
  return [...tags].sort((a, b) => a.localeCompare(b));
}

export function thumbnailGlyph(asset, glyphs = ASSET_GLYPHS) {
  const kind = String(asset?.kind || '');
  if (glyphs[kind]) return glyphs[kind];
  const initial = String(asset?.name || '').trim().charAt(0).toUpperCase();
  return initial || '◇';
}
