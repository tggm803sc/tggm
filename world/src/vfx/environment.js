/**
 * Staging environments: procedural sky, ground, fog, key/rim lighting.
 * Also turns captured photos into a matching colour palette so an object scan
 * can be dropped into the light it was shot in.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SCENE_PMREM_SIGMA } from '../core/environment-lighting.js';
import { app, emit } from '../core/state.js';
import { view } from '../core/scene.js';
import { applyWeather } from './weather.js';
import { recordDiagnostic } from '../core/diagnostics.js';
import { PROBE_LIMITS, validateProbeDocument } from './probe-document.js';

export const ENVIRONMENT_FORMAT = 'tgg-environment';
export const ENVIRONMENT_VERSION = 1;

const ENV_COLOR_FIELDS = ['top', 'horizon', 'bottom', 'sun', 'hemiSky', 'hemiGround', 'rim', 'ground', 'fog'];
const ENV_NUMBER_FIELDS = ['sunIntensity', 'hemiIntensity', 'rimIntensity', 'groundRoughness', 'fogDensity', 'exposure', 'stars'];

export const ENV_PRESETS = {
  studio: {
    label: 'Studio',
    top: '#0d1219',
    horizon: '#2a3340',
    bottom: '#080a0e',
    sun: '#fff2dc',
    sunIntensity: 2.6,
    sunPosition: [4.5, 8, 5],
    hemiSky: '#cfe0ff',
    hemiGround: '#241d16',
    hemiIntensity: 1.0,
    rim: '#4fd1c5',
    rimIntensity: 0.7,
    ground: '#1a1f28',
    groundRoughness: 0.82,
    fog: '#080a0e',
    fogDensity: 0.014,
    exposure: 1.05,
    stars: 0.0,
  },
  cityNight: {
    label: 'City Night',
    top: '#03040a',
    horizon: '#2b1a4a',
    bottom: '#09050f',
    sun: '#7a8cff',
    sunIntensity: 0.85,
    sunPosition: [-5, 6, -4],
    hemiSky: '#5c3f9e',
    hemiGround: '#0b0710',
    hemiIntensity: 0.9,
    rim: '#ff4fa3',
    rimIntensity: 2.0,
    ground: '#121019',
    groundRoughness: 0.35,
    fog: '#0a0714',
    fogDensity: 0.026,
    exposure: 1.1,
    stars: 0.55,
  },
  desertDusk: {
    label: 'Desert Dusk',
    top: '#2b1836',
    horizon: '#ff8a4c',
    bottom: '#1a0e12',
    sun: '#ffb072',
    sunIntensity: 3.0,
    sunPosition: [-7, 2.2, 3],
    hemiSky: '#ffb072',
    hemiGround: '#3a2418',
    hemiIntensity: 0.85,
    rim: '#ff6b6b',
    rimIntensity: 0.8,
    ground: '#b98055',
    groundRoughness: 0.95,
    fog: '#3b1f2a',
    fogDensity: 0.022,
    exposure: 1.15,
    stars: 0.15,
  },
  forest: {
    label: 'Forest Day',
    top: '#7fb7c9',
    horizon: '#c7d9b8',
    bottom: '#28331f',
    sun: '#fff4cf',
    sunIntensity: 2.4,
    sunPosition: [3, 9, -2],
    hemiSky: '#bfe6c9',
    hemiGround: '#2b3a22',
    hemiIntensity: 1.15,
    rim: '#9ed36a',
    rimIntensity: 0.45,
    ground: '#3f5133',
    groundRoughness: 1.0,
    fog: '#9db58c',
    fogDensity: 0.018,
    exposure: 1.0,
    stars: 0.0,
  },
  space: {
    label: 'Deep Space',
    top: '#000000',
    horizon: '#0a1020',
    bottom: '#000000',
    sun: '#dfe9ff',
    sunIntensity: 2.0,
    sunPosition: [7, 4, -6],
    hemiSky: '#243b6b',
    hemiGround: '#05060a',
    hemiIntensity: 0.5,
    rim: '#6f8cff',
    rimIntensity: 1.0,
    ground: '#070a12',
    groundRoughness: 0.5,
    fog: '#000000',
    fogDensity: 0.008,
    exposure: 1.0,
    stars: 1.0,
  },
  ocean: {
    label: 'Ocean',
    top: '#0a4a6b',
    horizon: '#7fd6e8',
    bottom: '#04121d',
    sun: '#fff6e0',
    sunIntensity: 2.2,
    sunPosition: [6, 6, 4],
    hemiSky: '#8fdcff',
    hemiGround: '#062230',
    hemiIntensity: 1.0,
    rim: '#5be7ff',
    rimIntensity: 0.7,
    ground: '#0c3950',
    groundRoughness: 0.18,
    fog: '#0d3546',
    fogDensity: 0.02,
    exposure: 1.05,
    stars: 0.0,
  },
  saltFlats: {
    label: 'Salt Flats',
    top: '#6aa5d8',
    horizon: '#e8d9bd',
    bottom: '#b9a689',
    sun: '#fff2d0',
    sunIntensity: 3.2,
    sunPosition: [8, 5, 6],
    hemiSky: '#dff1ff',
    hemiGround: '#b9a689',
    hemiIntensity: 1.0,
    rim: '#ffd9a0',
    rimIntensity: 0.5,
    ground: '#cdbfa4',
    groundRoughness: 0.92,
    fog: '#d8cbb2',
    fogDensity: 0.016,
    exposure: 1.0,
    stars: 0.0,
  },
  club: {
    label: 'Club',
    top: '#05010c',
    horizon: '#2a0b3d',
    bottom: '#050108',
    sun: '#ff4fa3',
    sunIntensity: 1.2,
    sunPosition: [0, 5, 2],
    hemiSky: '#5b2b8f',
    hemiGround: '#0a0410',
    hemiIntensity: 0.6,
    rim: '#4fd1c5',
    rimIntensity: 2.6,
    ground: '#0d0813',
    groundRoughness: 0.25,
    fog: '#12061c',
    fogDensity: 0.03,
    exposure: 1.2,
    stars: 0.2,
  },
  dojo: {
    label: 'Dojo',
    top: '#1c1410',
    horizon: '#6b4a2d',
    bottom: '#120c08',
    sun: '#ffd9a0',
    sunIntensity: 1.6,
    sunPosition: [-2, 4, 3],
    hemiSky: '#ffd9a0',
    hemiGround: '#241a12',
    hemiIntensity: 0.9,
    rim: '#ff9e5e',
    rimIntensity: 0.7,
    ground: '#6a4a2e',
    groundRoughness: 0.8,
    fog: '#1a110b',
    fogDensity: 0.025,
    exposure: 1.1,
    stars: 0.0,
  },
  snow: {
    label: 'Snowfield',
    top: '#9fb8cf',
    horizon: '#e6f0f7',
    bottom: '#c3d2de',
    sun: '#ffffff',
    sunIntensity: 2.0,
    sunPosition: [-4, 7, 5],
    hemiSky: '#dce9f5',
    hemiGround: '#8d9dab',
    hemiIntensity: 1.3,
    rim: '#bcd7ff',
    rimIntensity: 0.5,
    ground: '#dce7ef',
    groundRoughness: 0.7,
    fog: '#c8d6e3',
    fogDensity: 0.02,
    exposure: 0.98,
    stars: 0.0,
  },
};

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vDir;
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uStars;
  uniform float uTime;
  uniform float uHaze;
  uniform float uCloud;
  uniform vec3 uCloudColor;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amp * hash(floor(p));
      p *= 2.03;
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(uBottom, uHorizon, smoothstep(0.0, 0.5, h));
    col = mix(col, uTop, smoothstep(0.48, 0.98, h));
    if (uCloud > 0.001 && dir.y > 0.0) {
      vec2 cloudUv = dir.xz / (dir.y + 0.24) * 2.2 + uTime * 0.004;
      float cloud = fbm(cloudUv);
      cloud = smoothstep(0.58 - uCloud * 0.34, 0.9, cloud) * smoothstep(0.0, 0.22, dir.y);
      col = mix(col, uCloudColor, cloud * uCloud * 0.72);
    }
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunDot, 350.0) * 3.0;
    col += uSunColor * pow(sunDot, 10.0) * 0.22;
    float haze = pow(1.0 - abs(dir.y), 3.0) * uHaze;
    col = mix(col, uHorizon, clamp(haze, 0.0, 0.65));
    if (uStars > 0.001 && dir.y > 0.01) {
      vec2 cell = floor(dir.xz / max(dir.y, 0.001) * 90.0);
      float n = hash(cell);
      float star = step(0.995, n) * (0.5 + 0.5 * sin(uTime * 1.5 + n * 40.0));
      col += vec3(star) * uStars;
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

let initialized = false;
let skyMesh = null;
let groundMesh = null;
let waterMesh = null;
let waterNormal = null;
let envMap = null;
let pmremTarget = null;
let pmremSource = 'room';
let pmremRevision = 0;
let pmremUpdatedAt = 0;
let pmremTimer = null;
let state = {
  ...ENV_PRESETS.studio,
  preset: 'studio',
  clouds: 0.12,
  timeOfDay: null,
  weather: { type: 'clear', intensity: 0.6 },
  water: { enabled: false, height: 0.02, color: '#0e4b58', opacity: 0.72 },
  probes: [],
};

export function initEnvironment() {
  if (initialized) return;
  initialized = true;

  const skyGeo = new THREE.SphereGeometry(120, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color('#0d1219') },
      uHorizon: { value: new THREE.Color('#2a3340') },
      uBottom: { value: new THREE.Color('#080a0e') },
      uSunColor: { value: new THREE.Color('#fff2dc') },
      uSunDir: { value: new THREE.Vector3(4.5, 8, 5).normalize() },
      uStars: { value: 0 },
      uTime: { value: 0 },
      uHaze: { value: 0.18 },
      uCloud: { value: 0.12 },
      uCloudColor: { value: new THREE.Color('#d9e2ea') },
    },
  });
  skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.userData.helper = true;
  skyMesh.frustumCulled = false;
  view.envGroup.add(skyMesh);
  skyMesh.renderOrder = -10;

  const groundGeo = new THREE.CircleGeometry(90, 96);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: '#1a1f28',
    roughness: 0.82,
    metalness: 0.05,
  });
  groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  groundMesh.userData.helper = true;
  groundMesh.name = 'Ground';
  view.envGroup.add(groundMesh);
  view.ground = groundMesh;

  const waterGeo = new THREE.PlaneGeometry(120, 120, 96, 96);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#0e4b58',
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  waterNormal = makeWaterNormalTexture();
  if (waterNormal) {
    waterMat.normalMap = waterNormal;
    waterMat.normalScale.set(0.35, 0.35);
  }
  waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'Water Surface';
  waterMesh.userData.helper = true;
  waterMesh.receiveShadow = true;
  waterMesh.visible = false;
  view.envGroup.add(waterMesh);

  view.helpers.visible = true;
  if (!refreshEnvironmentPMREM({ reason: 'init' }).ok) useRoomEnvironment();
  applyEnvironment(app.project?.env || { preset: 'studio' }, { silent: true });
  emit('environment:ready');
}

/**
 * A throwaway scene holding only the sky and ground, so PMREM and HDRI export
 * sample the stage lighting without the live props. Meshes share the live
 * materials, so a colour change needs no rebuild.
 */
