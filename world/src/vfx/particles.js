/**
 * Particle VFX. One shader, preset-driven modes: rising embers/fire, falling
 * rain/snow, explosive sparks, orbital magic. All live under the same bloom.
 */
import * as THREE from 'three';
import { commit, newId, registerObject, setSelection } from '../core/state.js';
import { view } from '../core/scene.js';
import { applyParticleLod } from './particle-lod.js';

export const PARTICLE_FORMAT = 'tgg-particle';
export const PARTICLE_VERSION = 1;

export const VFX_PRESETS = {
  embers: {
    label: 'Embers',
    mode: 0,
    count: 420,
    size: 5.5,
    spread: 2.2,
    rise: 3.4,
    speed: 0.35,
    gravity: 0.0,
    turbulence: 0.35,
    colorA: '#ff7a18',
    colorB: '#ffd28a',
    opacity: 0.95,
    blending: 'additive',
  },
  fire: {
    label: 'Fire',
    mode: 0,
    count: 700,
    size: 12,
    spread: 0.75,
    rise: 2.3,
    speed: 0.65,
    gravity: -0.05,
    turbulence: 0.3,
    colorA: '#ff3d00',
    colorB: '#ffe082',
    opacity: 0.9,
    blending: 'additive',
  },
  smoke: {
    label: 'Smoke',
    mode: 0,
    count: 260,
    size: 34,
    spread: 1.0,
    rise: 3.0,
    speed: 0.14,
    gravity: 0.0,
    turbulence: 0.5,
    colorA: '#3c4149',
    colorB: '#a5adb8',
    opacity: 0.28,
    blending: 'normal',
  },
  sparks: {
    label: 'Sparks',
    mode: 2,
    count: 320,
    size: 4.2,
    spread: 1.8,
    rise: 1.2,
    speed: 1.1,
    gravity: 1.4,
    turbulence: 0.7,
    colorA: '#fff1a8',
    colorB: '#ff8a00',
    opacity: 1.0,
    blending: 'additive',
  },
  magic: {
    label: 'Arcane',
    mode: 3,
    count: 380,
    size: 6.5,
    spread: 1.1,
    rise: 1.6,
    speed: 0.5,
    gravity: 0,
    turbulence: 0.2,
    colorA: '#8b5cf6',
    colorB: '#4fd1c5',
    opacity: 0.95,
    blending: 'additive',
  },
  rain: {
    label: 'Rain',
    mode: 1,
    count: 700,
    size: 3.2,
    spread: 6.0,
    rise: 7.0,
    speed: 1.5,
    gravity: 0,
    turbulence: 0.0,
    colorA: '#9ec9ff',
    colorB: '#dff1ff',
    opacity: 0.45,
    blending: 'normal',
  },
  snow: {
    label: 'Snow',
    mode: 1,
    count: 650,
    size: 5.0,
    spread: 6.0,
    rise: 7.0,
    speed: 0.32,
    gravity: 0,
    turbulence: 0.6,
    colorA: '#ffffff',
    colorB: '#cfe6ff',
    opacity: 0.85,
    blending: 'normal',
  },
  fireworks: {
    label: 'Fireworks',
    mode: 2,
    count: 480,
    size: 4.8,
    spread: 2.6,
    rise: 2.2,
    speed: 0.9,
    gravity: 1.2,
    turbulence: 0.2,
    colorA: '#ff4fa3',
    colorB: '#ffe36e',
    opacity: 1.0,
    blending: 'additive',
  },
  aura: {
    label: 'Aura',
    mode: 3,
    count: 260,
    size: 4.0,
    spread: 0.85,
    rise: 2.0,
    speed: 0.22,
    gravity: 0,
    turbulence: 0.15,
    colorA: '#4fd1c5',
    colorB: '#7dd3fc',
    opacity: 0.75,
    blending: 'additive',
  },
};

const PARTICLE_NUMBER_FIELDS = ['size', 'spread', 'rise', 'speed', 'gravity', 'turbulence', 'opacity', 'emission', 'collisionBounce'];
const PARTICLE_COLOR_FIELDS = ['colorA', 'colorB'];

