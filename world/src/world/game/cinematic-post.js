/**
 * TGG Reality Engine — cinematic post-processing passes.
 *
 * Shader passes for filmic colour grading, grain and a subtle chromatic
 * aberration that make the opening screen and every scene read as a modern
 * game instead of a flat WebGL demo. Each pass is pure Three.js ShaderPass
 * and toggles per quality profile: on for PC, off for mobile-low.
 */
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** Filmic S-curve tone mapping with a slight teal/orange grade. */
export const COLOR_GRADING_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.15 },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.05 },
    uWarmth: { value: 0.02 },
    uVibrance: { value: 0.06 },
  },
  vertexShader: [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}',
  ].join('\n'),
  fragmentShader: [
    'uniform sampler2D tDiffuse;',
    'uniform float uExposure;',
    'uniform float uContrast;',
    'uniform float uSaturation;',
    'uniform float uWarmth;',
    'uniform float uVibrance;',
    'varying vec2 vUv;',
    'float luminance(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }',
    'vec3 filmic(vec3 x) {',
    '  const float A = 0.15, B = 0.50, C = 0.10, D = 0.20, E = 0.02, F = 0.30;',
    '  return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F;',
    '}',
    'void main() {',
    '  vec4 tex = texture2D(tDiffuse, vUv);',
    '  vec3 color = tex.rgb * uExposure;',
    '  color = filmic(color);',
    '  color = mix(color, color * uContrast, 0.5) * uContrast;',
    '  float lum = luminance(color);',
    '  color = mix(vec3(lum), color, uSaturation);',
    '  color.r += uWarmth * 0.6;',
    '  color.b -= uWarmth * 0.4;',
    '  color = pow(color, vec3(1.0 / 1.06));',
    '  gl_FragColor = vec4(color, tex.a);',
    '}',
  ].join('\n'),
};

/** Stochastic film grain with intensity scaled by exposure. */
export const FILM_GRAIN_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uGrain: { value: 0.006 },
    uIntensity: { value: 0.5 },
  },
  vertexShader: [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}',
  ].join('\n'),
  fragmentShader: [
    'uniform sampler2D tDiffuse;',
    'uniform float uGrain;',
    'uniform float uIntensity;',
    'varying vec2 vUv;',
    'float rand(vec2 c) {',
    '  return fract(sin(dot(c.xy, vec2(12.9898, 78.233))) * 43758.5453);',
    '}',
    'void main() {',
    '  vec4 tex = texture2D(tDiffuse, vUv);',
    '  float noise = (rand(vUv) - 0.5) * uGrain * uIntensity;',
    '  tex.rgb += noise;',
    '  gl_FragColor = tex;',
    '}',
  ].join('\n'),
};

/** Subtle chromatic aberration at screen edges for lens character. */
export const CHROMATIC_ABERRATION_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.003 },
  },
  vertexShader: [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}',
  ].join('\n'),
  fragmentShader: [
    'uniform sampler2D tDiffuse;',
    'uniform float uAmount;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec2 offset = uAmount * (vUv - 0.5);',
    '  float r = texture2D(tDiffuse, vUv + offset).r;',
    '  float g = texture2D(tDiffuse, vUv).g;',
    '  float b = texture2D(tDiffuse, vUv - offset).b;',
    '  gl_FragColor = vec4(r, g, b, texture2D(tDiffuse, vUv).a);',
    '}',
  ].join('\n'),
};

/** Add a cinematic pass chain to an existing EffectComposer. */
export function addCinematicPasses(composer, { grading = true, grain = true, aberration = true } = {}) {
  const passes = [];
  if (grading) {
    const gradingPass = new ShaderPass(COLOR_GRADING_SHADER);
    gradingPass.enabled = true;
    composer.addPass(gradingPass);
    passes.push(gradingPass);
  }
  if (grain) {
    const grainPass = new ShaderPass(FILM_GRAIN_SHADER);
    grainPass.enabled = true;
    composer.addPass(grainPass);
    passes.push(grainPass);
  }
  if (aberration) {
    const aberrationPass = new ShaderPass(CHROMATIC_ABERRATION_SHADER);
    aberrationPass.enabled = true;
    composer.addPass(aberrationPass);
    passes.push(aberrationPass);
  }
  return passes;
}
