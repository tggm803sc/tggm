/**
 * GLB fallback report.
 *
 * glTF cannot represent custom shaders or point clouds, so the exporter
 * substitutes PBR materials or skips objects. This keeps that loss explicit in
 * the export result instead of only in a warning string.
 */

export function buildFallbackReport({ conversions = [], skipped = { shaderMeshes: [], points: [] }, terrainLayers = [], runtimePoints = [] } = {}) {
  const fallbacks = [
    ...conversions.map((entry) => ({
      type: 'shader-graph',
      object: entry.object,
      detail: `PBR fallback ${entry.color}, roughness ${entry.roughness}, metalness ${entry.metalness}${entry.opacity < 1 ? `, opacity ${entry.opacity}` : ''}`,
    })),
    ...(skipped.shaderMeshes || []).map((entry) => ({
      type: 'shader-material',
      object: entry.object,
      detail: `custom shader “${entry.material}” skipped`,
    })),
    ...(skipped.points || []).map((entry) => ({
      type: 'points',
      object: entry.object,
      detail: 'point geometry not exported',
    })),
    ...(runtimePoints || []).map((entry) => ({
      type: 'runtime-particles',
      object: entry.object,
      detail: 'recreated by the standalone game runtime',
    })),
    ...terrainLayers.map((entry) => ({
      type: 'terrain-layers',
      object: entry.object,
      detail: `${entry.dropped.length} layered terrain map${entry.dropped.length === 1 ? '' : 's'} (${entry.dropped.join(', ')}) not exported; GLB keeps ${entry.exported ? `the ${entry.exported} map as base colour` : 'a single base colour'}`,
    })),
  ];
  const summary = fallbacks.length
    ? `${fallbacks.length} export fallback${fallbacks.length === 1 ? '' : 's'}: ${fallbacks.map((entry) => `“${entry.object}” ${entry.detail}`).join('; ')}`
    : 'No GLB fallbacks.';
  return {
    total: fallbacks.length,
    converted: conversions.length,
    skipped: fallbacks.length - conversions.length,
    fallbacks,
    warnings: fallbacks.map((entry) => `“${entry.object}” ${entry.detail}.`),
    summary,
  };
}

export function formatFallbackReport(report) {
  if (!report?.total) return 'No GLB fallbacks.';
  const parts = [];
  if (report.converted) parts.push(`${report.converted} converted`);
  if (report.skipped) parts.push(`${report.skipped} skipped`);
  return `${report.total} GLB fallback${report.total === 1 ? '' : 's'} (${parts.join(', ')}).`;
}
