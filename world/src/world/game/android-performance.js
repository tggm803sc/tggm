/**
 * TGG Android Performance — device-specific tuning.
 *
 * Detects weak mobile GPUs (Adreno <700, Mali G-5xx and below, PowerVR,
 * Intel HD/UHD, SwiftShader) and applies an aggressive performance contract:
 * lower texture resolution, smaller shadow maps, tighter draw distance,
 * disabled post-processing, reduced particle and crowd budgets. Every value is
 * measured against the shipped quality profiles so Android never ships above
 * its ceiling.
 *
 * Pure data + detection: no renderer, no DOM, testable in Node.
 */

import { detectQualityProfile, hintsFromEnvironment, QUALITY_PROFILES } from '../quality-profiles.js';

/** GPU family prefixes that indicate a weak mobile GPU. */
const WEAK_GPU_FAMILIES = [
  /adreno\s*(?:\(tm\)\s*)?(3\d\d|[456]\d\d)/i,   // Adreno 300-699
  /mali-?[gt]?\s*[345]\d\d/i,                    // Mali-G31/G51/G52 etc.
  /powervr\s*rogue\s*ge[89]\d\d/i,               // PowerVR GE8xxx/GE9xxx
  /intel\s*(hd|uhd)\s*graphics/i,
  /swiftshader/i,
  /llvmpipe/i,
  /softpipe/i,
  /vmware/i,
  /virtualbox/i,
];

/** Strong desktop GPUs that get the full contract. */
const STRONG_GPU_FAMILIES = [
  /rtx\s*(20|30|40|50)/i,
  /radeon\s*rx\s*(5|6|7|9)\d\d\d/i,
  /apple\s*m[1-9]/i,
  /geforce\s*(gtx\s*1[06]|gtx\s*20|rtx)/i,
  /arc\s*a\d/i,
];

function matchAny(patterns, text) {
  return patterns.some((p) => p.test(text));
}

export function isWeakGpu(rendererString) {
  if (!rendererString) return false;
  const text = String(rendererString);
  if (matchAny(STRONG_GPU_FAMILIES, text)) return false;
  return matchAny(WEAK_GPU_FAMILIES, text);
}

/**
 * Detect whether this device is a lower-end Android phone that needs the
 * performance contract. Returns a profile id and the reasons why.
 */
export function detectAndroidProfile(hints = {}) {
  const detected = detectQualityProfile(hints);
  // detectQualityProfile returns a profile id string (e.g. 'mobile-low');
  // resolve it to the actual profile object for the Android contract.
  const profileId = typeof detected === 'string' ? detected : detected?.profile;
  const profile = QUALITY_PROFILES[profileId];
  const reasons = [typeof detected === 'string' ? 'detected' : detected?.reason];

  const renderer = String(hints.renderer || '');
  const memory = Number(hints.deviceMemory) || 0;
  const cores = Number(hints.hardwareConcurrency) || 0;
  const viewportWidth = Number(hints.viewportWidth) || 0;

  if (isWeakGpu(renderer)) reasons.push('weak GPU: ' + renderer);
  if (memory > 0 && memory <= 3) reasons.push('low RAM: ' + memory + ' GB');
  if (cores > 0 && cores <= 4) reasons.push('few cores: ' + cores);
  if (viewportWidth > 0 && viewportWidth <= 720) reasons.push('small viewport: ' + viewportWidth + 'px');

  return { profile, source: 'detected', reasons, weakGpu: isWeakGpu(renderer) };
}

/**
 * The Android performance contract: overrides applied to any quality profile
 * when running on a weak mobile device. These make the profile strictly
 * cheaper than it already is, so 30 FPS is a real target not a claim.
 */
