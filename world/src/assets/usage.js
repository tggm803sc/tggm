/**
 * Asset usage references (W1-37). Library inserts record a small reference on
 * the project instead of scanning payloads, so a saved project can report which
 * shared assets it depends on even after those assets are renamed.
 */

const REF_TYPES = new Set(['object', 'clip', 'film']);

export function recordAssetUsage(refs, asset, { type = 'object', id, name } = {}) {
  if (!asset?.id || !REF_TYPES.has(type) || !id) return Array.isArray(refs) ? refs : [];
  const next = Array.isArray(refs) ? refs.slice() : [];
  const existing = next.find((entry) => entry.assetId === asset.id && entry.type === type && entry.id === id);
  if (existing) {
    existing.name = name || asset.name || existing.name;
    return next;
  }
  next.push({
    assetId: asset.id,
    kind: asset.kind || 'object',
    name: name || asset.name || 'Untitled asset',
    type,
    id,
    at: Date.now(),
  });
  return next;
}

export function forgetAssetUsage(refs, { assetId, type, id } = {}) {
  return (Array.isArray(refs) ? refs : []).filter(
    (entry) => !(entry.assetId === assetId && (!type || entry.type === type) && (!id || entry.id === id)),
  );
}

export function assetUsageReport(refs, assets = []) {
  const rows = new Map();
  (Array.isArray(assets) ? assets : []).forEach((asset) => {
    rows.set(asset.id, { assetId: asset.id, name: asset.name, kind: asset.kind, count: 0, references: [] });
  });
  (Array.isArray(refs) ? refs : []).forEach((entry) => {
    if (!entry?.assetId) return;
    if (!rows.has(entry.assetId)) {
      rows.set(entry.assetId, { assetId: entry.assetId, name: entry.name || 'Deleted asset', kind: entry.kind || 'object', count: 0, references: [] });
    }
    const row = rows.get(entry.assetId);
    row.count += 1;
    row.references.push({ type: entry.type, id: entry.id, name: entry.name });
  });
  return [...rows.values()].sort((a, b) => b.count - a.count || String(a.name).localeCompare(String(b.name)));
}

export function assetReferencesFor(refs, assetId) {
  return (Array.isArray(refs) ? refs : []).filter((entry) => entry.assetId === assetId);
}
