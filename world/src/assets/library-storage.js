/**
 * Library storage report (W1-32). The library lives in IndexedDB, so the
 * browser's origin estimate includes more than assets; report both the
 * computed library payload and the device quota instead of pretending the
 * whole origin is the library.
 */

const encoder = new TextEncoder();

export function formatBytes(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function valueBytes(value) {
  if (value == null) return 0;
  if (typeof value === 'string') return encoder.encode(value).byteLength;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return value.size || 0;
  if (value instanceof ArrayBuffer) return value.byteLength;
  if (ArrayBuffer.isView(value)) return value.byteLength;
  try {
    return encoder.encode(JSON.stringify(value)).byteLength;
  } catch {
    return 0;
  }
}

export function estimateAssetBytes(asset) {
  if (!asset) return 0;
  return (
    valueBytes(asset.id) +
    valueBytes(asset.kind) +
    valueBytes(asset.name) +
    valueBytes(asset.tags) +
    valueBytes(asset.provenance) +
    valueBytes(asset.payload) +
    valueBytes(asset.thumb)
  );
}

const defaultEstimate = () => globalThis.navigator?.storage?.estimate?.();

export async function libraryQuotaReport(items, { estimate = defaultEstimate } = {}) {
  const assets = Array.isArray(items) ? items : [];
  const bytes = assets.reduce((total, asset) => total + estimateAssetBytes(asset), 0);
  let usage = null;
  let quota = null;
  try {
    const result = typeof estimate === 'function' ? await estimate() : null;
    if (result && Number.isFinite(result.usage)) usage = result.usage;
    if (result && Number.isFinite(result.quota)) quota = result.quota;
  } catch {
    /* A blocked estimate is reported as unavailable, not as an error. */
  }
  const supported = usage !== null && quota !== null && quota > 0;
  return {
    count: assets.length,
    bytes,
    usage,
    quota,
    supported,
    percent: supported ? Math.min(100, (usage / quota) * 100) : null,
    label: supported
      ? `${formatBytes(bytes)} library · ${formatBytes(usage)} of ${formatBytes(quota)} device quota`
      : `${formatBytes(bytes)} library · device quota unavailable`,
  };
}