export function environmentPanoramaScene() {
  const scene = new THREE.Scene();
  [skyMesh, groundMesh].forEach((source) => {
    if (!source) return;
    const copy = new THREE.Mesh(source.geometry, source.material);
    copy.frustumCulled = false;
    scene.add(copy);
  });
  return scene;
}

function useRoomEnvironment() {
  if (!view.renderer) return null;
  const pmrem = new THREE.PMREMGenerator(view.renderer);
  pmremTarget?.dispose();
  try {
    pmremTarget = pmrem.fromScene(new RoomEnvironment(), SCENE_PMREM_SIGMA);
  } finally {
    pmrem.dispose();
  }
  envMap = pmremTarget.texture;
  pmremSource = 'room';
  pmremRevision += 1;
  pmremUpdatedAt = Date.now();
  view.scene.environment = envMap;
  emit('environment:pmrem', { revision: pmremRevision, source: pmremSource, reason: 'room-fallback' });
  return envMap;
}

/** Rebuild the image-based lighting from the live procedural sky. */
export function refreshEnvironmentPMREM({ reason = 'manual' } = {}) {
  if (!view.renderer) return { ok: false, reason: 'no-renderer', revision: pmremRevision };
  if (!skyMesh) return { ok: false, reason: 'no-sky', revision: pmremRevision };
  const pmrem = new THREE.PMREMGenerator(view.renderer);
  try {
    pmremTarget?.dispose();
    pmremTarget = pmrem.fromScene(environmentPanoramaScene(), SCENE_PMREM_SIGMA, 0.1, 400);
  } catch (err) {
    recordDiagnostic('environment', 'PMREM refresh failed', err);
    return { ok: false, reason: 'failed', message: err.message, revision: pmremRevision };
  } finally {
    pmrem.dispose();
  }
  envMap = pmremTarget.texture;
  pmremSource = 'sky';
  pmremRevision += 1;
  pmremUpdatedAt = Date.now();
  view.scene.environment = envMap;
  emit('environment:pmrem', { revision: pmremRevision, source: pmremSource, reason });
  return { ok: true, revision: pmremRevision, source: pmremSource };
}

