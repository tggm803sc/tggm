/**
 * Scene complexity budgets (W2-50).
 *
 * Counts come from the live graph, never from a template estimate, and grading
 * is a pure function so every preset can be tested without a renderer. A preset
 * is a named set of content limits for triangles, meshes, lights and textures;
 * `auto` follows the active render profile. Draw-call headroom is not a preset
 * limit — it belongs to the render profile in `core/draw-budget.js`, which is
 * the single source the draw meter also reads, so one frame can never show two
 * different draw-call ceilings.
 */
import { app, savePrefs } from '../core/state.js';
import { drawCallBudget } from '../core/draw-budget.js';
import { currentRenderProfile } from './render-profiles.js';
import { sceneDrawReport } from './draw-budget.js';
import { view } from '../core/scene.js';

export const COMPLEXITY_PRESETS = Object.freeze({
  showcase: {
    label: 'Showcase',
    limits: { triangles: 1_500_000, meshes: 1200, lights: 24, textures: 300 },
  },
  production: {
    label: 'Production',
    limits: { triangles: 800_000, meshes: 700, lights: 16, textures: 180 },
  },
  mobile: {
    label: 'Mobile',
    limits: { triangles: 220_000, meshes: 300, lights: 8, textures: 80 },
  },
  draft: {
    label: 'Draft preview',
    limits: { triangles: 120_000, meshes: 150, lights: 6, textures: 48 },
  },
});

/** Which preset `auto` picks for each render profile. */
export const COMPLEXITY_PROFILE_PRESETS = Object.freeze({
  desktop: 'showcase',
  balanced: 'production',
  mobile: 'mobile',
  cinematic: 'showcase',
  battery: 'draft',
});

const METRIC_LABELS = Object.freeze({
  triangles: 'Triangles',
  meshes: 'Meshes',
  lights: 'Lights',
  textures: 'Textures',
  drawCalls: 'Draw calls',
});

const format = (value) => value.toLocaleString('en-US');
const levelFor = (ratio) => (ratio > 1 ? 'over' : ratio > 0.7 ? 'near' : 'ok');

export function resolveComplexityPreset(name = 'auto', profile = currentRenderProfile().id) {
  const id = COMPLEXITY_PRESETS[name] ? name : COMPLEXITY_PROFILE_PRESETS[profile] || 'showcase';
  return { id, ...COMPLEXITY_PRESETS[id] };
}

/**
 * Grade measured counts against a preset. Every metric is reported, and the
 * overall level is the worst one, so a scene is never "ok" because the average
 * looks fine.
 */
export function gradeComplexity(counts = {}, { preset = 'auto', profile } = {}) {
  const resolvedProfile = profile || currentRenderProfile().id;
  const active = resolveComplexityPreset(preset, resolvedProfile);
  const limits = { ...active.limits, drawCalls: drawCallBudget(resolvedProfile) };
  const metrics = {};
  let ratio = 0;
  Object.entries(METRIC_LABELS).forEach(([key, label]) => {
    const limit = limits[key];
    // An unmeasured metric (draw calls without a renderer) is omitted rather
    // than reported as a passing zero.
    if (!limit || counts[key] == null) return;
    const value = Math.max(0, Math.round(Number(counts[key]) || 0));
    const used = value / limit;
    ratio = Math.max(ratio, used);
    metrics[key] = {
      label,
      value,
      limit,
      ratio: Math.round(used * 100) / 100,
      level: levelFor(used),
    };
  });
  const warnings = Object.values(metrics)
    .filter((metric) => metric.level !== 'ok')
    .map((metric) => {
      const budget = metric.label === 'Draw calls' ? `${resolvedProfile} draw` : active.label;
      return `${metric.label} ${metric.level === 'over' ? 'exceed' : 'are near'} the ${budget} budget (${format(metric.value)}/${format(metric.limit)}).`;
    });
  return {
    preset: active.id,
    presetLabel: active.label,
    profile: resolvedProfile,
    limits,
    metrics,
    ratio: Math.round(ratio * 100) / 100,
    level: levelFor(ratio),
    warnings,
  };
}

/** Measured geometry/light/texture counts for the live world. */
function sceneCounts() {
  let triangles = 0;
  let meshes = 0;
  let lights = 0;
  const textureSet = new Set();
  view.world?.traverse((object) => {
    if (object.isLight) lights += 1;
    if (!object.isMesh || !object.geometry) return;
    meshes += 1;
    const index = object.geometry.index;
    triangles += index ? index.count / 3 : (object.geometry.attributes.position?.count || 0) / 3;
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    materials.forEach((material) => {
      Object.values(material || {}).forEach((value) => {
        if (value?.isTexture && !textureSet.has(value.uuid)) {
          textureSet.add(value.uuid);
        }
      });
    });
  });
  return { triangles: Math.round(triangles), meshes, lights, textures: textureSet.size };
}

/** Live report for the active preset; draw calls join only with a renderer. */
export function sceneComplexity({ preset = app.settings.complexityPreset || 'auto' } = {}) {
  const counts = sceneCounts();
  const draws = sceneDrawReport();
  return {
    ...counts,
    ...gradeComplexity({ ...counts, ...(draws.supported ? { drawCalls: draws.calls } : {}) }, { preset }),
  };
}

/** Persist the preset choice; anything unknown falls back to `auto`. */
export function setComplexityPreset(name = 'auto') {
  app.settings.complexityPreset = COMPLEXITY_PRESETS[name] ? name : 'auto';
  savePrefs();
  return resolveComplexityPreset(app.settings.complexityPreset);
}
