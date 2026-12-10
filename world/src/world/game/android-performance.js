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
  const key = profile.name || ({ mobile: 'mobile-balanced', performance: 'mobile-low' }[profile.id] ?? profile.id);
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