/** Coalesce slider edits into one PMREM rebuild. */
function scheduleEnvironmentPMREM(reason = 'environment') {
  if (pmremTimer) clearTimeout(pmremTimer);
  pmremTimer = setTimeout(() => {
    pmremTimer = null;
    refreshEnvironmentPMREM({ reason });
  }, 140);
  pmremTimer?.unref?.();
}

export function environmentPMREMReport() {
  return {
    revision: pmremRevision,
    updatedAt: pmremUpdatedAt || null,
    source: pmremSource,
    hasMap: !!envMap,
    rendererReady: !!view.renderer,
    probes: Array.isArray(state.probes) ? state.probes.length : 0,
  };
}

/** Apply an equirectangular HDR texture as the scene environment and backdrop. */
export function applyEquirectEnvironment(texture, { background = true, backgroundIntensity = 0.9 } = {}) {
  if (!texture || !view.renderer) {
    return { ok: false, message: 'An equirectangular texture and a WebGL renderer are required.' };
  }
  texture.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(view.renderer);
  try {
    pmremTarget?.dispose();
    pmremTarget = pmrem.fromEquirectangular(texture);
  } catch (err) {
    recordDiagnostic('environment', 'Equirectangular PMREM failed', err);
    return { ok: false, message: err.message };
  } finally {
    pmrem.dispose();
  }
  envMap = pmremTarget.texture;
  view.scene.environment = envMap;
  if (background) {
    view.scene.background = texture;
    view.scene.backgroundIntensity = backgroundIntensity;
  }
  if (skyMesh) skyMesh.visible = false;
  pmremSource = 'hdri';
  pmremRevision += 1;
  pmremUpdatedAt = Date.now();
  emit('environment:pmrem', { revision: pmremRevision, source: pmremSource, reason: 'equirectangular' });
  return { ok: true, revision: pmremRevision };
}

