import { DEVICE_QUALITY_TARGETS, cappedBackBufferRatio } from './device-quality-targets.js';
import { renderCouchView } from './couch-viewport.js';
/**
 * TGG World renderer and frame loop.
 *
 * PC and mobile are separate profiles rather than one setting with a lower
 * number: shadows, pixel ratio, draw distance and prop density differ.
 */
import { applyWeatherLighting, shadowRefreshInterval } from '../upgrade-2027/threejs-3d-adapter.mjs';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SCENE_PMREM_SIGMA } from '../../core/environment-lighting.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { TIME_OF_DAY, lightingAtHour } from '../lighting.js';
import { resizePostChain, disposePostChain, inspectWebGlRenderer, createWebGlSupportProbe } from './render-resources.js';
import { resolveSceneSky } from './sky-presentation.js';
import { chesterVisibility } from './chester-visibility.js';
import { advanceRenderCadence, createRenderCadence, minimumProfileFps } from './render-cadence.js';
import { addCinematicPasses } from './cinematic-post.js';
import { canUseNextgenDof, createNextgenDofPass, normalizePhotoLens, tuneNextgenBloom } from './nextgen-cinematic.js';
import { NEXTGEN_REFLECTOR_LIMIT, NextgenReflectionsPass, nextgenDesktop, reflectionPlan } from './nextgen-reflections.js';
import {createFamilyMirrorPass} from './family-planar-mirrors.js';
import { applyNextgenMaterialDetail, nextgenMaterialCacheStats, releaseNextgenMaterialDetail } from '../reality/nextgen-materials.js';
import { createAssetStreamer, streamBudgetFor } from './asset-streamer.js';
import { createEnvironmentTargetCache } from './environment-target-cache.js';
import { createPoolManager, createVectorPool } from './object-pool.js';
import { detectAndroidProfile, applyAndroidContract, textureResolutionFor, drawCallPolicy, isWeakGpu } from './android-performance.js';

const HDR_ASSET = (file) => new URL(`../assets/2026/${file}`, import.meta.url).href;
const MOBILE_NIGHT_HDR = HDR_ASSET('sky_night_512.hdr');
const HDR_SOURCES = {
  night: HDR_ASSET('sky_night_1k.hdr'),
  dusk: HDR_ASSET('sky_dusk_1k.hdr'),
  day: HDR_ASSET('sky_day_1k.hdr'),
};

export { TIME_OF_DAY };

/**
 * The four shipped quality profiles. Every field here changes real work: pixel
 * ratio, shadow map resolution, post-processing, bloom strength, environment
 * resolution, texture anisotropy, draw distance, prop density and practical
 * light count. The labels are not the feature.
 */
export const QUALITY_PROFILES = {
  'mobile-low': {
    id: 'mobile-low',
    label: 'Mobile · Performance',
    mobile: true,
    // The old 1 × 0.7 pair put a 412 px viewport into a 288 px buffer and then
    // upscaled it to a DPR-3 panel: that is the soft, aliased look Android
    // reported. `pixelRatio` is the ceiling on the device ratio and 1 threw
    // away two thirds of a phone's pixels before renderScale touched them.
    // 1.25 × 0.7 = 0.875 device pixels per CSS pixel on a DPR-3 phone, and the
    // adaptive path can still step it down when frames run slow.
    pixelRatio: 1.25,
    renderScale: 0.7,
    shadows: false,
    shadowMapSize: 512,
    drawDistance: 90,
    antialias: false,
    propDensity: 0.45,
    dynamicLights: 0,
    frameRate: DEVICE_QUALITY_TARGETS.mobile.frameRate,
    toneMappingExposure: 1.16,
    post: false,
    bloom: 0,
    bloomRadius: 0.4,
    reflections: false,
    ao: false,
    aoIntensity: 0,
    vignette: 0.18,
    anisotropy: 2,
    environmentSize: 256,
    shadowRadius: 1,
    // Half-width of the directional shadow frustum, in metres. A small box is
    // more shadow texels per metre on the street the player is standing on;
    // the old 70 m box spent its 512-4096 map over a whole block.
    shadowExtent: 26,
    // Street detail tier: which of AO maps, clear coat, extra practicals and
    // pavement furniture the profile can afford. Mobile keeps the material
    // response and loses only the extra geometry and lights.
    detail: 'low',
  },
  'mobile-balanced': {
    id: 'mobile-balanced',
    label: 'Mobile · Balanced',
    mobile: true,
    pixelRatio: 1.75,
    renderScale: 0.9,
    shadows: false,
    shadowMapSize: 1024,
    drawDistance: DEVICE_QUALITY_TARGETS.mobile.defaultDraw,
    antialias: false,
    propDensity: 0.72,
    dynamicLights: 2,
    frameRate: DEVICE_QUALITY_TARGETS.mobile.frameRate,
    toneMappingExposure: 1.2,
    post: true,
    bloom: 0.2,
    bloomRadius: 0.55,
    reflections: false,
    ao: false,
    aoIntensity: 0,
    vignette: 0.22,
    anisotropy: 4,
    environmentSize: 512,
    shadowRadius: 1.5,
    shadowExtent: 34,
    detail: 'medium',
  },
  'pc-high': {
    id: 'pc-high',
    label: 'PC · High',
    pixelRatio: 2,
    renderScale: 1,
    shadows: true,
    shadowMapSize: 2048,
    drawDistance: DEVICE_QUALITY_TARGETS.desktop.defaultDraw,
    antialias: true,
    propDensity: 1,
    dynamicLights: 5,
    frameRate: DEVICE_QUALITY_TARGETS.desktop.frameRate,
    toneMappingExposure: 1.1,
    post: true,
    bloom: 0.18,
    bloomRadius: 0.68,
    reflections: false,
    ao: true,
    aoIntensity: 0.9,
    vignette: 0.3,
    anisotropy: 8,
    environmentSize: 1024,
    shadowRadius: 2,
    shadowExtent: 44,
    detail: 'high',
  },
  'pc-ultra': {
    id: 'pc-ultra',
    label: 'PC · Ultra',
    pixelRatio: 2,
    renderScale: 1,
    shadows: true,
    shadowMapSize: 4096,
    drawDistance: 300,
    antialias: true,
    propDensity: 1,
    dynamicLights: 8,
    frameRate: DEVICE_QUALITY_TARGETS.desktop.frameRate,
    toneMappingExposure: 1.06,
    post: true,
    bloom: 0.3,
    bloomRadius: 0.78,
    reflections: true,
    ao: true,
    aoIntensity: 1.1,
    vignette: 0.34,
    anisotropy: 16,
    environmentSize: 1024,
    shadowRadius: 2.4,
    shadowExtent: 58,
    detail: 'ultra',
  },
};

import { createPerformanceBudget } from './performance-budget.js';
import { buildRenderReport, createRenderLadder, lodDistancesFor, summariseMergeCandidates } from './render-budget.js';

/** Legacy ids remain aliases so old saves and display profiles keep working. */
export const PERFORMANCE_PROFILES = {
  ...QUALITY_PROFILES,
  mobile: { ...QUALITY_PROFILES['mobile-balanced'], id: 'mobile' },
  pc: { ...QUALITY_PROFILES['pc-high'], id: 'pc' },
  tv: { ...QUALITY_PROFILES['pc-ultra'], id: 'tv' },
  performance: { ...QUALITY_PROFILES['mobile-low'], id: 'performance' },
};

/** Normalise any legacy or new profile id to a shipped quality profile. */
export function resolveQualityProfile(id) {
  if (QUALITY_PROFILES[id]) return QUALITY_PROFILES[id];
  if (id === 'mobile' || id === 'performance' || id === 'auto') return null;
  if (id === 'pc' || id === 'tv') return PERFORMANCE_PROFILES[id];
  return QUALITY_PROFILES['pc-high'];
}

