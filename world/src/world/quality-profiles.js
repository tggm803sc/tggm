/**
 * Visual quality profiles.
 *
 * Four budgets — PC Ultra, PC High, Mobile Balanced, Mobile Low — expressed as
 * plain data so the renderer, the asset streamer, the particle systems and the
 * tests all read the same numbers. No three.js import and no DOM access here,
 * so this module can be evaluated headless.
 *
 * `COST_DIRECTION` says which way a field gets cheaper. Without it a "strictly
 * cheaper" test cannot be written honestly: a 4096 shadow map is more expensive
 * than a 512 one, but an LOD bias of 2 is more expensive than 0.6 too, while an
 * instancing threshold of 8 is cheaper than 64.
 */

export const QUALITY_PROFILES = Object.freeze({
  'pc-ultra': Object.freeze({
    name: 'pc-ultra',
    shadowMapSize: 4096,
    shadowDistance: 220,
    pixelRatioCap: 2,
    drawDistance: 900,
    lodBias: 2,
    maxDynamicLights: 8,
    particleBudget: 4000,
    anisotropy: 16,
    instancingThreshold: 64,
    streamedAssetBudgetMb: 512,
    antialias: true,
    postProcessing: true,
    reflections: true,
    skinnedCharacterDetail: 3,
    crowdRadius: 90,
  }),
  'pc-high': Object.freeze({
    name: 'pc-high',
    shadowMapSize: 2048,
    shadowDistance: 160,
    pixelRatioCap: 1.75,
    drawDistance: 650,
    lodBias: 1.4,
    maxDynamicLights: 5,
    particleBudget: 2200,
    anisotropy: 8,
    instancingThreshold: 40,
    streamedAssetBudgetMb: 320,
    antialias: true,
    postProcessing: true,
    reflections: true,
    skinnedCharacterDetail: 2,
    crowdRadius: 65,
  }),
  'mobile-balanced': Object.freeze({
    name: 'mobile-balanced',
    shadowMapSize: 1024,
    shadowDistance: 90,
    pixelRatioCap: 1.5,
    drawDistance: 320,
    lodBias: 1,
    maxDynamicLights: 3,
    particleBudget: 900,
    anisotropy: 4,
    instancingThreshold: 20,
    streamedAssetBudgetMb: 160,
    antialias: true,
    postProcessing: false,
    reflections: false,
    skinnedCharacterDetail: 1,
    crowdRadius: 35,
  }),
  'mobile-low': Object.freeze({
    name: 'mobile-low',
    shadowMapSize: 512,
    shadowDistance: 50,
    pixelRatioCap: 1,
    drawDistance: 180,
    lodBias: 0.6,
    maxDynamicLights: 1,
    particleBudget: 350,
    anisotropy: 1,
    instancingThreshold: 8,
    streamedAssetBudgetMb: 96,
    antialias: false,
    postProcessing: false,
    reflections: false,
    skinnedCharacterDetail: 0,
    crowdRadius: 20,
  }),
});

/** Round trip order: each profile must be strictly cheaper than the one before. */
export const QUALITY_ORDER = Object.freeze(['pc-ultra', 'pc-high', 'mobile-balanced', 'mobile-low']);

/**
 * 'higher' means a larger value costs more; 'lower' means the opposite.
 * Every numeric budget field must appear here or the profile test fails.
 */
export const COST_DIRECTION = Object.freeze({
  shadowMapSize: 'higher',
  shadowDistance: 'higher',
  pixelRatioCap: 'higher',
  drawDistance: 'higher',
  lodBias: 'higher',
  maxDynamicLights: 'higher',
  particleBudget: 'higher',
  anisotropy: 'higher',
  // Instance count at or above which a mesh is instanced. A *lower* threshold
  // instances more aggressively, so a cheaper profile carries a smaller one.
  instancingThreshold: 'higher',
  streamedAssetBudgetMb: 'higher',
  skinnedCharacterDetail: 'higher',
  crowdRadius: 'higher',
});