export function applyEnvironment(config = {}, { silent = false } = {}) {
  const source = typeof config === 'string' ? { preset: config } : config && typeof config === 'object' ? config : {};
  if (source.format === ENVIRONMENT_FORMAT) {
    const check = validateEnvironmentAsset(source);
    if (!check.ok) {
      recordDiagnostic('environment', 'Environment document rejected', check.errors[0]);
      return state;
    }
  }
  const presetKey = source.preset || 'studio';
  const base = ENV_PRESETS[presetKey] || ENV_PRESETS.studio;
  const { format, version, ...values } = source;
  state = { ...base, ...values, preset: presetKey };
  if (!skyMesh) return state;

  const uniforms = skyMesh.material.uniforms;
  uniforms.uTop.value.set(state.top);
  uniforms.uHorizon.value.set(state.horizon);
  uniforms.uBottom.value.set(state.bottom);
  uniforms.uSunColor.value.set(state.sun);
  uniforms.uStars.value = state.stars ?? 0;
  uniforms.uCloud.value = state.clouds ?? 0;
  const sunDir = new THREE.Vector3(...(state.sunPosition || [4, 8, 5])).normalize();
  uniforms.uSunDir.value.copy(sunDir);
  if (state.timeOfDay != null) applyTimeOfDayToLights(state.timeOfDay);

  if (groundMesh) {
    groundMesh.material.color.set(state.ground);
    groundMesh.material.roughness = state.groundRoughness ?? 0.85;
    groundMesh.material.metalness = state.groundMetalness ?? 0.05;
    groundMesh.material.needsUpdate = true;
  }
  if (waterMesh) {
    const water = state.water || {};
    waterMesh.visible = !!water.enabled;
    waterMesh.position.y = Number(water.height) || 0.02;
    waterMesh.material.color.set(water.color || '#0e4b58');
    waterMesh.material.opacity = THREE.MathUtils.clamp(Number(water.opacity) || 0.72, 0.1, 1);
    waterMesh.material.needsUpdate = true;
  }
  applyWeather(state.weather || { type: 'clear' }, { silent: true });
  view.scene.fog = new THREE.FogExp2(new THREE.Color(state.fog).getHex(), state.fogDensity ?? 0.014);
  view.scene.background = new THREE.Color(state.bottom);
  view.renderer.toneMappingExposure = state.exposure ?? 1.05;
  view.sun.color.set(state.sun);
  view.sun.intensity = state.sunIntensity ?? 2.4;
  view.sun.position.set(...(state.sunPosition || [4, 8, 5]));
  view.hemi.color.set(state.hemiSky);
  view.hemi.groundColor.set(state.hemiGround);
  view.hemi.intensity = state.hemiIntensity ?? 1;
  view.rim.color.set(state.rim);
  view.rim.intensity = state.rimIntensity ?? 0.7;

  if (app.project && !silent) {
    app.project.env = serializeEnvironment();
  }
  if (!silent) emit('environment:changed', { env: serializeEnvironment() });
  scheduleEnvironmentPMREM('environment');
  return state;
}

