/**
 * TGG Graphics Studio — the asset pipeline.
 *
 * import → inspect → optimize → export → validate → re-import
 *
 * The re-import is the honest step: the numbers the studio reports after
 * optimization are measured from the GLB it just wrote, not from the scene it
 * optimized in memory. If the export silently drops something, the diff says so.
 */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { validateGLBBuffer } from '../assets/validate.js';
import { formatBytes, inspectObject } from './inspect.js';
import { optimizeAsset } from './optimize.js';
import { PROFILE_BUDGETS, applyMaterialPresets, budgetReport } from './presets.js';
import { sha256Hex } from './handoff.js';

export async function readGLB(buffer, { name = 'Asset' } = {}) {
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(buffer, '');
  return { name, scene: gltf.scene, animations: gltf.animations || [] };
}

export async function writeGLB(root, { animations = [] } = {}) {
  const exporter = new GLTFExporter();
  return exporter.parseAsync(root, { binary: true, animations });
}

function percentChange(before, after) {
  if (!before) return 0;
  return Math.round(((before - after) / before) * 1000) / 10;
}

/**
 * Run the full pipeline on a GLB buffer. Returns the source scene for preview,
 * the optimized buffer for download, and the measured before/after.
 */
export async function processGLB(buffer, { name = 'Asset', profile = 'pc', optimize = true, materialPresets = null } = {}) {
  if (!buffer) return { ok: false, name, profile, error: 'No GLB buffer was supplied.' };
  try {
    const source = await readGLB(buffer, { name });
    const before = inspectObject(source.scene, { bytes: buffer.byteLength, animations: source.animations });
    const optimized = optimize
      ? optimizeAsset(source.scene, { profile, name })
      : { root: source.scene, actions: [], textures: [], profile, label: PROFILE_BUDGETS[profile]?.label || profile };
    optimized.root.name = name;

    const actions = [...optimized.actions];
    if (materialPresets) {
      const applied = applyMaterialPresets(optimized.root, materialPresets);
      if (applied.length) {
        actions.push({
          id: 'material-presets',
          label: 'Applied TGG material presets',
          detail: applied.map((entry) => `${entry.material} → ${entry.label}`).join(', '),
          before: applied.length,
          after: applied.length,
        });
      }
    }

    const exported = await writeGLB(optimized.root, { animations: source.animations });
    const validation = validateGLBBuffer(exported);
    const reimported = await readGLB(exported, { name });
    const after = inspectObject(reimported.scene, { bytes: exported.byteLength, animations: reimported.animations });
    const budgets = budgetReport(after, profile);

    const diff = {
      triangles: { before: before.triangles, after: after.triangles, percent: percentChange(before.triangles, after.triangles) },
      drawCalls: { before: before.drawCalls, after: after.drawCalls, percent: percentChange(before.drawCalls, after.drawCalls) },
      bytes: { before: before.bytes, after: after.bytes, percent: percentChange(before.bytes, after.bytes) },
    };

    return {
      ok: validation.ok,
      name,
      profile,
      label: optimized.label,
      source: { scene: source.scene, animations: source.animations },
      optimizedScene: reimported.scene,
      before,
      after,
      actions,
      textures: optimized.textures,
      validation,
      budgets,
      diff,
      buffer: exported,
    };
  } catch (error) {
    return { ok: false, name, profile, error: error?.message || String(error) };
  }
}

/**
 * Export every level of a generated LOD chain, validate the bytes and re-import
 * them. The studio previews the re-imported scenes, so a level that loses its
 * UVs or its material on the way out shows up here instead of being assumed.
 */
export async function exportLODChain(chain, { animations = [] } = {}) {
  if (!chain?.levels?.length) return { ok: false, error: 'No LOD chain was supplied.', levels: [] };
  const levels = [];
  for (const level of chain.levels) {
    try {
      const buffer = await writeGLB(level.root, { animations });
      const validation = validateGLBBuffer(buffer);
      const reimported = await readGLB(buffer, { name: level.label });
      const stats = inspectObject(reimported.scene, { bytes: buffer.byteLength, animations: reimported.animations });
      levels.push({
        index: level.index,
        label: level.label,
        distance: level.distance,
        cell: level.cell,
        triangles: stats.triangles,
        drawCalls: stats.drawCalls,
        meshes: stats.meshes,
        maxTexture: stats.textures.maxSize,
        bytes: buffer.byteLength,
        sha256: await sha256Hex(new Uint8Array(buffer)),
        validation,
        ok: validation.ok,
        buffer,
        scene: reimported.scene,
      });
    } catch (error) {
      const message = error?.message || String(error);
      levels.push({
        index: level.index,
        label: level.label,
        distance: level.distance,
        cell: level.cell,
        triangles: 0,
        drawCalls: 0,
        maxTexture: 0,
        bytes: 0,
        validation: { ok: false, errors: [message] },
        ok: false,
        error: message,
      });
    }
  }
  return {
    ok: levels.every((level) => level.ok),
    profile: chain.profile,
    label: chain.label,
    preserved: chain.preserved,
    levels,
  };
}

/** Plain-text report, used by the studio panel and by scripts. */
export function processReport(result) {
  if (!result?.ok && result?.error) return [`${result.name || 'Asset'} — failed: ${result.error}`];
  const lines = [
    `${result.name} · ${result.label}`,
    `triangles ${result.diff.triangles.before} → ${result.diff.triangles.after} (${result.diff.triangles.percent}% less)`,
    `draw calls ${result.diff.drawCalls.before} → ${result.diff.drawCalls.after} (${result.diff.drawCalls.percent}% less)`,
    `file ${formatBytes(result.diff.bytes.before)} → ${formatBytes(result.diff.bytes.after)}`,
    ...result.actions.map((action) => `· ${action.label}: ${action.detail}`),
    result.validation.ok ? 'GLB validation: passed' : `GLB validation: ${result.validation.errors.join('; ')}`,
    result.budgets.ok
      ? `${result.budgets.label}: within budget`
      : `${result.budgets.label}: over budget on ${result.budgets.rows.filter((row) => !row.ok).map((row) => row.label).join(', ')}`,
  ];
  return lines;
}