const WEAK_RENDERERS = [
  /mali-?[gt]?\s*(4|5|6|7|8)\d/i,
  /powervr/i,
  /intel\s*(hd|uhd)\s*graphics/i,
  /swiftshader/i,
];

const STRONG_RENDERERS = [
  /rtx\s*(20|30|40|50)/i,
  /radeon\s*rx\s*(5|6|7|9)\d\d\d/i,
  /apple\s*m[1-9]/i,
  /geforce\s*(gtx\s*1[06]|gtx\s*20|rtx)/i,
  /arc\s*a\d/i,
];

function isWeakRenderer(renderer) {
  // Adreno model numbers are three digits and the "(TM)" suffix sits between
  // the name and the number; matching the name alone missed every Adreno.
  const adreno = /adreno\s*(?:\(tm\)\s*)?(\d{3})/i.exec(renderer);
  if (adreno && Number(adreno[1]) < 700) return true;
  return WEAK_RENDERERS.some((pattern) => pattern.test(renderer));
}

function isStrongRenderer(renderer) {
  return STRONG_RENDERERS.some((pattern) => pattern.test(renderer));
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Pick a profile from capability hints. Every hint is optional; missing or
 * nonsensical values fall back to the safe desktop profile rather than throwing.
 */
export function detectQualityProfile(hints = {}) {
  const renderer = String(hints.renderer ?? '');
  const coarsePointer = Boolean(hints.coarsePointer);
  const touchPoints = num(hints.maxTouchPoints);
  const width = num(hints.viewportWidth, 1280);
  const memory = num(hints.deviceMemory, 0);
  const cores = num(hints.hardwareConcurrency, 0);

  const phoneSized = width > 0 && width <= 900;
  const handheld = coarsePointer && (touchPoints > 0 || phoneSized) && phoneSized;

  if (handheld) {
    const weak = isWeakRenderer(renderer) || (memory > 0 && memory <= 4) || (cores > 0 && cores <= 4);
    return weak ? 'mobile-low' : 'mobile-balanced';
  }

  // A coarse pointer on a wide viewport is a touch laptop or tablet: keep the
  // desktop budget unless the renderer itself is weak.
  if (isWeakRenderer(renderer)) return 'mobile-balanced';
  if (isStrongRenderer(renderer)) return 'pc-ultra';
  if (memory >= 16 && cores >= 8) return 'pc-ultra';
  return 'pc-high';
}

/** Resolve the profile in use: an explicit valid override always wins. */
export function resolveQualityProfile(hints = {}, override = null) {
  if (typeof override === 'string' && QUALITY_PROFILES[override]) {
    return { profile: QUALITY_PROFILES[override], source: 'override', reason: `override:${override}` };
  }
  const detected = detectQualityProfile(hints);
  const reason = override
    ? `unknown override "${override}" ignored`
    : `detected from ${hints.renderer ? 'renderer' : 'capability hints'}`;
  return { profile: QUALITY_PROFILES[detected], source: 'detected', reason };
}

/** Read the hints this module understands from a browser `navigator`-like object. */
export function hintsFromEnvironment(environment = {}) {
  const nav = environment.navigator || environment;
  const renderer = typeof environment.renderer === 'string' ? environment.renderer : '';
  return {
    renderer,
    deviceMemory: num(nav.deviceMemory),
    maxTouchPoints: num(nav.maxTouchPoints),
    hardwareConcurrency: num(nav.hardwareConcurrency),
    coarsePointer: Boolean(environment.coarsePointer ?? nav.coarsePointer),
    viewportWidth: num(environment.viewportWidth ?? nav.viewportWidth ?? environment.innerWidth, 0),
    viewportHeight: num(environment.viewportHeight ?? nav.viewportHeight ?? environment.innerHeight, 0),
  };
}

/** True when every field of a profile is a finite number or a boolean. */
export function isWellFormedProfile(profile) {
  return Object.entries(profile).every(([key, value]) => {
    if (key === 'name') return typeof value === 'string' && value.length > 0;
    return typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));
  });
}