/** Store the probe documents that belong to this environment. */
export function setEnvironmentProbes(list = [], { silent = false } = {}) {
  state.probes = Array.isArray(list) ? JSON.parse(JSON.stringify(list)) : [];
  if (app.project && !silent) app.project.env = serializeEnvironment();
  if (!silent) emit('environment:changed', { env: serializeEnvironment() });
  return state.probes;
}

export function environmentDocument(config = state) {
  const document = JSON.parse(
    JSON.stringify({ ...config, weather: config.weather || weatherStateFromState(), water: { ...(config.water || {}) } }),
  );
  return { ...document, format: ENVIRONMENT_FORMAT, version: ENVIRONMENT_VERSION };
}

export function serializeEnvironment() {
  return environmentDocument(state);
}

export function validateEnvironmentAsset(payload) {
  if (!payload || typeof payload !== 'object' || payload.format !== ENVIRONMENT_FORMAT) {
    return { ok: false, errors: ['This is not a TGG environment document.'] };
  }
  const errors = [];
  const version = Number(payload.version ?? ENVIRONMENT_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`Unsupported environment version “${payload.version}”.`);
  } else if (version > ENVIRONMENT_VERSION) {
    errors.push(`This environment uses version ${version}; this studio supports version ${ENVIRONMENT_VERSION}.`);
  }
  if (payload.preset != null && payload.preset !== 'capture' && !ENV_PRESETS[payload.preset]) {
    errors.push(`Unknown environment preset “${payload.preset}”.`);
  }
  ENV_COLOR_FIELDS.forEach((key) => {
    if (payload[key] != null && !/^#[0-9a-f]{6}$/i.test(String(payload[key]))) errors.push(`${key} must be a #rrggbb colour.`);
  });
  ENV_NUMBER_FIELDS.forEach((key) => {
    if (payload[key] != null && !Number.isFinite(Number(payload[key]))) errors.push(`${key} must be a number.`);
  });
  if (payload.probes != null) {
    if (!Array.isArray(payload.probes)) errors.push('Reflection probes must be an array.');
    else if (payload.probes.length > PROBE_LIMITS.maxProbes) {
      errors.push(`At most ${PROBE_LIMITS.maxProbes} reflection probes are supported.`);
    } else {
      payload.probes.forEach((probe, index) => {
        const check = validateProbeDocument(probe);
        if (!check.ok) errors.push(`Reflection probe ${index + 1}: ${check.errors[0]}`);
      });
    }
  }
  return { ok: errors.length === 0, errors };
}