/**
 * Device pixels per CSS pixel for a profile.
 *
 * `pixelRatio` is a ceiling so a dense panel is not supersampled past it;
 * `renderScale` is the only term that can go below native, which is what makes
 * Mobile Low cheaper than PC High on the same screen instead of pretending to
 * be. Kept pure so the number the renderer receives is directly testable.
 */
export function effectivePixelRatio({ native = 1, pixelRatio = 1, renderScale = 1, scale = 1 } = {}) {
  const profileScale = Number(renderScale) > 0 ? Number(renderScale) : 1;
  const device = Number(native) > 0 ? Number(native) : 1;
  const ceiling = Number(pixelRatio) > 0 ? Number(pixelRatio) : 1;
  const adaptive = Number(scale) > 0 ? Number(scale) : 1;
  return Math.max(0.5, Math.min(device, ceiling) * profileScale * adaptive);
}

/**
 * Adaptive quality for slow devices. The profile is the ceiling; this lowers
 * render resolution and draw distance when the measured frame rate stays low.
 * Pure so the policy can be tested without a renderer or a GPU.
 */
export function adaptiveQuality({ fps, pixelRatio = 1, drawDistance = 100, minScale = 0.75, targetFps = 45 } = {}) {
  const target = Number.isFinite(targetFps) && targetFps > 0 ? targetFps : 45;
  if (!Number.isFinite(fps) || fps <= 0) return { scale: 1, pixelRatio, drawDistance, reason: 'no sample' };
  if (fps >= target) return { scale: 1, pixelRatio, drawDistance, reason: 'target met' };
  const scale = Math.max(minScale, Math.min(1, fps / target));
  return {
    scale: Math.round(scale * 100) / 100,
    pixelRatio: Math.max(0.75, Math.round(pixelRatio * scale * 100) / 100),
    drawDistance: Math.max(70, Math.round(drawDistance * scale)),
    reason: 'low frame rate',
  };
}

/**
 * Lighting presets live in `world/lighting.js`, where the city clock blends
 * them. Night is the authored default; day and dusk are real lighting states,
 * not a CSS filter, so shadows and fog move with the sun.
 */

export function detectProfile() {
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const small = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 720;
  return coarse || small ? 'mobile' : 'pc';
}

export function realisticLightingExposure(value, { optedIn = false, constrained = false, renderer = null } = {}) {
  return optedIn && !constrained && !isWeakGpu(renderer) ? value * 0.94 : value;
}

// A second attempt is narrow: some mobile drivers reject a preferred
// context but accept a conservative one. Do not downgrade the desktop path
// or mask unrelated renderer errors.
export function createGameplayRenderer(make, { antialias, mobile }) {
  try {
    return make({ antialias, powerPreference: 'high-performance', alpha: false });
  } catch (error) {
    if (!mobile || !/WebGL context/i.test(String(error?.message || error))) throw error;
    return make({ antialias: false, powerPreference: 'low-power', alpha: false });
  }
}