export const ANDROID_CONTRACT = Object.freeze({
  'mobile-low': {
    // 0.75 × the profile's 0.7 renderScale put a 412 px phone viewport into a
    // 216 px buffer and upscaled it to a 1080p panel: the soft, aliased look
    // Android reported. The cap no longer throws away device pixels; the
    // adaptive path is what spends resolution when frames run slow.
    pixelRatioCap: 1.25,
    shadowMapSize: 256,
    drawDistance: 120,
    shadowDistance: 40,
    particleBudget: 200,
    maxDynamicLights: 1,
    anisotropy: 1,
    postProcessing: false,
    reflections: false,
    ao: false,
    bloom: 0,
    instancingThreshold: 4,
    skinnedCharacterDetail: 0,
    crowdRadius: 15,
    renderScaleFloor: 0.9,
  },
  'mobile-balanced': {
    pixelRatioCap: 1.0,
    renderScaleFloor: 0.95,
    shadowMapSize: 512,
    drawDistance: 200,
    shadowDistance: 60,
    particleBudget: 450,
    maxDynamicLights: 2,
    anisotropy: 2,
    postProcessing: false,
    reflections: false,
    ao: false,
    bloom: 0.08,
    instancingThreshold: 12,
    skinnedCharacterDetail: 0,
    crowdRadius: 25,
  },
});

/**
 * Apply the Android contract to a quality profile, returning a new profile
 * object. The original is never mutated.
 */
export function applyAndroidContract(profile, isWeak) {
  if (!isWeak) return profile;
  // The contract is keyed by quality-profile id. A profile that also carried a
  // display `name` used to win the lookup, miss every key and come back
  // uncapped, so a weak phone kept the desktop cost after a profile switch.
  const byId = ({ mobile: 'mobile-balanced', performance: 'mobile-low' }[profile.id] ?? profile.id);
  const key = ANDROID_CONTRACT[byId] ? byId : profile.name;
  const contract = ANDROID_CONTRACT[key];
  if (!contract) return profile;
  if (!profile.id) return Object.freeze({ ...profile, ...contract, name: key + '-android' });
  return {
    ...profile,
    pixelRatio: Math.min(profile.pixelRatio, contract.pixelRatioCap),
    // A phone must draw at least most of one device pixel per CSS pixel. The
    // old pair rendered at 0.525; this floor keeps the picture sharp and lets
    // the frame-rate ladder spend everything else before it spends sharpness.
    renderScale: contract.renderScaleFloor ? Math.max(profile.renderScale || 1, contract.renderScaleFloor) : profile.renderScale,
    shadowMapSize: Math.min(profile.shadowMapSize, contract.shadowMapSize),
    shadowExtent: Math.min(profile.shadowExtent, contract.shadowDistance),
    drawDistance: Math.min(profile.drawDistance, contract.drawDistance),
    dynamicLights: Math.min(profile.dynamicLights, contract.maxDynamicLights),
    anisotropy: Math.min(profile.anisotropy, contract.anisotropy),
    post: contract.postProcessing,
    reflections: contract.reflections,
    ao: contract.ao,
    bloom: 0,
  };
}

/**
 * Texture resolution tier for a profile. Canvas textures are re-rasterised at
 * this size on mobile so a 512px sign never uploads as 1024+.
 */
export function textureResolutionFor(profile) {
  const map = Object.freeze({
    'pc-ultra': 1024,
    'pc-high': 768,
    'mobile-balanced': 512,
    'mobile-low': 256,
  });
  return map[profile.name || profile.id] ?? (profile.id === 'performance' ? 256 : 512);
}

/** Shadow map size for a profile (contract already applied). */
export function shadowMapSizeFor(profile) {
  return profile.shadowMapSize || 512;
}

/** Whether post-processing is enabled for a profile. */
export function postProcessingFor(profile) {
  return Boolean(profile.postProcessing);
}

/** Whether reflections are enabled for a profile. */
export function reflectionsFor(profile) {
  return Boolean(profile.reflections);
}

/** Ambient occlusion enabled for a profile. */
export function ambientOcclusionFor(profile) {
  return Boolean(profile.ao);
}