export function applyEnvironmentAsset(payload, options = {}) {
  const check = validateEnvironmentAsset(payload);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors };
  applyEnvironment(payload, options);
  return { ok: true, state: serializeEnvironment() };
}

function weatherStateFromState() {
  return state.weather || { type: 'clear', intensity: 0.6 };
}

export function setClouds(cover = 0, { silent = false } = {}) {
  state.clouds = THREE.MathUtils.clamp(Number(cover) || 0, 0, 1);
  if (skyMesh) skyMesh.material.uniforms.uCloud.value = state.clouds;
  if (!silent) {
    if (app.project) app.project.env = serializeEnvironment();
    emit('environment:changed', { env: serializeEnvironment() });
  }
  return state.clouds;
}

export function setTimeOfDay(hours = 12, { silent = false } = {}) {
  const h = ((Number(hours) % 24) + 24) % 24;
  state.timeOfDay = h;
  applyTimeOfDayToLights(h);
  if (!silent) {
    if (app.project) app.project.env = serializeEnvironment();
    emit('environment:changed', { env: serializeEnvironment() });
  }
  return h;
}

function applyTimeOfDayToLights(hours) {
  const angle = ((hours - 6) / 24) * Math.PI * 2;
  const elevation = Math.sin(angle);
  const day = THREE.MathUtils.smoothstep(elevation, -0.08, 0.28);
  const radius = 14;
  state.sunPosition = [Math.cos(angle) * radius, Math.max(0.08, elevation * radius), Math.sin(angle * 0.72) * radius * 0.65];
  state.sunIntensity = (ENV_PRESETS[state.preset]?.sunIntensity ?? 2.4) * (0.06 + day * 0.94);
  state.stars = Math.max(0, (1 - day) * 0.75);
  state.hemiIntensity = (ENV_PRESETS[state.preset]?.hemiIntensity ?? 1) * (0.18 + day * 0.82);
  if (skyMesh) {
    const uniforms = skyMesh.material.uniforms;
    uniforms.uStars.value = state.stars;
    uniforms.uSunDir.value.set(...state.sunPosition).normalize();
    uniforms.uSunColor.value.set(day > 0.35 ? state.sun : '#8fa7d9');
  }
  if (view.sun) {
    view.sun.position.set(...state.sunPosition);
    view.sun.intensity = state.sunIntensity;
    view.sun.color.set(day > 0.35 ? state.sun : '#8fa7d9');
  }
  if (view.hemi) view.hemi.intensity = state.hemiIntensity;
}