/** Shared parameter rules for presets, live systems and effect assets. */
export function normalizeParticleExtras(params = {}) {
  const frames = [2, 4, 8].includes(Number(params.sheetFrames)) ? Number(params.sheetFrames) : 4;
  return {
    collision: Boolean(params.collision),
    collisionBounce: Math.min(1, Math.max(0, Number(params.collisionBounce ?? 0.45))),
    spriteSheet: Boolean(params.spriteSheet),
    sheetFrames: frames,
  };
}

export function validateParticleParams(params = {}) {
  const errors = [];
  PARTICLE_NUMBER_FIELDS.forEach((key) => {
    if (params[key] != null && !Number.isFinite(Number(params[key]))) errors.push(`${key} must be a number.`);
  });
  if (params.sheetFrames != null && ![2, 4, 8].includes(Number(params.sheetFrames))) errors.push('sheetFrames must be 2, 4 or 8.');
  PARTICLE_COLOR_FIELDS.forEach((key) => {
    if (params[key] != null && !/^#[0-9a-f]{6}$/i.test(params[key])) errors.push(`${key} must be a #rrggbb colour.`);
  });
  return { ok: errors.length === 0, errors };
}

/** Portable particle-system document for a live Points object. */
export function particleDocument(points) {
  const meta = points?.userData?.vfx;
  if (!meta) return null;
  return {
    format: PARTICLE_FORMAT,
    version: PARTICLE_VERSION,
    name: points.name || 'Particle System',
    preset: meta.preset,
    params: { ...(meta.params || {}) },
    transform: {
      position: points.position?.toArray?.() || [0, 0, 0],
      rotation: points.rotation ? [points.rotation.x, points.rotation.y, points.rotation.z] : [0, 0, 0],
      scale: points.scale?.x ?? 1,
    },
  };
}

export function validateParticleDocument(payload) {
  if (!payload || payload.format !== PARTICLE_FORMAT) {
    return { ok: false, errors: ['This is not a TGG particle system.'] };
  }
  const errors = [];
  const version = Number(payload.version ?? PARTICLE_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`Unsupported particle system version “${payload.version}”.`);
  } else if (version > PARTICLE_VERSION) {
    errors.push(`This particle system uses version ${version}; this studio supports version ${PARTICLE_VERSION}.`);
  }
  if (!VFX_PRESETS[payload.preset]) errors.push(`Unknown particle preset “${payload.preset}”.`);
  errors.push(...validateParticleParams(payload.params || {}).errors);
  return { ok: errors.length === 0, errors };
}

const VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uSpread;
  uniform float uSpeed;
  uniform float uGravity;
  uniform float uTurbulence;
  uniform float uRise;
  uniform int uMode;
  uniform float uCollision;
  uniform float uCollisionBounce;
  attribute float aSeed;
  attribute float aScale;
  varying float vLife;
  varying float vSeed;
  varying float vDepth;

  void main() {
    vec3 p = position;
    float life = fract(uTime * uSpeed * 0.22 + aSeed);
    vLife = life;
    vSeed = aSeed;
    if (uMode == 0) {
      p.y += life * uRise;
      p.x += sin(life * 6.283 + aSeed * 21.0) * uTurbulence * life;
      p.z += cos(life * 5.117 + aSeed * 13.0) * uTurbulence * life;
      p.y -= uGravity * life * life * uRise;
    } else if (uMode == 1) {
      float fall = mod(position.y - uTime * uSpeed * (2.2 + aSeed * 2.6), uRise);
      p.y = fall;
      p.x += sin(uTime * 0.6 + aSeed * 30.0) * uTurbulence;
      p.z += cos(uTime * 0.5 + aSeed * 24.0) * uTurbulence;
    } else if (uMode == 2) {
      vec3 dir = normalize(p + vec3(0.0001));
      float cycle = fract(uTime * uSpeed * 0.35 + aSeed * 0.85);
      p = dir * cycle * uSpread * (0.35 + aSeed * 0.9);
      p.y -= uGravity * cycle * cycle * 1.4;
      life = 1.0 - cycle;
      vLife = life;
    } else {
      float angle = uTime * uSpeed * (0.4 + aSeed * 0.7) + aSeed * 6.283;
      float radius = length(position.xz) * (0.85 + 0.25 * sin(uTime * 0.8 + aSeed * 10.0));
      p.x = cos(angle) * radius;
      p.z = sin(angle) * radius;
      p.y = position.y + sin(uTime * 1.1 + aSeed * 12.0) * uTurbulence;
    }
    if (uCollision > 0.5 && p.y < 0.0) p.y = -p.y * uCollisionBounce;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = uSize * aScale * (1.0 / max(-mv.z, 0.2));
    gl_PointSize = clamp(size * 160.0, 0.5, 90.0);
    vDepth = -mv.z;
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  uniform float uEmission;
  uniform sampler2D uSheet;
  uniform float uUseSheet;
  uniform float uFrames;
  varying float vLife;
  varying float vSeed;
  varying float vDepth;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float dist = length(uv);
    if (dist > 0.5) discard;
    float soft = smoothstep(0.5, 0.0, dist);
    vec3 col = mix(uColorA, uColorB, clamp(vLife * 1.3 + vSeed * 0.35, 0.0, 1.0));
    if (uUseSheet > 0.5) {
      float frame = floor(vLife * uFrames * uFrames);
      vec2 cell = vec2(mod(frame, uFrames), floor(frame / uFrames));
      vec2 sheetUv = (cell + gl_PointCoord) / uFrames;
      vec4 texel = texture2D(uSheet, sheetUv);
      soft *= texel.a;
      col *= texel.rgb;
    }
    float fade = smoothstep(0.0, 0.18, vLife) * smoothstep(1.0, 0.55, vLife);
    float alpha = soft * fade * uOpacity;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(col * uEmission, alpha);
  }
