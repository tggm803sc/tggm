/**
 * Material preset audit (W2-01).
 *
 * A read-only report over the built-in PBR presets: labels, duplicate labels,
 * colour format, physically meaningful roughness/metalness and the pairing of
 * transparency/emission with their required companion fields.
 */
import { MATERIAL_PRESETS } from './materials.js';

const HEX = /^#[0-9a-f]{6}$/i;

export function auditMaterialPresets(presets = MATERIAL_PRESETS) {
  const entries = Object.entries(presets || {});
  const issues = [];
  const labels = new Map();
  const coverage = { total: entries.length, metal: 0, transparent: 0, emissive: 0 };
  entries.forEach(([id, preset]) => {
    const label = String(preset?.label || '').trim();
    if (!label) issues.push({ id, field: 'label', message: 'The preset has no label.' });
    else if (labels.has(label.toLocaleLowerCase())) {
      issues.push({ id, field: 'label', message: `The label “${label}” is used by ${labels.get(label.toLocaleLowerCase())}.` });
    } else labels.set(label.toLocaleLowerCase(), id);
    if (!HEX.test(String(preset?.color || ''))) issues.push({ id, field: 'color', message: 'The base colour is not #rrggbb.' });
    if (!Number.isFinite(preset?.roughness) || preset.roughness < 0 || preset.roughness > 1) {
      issues.push({ id, field: 'roughness', message: 'Roughness must be between 0 and 1.' });
    }
    if (!Number.isFinite(preset?.metalness) || preset.metalness < 0 || preset.metalness > 1) {
      issues.push({ id, field: 'metalness', message: 'Metalness must be between 0 and 1.' });
    }
    if (preset?.transparent && !(Number(preset.opacity) >= 0 && Number(preset.opacity) < 1)) {
      issues.push({ id, field: 'opacity', message: 'Transparent presets need an opacity below 1.' });
    }
    if (preset?.emissive) {
      if (!HEX.test(String(preset.emissive))) issues.push({ id, field: 'emissive', message: 'The emissive colour is not #rrggbb.' });
      if (!Number.isFinite(preset.emissiveIntensity) || preset.emissiveIntensity <= 0) {
        issues.push({ id, field: 'emissiveIntensity', message: 'Emissive presets need a positive intensity.' });
      }
    }
    if (preset?.metalness >= 0.8) coverage.metal += 1;
    if (preset?.transparent) coverage.transparent += 1;
    if (preset?.emissive) coverage.emissive += 1;
  });
  return {
    ok: issues.length === 0,
    status: issues.length === 0 ? 'ok' : 'review',
    ids: entries.map(([id]) => id),
    coverage,
    issues,
  };
}