/**
 * Draw-call budgets per scene.
 *
 * A phone loses frames to draw calls before it loses them to triangles: each
 * call is a state change on the driver. These caps are the number of calls a
 * scene may submit on a phone before the ladder starts spending quality, and
 * the larger figure the desktop path is allowed. The sample that started this
 * work measured 81 calls in a Chester street and 289 in the district at the
 * end of a long walk, so the apartment and city rows are the ones doing work.
 */
export const DRAW_CALL_BUDGETS = Object.freeze({
  'scene-apartments': { mobile: 140, desktop: 340 },
  'scene-family-home': { mobile: 140, desktop: 340 },
  'scene-neighborhood': { mobile: 190, desktop: 440 },
  'scene-district': { mobile: 230, desktop: 540 },
  'scene-corridor': { mobile: 170, desktop: 420 },
  'scene-airport': { mobile: 190, desktop: 440 },
  'scene-wild-kingdom': { mobile: 170, desktop: 420 },
  default: { mobile: 190, desktop: 440 },
});

/** The call ceiling for one scene on one profile. */
export function drawCallBudgetFor(sceneId, profile = {}) {
  const row = DRAW_CALL_BUDGETS[sceneId] || DRAW_CALL_BUDGETS.default;
  const mobile = profile?.mobile === true || profile?.id === 'mobile' || profile?.name === 'mobile-balanced' || profile?.name === 'mobile-low';
  return mobile ? row.mobile : row.desktop;
}

/**
 * The order the renderer spends quality when a scene is over its call budget.
 * Resolution comes last: the sharpness floor is the one thing a phone keeps.
 *
 * Every lever here changes the frame that is being drawn now. `propDensity`
 * is deliberately absent: scene builders read it while they build, so
 * lowering it later would only affect the next scene, not this one.
 */
export const DRAW_CALL_LEVERS = Object.freeze(['shadowMapSize', 'post', 'drawDistance', 'renderScale']);

/**
 * Choose the next lever for a scene that is over its draw-call budget.
 *
 * Pure: `spent` is the list of levers already spent, and the result names the
 * next one with the value to apply. Once every lever is spent the scene stops
 * stepping instead of degrading to nothing. `renderScale` never goes below the
 * contract floor (0.75), so a phone keeps at least a nearly one-to-one buffer,
 * and `distanceScale` never below 0.6, so the street ahead stays visible.
 */
export function drawCallPolicy({
  sceneId = 'default',
  calls = 0,
  profile = {},
  spent = [],
  shadowMapSize = 512,
  post = false,
  distanceScale = 1,
  renderScale = 1,
  renderScaleFloor = 0.75,
} = {}) {
  const budget = drawCallBudgetFor(sceneId, profile);
  const count = Number(calls) || 0;
  const over = count > budget;
  const done = new Set(Array.isArray(spent) ? spent : []);
  const lever = over ? DRAW_CALL_LEVERS.find((name) => !done.has(name)) || null : null;
  const next = {
    over,
    budget,
    calls: count,
    lever,
    shadowMapSize,
    post,
    distanceScale,
    renderScale,
    exhausted: over && lever === null,
  };
  if (lever === 'shadowMapSize') next.shadowMapSize = Math.max(256, Math.floor(shadowMapSize / 2));
  if (lever === 'post') next.post = false;
  if (lever === 'drawDistance') next.distanceScale = Math.max(0.6, Math.round(distanceScale * 0.8 * 100) / 100);
  if (lever === 'renderScale') next.renderScale = Math.max(renderScaleFloor, Math.round(renderScale * 0.9 * 100) / 100);
  return next;
}

/**
 * Weather-overlay hysteresis.
 *
 * The rain overlay is a second full-screen pass. Turning it on and off at one
 * threshold makes it flicker on a phone that sits near the line, so the overlay
 * goes off above `offAboveMs` and only comes back below `onBelowMs`.
 */
export const WEATHER_OVERLAY_POLICY = Object.freeze({
  mobile: { offAboveMs: 28, onBelowMs: 18 },
  desktop: { offAboveMs: 45, onBelowMs: 30 },
});

