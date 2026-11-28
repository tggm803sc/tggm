/**
 * TGG Graphics Studio — the asset pipeline.
 *
 * import → inspect → optimize → export → validate → re-import
 *
 * The re-import is the honest step: the numbers the studio reports after
 * optimization are measured from the GLB it just wrote, not from the scene it
 * optimized in memory. If the export silently drops something, the diff says so.
 */
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { validateGLBBuffer } from '../assets/validate.js';
import { formatBytes, inspectObject } from './inspect.js';
import { optimizeAsset } from './optimize.js';
import { PROFILE_BUDGETS, applyMaterialPresets, budgetReport } from './presets.js';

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