export function createEngine({ container, profile = 'auto', onFrame, timeOfDay = 'night', realisticLighting = false, nextgenPreferences = {}, couchCameras = null }) {
  // No extra passes, lights, shadows or texture cost. Keep the mobile contract intact.
  const mobileDevice = detectProfile() === 'mobile';
  // A narrow resized desktop window still uses the explicit PC ceiling.
  // A touch-first phone stays capped even if it selects a desktop preset.
  const touchScreen=typeof matchMedia!=='undefined'&&matchMedia('(pointer: coarse)').matches;
  const useMobilePixelCeiling=()=>Boolean(touchScreen||settings.mobile);
  let realisticLightingEnabled = realisticLighting === true;
  const requestedProfile = profile === 'auto' ? detectProfile() : profile;
  let settings = {
    ...(QUALITY_PROFILES[requestedProfile] || PERFORMANCE_PROFILES[requestedProfile] || QUALITY_PROFILES['pc-high']),
  };
  let profileId = settings.id;

  // Antialias is a context attribute. The device contract leaves it intact:
  // the weak legacy "mobile" alias and the low profile both start without AA.
  const renderer = createGameplayRenderer((attrs) => new THREE.WebGLRenderer(attrs), {
    antialias: settings.antialias,
    mobile: mobileDevice || settings.mobile,
  });
  // Inspect the gameplay renderer itself. A probe canvas used to allocate a
  // second context, then deliberately lose it before any frame could be shown.
  const softwareRenderer = inspectWebGlRenderer(renderer);
  let androidContract = null;
  if (typeof window !== 'undefined') {
    const detection = detectAndroidProfile({
      renderer: softwareRenderer,
      deviceMemory: typeof navigator !== 'undefined' ? navigator.deviceMemory : 0,
      maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0,
      hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 0,
      viewportWidth: window.innerWidth,
    });
    // Weak GPUs get the contract, and so does any touch-first mobile profile:
    // a current phone can report a strong-sounding GPU string yet still be
    // thermal- and battery-bound, which is exactly what the caps are for.
    const touchMobile = requestedProfile === 'mobile'
      && ((typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
        || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches));
    if (detection.weakGpu || touchMobile) {
      if (detection.weakGpu && requestedProfile === 'mobile') settings = { ...QUALITY_PROFILES['mobile-low'] };
      settings = applyAndroidContract(settings, true);
      androidContract = { ...detection, touchMobile };
      profileId = settings.id;
    }
  }

  let activeTimeOfDay = TIME_OF_DAY[timeOfDay] ? timeOfDay : 'night';

  /**
   * Device pixels per CSS pixel. `pixelRatio` caps supersampling on a dense
   * panel; `renderScale` is the only lever that can render *below* native, which
   * is what keeps a 390 px portrait phone above 30 fps. Both are real numbers
   * the graphics readout reports, not a label.
   */
  function pixelRatioFor(scale = 1) {
    const ratio = effectivePixelRatio({
      native: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      pixelRatio: settings.pixelRatio,
      renderScale: settings.renderScale,
      scale,
    });
    return cappedBackBufferRatio({
      width:container.clientWidth,height:container.clientHeight,ratio,
      mobile:useMobilePixelCeiling(),
    });
  }
  renderer.setPixelRatio(pixelRatioFor());
  renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight), false);
  // CSS owns the visible rectangle; pixel ratio and dynamic resolution own
  // only the backing buffer, so a reload/resize never leaves stale inline px.
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  // Three r155+ uses physical light units; these intensities are candela.
  const hemi = new THREE.HemisphereLight('#8ea4c6', '#241d18', 1.15);
  const ambient = new THREE.AmbientLight('#4b5a70', 0.3);
  const moon = new THREE.DirectionalLight('#c3d2ff', 1.35);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = settings.toneMappingExposure;
  renderer.shadowMap.enabled = settings.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Count every pass in a frame, not just the last fullscreen blit.
  renderer.info.autoReset = false;
  renderer.domElement.setAttribute('aria-label', 'TGG World play area');
  renderer.domElement.tabIndex = 0;
  container.appendChild(renderer.domElement);

  // Asset streamer and object pool manager live on the engine so scenes can
  // register streamed assets and acquire pooled objects without GC pressure.
  const assetStreamer = createAssetStreamer();
  const poolManager = createPoolManager();
  const vectorPool = createVectorPool();

  // Canvas texture resolution cap for this profile: signs, decals and UI
  // textures are re-rasterised at the profile's allowance so a 512px sign
  // never uploads as 1024+ on a 256 MB phone.


  // Post-processing is optional per profile. The composer renders the scene to
  // a half-float target, blooms the neon and tone maps once at the end.
  let composer = null;
  let bloomPass = null;
  let renderPass = null;
  let outputPass = null;
  let gtaoPass = null;
  let vignettePass = null;
  let nextgenSsr = null;
  let nextgenDof = null;
  let nextgenContext = { reflectors:[], wetness:0, indoor:false, hint:'default' };
  let nextgenFocus = null;
  let photoLens = null;
  let photoLensAvailable = false;
  let nextgenOpt = readNextgenOptions(nextgenPreferences);
  let ssrPlan = { enabled:false, reason:'no post-processing', opacity:0 };
  const nextgenPixels = new THREE.Vector2();
  function readNextgenOptions(prefs) {
    return { bloom:prefs?.nextgenBloom !== false, depth:prefs?.nextgenDepth === true,
      reducedMotion:prefs?.reducedMotion === true || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true };
  }
  function setNextgenPreferences(prefs) {
    const next = readNextgenOptions(prefs);
    if (Object.keys(next).every(key=>next[key]===nextgenOpt[key])) return;
    nextgenOpt = next;
    updateNextgenPasses();
  }
  function setNextgenScene(context = {}) {
    const list = Array.isArray(context.reflectors) ? context.reflectors.filter(node => node?.isMesh).slice(0,NEXTGEN_REFLECTOR_LIMIT) : [];
    const old = nextgenContext.reflectors;
    const same = old.length === list.length && list.every((node,i)=>node===old[i]);
    nextgenContext = { reflectors:same?old:list, indoor:context.indoor===true,
      wetness:context.wetness || 0, hint:context.hint || 'default' };
    updateNextgenPasses();
  }
  function updateNextgenPasses() {
    const desktop = nextgenDesktop(settings);
    const constrained = Boolean(androidContract || mobileDevice || isWeakGpu(softwareRenderer));
    const webgl2 = Boolean(renderer.capabilities.isWebGL2);
    const halfFloat = desktop && webgl2 && renderer.extensions.has('EXT_color_buffer_float');
    ssrPlan = reflectionPlan({ settings, optedIn:realisticLightingEnabled, webgl2, halfFloat, constrained,
      qualityStep:ladder.step, wetness:nextgenContext.wetness, indoor:nextgenContext.indoor,
      surfaces:nextgenContext.reflectors.length });
    nextgenSsr?.configure(nextgenContext.reflectors,ssrPlan);
    if (desktop && bloomPass) tuneNextgenBloom(bloomPass,{
      settings, enabled:nextgenOpt.bloom, sceneHint:nextgenContext.hint, reducedMotion:nextgenOpt.reducedMotion,
    });
    if (!composer || (!photoLens && !nextgenOpt.depth && !nextgenDof)) {
      photoLensAvailable = false;
      return;
    }
    renderer.getDrawingBufferSize(nextgenPixels);
    const focusDistance = photoLens?.focus ?? nextgenFocus;
    const eligible = canUseNextgenDof({ profile:settings.id, optedIn:true,
      realisticLighting:realisticLightingEnabled || photoLens !== null,
      webgl2, halfFloat, constrained, reducedMotion:nextgenOpt.reducedMotion,
      depthReady:Boolean(gtaoPass?.enabled && gtaoPass.depthTexture),
      qualityStep:ladder.step, width:nextgenPixels.x, height:nextgenPixels.y, focusDistance });
    photoLensAvailable = photoLens !== null && eligible;
    const allowed = eligible && (photoLens?.enabled ?? nextgenOpt.depth);
    if (allowed && !nextgenDof) {
      nextgenDof=createNextgenDofPass(camera,{depthTexture:gtaoPass.depthTexture});
      composer.insertPass(nextgenDof,composer.passes.indexOf(bloomPass));
    }
    if (nextgenDof) {
      nextgenDof.enabled=allowed;
      if (allowed) nextgenDof.setFocusDistance(focusDistance, photoLens?.thickness);
    }
  }

  function teardownPost() {
    disposePostChain(composer);
    composer = null;
    bloomPass = null;
    renderPass = null;
    outputPass = null;
    gtaoPass = null;
    vignettePass = null;
    nextgenSsr = null;
    nextgenDof = null;
  }

  /**
   * A cheap filmic vignette. It runs after the output pass, so it darkens the
   * displayed image the way a lens does instead of flattening the scene's
   * linear values before tone mapping.
   */
  const VIGNETTE_SHADER = {
    uniforms: { tDiffuse: { value: null }, uAmount: { value: 0.3 }, uWarmth: { value: 0.04 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse;',
      'uniform float uAmount;',
      'uniform float uWarmth;',
      'varying vec2 vUv;',
      'void main() {',
      '  vec4 color = texture2D(tDiffuse, vUv);',
      '  vec2 d = vUv - 0.5;',
      '  float falloff = 1.0 - dot(d, d) * uAmount * 2.4;',
      '  vec3 rgb = color.rgb * clamp(falloff, 0.0, 1.0);',
      '  rgb += vec3(uWarmth, uWarmth * 0.35, -uWarmth * 0.4) * (1.0 - smoothstep(0.0, 0.42, length(d)));',
      '  gl_FragColor = vec4(rgb, color.a);',
      '}',
    ].join('\n'),
  };

  function setupPost() {
    if (!settings.post || composer) return;
    composer = new EffectComposer(renderer);
    renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    // Ground-truth ambient occlusion: the contact shadows that make kerbs,
    // doorways, wheels and awnings sit on the street instead of hovering over
    // it. PC profiles only; it costs a normal/depth prepass.
    if (settings.ao) {
      gtaoPass = new GTAOPass(scene, camera, Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.blendIntensity = settings.aoIntensity || 0.9;
      gtaoPass.updateGtaoMaterial({
        radius: 0.7,
        distanceExponent: 1.2,
        thickness: 1.0,
        scale: 1.0,
        samples: 16,
        distanceFallOff: 1.0,
        screenSpaceRadius: false,
      });
      composer.addPass(gtaoPass);
    }
    if (nextgenDesktop(settings)) {
      nextgenSsr = new NextgenReflectionsPass(renderer, scene, camera);
      composer.addPass(nextgenSsr);
    }
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight)),
      settings.bloom,
      settings.bloomRadius,
      0.82,
    );
    composer.addPass(bloomPass);
    outputPass = new OutputPass();
    composer.addPass(outputPass);
    if (settings.vignette > 0) {
      vignettePass = new ShaderPass(VIGNETTE_SHADER);
      vignettePass.uniforms.uAmount.value = settings.vignette;
      composer.addPass(vignettePass);
    }
    // Cinematic presentation pass chain: filmic colour grading, grain and a
    // hint of chromatic aberration make every scene read as a modern game.
    // PC profiles carry the full chain; mobile profiles skip it to hold 30 FPS.
    if (settings.reflections || settings.postProcessing !== false) {
      addCinematicPasses(composer, {
        grading: settings.reflections,
        grain: settings.reflections,
        aberration: settings.reflections,
      });
    }
    resizePostChain(composer, renderer, container.clientWidth, container.clientHeight);
    updateNextgenPasses();
  }

  // Image-based lighting. The HDR is a real Radiance file (Poly Haven CC0), run
  // through PMREM so rough materials get the right prefiltered mips instead of
  // reflecting a sharp photograph. It changes with the city clock.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const hdrCache = new Map();
  // Adaptive resolution is independent of these renderer-owned HDR targets.
  // Ultra retains the active target and one recent time-of-day probe.
  const hdrCapacity = () => settings.id === 'pc-ultra' && !settings.mobile && !androidContract ? 2 : 1;
  const hdrTargets = createEnvironmentTargetCache(hdrCapacity());
  let environmentMode = null;
  let environmentRequest = null;
  let environmentProbeTier = 'procedural';
  let environmentToken = 0;
  let environmentDisposed = false;
  async function applyEnvironment(mode) {
    if (environmentDisposed) return;
    const key = HDR_SOURCES[mode] ? mode : 'night';
    const mobileNight = key === 'night' && settings.mobile && settings.id === 'mobile-low';
    const sourceUrl = mobileNight ? MOBILE_NIGHT_HDR : HDR_SOURCES[key];
    if (environmentRequest === sourceUrl || !settings.environmentSize) return;
    environmentMode = key;
    environmentRequest = sourceUrl;
    const token = ++environmentToken;
    try {
      let source = hdrCache.get(sourceUrl);
      if (!source) {
        source = await new RGBELoader().loadAsync(sourceUrl);
        if (environmentDisposed) { source.dispose(); return; }
        // A rapid day/night/day change can start two requests for one sky.
        // Keep one texture per source URL, releasing a redundant decode.
        const cached = hdrCache.get(sourceUrl);
        if (cached) { if (cached !== source) source.dispose(); source = cached; }
        else hdrCache.set(sourceUrl, source);
      }
      if (token !== environmentToken) return;
      hdrTargets.select(sourceUrl, () => pmrem.fromEquirectangular(source), texture => { scene.environment = texture; });
      environmentProbeTier = mobileNight ? 'mobile-night-512' : 'original-1k';
      // Ultra boosts the same HDR probes; there is no planar/SSR pass yet.
      scene.environmentIntensity = settings.reflections ? 1.25 : 1;
    } catch (error) {
      if (environmentDisposed || token !== environmentToken) return;
      console.warn('[world] HDR environment unavailable', key, error);
      // Keep the procedural probe rather than leaving the scene with none.
      scene.environment = ensureProceduralEnvironment();
      environmentProbeTier = 'procedural';
      scene.environmentIntensity = settings.mobile ? 0.5 : 0.65;
    }
  }

  const scene = new THREE.Scene();
  /**
   * Image-based light with no download behind it.
   *
   * The HDR probe is still preferred and still swaps in when it loads, but the
   * procedural room is installed first. A deployment whose asset bucket is not
   * bound — which is exactly how the live world was running — used to leave
   * `scene.environment` null, so clear-coated paint, glass and chrome had
   * nothing to reflect and read as flat colour. This costs one PMREM render at
   * start-up and no bytes.
   */
  let proceduralEnvironment = null;
  let proceduralEnvironmentTarget = null;
  function ensureProceduralEnvironment() {
    if (proceduralEnvironment) return proceduralEnvironment;
    try {
      const room = new RoomEnvironment();
      try {
        proceduralEnvironmentTarget = pmrem.fromScene(room, SCENE_PMREM_SIGMA);
        proceduralEnvironment = proceduralEnvironmentTarget.texture;
      } finally { room.dispose?.(); }
    } catch (error) {
      console.warn('[world] procedural environment unavailable', error);
      return null;
    }
    return proceduralEnvironment;
  }
  scene.environment = ensureProceduralEnvironment();
  scene.environmentIntensity = settings.mobile ? 0.5 : 0.65;
  scene.background = new THREE.Color('#0a0f18');
  scene.fog = new THREE.Fog('#0d131c', settings.drawDistance * 0.55, settings.drawDistance);

  const camera = new THREE.PerspectiveCamera(58, container.clientWidth / Math.max(container.clientHeight, 1), 0.1, settings.drawDistance + 80);
  camera.position.set(0, 3.2, 8);

  scene.add(hemi, ambient);
  moon.position.set(-40, 60, 30);
  // The sun/moon target travels with the camera. Without this the 140 m shadow
  // frustum stayed centred on the spawn point and Studio Row, 90 m west, had no
  // shadows at all.
  const shadowAnchor = new THREE.Object3D();
  shadowAnchor.name = 'shadow-anchor';
  scene.add(shadowAnchor);
  moon.target = shadowAnchor;
  const sunOffset = new THREE.Vector3(-40, 60, 30);
  /**
   * Fit the shadow camera to the street the player is on, not to a block.
   *
   * The old frustum was a fixed 140 m box around the camera: at 2048 that is
   * 6.8 cm per texel, which is why kerbs, wheel arches and door reveals had no
   * readable contact shadow. Fitting it to the play area triples the texel
   * density and, because fewer casters fall inside it, renders fewer draws per
   * shadow refresh as well. The bias is scaled with the extent: a tighter
   * frustum needs less bias, and less bias is what keeps a shadow attached to
   * the object casting it instead of sliding under it.
   */
  function fitShadowFrustum() {
    const extent = settings.shadowExtent || 44;
    const cam = moon.shadow.camera;
    cam.left = -extent;
    cam.right = extent;
    cam.top = extent;
    cam.bottom = -extent;
    cam.near = 1;
    cam.far = extent * 4 + 40;
    cam.updateProjectionMatrix();
    moon.shadow.bias = -0.00035 - extent * 0.000006;
    moon.shadow.normalBias = 0.02 + extent * 0.0004;
  }
  if (settings.shadows) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
    fitShadowFrustum();
  }
  scene.add(moon);

  let elapsed = 0;
  let activeProfile = profileId;
  let activePreset = TIME_OF_DAY[activeTimeOfDay];
  let weatherState = null;
  const weatherSky = new THREE.Color();
  const weatherTint = new THREE.Color();
  let running = true;
  let frame = null;
  let adaptiveScale = 1;
  let pressureScale = 1;
  let ladderScale = 1;
  let slowSamples = 0;
  let fastSamples = 0;
  // The adaptive path's budget: the scene's first measured window is the
  // baseline, and the session supplies the actor and mixer counts it drives.
  let budgetBaseline = null;
  let budgetCounts = () => ({ mixers: 0, actors: 0 });
  const clock = new THREE.Clock();
  const clockNow = () => (typeof performance !== 'undefined' ? performance.now() : 0);
  // Ordered degradation ladder with its own warm-up and hysteresis. The
  // resolution-only path below still runs; this decides when to spend the
  // features that path never touched (shadows, AO, post).
  const ladder = createRenderLadder({
    profile: profileId,
    targetFps: ladderTarget(settings.frameRate),
    capped: settings.frameRate < 60,
    startedAt: clockNow(),
  });
  const frameSamples = [];
  const maxFrameSamples = 240;
  let previousRenderedAt = null;
  let textureQualityApplied = false;



  /**
   * Textures are authored before the renderer exists, so they carry the WebGL
   * default anisotropy of 1 no matter what the profile says. On a road seen at
   * a grazing angle that is the difference between asphalt with aggregate and
   * a smeared grey band. This applies the profile's allowance, capped by what
   * the GPU actually reports.
   */
  function applyTextureQuality(root = scene) {
    const cap = renderer.capabilities?.getMaxAnisotropy?.() || 1;
    const want = Math.min(cap, settings.anisotropy || 1);
    const maxSize = textureResolutionFor(settings);
    const seen = new Set();
    let touched = 0;
    root.traverse((node) => {
      const materials = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
      materials.forEach((mat) => {
        if (!mat || seen.has(mat.uuid)) return;
        seen.add(mat.uuid);
        if (mat.userData?.tggNextgenSurface) {
          applyNextgenMaterialDetail(mat, settings, { maxTextureSize:renderer.capabilities.maxTextureSize, anisotropy:want });
        }
        Object.values(mat).forEach((value) => {
          // Loader placeholders and GPU-owned render targets do not accept
          // texture uploads yet. Marking them dirty emits Three warnings.
          if (!value?.isTexture || value.isRenderTargetTexture || !value.image || value.image.complete === false) return;
          if (value.anisotropy !== want) {
            value.anisotropy = want;
            value.needsUpdate = true;
            touched += 1;
          }
          // Downscale canvas textures that exceed the profile's resolution cap.
          // A 512px sign on a 256 MB phone wastes 4× the memory for no visible gain.
          if (value.image && value.image instanceof HTMLCanvasElement && (value.image.width > maxSize || value.image.height > maxSize)) {
            const scale = maxSize / Math.max(value.image.width, value.image.height);
            const small = document.createElement('canvas');
            small.width = Math.round(value.image.width * scale);
            small.height = Math.round(value.image.height * scale);
            const ctx = small.getContext('2d');
            ctx.drawImage(value.image, 0, 0, small.width, small.height);
            value.image = small;
            value.needsUpdate = true;
            touched += 1;
          }
        });
      });
    });
    return touched;
  }

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return; // wait for the mounted/visible host
    const aspect = width / height;
    camera.aspect = aspect;
    // Portrait phones would otherwise get a ~30° horizontal view and read as a
    // tunnel. Hold a usable horizontal field of view by widening vertically.
    if (aspect < 1) {
      const targetHorizontal = (78 * Math.PI) / 180;
      const vertical = (2 * Math.atan(Math.tan(targetHorizontal / 2) / aspect) * 180) / Math.PI;
      camera.fov = Math.min(92, Math.max(58, vertical));
    } else {
      camera.fov = 58;
    }
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatioFor(adaptiveScale));
    renderer.setSize(width, height, false);
    // The composer owns its pass sizes, including AO, in physical pixels.
    resizePostChain(composer, renderer, width, height);
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(container);
  // ResizeObserver covers element changes. Also cover a browser/OS viewport,
  // fullscreen transitions and browsers without ResizeObserver.
  let viewportResizeFrame = 0;
  const scheduleViewportResize = () => {
    if (!viewportResizeFrame) viewportResizeFrame = requestAnimationFrame(() => { viewportResizeFrame = 0; resize(); });
  };
  window.addEventListener('resize', scheduleViewportResize);
  window.addEventListener('orientationchange', scheduleViewportResize);
  window.visualViewport?.addEventListener('resize', scheduleViewportResize);
  document.addEventListener('fullscreenchange', scheduleViewportResize);
  document.addEventListener('webkitfullscreenchange', scheduleViewportResize);
  resize();
  setupPost();

  const tuneExposure = (value) => realisticLightingExposure(value, {
    optedIn:realisticLightingEnabled,
    constrained:mobileDevice || settings.mobile || !!androidContract,
    renderer: softwareRenderer,
  });

  function applyVisibility(far, ratio = .38, clip = settings.drawDistance * adaptiveScale + 80) {
    const vis=chesterVisibility(activeSceneId, {near:far*ratio,far,clip});
    scene.fog.far=vis.far;
    scene.fog.near=vis.near;
    if(camera.far!==vis.clip) {
      camera.far=vis.clip;
      camera.updateProjectionMatrix();
    }
  }

  function applyPreset(preset) {
    activePreset = preset;
    // The mobile lift used to be 1.55. On a cream interior under a 2.75 hemi
    // and a 4.2 sun that clipped every wall to white: the washed-out room.
    // A small lift keeps phones readable without blowing the highlights.
    const lift = settings.mobile ? 1.15 : 1;
    hemi.color.set(preset.hemiSky);
    hemi.groundColor.set(preset.hemiGround);
    hemi.intensity = preset.hemiIntensity * lift;
    ambient.color.set(preset.ambient);
    ambient.intensity = preset.ambientIntensity * lift;
    moon.color.set(preset.moon);
    moon.intensity = preset.moonIntensity;
    sunOffset.set(...preset.moonPosition);
    moon.position.copy(shadowAnchor.position).add(sunOffset);
    scene.background.set(preset.sky);
    scene.fog.color.set(preset.fog);
    const far = settings.drawDistance * adaptiveScale * preset.fogScale;
    applyVisibility(far);
    renderer.toneMappingExposure = tuneExposure(preset.exposure);
    if (weatherState) applyWeather(weatherState);
    else syncSky(preset);
    applyEnvironment(preset.mode || activeTimeOfDay);
  }

  /**
   * Repaint the district's sky dome for the current lighting state. The dome
   * carries its own painter, so the renderer does not need to know how a sky is
   * drawn; it only knows the mode, colours and sun colour to hand it.
   */
  let skyDome = null;
  function syncSky(preset, cloudCover = 0) {
    skyDome = resolveSceneSky(scene, skyDome);
    if (!skyDome?.userData?.paint) return;
    // The dome is background, not scenery. It used to depth-test against a far
    // plane shorter than its own 150 m radius (Mobile Low: 90 m draw distance
    // + 80 = 170 m at scale 1, 147.5 m after one adaptive step), so the sphere
    // was clipped away and the sky collapsed to one flat colour. Drawn first
    // with no depth test, it can never be cut by the far plane.
    skyDome.material.depthTest = false;
    skyDome.renderOrder = -1000;
    skyDome.userData.paint({
      mode: preset.mode || activeTimeOfDay,
      sky: preset.sky,
      fog: preset.fog,
      sun: preset.moon,
      cloudCover,
      matchFogHorizon: realisticLightingEnabled,
    });
  }

  /**
   * Layer weather over the clock lighting. Rain cools and greys the sky,
   * shortens visibility and drops exposure; wet asphalt is handled by the city
   * materials in the session.
   */
  function applyWeather(weather) {
    weatherState = weather || null;
    if (!activePreset) return weatherState;
    if (!weatherState) { applyPreset(activePreset); return null; }
    applyWeatherLighting({ sun: moon, hemisphere: hemi, preset: activePreset, weather: weatherState, mobile: settings.mobile });
    const fogFactor = weatherState.fog || 1;
    const far = settings.drawDistance * adaptiveScale * (activePreset.fogScale || 1) * fogFactor;
    applyVisibility(far);
    weatherTint.set(weatherState.skyTint || activePreset.fog);
    weatherSky.set(activePreset.sky).lerp(weatherTint, weatherState.skyMix || 0);
    scene.background.copy(weatherSky);
    weatherSky.set(activePreset.fog).lerp(weatherTint, Math.min(1, (weatherState.skyMix || 0) * 1.25));
    scene.fog.color.copy(weatherSky);
    renderer.toneMappingExposure = tuneExposure(activePreset.exposure * (weatherState.exposure || 1));
    // Rain greys the dome too, otherwise a storm sits under a clear sky.
    const rainSky = new THREE.Color(activePreset.sky).lerp(weatherTint, weatherState.skyMix || 0);
    syncSky({
      mode: activeTimeOfDay,
      sky: `#${rainSky.getHexString()}`,
      fog: `#${weatherSky.getHexString()}`,
      moon: activePreset.moon,
    }, Math.max(weatherState.skyMix || 0, weatherState.rain || 0));
    return weatherState;
  }

  function applyTimeOfDay(mode) {
    const id = TIME_OF_DAY[mode] ? mode : 'night';
    const preset = TIME_OF_DAY[id];
    activeTimeOfDay = id;
    applyPreset(preset);
    return { id, ...preset };
  }

  /**
   * Drive the whole lighting rig from the in-game clock. Called by the session
   * as `cityHour` advances, so the sky agrees with NPC schedules.
   */
  function applyHour(hour) {
    const lit = lightingAtHour(hour);
    activeTimeOfDay = lit.mode;
    applyPreset(lit);
    return lit;
  }

  function ladderTarget(frameRate) {
    return frameRate < 60 ? minimumProfileFps(frameRate) : frameRate;
  }

  function applyProfile(nextProfile) {
    const nextId = nextProfile === 'auto' ? detectProfile() : nextProfile;
    const selected = androidContract?.weakGpu && nextId === 'mobile' ? 'mobile-low' : nextId;
    const next = QUALITY_PROFILES[selected] || PERFORMANCE_PROFILES[selected] || QUALITY_PROFILES['pc-high'];
    Object.assign(settings, androidContract ? applyAndroidContract(next, true) : next);
    settings.mobile = Boolean(next.mobile);
    activeProfile = settings.id;
    hdrTargets.setCapacity(hdrCapacity());
    adaptiveScale = 1;
    pressureScale = 1;
    ladderScale = 1;
    sampleStart = 0;
    sampleFrames = 0;
    frameSamples.length = 0;
    previousRenderedAt = null;
    stats.fps = 0;
    stats.frameMs = 0;
    stats.qualityStep = 0;
    stats.qualityLever = null;
    slowSamples = 0;
    fastSamples = 0;
    budgetBaseline = null;
    // A profile change returns every draw-call lever and the full draw
    // distance, so a device that recovers is not stuck on the last phone look.
    spentDrawCallLevers.length = 0;
    farScale = 1;
    renderer.setPixelRatio(pixelRatioFor());
    renderer.shadowMap.enabled = settings.shadows;
    renderer.shadowMap.needsUpdate = true;
    moon.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
    moon.shadow.radius = settings.shadowRadius;
    moon.shadow.map?.dispose?.();
    moon.shadow.map = null;
    moon.castShadow = settings.shadows;
    fitShadowFrustum();
    // A new profile is a new contract: no spent rungs, fresh warm-up, and the
    // textures get the allowance this profile actually pays for.
    ladder.reset({
      now: clockNow(),
      nextProfile: settings.id,
      nextTargetFps: ladderTarget(settings.frameRate),
      nextCapped: settings.frameRate < 60,
    });
    applyTextureQuality();
    // The pass chain is a function of `post` and `ao`, so switching profile
    // rebuilds it rather than leaving a stale AO pass in front of a mobile
    // bloom chain.
    teardownPost();
    setupPost();
    updateNextgenPasses();
    applyTimeOfDay(activeTimeOfDay);
    // Keep profile switches inside the active scene's visibility envelope.
    const fogFar = Math.min(scene.fog.far, settings.drawDistance * (weatherState?.fog || 1));
    applyVisibility(fogFar,.42,settings.drawDistance+80);
    resize();
    cadence = createRenderCadence();
    frameInterval = settings.frameRate >= 60 ? 0 : 1 / settings.frameRate;
    return { id: activeProfile, settings };
  }

  let cadence = createRenderCadence();
  let frameInterval = settings.frameRate >= 60 ? 0 : 1 / settings.frameRate;

  // Shadow map cadence. Re-drawing every caster every frame doubled the draw
  // calls of a furnished block (2,478 at Studio Row) even when nothing in the
  // shadow frustum had moved. The map is redrawn on a short budget while the
  // camera moves, and rarely while it is still; the sun angle and the 4 m
  // anchor snap always force a refresh, so shadows never drift out of place.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  let shadowClock = 0;
  let shadowTargetKey = '';
  const lastShadowCamera = new THREE.Vector3(Infinity, Infinity, Infinity);

  function refreshShadows(delta, camera) {
    const x = Math.round(camera.position.x / 4) * 4;
    const z = Math.round(camera.position.z / 4) * 4;
    shadowAnchor.position.set(x, 0, z);
    shadowAnchor.updateMatrixWorld();
    moon.position.copy(shadowAnchor.position).add(sunOffset);
    const targetKey = `${x}:${z}:${moon.position.x.toFixed(2)}:${moon.position.y.toFixed(2)}:${moon.position.z.toFixed(2)}`;
    const cameraMoved = lastShadowCamera.distanceToSquared(camera.position) > 0.0004;
    shadowClock += delta;
    if (targetKey !== shadowTargetKey || shadowClock >= shadowRefreshInterval({ moved: cameraMoved, mobile: settings.mobile })) {
      shadowTargetKey = targetKey;
      shadowClock = 0;
      renderer.shadowMap.needsUpdate = true;
    }
    lastShadowCamera.copy(camera.position);
  }
  const stats = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0 };
  let sampleFrames = 0;
  let sampleStart = 0;

  // Never step below 0.75: on a DPR-3 phone that is 0.95 device pixels per CSS
  // pixel, still sharper than the old profile started. The frame-rate ladder
  // spends shadows, AO and post before it spends sharpness.
  const MIN_ADAPTIVE_SCALE = 0.75;
  const ADAPTIVE_STEP = 0.2;
  // Draw-call levers already spent on this scene, so the budget never spends
  // the same lever twice and never loops.
  const spentDrawCallLevers = [];
  // The scene whose call budget is in force. The session sets this when it
  // attaches a scene, and the spent list clears with it: a new scene starts
  // from the profile's own quality, not from the last street's leftovers.
  let activeSceneId = 'default';
  // Draw distance multiplier spent by the call budget. 1 means the profile's
  // own distance; the draw-distance lever pulls it in without touching the
  // resolution the player is looking through.
  let farScale = 1;
  function setSceneId(next) {
    const id = String(next || 'default');
    if (id === activeSceneId) return activeSceneId;
    activeSceneId = id;
    spentDrawCallLevers.length = 0;
    farScale = 1;
    updateAdaptiveVisibility();
    return activeSceneId;
  }

  /**
   * Apply one adaptive scale to resolution, draw distance, fog and fog-tuned
   * far plane. Draw distance is the lever that removes draws; resolution only
   * makes them cheaper.
   */
  function updateAdaptiveVisibility() {
    const far = settings.drawDistance * adaptiveScale * farScale * (activePreset?.fogScale || 1) * (weatherState?.fog || 1);
    applyVisibility(far,.42);
  }

  function applyAdaptiveScale() {
    const scale = Math.min(pressureScale, ladderScale);
    if (scale === adaptiveScale) return;
    adaptiveScale = scale;
    renderer.setPixelRatio(pixelRatioFor(adaptiveScale));
    updateAdaptiveVisibility();
    renderer.setSize(container.clientWidth, Math.max(container.clientHeight, 1), false);
    resizePostChain(composer, renderer, container.clientWidth, container.clientHeight);
    return adaptiveScale;
  }

  /**
   * Spend or return one rung of the ladder.
   *
   * Ordered by how little the player loses: shadows first (the frame stays
   * sharp, the street loses one soft contact shadow), then AO, then resolution
   * and draw distance through the existing scale path, then post. Every rung is
   * reversible, because a device that warms up in the shade of a building must
   * not be stuck at the mobile look for the session.
   */
  function applyLadderStep(step) {
    const wantShadows = !!settings.shadows && step < 1;
    if (renderer.shadowMap.enabled !== wantShadows) {
      renderer.shadowMap.enabled = wantShadows;
      moon.castShadow = wantShadows;
      if (wantShadows) renderer.shadowMap.needsUpdate = true;
    }
    if (gtaoPass) gtaoPass.enabled = step < 2;
    ladderScale = step >= 4 ? MIN_ADAPTIVE_SCALE : step >= 3 ? 0.75 : 1;
    applyAdaptiveScale();
    if (step >= 5) {
      if (composer) teardownPost();
    } else if (!composer && settings.post) {
      setupPost();
      if (gtaoPass) gtaoPass.enabled = step < 2;
    }
    updateNextgenPasses();
  }

  function readCounts() {
    try {
      const counts = budgetCounts() || {};
      return { mixers: Number(counts.mixers) || 0, actors: Number(counts.actors) || 0 };
    } catch {
      return { mixers: 0, actors: 0 };
    }
  }

  /** The live renderer counters plus the session's actor and mixer counts. */
  function measuredBudget() {
    const info = renderer.info;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      textures: info.memory.textures,
      ...readCounts(),
    };
  }

  /** The budget for this window, against the scene's first measured window. */
  function currentBudget() {
    const measured = measuredBudget();
    if (!budgetBaseline && measured.drawCalls > 0) budgetBaseline = { ...measured };
    return createPerformanceBudget({
      profile: settings.id,
      measured,
      baseline: budgetBaseline,
      fps: stats.fps,
      targetFps: minimumProfileFps(settings.frameRate),
    });
  }

  let sceneSuspended = false;
  const familyMirrors=createFamilyMirrorPass();
  let familyMirrorContext=null;
  function setFamilyMirrorContext(context){
    if(context!==familyMirrorContext) familyMirrors.clear();
    familyMirrorContext=typeof context==='function'?context:null;
  }
  function loop(now) {
    if (!running) return;
    frame = requestAnimationFrame(loop);
    const tick = Math.min(clock.getDelta(), 0.1);
    if (sceneSuspended) return;
    elapsed += tick;
    // The district finishes building a frame or two after the renderer starts,
    // so the texture pass runs once the scene actually has maps in it.
    if (!textureQualityApplied && elapsed > 1.2) {
      textureQualityApplied = true;
      applyTextureQuality();
    }
    // Carry elapsed simulation time across skipped RAF callbacks. The phase
    // remainder keeps 30 Hz pacing stable on 60/90/120 Hz displays.
    const scheduled = advanceRenderCadence(cadence, tick, frameInterval);
    if (!scheduled.render) return;
    const delta = scheduled.delta;
    renderer.info.reset();
    // The dome is background, not scenery: it travels with the lens so it is
    // always inside the far plane and never clips through a building.
    // RAF timestamps retain hitches that the simulation deliberately clamps.
    // Sample only frames we render so a capped profile reports its own cadence.
    const frameMs = previousRenderedAt === null ? null : now - previousRenderedAt;
    if (frameMs > 0) {
      frameSamples.push(frameMs);
      if (frameSamples.length > maxFrameSamples) frameSamples.shift();
    }
    previousRenderedAt = now;
    onFrame?.({ delta, frameMs, elapsed, camera, renderer, scene, settings });
    // Follow the updated camera, including a scene swap in onFrame.
    if (skyDome) skyDome.position.set(camera.position.x, camera.position.y - 12, camera.position.z);
    // Keep the shadow frustum over the camera, snapped to a 4 m grid so the
    // map does not shimmer as the player walks.
    if (renderer.shadowMap.enabled) refreshShadows(delta, camera);
    const splitCameras=couchCameras?.();
    // One nearby bounded mirror pass before the main render. Actual draw calls
    // stay inside renderer.info (autoReset=false), including reflection work.
    // Use the just-completed rendered interval, never the stale rolling HUD average.
    familyMirrors.update({renderer,scene,camera,settings,now,frameMs,
      context:splitCameras?.length>1?null:familyMirrorContext?.()});
    const split=splitCameras?.length>1&&renderCouchView({renderer,scene,cameras:splitCameras,
      width:container.clientWidth,height:container.clientHeight,
      onCamera:view=>skyDome?.position.set(view.position.x,view.position.y-12,view.position.z)});
    if (!split && composer) composer.render();
    else if (!split) renderer.render(scene, camera);
    // Rolling half-second sample on wall-clock timestamps. Using the clamped
    // simulation delta here would hide any frame slower than 50 ms.
    if (!sampleStart) sampleStart = now;
    else sampleFrames += 1;
    const sampleSpan = now - sampleStart;
    if (sampleSpan >= 500) {
      stats.fps = Math.round((sampleFrames * 1000) / sampleSpan);
      stats.frameMs = Math.round((sampleSpan / sampleFrames) * 10) / 10;
      stats.drawCalls = renderer.info.render.calls;
      stats.triangles = renderer.info.render.triangles;
      stats.geometries = renderer.info.memory.geometries;
      stats.textures = renderer.info.memory.textures;
      stats.programs = renderer.info.programs?.length || 0;
      sampleFrames = 0;
      sampleStart = now;
      // Draw-call budget for the phone path. A phone loses frames to driver
      // state changes before it loses them to triangles, so a scene over its
      // call cap spends shadows, then post, then draw distance, and only then
      // resolution. Each lever is spent once; the list resets with the scene.
      // Prop density is not a lever: scene builders read it while they build,
      // so lowering it here would only change the next scene.
      if (settings.mobile) {
        const callPolicy = drawCallPolicy({
          sceneId: activeSceneId,
          calls: stats.drawCalls,
          profile: settings,
          spent: spentDrawCallLevers,
          shadowMapSize: stats.shadowMapSize || settings.shadowMapSize || 512,
          post: Boolean(composer),
          distanceScale: farScale,
          renderScale: adaptiveScale,
          renderScaleFloor: MIN_ADAPTIVE_SCALE,
        });
        stats.drawCallBudget = callPolicy.budget;
        if (callPolicy.lever) {
          spentDrawCallLevers.push(callPolicy.lever);
          if (callPolicy.lever === 'shadowMapSize' && moon.shadow) {
            moon.shadow.mapSize.set(callPolicy.shadowMapSize, callPolicy.shadowMapSize);
            moon.shadow.map?.dispose();
            moon.shadow.map = null;
            renderer.shadowMap.needsUpdate = true;
            stats.shadowMapSize = callPolicy.shadowMapSize;
          } else if (callPolicy.lever === 'post' && composer) {
            teardownPost();
          } else if (callPolicy.lever === 'drawDistance') {
            farScale = callPolicy.distanceScale;
            updateAdaptiveVisibility();
            stats.drawScale = farScale;
          } else if (callPolicy.lever === 'renderScale') {
            ladderScale = callPolicy.renderScale;
            applyAdaptiveScale();
          }
          stats.qualityLever = `drawCalls:${callPolicy.lever}`;
        }
      }
      // Let the ladder use the half-second average to decide whether the
      // profile is affordable. The ladder
      // refuses to act inside its warm-up and needs sustained evidence in either
      // direction, so a single stalled frame cannot rewrite the quality.
      const decision = ladder.observe({ frameMs: stats.frameMs, now: clockNow() });
      if (decision.changed) {
        applyLadderStep(decision.step);
        stats.qualityStep = decision.step;
        stats.qualityLever = decision.lever;
      }
      // Two consecutive slow samples lower resolution and draw distance. A
      // profile change resets the floor, so this never compounds silently.
      const quality = adaptiveQuality({ fps: stats.fps, pixelRatio: settings.pixelRatio, drawDistance: settings.drawDistance,
        targetFps: minimumProfileFps(settings.frameRate) });
      // The same window feeds the budget. A frame can hold its frame rate and
      // still be over the scene's measured draw calls or triangles — a spawn
      // leak, a LOD that never switched — and that steps down too, one notch at
      // a time, since draw distance is what actually removes draws.
      const budget = currentBudget();
      const overBudget = budget.over.length > 0;
      const target = Math.min(
        quality.scale,
        overBudget ? Math.max(MIN_ADAPTIVE_SCALE, Math.round((pressureScale - ADAPTIVE_STEP) * 100) / 100) : 1,
      );
      if (target < pressureScale) {
        fastSamples = 0;
        slowSamples += 1;
        if (slowSamples >= 2) {
          slowSamples = 0;
          pressureScale = target;
          applyAdaptiveScale();
        }
      } else if (target > pressureScale) {
        slowSamples = 0;
        fastSamples += 1;
        // Eight good half-second windows restore the profile ceiling.
        if (fastSamples >= 8) {
          fastSamples = 0;
          pressureScale = target;
          applyAdaptiveScale();
        }
      } else {
        slowSamples = 0;
        fastSamples = 0;
      }
    }
  }
  /** Everything the acceptance run needs to prove what a profile is doing. */
  function graphicsReadout() {
    return {
      profile: activeProfile,
      label: settings.label,
      requested: profile,
      pixelRatio: renderer.getPixelRatio(),
      renderScale: settings.renderScale,
      frameRateTarget: settings.frameRate,
      buffer: {width:renderer.domElement.width,height:renderer.domElement.height},
      resolutionCeiling: useMobilePixelCeiling() ? '1080p' : '1440p',
      nativePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      shadows: renderer.shadowMap.enabled,
      shadowMapSize: settings.shadowMapSize,
      shadowExtent: settings.shadowExtent,
      drawDistance: settings.drawDistance,
      propDensity: settings.propDensity,
      dynamicLights: settings.dynamicLights,
      post: !!composer,
      bloom: bloomPass?.enabled ? bloomPass.strength : 0,
      nextgen: {
        ssr: Boolean(nextgenSsr?.enabled), ssrFrames:nextgenSsr?.frames || 0, ssrReason:ssrPlan.reason,
        ssrTargets:nextgenContext.reflectors.length, ssrBuffer:nextgenSsr?.target ? [...nextgenSsr.size] : null,
        depthOfField:Boolean(nextgenDof?.enabled), bloom:Boolean(bloomPass?.enabled && nextgenDesktop(settings)), bloomRequested:nextgenOpt.bloom,
        materials:nextgenMaterialCacheStats(),
      },
      ambientOcclusion: !!(gtaoPass && gtaoPass.enabled),
      vignette: settings.vignette || 0,
      reflections: settings.reflections ? 'HDR environment maps (boosted)' : 'HDR environment maps',
      anisotropy: settings.anisotropy,
      detail: settings.detail,
      environment: environmentMode,
      environmentProbeTier,
      environmentResolution: settings.environmentSize,
      webgl: renderer.capabilities?.isWebGL2 ? 'WebGL 2' : 'WebGL 1',
      webgpu: typeof navigator !== 'undefined' && navigator.gpu ? 'API present (WebGL 2 renderer in use)' : 'unavailable',
      // The device string decides whether a measurement means anything at all.
      renderer: softwareRenderer,
      lightingPreview: { optedIn: realisticLightingEnabled, applied: tuneExposure(1) !== 1, exposure: renderer.toneMappingExposure },
      qualityStep: ladder.step,
      qualityLever: ladder.lever,
      stats: { ...stats },
      memory: {
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      },
    };
  }

  // A WebGL canvas that has never rendered is opaque black, which is exactly
  // what the first desktop capture showed: HUD over a dead rectangle. Painting
  // the built scene once here means the very first composite is the world,
  // before the caller reveals the HUD or the loop has had a frame.
  try {
    renderer.render(scene, camera);
  } catch (error) {
    console.warn('[world] first frame failed', error);
  }

  frame = requestAnimationFrame(loop);

  return {
    renderer,
    scene,
    camera,
    settings,
    /**
     * Render the current frame through the active post chain and read it back
     * as a PNG. This is the only honest photo path: the canvas has no
     * `preserveDrawingBuffer`, so a later `toDataURL` would return an empty
     * frame. Rendering and reading happen in the same task, before composite.
     */
    captureFrame(copy = (canvas) => canvas.toDataURL('image/png')) {
      try {
        if (composer) composer.render();
        else renderer.render(scene, camera);
        return copy(renderer.domElement);
      } catch (error) {
        console.warn('[world] photo capture failed', error);
        return null;
      }
    },
    profileId,
    get elapsed() {
      return elapsed;
    },
    get profile() {
      return activeProfile;
    },
    /** Measured render performance from the last half-second window. */
    get stats() {
      return { ...stats };
    },
    get timeOfDay() {
      return activeTimeOfDay;
    },
    get weather() {
      return weatherState;
    },
    get adaptiveScale() {
      return adaptiveScale;
    },
    /** Scene id whose draw-call budget is in force; set by the session. */
    setSceneId,
    get sceneId() {
      return activeSceneId;
    },
    /** Draw-call levers spent in this scene, in order. */
    get drawCallLevers() {
      return spentDrawCallLevers.slice();
    },
    /** Measured budget: draw calls, triangles, textures, mixers and actors. */
    get budget() {
      return currentBudget();
    },
    /** The session supplies the actor and mixer counts it actually drives. */
    setBudgetCounts(source) {
      budgetCounts = typeof source === 'function' ? source : () => ({ mixers: 0, actors: 0 });
    },
    /** A new scene or profile has a new baseline. */
    resetBudget() {
      budgetBaseline = null;
      // Scene attachment owns this boundary. Do not paint the old disposed dome.
      skyDome = null;
      if (weatherState) applyWeather(weatherState);
      else if (activePreset) syncSky(activePreset);
    },
    /**
     * Everything the acceptance run needs to prove a profile is real: what was
     * asked for, what the renderer is doing, and what it measured last window.
     */
    get renderInfo() {
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs?.length || 0,
      };
    },
    get graphics() {
      return graphicsReadout();
    },
    /**
     * The measured render report: draws, triangles, textures, programs, frame
     * percentiles, which rung of the degradation ladder is spent and why, and
     * the material groups that are draw calls waiting to be merged.
     */
    renderBudget() {
      return {
        step: ladder.step,
        lever: ladder.lever,
        report: () => buildRenderReport({
          graphics: graphicsReadout(),
          ladder,
          frameSamples,
          mergeCandidates: summariseMergeCandidates(scene),
          profile: activeProfile,
          adaptiveScale,
          software: softwareRenderer,
        }),
      };
    },
    /** Re-apply the profile's anisotropy to everything now in the scene. */
    applyTextureQuality,
    /** Manual LOD thresholds for this profile's draw distance. */
    lodDistances: () => lodDistancesFor(settings.drawDistance),
    applyProfile,
    setNextgenScene,
    setFamilyMirrorContext,
    familyMirrorState:familyMirrors.snapshot,
    setNextgenPreferences,
    setPhotoLens(options) {
      photoLens = options == null ? null : normalizePhotoLens(options);
      updateNextgenPasses();
      return { ...photoLens, available:photoLensAvailable, active:photoLensAvailable && Boolean(nextgenDof?.enabled) };
    },
    setNextgenFocusDistance(distance) {
      if (photoLens) return;
      const before = nextgenFocus;
      nextgenFocus = Number.isFinite(distance) ? distance : null;
      if (before === null && nextgenFocus === null) return;
      if (nextgenDof?.enabled && Number.isFinite(nextgenFocus) && Math.abs((before || 0)-nextgenFocus) < 0.25) {
        nextgenDof.setFocusDistance(nextgenFocus);
      } else if (nextgenOpt.depth) updateNextgenPasses();
    },
    applyTimeOfDay,
    setRealisticLighting(enabled) {
      realisticLightingEnabled = enabled === true;
      updateNextgenPasses();
      if (activePreset) applyPreset(activePreset);
    },
    applyHour,
    applyWeather,
    resize,
    suspendScene(value) {
      sceneSuspended = Boolean(value);
      // Do not charge the overlay's time against the world's render budget.
      previousRenderedAt = null;
      frameSamples.length = 0;
      sampleStart = 0;
      sampleFrames = 0;
    },
    stop() {
      if (!running) return;
      running = false;
      environmentDisposed = true;
      environmentToken += 1;
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', scheduleViewportResize);
      window.removeEventListener('orientationchange', scheduleViewportResize);
      window.visualViewport?.removeEventListener('resize', scheduleViewportResize);
      document.removeEventListener('fullscreenchange', scheduleViewportResize);
      document.removeEventListener('webkitfullscreenchange', scheduleViewportResize);
      if (viewportResizeFrame) cancelAnimationFrame(viewportResizeFrame);
      familyMirrors.clear();familyMirrorContext=null;
      teardownPost();
      scene.environment = null;
      hdrTargets.dispose();
      proceduralEnvironmentTarget?.dispose?.();
      for (const source of hdrCache.values()) source.dispose?.();
      hdrCache.clear();
      pmrem.dispose();
      moon.shadow.map?.dispose?.();
      renderer.dispose();
      renderer.domElement.remove();
    },
    disposeScene(root) {
      root.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          const list = Array.isArray(node.material) ? node.material : [node.material];
          list.forEach((mat) => {
            releaseNextgenMaterialDetail(mat);
            Object.values(mat).forEach((value) => {
              if (value && value.isTexture) value.dispose();
            });
            mat.dispose();
          });
        }
      });
    },
    /** Distance-based asset streamer: scenes register assets to load/unload by player distance. */
    assetStreamer,
    /** Object pool manager: scenes acquire pooled objects to avoid GC pauses. */
    poolManager,
    /** Pre-warmed vector3 pool for per-frame temporary math. */
    vectorPool,
    /** Canvas texture resolution cap for this profile (px). */
    get textureResolution() { return textureResolutionFor(settings); },
    /** Whether post-processing is enabled for this profile. */
    get postEnabled() { return !!composer; },
    /** Whether reflections are enabled for this profile. */
    get reflectionsEnabled() { return settings.reflections; },
    /** Whether ambient occlusion is enabled for this profile. */
    get aoEnabled() { return !!gtaoPass?.enabled; },
    /** Android contract detection result, null when not a weak device. */
    androidContract,
  };
}

const checkWebGlSupport = createWebGlSupportProbe();

export function webglSupported() {
  return checkWebGlSupport();
}