export function weatherOverlayPolicy({ frameMs = 0, mobile = false, visible = true } = {}) {
  const limits = mobile ? WEATHER_OVERLAY_POLICY.mobile : WEATHER_OVERLAY_POLICY.desktop;
  const ms = Number(frameMs) || 0;
  if (ms <= 0) return { visible: Boolean(visible), reason: 'no sample', limits };
  if (visible && ms >= limits.offAboveMs) {
    return { visible: false, reason: `frame ${Math.round(ms)} ms over ${limits.offAboveMs} ms`, limits };
  }
  if (!visible && ms <= limits.onBelowMs) {
    return { visible: true, reason: `frame ${Math.round(ms)} ms back under ${limits.onBelowMs} ms`, limits };
  }
  return { visible: Boolean(visible), reason: 'hold', limits };
}

/**
 * Memory ceilings. A phone browser kills the tab when the texture set grows
 * past its budget, so the profile names how much it may upload and which lever
 * to spend first: textures, then geometry detail.
 */
export const MEMORY_BUDGETS = Object.freeze({
  'mobile-low': { textureMb: 24, geometryMb: 12, maxTextures: 24, maxGeometries: 320 },
  'mobile-balanced': { textureMb: 40, geometryMb: 20, maxTextures: 40, maxGeometries: 480 },
  'pc-high': { textureMb: 160, geometryMb: 80, maxTextures: 160, maxGeometries: 1400 },
  'pc-ultra': { textureMb: 256, geometryMb: 128, maxTextures: 240, maxGeometries: 2000 },
  default: { textureMb: 24, geometryMb: 12, maxTextures: 24, maxGeometries: 320 },
});

function memoryKey(profile = {}) {
  const name = profile?.name || profile?.id;
  if (MEMORY_BUDGETS[name]) return name;
  if (profile?.mobile) return 'mobile-balanced';
  return 'default';
}

export function memoryBudgetFor(profile = {}) {
  return MEMORY_BUDGETS[memoryKey(profile)];
}

/** Bytes a square RGBA texture of this size needs, with mip chains. */
export function estimateTextureBytes(size = 512, channels = 4) {
  const side = Math.max(1, Math.floor(Number(size) || 512));
  return Math.round(side * side * channels * (4 / 3));
}

/**
 * Report which memory lever a scene has spent, if any.
 *
 * `textureBytes` and `geometryBytes` are preferred when the caller measured
 * them; otherwise texture count is priced at the profile's own texture tier.
 */
export function memoryPolicy({
  profile = {},
  textures = 0,
  geometries = 0,
  textureBytes = 0,
  geometryBytes = 0,
} = {}) {
  const budget = memoryBudgetFor(profile);
  const tier = textureResolutionFor(profile);
  const texBytes = Number(textureBytes) > 0
    ? Number(textureBytes)
    : (Number(textures) || 0) * estimateTextureBytes(tier);
  const geoBytes = Number(geometryBytes) > 0 ? Number(geometryBytes) : 0;
  const textureMb = Math.round((texBytes / 1048576) * 10) / 10;
  const geometryMb = Math.round((geoBytes / 1048576) * 10) / 10;
  const textureOver = textureMb > budget.textureMb || (Number(textures) || 0) > budget.maxTextures;
  const geometryOver = geometryMb > budget.geometryMb || (Number(geometries) || 0) > budget.maxGeometries;
  return {
    budget,
    textureMb,
    geometryMb,
    over: textureOver || geometryOver,
    // Textures are spent first: halving the tier costs half the memory and is
    // cheaper than dropping a whole character or building to keep the count.
    lever: textureOver ? 'textureTier' : geometryOver ? 'geometryDetail' : null,
  };
}

/** Only the I-77 mobile culling pilot applies the existing spent distance rung. */
export function corridorDrawDistanceScale(sceneId, mobile, distanceScale = 1) {
  return sceneId === 'scene-corridor' && mobile
    ? Math.min(1, Math.max(0.6, Number(distanceScale) || 1))
    : 1;
}
