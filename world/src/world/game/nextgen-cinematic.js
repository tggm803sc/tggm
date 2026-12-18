/** A bounded lens pass on the existing HDR composer. It uses the scene depth
 * already rendered for GTAO, not a second scene render, ray trace or renderer. */
import { Vector2 } from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const ULTRA = new Set(['pc-ultra', 'tv']);
const HIGH = new Set(['pc-high', 'pc']);
export const NEXTGEN_DOF_MAX_PIXELS = 3840 * 2160;
const MIN_FOCUS = 1.3;
const MAX_FOCUS = 85;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function canUseNextgenDof({
  profile, optedIn = false, realisticLighting = false, webgl2 = false, halfFloat = false,
  constrained = false, reducedMotion = false, depthReady = false, qualityStep = 0,
  width = 0, height = 0, focusDistance = null,
} = {}) {
  const eligibleProfile = ULTRA.has(profile) || (HIGH.has(profile) && realisticLighting === true);
  return eligibleProfile && optedIn === true && webgl2 === true && halfFloat === true && !constrained &&
    !reducedMotion && depthReady === true && qualityStep < 2 &&
    width > 0 && height > 0 && width * height <= NEXTGEN_DOF_MAX_PIXELS &&
    Number.isFinite(focusDistance) && focusDistance >= MIN_FOCUS && focusDistance <= MAX_FOCUS;
}

const BLOOM = Object.freeze({
  default: { strength: 0.14, radius: 0.31, threshold: 0.88 },
  stage: { strength: 0.22, radius: 0.42, threshold: 0.88 },
  vehicle: { strength: 0.15, radius: 0.28, threshold: 0.84 },
  studio: { strength: 0.17, radius: 0.35, threshold: 0.83 },
});

/** Bright isolated practicals get modest glow in linear color; no opaque
 * emissive layers, flashes, or additional bloom targets are needed. */
export function nextgenBloomPolicy({ settings = {}, enabled = true, sceneHint = 'default', reducedMotion = false } = {}) {
  if (enabled !== true || !settings.post || settings.mobile === true ||
      !(HIGH.has(settings.id) || ULTRA.has(settings.id)) || !(Number(settings.bloom) > 0)) {
    return { enabled: false, strength: 0, radius: 0, threshold: 1, softKnee: 0.09 };
  }
  const profile = Object.hasOwn(BLOOM, sceneHint) ? BLOOM[sceneHint] : BLOOM.default;
  return {
    enabled: true,
    strength: Math.min(Number(settings.bloom), profile.strength) * (reducedMotion ? 0.8 : 1),
    radius: profile.radius,
    threshold: profile.threshold,
    softKnee: 0.09,
  };
}

/** Reuse UnrealBloomPass. The soft knee and exposure-stable cutoff keep
 * nearby emitters atmospheric without blooming whole screens or HUD labels. */
export function tuneNextgenBloom(pass, options = {}) {
  const next = nextgenBloomPolicy(options);
  if (!pass) return next;
  Object.assign(pass, {
    enabled: next.enabled,
    strength: next.strength,
    radius: next.radius,
    threshold: next.threshold,
  });
  if (pass.highPassUniforms?.smoothWidth) pass.highPassUniforms.smoothWidth.value = next.softKnee;
  return next;
}