export function setWeatherOption(type = 'clear', intensity = 0.6) {
  state.weather = { type, intensity };
  applyWeather(state.weather);
  if (app.project) app.project.env = serializeEnvironment();
  emit('environment:changed', { env: serializeEnvironment() });
  return { ...state.weather };
}

export function setWaterOptions(patch = {}) {
  state.water = {
    enabled: false,
    height: 0.02,
    color: '#0e4b58',
    opacity: 0.72,
    ...(state.water || {}),
    ...patch,
  };
  if (waterMesh) {
    waterMesh.visible = !!state.water.enabled;
    waterMesh.position.y = Number(state.water.height) || 0.02;
    waterMesh.material.color.set(state.water.color || '#0e4b58');
    waterMesh.material.opacity = THREE.MathUtils.clamp(Number(state.water.opacity) || 0.72, 0.1, 1);
    waterMesh.material.needsUpdate = true;
  }
  if (app.project) app.project.env = serializeEnvironment();
  emit('environment:changed', { env: serializeEnvironment() });
  return { ...state.water };
}

export function setEnvironmentLighting(intensity = 1) {
  const value = THREE.MathUtils.clamp(Number(intensity) || 0, 0, 3);
  state.environmentIntensity = value;
  view.scene.traverse((object) => {
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    materials.forEach((material) => {
      if (material && 'envMapIntensity' in material) material.envMapIntensity = value;
    });
  });
  if (app.project) app.project.env = serializeEnvironment();
  emit('environment:changed', { env: serializeEnvironment() });
  return value;
}

function makeWaterNormalTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(128, 128);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const i = (y * 128 + x) * 4;
      const nx = Math.sin(x * 0.21 + Math.sin(y * 0.11) * 2.1) * 0.35;
      const ny = Math.cos(y * 0.19 + Math.sin(x * 0.13) * 1.7) * 0.35;
      image.data[i] = 128 + nx * 70;
      image.data[i + 1] = 128 + ny * 70;
      image.data[i + 2] = 255;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 14);
  return texture;
}

export function currentEnvironment() {
  return { ...state };
}

function environmentSource(config) {
  const source = typeof config === 'string' ? { preset: config } : config && typeof config === 'object' ? config : {};
  const preset = source.preset || 'studio';
  return { ...(ENV_PRESETS[preset] || ENV_PRESETS.studio), ...source, preset };
}

/** Blend two presets or environment documents without touching the live scene. */
export function blendEnvironment(from, to, mix = 0.5) {
  const a = environmentSource(from);
  const b = environmentSource(to);
  const t = THREE.MathUtils.clamp(Number(mix) || 0, 0, 1);
  const out = { ...a, ...b, preset: b.preset };
  if (a.weather || b.weather) out.weather = t < 0.5 ? a.weather : b.weather;
  [...ENV_COLOR_FIELDS].forEach((key) => {
    if (!a[key] || !b[key]) return;
    out[key] = `#${new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), t).getHexString()}`;
  });
  [...ENV_NUMBER_FIELDS].forEach((key) => {
    if (!Number.isFinite(Number(a[key])) || !Number.isFinite(Number(b[key]))) return;
    out[key] = THREE.MathUtils.lerp(Number(a[key]), Number(b[key]), t);
  });
  if (Array.isArray(a.sunPosition) && Array.isArray(b.sunPosition)) {
    out.sunPosition = a.sunPosition.map((value, index) =>
      THREE.MathUtils.lerp(Number(value) || 0, Number(b.sunPosition[index]) || 0, t),
    );
  }
  return out;
}

let activeTransition = 0;

