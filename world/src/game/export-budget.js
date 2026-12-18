/** Summarise a built game export and decide whether it may be downloaded. */
const MiB = 1024 * 1024;

export function gameExportBudget(result = {}) {
  const stats = result.validation?.stats || {};
  const texture = result.textureReport || {};
  return {
    meshes: stats.meshes || 0,
    triangles: stats.triangles || 0,
    textures: texture.count || stats.textures || 0,
    textureBytes: Number(texture.totalEncodedBytes) || 0,
    textureLimit: Number(texture.limits?.totalEncodedBytes) || 0,
    glbBytes:
      Number(result.glbBytes) ||
      Number(result.bytes) ||
      Number(result.data?.byteLength) ||
      Number(result.manifest?.scene?.glbBytes) ||
      0,
  };
}

export function formatGameBudget(budget = {}) {
  if (!budget.meshes && !budget.textures && !budget.glbBytes) return 'No export data yet.';
  const parts = [
    `${budget.meshes} mesh${budget.meshes === 1 ? '' : 'es'}`,
    `${Number(budget.triangles || 0).toLocaleString()} tris`,
  ];
  if (budget.textures) {
    const used = `${(budget.textureBytes / MiB).toFixed(1)} MB`;
    const limit = budget.textureLimit ? ` / ${(budget.textureLimit / MiB).toFixed(0)} MB` : '';
    parts.push(`${budget.textures} texture${budget.textures === 1 ? '' : 's'} (${used}${limit})`);
  }
  if (budget.glbBytes) parts.push(`${(budget.glbBytes / MiB).toFixed(2)} MB GLB`);
  return parts.join(' · ');
}

/** Validation errors and texture overruns block; warnings only need confirmation. */
export function gameExportGate(result = {}) {
  const blockers = [];
  if (result.ok === false) blockers.push(result.message || 'The game scene could not be exported.');
  if (result.validation?.ok === false) {
    blockers.push(...(result.validation.errors || ['The exported glTF failed validation.']));
  }
  if (result.textureReport?.ok === false) {
    blockers.push(...(result.textureReport.warnings || ['The GLB texture budget was exceeded.']));
  }
  return {
    allowed: blockers.length === 0,
    blockers: [...new Set(blockers)],
    warnings: [...(result.warnings || []), ...(result.textureReport?.warnings || [])],
    budget: gameExportBudget(result),
  };
}
