/**
 * Render budget policy: the decision half of adaptive quality.
 *
 * The engine already lowers resolution and draw distance when a sample window
 * is slow (`adaptiveQuality`). That is one lever, and it is the last one you
 * want to pull: dropping resolution to 60% costs sharpness on every surface at
 * once, while turning the shadow map down costs a soft contact shadow far from
 * the camera. This module owns the ordered ladder and the timing rules, in a
 * pure function of measured frame time, so the order is testable in Node
 * without a renderer.
 *
 * Two invariants that matter more than the ladder itself:
 *
 * - **Nothing steps down during warm-up.** The first two seconds of a scene
 *   include shader compilation, texture uploads and the first shadow render.
 *   Judging a profile on those frames is how a good PC profile ends up looking
 *   like the mobile one.
 * - **Nothing oscillates.** A step-up needs `sustainMs` of over-budget frames;
 *   a step-down needs `recoverMs` of frames under `HYSTERESIS` of budget. The
 *   gap between those bands is wider than the noise between two windows, so a
 *   scene sitting exactly on the line cannot bounce between two steps.
 */

/** The levers, in the order they are spent. Cheapest-looking loss first. */
export const LADDER_STEPS = Object.freeze(['shadows', 'ao', 'resolution', 'drawDistance', 'post']);

/** No decision is made in the first two seconds of a scene or a profile. */
export const WARMUP_MS = 2000;

/** How long the frame must stay over budget before one step is spent. */
export const SUSTAIN_MS = 1200;

/** How long the frame must stay comfortably under budget before one is returned. */
export const RECOVER_MS = 6000;

/** Recovery needs the frame at 85% of budget, not merely at budget. */
export const HYSTERESIS = 0.85;

/**
 * @param {object} [options]
 * @param {string} [options.profile] shipped quality profile id, for the stats
 * @param {number} [options.targetFps] the frame rate this profile promises
 * @param {boolean} [options.capped] whether the renderer deliberately limits its frame rate
 * @param {number} [options.warmupMs]
 * @param {number} [options.sustainMs]
 * @param {number} [options.recoverMs]
 * @param {number} [options.startedAt] clock at creation
 */