export const NEXTGEN_DOF_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tSceneDepth: { value: null },
    uDepthReady: { value: 0 },
    uCameraNear: { value: 0.1 },
    uCameraFar: { value: 350 },
    uFocus: { value: 12 },
    uFocusBand: { value: 1.3 },
    uFadeRange: { value: 5.2 },
    uRadius: { value: 5.0 },
    uTexelSize: { value: new Vector2(1, 1) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }
  `,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tSceneDepth;
    uniform float uDepthReady;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uFocus;
    uniform float uFocusBand;
    uniform float uFadeRange;
    uniform float uRadius;
    uniform vec2 uTexelSize;
    varying vec2 vUv;

    float viewDistance(vec2 uv) {
      float raw = texture2D(tSceneDepth, uv).r;
      return -perspectiveDepthToViewZ(raw, uCameraNear, uCameraFar);
    }

    void contribute(
      vec2 offset, float centerDepth, inout vec3 total, inout float weight
    ) {
      vec2 uv = clamp(vUv + offset, uTexelSize * 0.5, 1.0 - uTexelSize * 0.5);
      float tapDepth = viewDistance(uv);
      // Respect silhouettes. In-focus characters, signs, road stripes and
      // deck rails are not dragged across the background out of their layer.
      float tolerance = max(0.35, centerDepth * 0.12);
      float samePlane = 1.0 - smoothstep(tolerance, tolerance * 2.0, abs(tapDepth - centerDepth));
      if (samePlane < 0.01) return;
      total += texture2D(tDiffuse, uv).rgb * samePlane;
      weight += samePlane;
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      if (uDepthReady < 0.5) {
        gl_FragColor = base;
        return;
      }
      float depth = viewDistance(vUv);
      float softness = smoothstep(uFocusBand, uFocusBand + uFadeRange, abs(depth - uFocus));
      if (softness < 0.025) {
        gl_FragColor = base;
        return;
      }
      vec2 radius = uTexelSize * uRadius * softness;
      // Fixed rotated taps: bounded work, temporal stability and no motion
      // streaks. The circle of confusion is capped at six physical pixels.
      vec3 accum = base.rgb * 2.0;
      float weight = 2.0;
      contribute(radius * vec2(-0.64, -0.63), depth, accum, weight);
      contribute(radius * vec2( 0.11, -1.00), depth, accum, weight);
      contribute(radius * vec2( 0.94, -0.17), depth, accum, weight);
      contribute(radius * vec2( 0.62,  0.68), depth, accum, weight);
      contribute(radius * vec2(-0.09,  0.96), depth, accum, weight);
      contribute(radius * vec2(-0.94,  0.18), depth, accum, weight);
      gl_FragColor = vec4(mix(base.rgb, accum / weight, softness), base.a);
    }
  `,
};

/** Ephemeral camera controls. Meters are scene units, and thickness is the
 * width of the sharp depth band, not a blur over the whole screen. */
export function normalizePhotoLens(input = {}) {
  return {
    enabled: input?.enabled === true,
    focus: Number.isFinite(input?.focus) ? clamp(input.focus, MIN_FOCUS, MAX_FOCUS) : 4,
    thickness: Number.isFinite(input?.thickness) ? clamp(input.thickness, 0.3, 12) : 1.6,
  };
}

export function nextgenFocusParams(distance, thickness = null) {
  const focus = Number.isFinite(distance) ? clamp(distance, MIN_FOCUS, MAX_FOCUS) : 12;
  const band = Number.isFinite(thickness) ? clamp(thickness, 0.3, 12) / 2 : Math.max(0.55, focus * 0.11);
  const fade = Number.isFinite(thickness) ? Math.max(0.75, band * 1.6) : Math.max(2.1, focus * 0.44);
  return { focus, band, fade };
}

/** Construct only when opted in; EffectComposer owns resizing and disposal.
 * GTAO retains ownership of the supplied DepthTexture. */
export function createNextgenDofPass(camera, { depthTexture = null } = {}) {
  const pass = new ShaderPass(NEXTGEN_DOF_SHADER);
  pass.name = 'TggCinematicDepthOfField';
  pass.enabled = false;
  pass.material.depthTest = false;
  pass.material.depthWrite = false;
  const { uniforms } = pass;
  pass.setFocusDistance = (meters, thickness = null) => {
    const { focus, band, fade } = nextgenFocusParams(meters, thickness);
    uniforms.uFocus.value = focus;
    uniforms.uFocusBand.value = band;
    uniforms.uFadeRange.value = fade;
    return focus;
  };
  pass.setDepthTexture = (value) => {
    uniforms.tSceneDepth.value = value;
    uniforms.uDepthReady.value = value ? 1 : 0;
  };
  pass.setSize = (width, height) => {
    const physicalWidth = Math.max(1, Number(width) || 1);
    const physicalHeight = Math.max(1, Number(height) || 1);
    uniforms.uTexelSize.value.set(1 / physicalWidth, 1 / physicalHeight);
    uniforms.uRadius.value = clamp(Math.min(physicalWidth, physicalHeight) * 0.009, 2.8, 6);
  };
  const render = pass.render.bind(pass);
  pass.render = (...args) => {
    uniforms.uCameraNear.value = camera.near;
    uniforms.uCameraFar.value = camera.far;
    render(...args);
  };
  pass.setFocusDistance(12);
  pass.setDepthTexture(depthTexture);
  return pass;
}