/** Ease the live environment to a preset; the final frame commits the project. */
export function transitionEnvironment(config, { duration = 450, onDone } = {}) {
  const id = ++activeTransition;
  const from = currentEnvironment();
  const target = environmentSource(config);
  if (!duration || typeof requestAnimationFrame !== 'function') {
    const next = applyEnvironment(target);
    onDone?.(next);
    return { cancel() {} };
  }
  const start = performance.now();
  const step = (now) => {
    if (id !== activeTransition) return;
    const t = Math.min(1, (now - start) / duration);
    applyEnvironment(blendEnvironment(from, target, t), { silent: true });
    if (t < 1) requestAnimationFrame(step);
    else onDone?.(applyEnvironment(target));
  };
  requestAnimationFrame(step);
  return {
    cancel() {
      if (id === activeTransition) activeTransition += 1;
    },
  };
}

export function environmentPresetList() {
  return Object.entries(ENV_PRESETS).map(([id, value]) => ({ id, label: value.label }));
}

export function tickEnvironment(elapsed, delta) {
  if (skyMesh) skyMesh.material.uniforms.uTime.value = elapsed;
  if (waterNormal && waterMesh?.visible) {
    waterNormal.offset.x += delta * 0.006;
    waterNormal.offset.y += delta * 0.003;
  }
  if (app.game.active) return;
  // very slow drift keeps the sky alive without distracting from the work.
  if (skyMesh) {
    const dir = skyMesh.material.uniforms.uSunDir.value;
    const len = Math.hypot(dir.x, dir.z) || 1;
    const angle = Math.atan2(dir.z, dir.x) + delta * 0.0002;
    skyMesh.material.uniforms.uSunDir.value.set(Math.cos(angle) * len, dir.y, Math.sin(angle) * len);
  }
}

export async function environmentFromImages(images) {
  const palette = { top: [], horizon: [], bottom: [] };
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const samples = images.slice(0, 8);
  for (const image of samples) {
    const src = image.image || image.canvas || image;
    try {
      ctx.drawImage(src, 0, 0, 64, 64);
      const { data } = ctx.getImageData(0, 0, 64, 64);
      for (let y = 0; y < 64; y += 1) {
        for (let x = 0; x < 64; x += 1) {
          const i = (y * 64 + x) * 4;
          const color = [data[i], data[i + 1], data[i + 2]];
          if (y < 18) palette.top.push(color);
          else if (y < 40) palette.horizon.push(color);
          else palette.bottom.push(color);
        }
      }
    } catch (err) {
      console.warn('[TGG] environment sample failed', err);
    }
  }
  const average = (list, fallback) => {
    if (!list.length) return fallback;
    const sum = list.reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]], [0, 0, 0]);
    return `#${sum
      .map((v) => Math.round(v / list.length).toString(16).padStart(2, '0'))
      .join('')}`;
  };
  const config = {
    preset: 'capture',
    label: 'Captured Environment',
    top: average(palette.top, '#101720'),
    horizon: average(palette.horizon, '#35404f'),
    bottom: average(palette.bottom, '#0a0d12'),
    sun: '#ffffff',
    sunIntensity: 2.2,
    sunPosition: [4, 8, 4],
    hemiSky: average(palette.top, '#cfe0ff'),
    hemiGround: average(palette.bottom, '#1a1410'),
    hemiIntensity: 1.0,
    rim: average(palette.horizon, '#4fd1c5'),
    rimIntensity: 0.6,
    ground: average(palette.bottom, '#181c22'),
    groundRoughness: 0.9,
    fog: average(palette.horizon, '#0a0d12'),
    fogDensity: 0.016,
    exposure: 1.05,
    stars: 0,
  };
  return applyEnvironment(config);
}

export async function loadEquirect(urlOrDataUrl) {
  const texture = await new THREE.TextureLoader().loadAsync(urlOrDataUrl);
  const result = applyEquirectEnvironment(texture);
  return result.ok ? envMap : null;
}

export function resetSkyVisibility() {
  if (skyMesh) skyMesh.visible = true;
  view.scene.background = new THREE.Color(state.bottom);
  scheduleEnvironmentPMREM('sky-restored');
}

export function gpuInfo() {
  const gl = view.renderer?.getContext?.();
  if (!gl) return 'Unknown GPU';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'WebGL renderer';
}