export function createRenderLadder({
  profile = 'pc-high',
  targetFps = 60,
  capped = false,
  warmupMs = WARMUP_MS,
  sustainMs = SUSTAIN_MS,
  recoverMs = RECOVER_MS,
  startedAt = 0,
} = {}) {
  let budgetMs = 1000 / Math.max(1, targetFps);
  let step = 0;
  let warmupUntil = startedAt + warmupMs;
  let overSince = null;
  let underSince = null;
  let changes = 0;
  let lastChangeAt = null;
  let lastReason = 'warmup';
  let samples = 0;
  let overSamples = 0;

  /** The lever currently spent, or null at full quality. */
  function current() {
    return step > 0 ? LADDER_STEPS[step - 1] : null;
  }

  /**
   * Feed one measured window.
   *
   * @param {object} sample
   * @param {number} sample.frameMs measured average frame time
   * @param {number} sample.now clock, milliseconds
   * @returns {{step:number, lever:string|null, changed:boolean, direction:'up'|'down'|'none', reason:string}}
   */
  function observe({ frameMs, now } = {}) {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || !Number.isFinite(now)) {
      overSince = null;
      underSince = null;
      lastReason = 'invalid sample';
      return { step, lever: current(), changed: false, direction: 'none', reason: lastReason };
    }
    samples += 1;
    const over = Number.isFinite(frameMs) && frameMs > budgetMs;
    if (over) overSamples += 1;

    if (!Number.isFinite(now) || now < warmupUntil) {
      lastReason = 'warmup';
      return { step, lever: current(), changed: false, direction: 'none', reason: lastReason };
    }

    if (over) {
      underSince = null;
      if (overSince === null) overSince = now;
      if (now - overSince >= sustainMs && step < LADDER_STEPS.length) {
        step += 1;
        changes += 1;
        lastChangeAt = now;
        lastReason = `over budget ${Math.round(frameMs)}ms for ${Math.round(now - overSince)}ms`;
        overSince = null;
        underSince = null;
        return { step, lever: current(), changed: true, direction: 'up', reason: lastReason };
      }
      lastReason = 'over budget, waiting';
      return { step, lever: current(), changed: false, direction: 'none', reason: lastReason };
    }

    overSince = null;
    // A capped renderer tops out near 90% of the engine's budget period.
    // Leave room for pacing jitter so reaching the cap can restore quality.
    const recoveryRatio = capped ? 0.93 : HYSTERESIS;
    if (frameMs <= budgetMs * recoveryRatio) {
      if (underSince === null) underSince = now;
      if (now - underSince >= recoverMs && step > 0) {
        step -= 1;
        changes += 1;
        lastChangeAt = now;
        lastReason = `under budget for ${Math.round(now - underSince)}ms`;
        underSince = null;
        overSince = null;
        return { step, lever: current(), changed: true, direction: 'down', reason: lastReason };
      }
      lastReason = 'under budget, recovering';
    } else {
      underSince = null;
      lastReason = 'inside the hysteresis band';
    }
    return { step, lever: current(), changed: false, direction: 'none', reason: lastReason };
  }

  /** A new scene or a new profile has a new warm-up and no spent steps. */
  function reset({ now = 0, nextProfile = profile, nextTargetFps = targetFps, nextCapped = capped } = {}) {
    profile = nextProfile;
    capped = nextCapped;
    targetFps = Number.isFinite(nextTargetFps) && nextTargetFps > 0 ? nextTargetFps : targetFps;
    budgetMs = 1000 / Math.max(1, targetFps);
    step = 0;
    warmupUntil = now + warmupMs;
    overSince = null;
    underSince = null;
    lastChangeAt = null;
    lastReason = 'warmup';
    changes = 0;
    samples = 0;
    overSamples = 0;
  }

  return {
    observe,
    reset,
    get step() {
      return step;
    },
    get lever() {
      return current();
    },
    get targetFps() {
      return targetFps;
    },
    get budgetMs() {
      return budgetMs;
    },
    get stats() {
      return {
        step,
        lever: current(),
        changes,
        lastChangeAt,
        reason: lastReason,
        samples,
        overSamples,
        budgetMs: Math.round(budgetMs * 100) / 100,
      };
    },
  };
}

/**
 * LOD distances for a profile, scaled with the draw distance it actually renders.
 * Level 0 is the full-detail mesh, each further level a cheaper stand-in.
 */
export const LOD_FRACTIONS = Object.freeze([0, 0.1, 0.25, 0.5]);

/** Distance thresholds for `count` LOD levels over `drawDistance` metres. */
export function lodDistancesFor(drawDistance = 220, count = LOD_FRACTIONS.length) {
  const far = Math.max(1, Number(drawDistance) || 1);
  return LOD_FRACTIONS.slice(0, Math.max(1, count)).map((f) => Math.round(f * far * 10) / 10);
}

/**
 * Which LOD level a distance falls into. Monotonic by construction: a greater
 * distance can never select a lower level than a nearer one.
 */
export function lodLevelFor(distance, { distances = lodDistancesFor(220) } = {}) {
  const d = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  let level = 0;
  for (let i = 1; i < distances.length; i += 1) {
    if (d >= distances[i]) level = i;
  }
  return level;
}

/**
 * Static meshes that share one material are draw calls waiting to be merged.
 *
 * Reports the groups worth looking at, largest first, and excludes anything
 * that cannot be merged safely (instanced meshes, skinned meshes, objects with
 * their own children, and anything the caller marks dynamic).
 */
