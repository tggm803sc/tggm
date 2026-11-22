/**
 * Texture compression hints.
 *
 * The studio keeps textures as PNG/WebP data URLs, which the GPU stores as
 * RGBA8. Shipping a scan, a baked atlas or a phone build benefits from block
 * compression; this module says which format to use for the active profile and
 * how much memory that saves. It only advises: no image is transcoded here.
 */

const S3TC = Object.freeze({ format: 's3tc', label: 'S3TC / DXT', opaqueBpp: 0.5, alphaBpp: 1 });
const ASTC = Object.freeze({ format: 'astc', label: 'ASTC 4×4', opaqueBpp: 1, alphaBpp: 1 });

export const COMPRESSION_TARGETS = Object.freeze({
  desktop: S3TC,
  balanced: S3TC,
  cinematic: S3TC,
  mobile: ASTC,
  battery: ASTC,
});

export function compressionTarget(profile = 'desktop') {
  return COMPRESSION_TARGETS[profile] || COMPRESSION_TARGETS.desktop;
}

const round = (value, places = 3) => Math.round(Number(value) * 10 ** places) / 10 ** places;

/** One texture's recommendation, memory estimate and portability warnings. */
export function textureCompressionHint({ width, height, mime, alpha = false, profile = 'desktop' } = {}) {
  const target = compressionTarget(profile);
  const w = Number(width) > 0 ? Math.floor(Number(width)) : 0;
  const h = Number(height) > 0 ? Math.floor(Number(height)) : 0;
  const known = w > 0 && h > 0;
  const pixels = known ? w * h : 0;
  const bpp = alpha ? target.alphaBpp : target.opaqueBpp;
  const uncompressedBytes = known ? pixels * 4 : 0;
  const compressedBytes = known ? Math.ceil(pixels * bpp) : 0;
  const warnings = [];
  if (!known) warnings.push('Texture dimensions are unknown; compress after the image loads.');
  if (known && ((w & (w - 1)) !== 0 || (h & (h - 1)) !== 0)) {
    warnings.push('Non-power-of-two textures are not accepted by every compressed format.');
  }
  if (known && Math.max(w, h) > 2048) warnings.push('Over 2048 px; downsample before compressing.');
  return {
    format: target.format,
    label: target.label,
    variant: alpha ? 'alpha' : 'opaque',
    profile,
    width: w || null,
    height: h || null,
    mime: mime || null,
    alpha: !!alpha,
    uncompressedBytes,
    compressedBytes,
    savedBytes: Math.max(0, uncompressedBytes - compressedBytes),
    savings: uncompressedBytes ? round(1 - compressedBytes / uncompressedBytes) : 0,
    warnings,
  };
}

/** Aggregate hints for `textureMemoryReport().slots` (or equivalent entries). */
export function textureCompressionReport(slots = [], { profile = 'desktop' } = {}) {
  const entries = (Array.isArray(slots) ? slots : []).map((slot) =>
    textureCompressionHint({
      width: slot.width,
      height: slot.height,
      mime: slot.mime,
      alpha: slot.slot === 'alphaMap' || slot.alpha === true,
      profile,
    }),
  );
  const target = compressionTarget(profile);
  const totalUncompressedBytes = entries.reduce((sum, entry) => sum + entry.uncompressedBytes, 0);
  const totalCompressedBytes = entries.reduce((sum, entry) => sum + entry.compressedBytes, 0);
  return {
    profile,
    format: target.format,
    label: target.label,
    count: entries.length,
    slots: entries,
    totalUncompressedBytes,
    totalCompressedBytes,
    savedBytes: Math.max(0, totalUncompressedBytes - totalCompressedBytes),
    savings: totalUncompressedBytes ? round(1 - totalCompressedBytes / totalUncompressedBytes) : 0,
    warnings: [...new Set(entries.flatMap((entry) => entry.warnings))],
  };
}

export function formatCompressionReport(report) {
  if (!report?.count) return 'No textures to compress.';
  return `${report.count} texture${report.count === 1 ? '' : 's'} · ${report.label} saves ${Math.round(report.savings * 100)}% VRAM (${Math.round(report.savedBytes / 1024)} KiB)`;
}