`;

export const PARTICLE_VERTEX_SHADER = VERT;
export const PARTICLE_FRAGMENT_SHADER = FRAG;

const SHEET_CACHE = new Map();

function spriteSheetTexture(frames = 4) {
  const grid = [2, 4, 8].includes(Number(frames)) ? Number(frames) : 4;
  if (SHEET_CACHE.has(grid)) return SHEET_CACHE.get(grid);
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const cellSize = 128;
  canvas.width = grid * cellSize;
  canvas.height = grid * cellSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (let frame = 0; frame < grid * grid; frame += 1) {
    const col = frame % grid;
    const row = Math.floor(frame / grid);
    const cx = col * cellSize + cellSize / 2;
    const cy = row * cellSize + cellSize / 2;
    const radius = cellSize * (0.18 + ((frame * 7) % 11) / 55);
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.78)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    if (frame % 3 === 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  SHEET_CACHE.set(grid, texture);
  return texture;
}

const LIVE = new Set();
let tickerStarted = false;

function startTicker() {
  if (tickerStarted) return;
  tickerStarted = true;
  view.frameCallbacks.add((delta, elapsed) => {
    LIVE.forEach((system) => {
      if (!system.parent) {
        LIVE.delete(system);
        return;
      }
      const uniforms = system.material.uniforms;
      uniforms.uTime.value = elapsed;
      applyParticleLod(system, view.camera.position);
      if (system.userData?.followTarget && !appGameActive()) {
        const target = system.userData.followTarget;
        if (target) system.position.copy(target.position);
      }
    });
  });
}

function appGameActive() {
  return false;
}

export function createVfx(presetName = 'embers', overrides = {}) {
  const preset = VFX_PRESETS[presetName] || VFX_PRESETS.embers;
  const params = { ...preset, ...overrides };
  const count = Math.max(16, Math.floor(params.count));
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const scales = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const mode = params.mode;
    let x;
    let y;
    let z;
    if (mode === 0) {
      const r = Math.sqrt(Math.random()) * params.spread;
      const a = Math.random() * Math.PI * 2;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      y = Math.random() * 0.15;
    } else if (mode === 1) {
      x = (Math.random() - 0.5) * params.spread * 2;
      z = (Math.random() - 0.5) * params.spread * 2;
      y = Math.random() * params.rise;
    } else if (mode === 2) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      x = v.x * Math.random() * 0.2;
      y = v.y * Math.random() * 0.2;
      z = v.z * Math.random() * 0.2;
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = 0.35 + Math.random() * 0.65;
      x = Math.cos(a) * r * params.spread;
      z = Math.sin(a) * r * params.spread;
      y = Math.random() * params.rise;
    }
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    seeds[i] = Math.random();
    scales[i] = 0.55 + Math.random() * 0.9;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

  const extras = normalizeParticleExtras(params);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: params.blending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: params.size },
      uSpread: { value: params.spread },
      uSpeed: { value: params.speed },
      uGravity: { value: params.gravity },
      uTurbulence: { value: params.turbulence },
      uRise: { value: params.rise },
      uMode: { value: params.mode },
      uCollision: { value: extras.collision ? 1 : 0 },
      uCollisionBounce: { value: extras.collisionBounce },
      uSheet: { value: extras.spriteSheet ? spriteSheetTexture(extras.sheetFrames) : null },
      uUseSheet: { value: extras.spriteSheet ? 1 : 0 },
      uFrames: { value: extras.sheetFrames },
      uColorA: { value: new THREE.Color(params.colorA) },
      uColorB: { value: new THREE.Color(params.colorB) },
      uOpacity: { value: params.opacity },
      uEmission: { value: params.emission ?? 1 },
    },
  });
  material.name = `TGG ${preset.label}`;

  const points = new THREE.Points(geometry, material);
  points.name = `${preset.label} FX`;
  points.userData.id = newId('vfx');
  points.userData.vfx = {
    format: PARTICLE_FORMAT,
    version: PARTICLE_VERSION,
    preset: presetName,
    params: { ...overrides },
    count,
  };
  points.userData.vfx.extras = extras;
  points.frustumCulled = false;
  points.renderOrder = 5;
  LIVE.add(points);
  startTicker();
  return points;
}

export function addVfx(presetName = 'embers', opts = {}) {
  const points = createVfx(presetName, opts.params || {});
  const target = opts.position
    ? new THREE.Vector3().fromArray(opts.position)
    : new THREE.Vector3(view.controls.target.x, 0, view.controls.target.z);
  points.position.copy(target);
  if (opts.scale) points.scale.setScalar(opts.scale);
  view.world.add(points);
  registerObject(points);
  setSelection([points]);
  commit(`VFX: ${points.name}`);
  return points;
}

export function updateVfx(points, patch) {
  if (!points?.userData?.vfx) return;
  const current = { ...VFX_PRESETS[points.userData.vfx.preset], ...points.userData.vfx.params, ...patch };
  points.userData.vfx.params = { ...points.userData.vfx.params, ...patch };
  const u = points.material.uniforms;
  if (patch.size != null) u.uSize.value = patch.size;
  if (patch.speed != null) u.uSpeed.value = patch.speed;
  if (patch.spread != null) u.uSpread.value = patch.spread;
  if (patch.gravity != null) u.uGravity.value = patch.gravity;
  if (patch.turbulence != null) u.uTurbulence.value = patch.turbulence;
  if (patch.rise != null) u.uRise.value = patch.rise;
  if (patch.opacity != null) u.uOpacity.value = patch.opacity;
  if (patch.emission != null) u.uEmission.value = patch.emission;
  if (patch.colorA) u.uColorA.value.set(patch.colorA);
  if (patch.colorB) u.uColorB.value.set(patch.colorB);
  if (patch.mode != null) u.uMode.value = patch.mode;
  if (patch.collision != null) u.uCollision.value = patch.collision ? 1 : 0;
  if (patch.collisionBounce != null) u.uCollisionBounce.value = Math.min(1, Math.max(0, Number(patch.collisionBounce) || 0));
  if (patch.spriteSheet != null) {
    u.uUseSheet.value = patch.spriteSheet ? 1 : 0;
    if (patch.spriteSheet && !u.uSheet.value) u.uSheet.value = spriteSheetTexture(Number(patch.sheetFrames) || 4);
  }
  if (patch.sheetFrames != null && u.uSheet.value) u.uFrames.value = Number(patch.sheetFrames) || 4;
  if (patch.scale != null) points.scale.setScalar(patch.scale);
  commit('VFX update');
  return current;
}

export function presetList() {
  return Object.entries(VFX_PRESETS).map(([id, def]) => ({ id, label: def.label }));
}