export function summariseMergeCandidates(root, { limit = 8, minGroup = 3 } = {}) {
  if (!root || typeof root.traverse !== 'function') {
    return { groups: [], mergeable: 0, meshes: 0, instanced: 0, skinned: 0 };
  }
  const byMaterial = new Map();
  let meshes = 0;
  let instanced = 0;
  let skinned = 0;
  root.traverse((node) => {
    if (!node.isMesh) return;
    if (node.isInstancedMesh) {
      instanced += 1;
      return;
    }
    if (node.isSkinnedMesh) {
      skinned += 1;
      return;
    }
    if (node.children.length > 0 || node.userData?.dynamic) return;
    meshes += 1;
    const material = node.material;
    if (!material) return;
    const key = material.uuid || material.name || 'material';
    const entry = byMaterial.get(key) || { key, name: material.name || material.type || 'material', count: 0, triangles: 0 };
    entry.count += 1;
    const geometry = node.geometry;
    if (geometry) {
      const position = geometry.getAttribute?.('position');
      const index = geometry.getIndex?.();
      entry.triangles += Math.round((index ? index.count : position?.count || 0) / 3);
    }
    byMaterial.set(key, entry);
  });
  const groups = [...byMaterial.values()]
    .filter((entry) => entry.count >= minGroup)
    .sort((a, b) => b.count - a.count || b.triangles - a.triangles)
    .slice(0, limit);
  const mergeable = groups.reduce((sum, entry) => sum + entry.count, 0);
  return { groups, mergeable, meshes, instanced, skinned };
}

/** Percentile of a sample window, nearest-rank, 0 for an empty window. */
export function percentile(values, p) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[rank] * 10) / 10;
}

/**
 * The shape `renderBudget().report()` returns. Everything here is measured or
 * derived from a measurement; nothing is inferred from the profile label.
 */
export function buildRenderReport({
  graphics = {},
  ladder = null,
  frameSamples = [],
  mergeCandidates = { groups: [], mergeable: 0, meshes: 0, instanced: 0, skinned: 0 },
  profile = null,
  adaptiveScale = 1,
  software = null,
} = {}) {
  const stats = graphics.stats || {};
  const memory = graphics.memory || {};
  return {
    profile: profile || graphics.profile || null,
    label: graphics.label || null,
    draws: Number(stats.drawCalls) || 0,
    triangles: Number(stats.triangles) || 0,
    textures: Number(memory.textures) || 0,
    geometries: Number(memory.geometries) || 0,
    programs: Number(stats.programs) || 0,
    fps: Number(stats.fps) || 0,
    frameMs: Number(stats.frameMs) || 0,
    frameMsP50: percentile(frameSamples, 50),
    frameMsP95: percentile(frameSamples, 95),
    samples: frameSamples.length,
    step: ladder ? ladder.step : 0,
    lever: ladder ? ladder.lever : null,
    stepReason: ladder ? ladder.stats.reason : 'n/a',
    changes: ladder ? ladder.stats.changes : 0,
    adaptiveScale: Math.round((Number(adaptiveScale) || 1) * 100) / 100,
    shadows: !!graphics.shadows,
    ambientOcclusion: !!graphics.ambientOcclusion,
    mergeCandidates: mergeCandidates.groups,
    mergeableMeshes: mergeCandidates.mergeable,
    staticMeshes: mergeCandidates.meshes,
    instancedMeshes: mergeCandidates.instanced,
    skinnedMeshes: mergeCandidates.skinned,
    // The renderer string is the only honest way to say whether a number came
    // from a GPU at all. A software rasteriser is not device performance.
    software: software ?? softwareRendererFrom(graphics),
  };
}

/** Best-effort software-renderer detection from the WebGL debug string. */
export function softwareRendererFrom(graphics = {}) {
  const gl = graphics.renderer || graphics.webglRenderer || '';
  const text = String(gl).toLowerCase();
  if (!text) return null;
  if (text.includes('swiftshader') || text.includes('llvmpipe') || text.includes('software')) return true;
  return false;
}
