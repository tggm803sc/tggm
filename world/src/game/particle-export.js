/**
 * Standalone particle/VFX export.
 *
 * glTF cannot carry THREE.Points, so the game exporter re-creates authored VFX
 * in the exported runtime from a serialisable document that keeps the exact
 * geometry attributes, preset parameters and world transform. The runtime uses
 * the same shader as the studio, so the effect looks and moves identically.
 */
import * as THREE from 'three';
import {
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
  VFX_PRESETS,
  normalizeParticleExtras,
} from '../vfx/particles.js';

export const GAME_PARTICLE_FORMAT = 'tgg-game-particles';
export const GAME_PARTICLE_VERSION = 1;

const round = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100000) / 100000 : 0;
};

function attributeArray(geometry, name) {
  const attribute = geometry?.attributes?.[name];
  return attribute ? Array.from(attribute.array, round) : [];
}

/**
 * Collect every authored particle system in world space. Returning the Points
 * objects beside their documents lets the GLB builder skip the “dropped points”
 * warning for systems the runtime will re-create.
 */
export function collectGameParticles(root) {
  const systems = [];
  const points = [];
  if (!root) return { systems, points };
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (!object.isPoints || !object.userData?.vfx) return;
    const meta = object.userData.vfx;
    const preset = VFX_PRESETS[meta.preset] || VFX_PRESETS.embers;
    const params = { ...preset, ...(meta.params || {}) };
    const extras = normalizeParticleExtras(params);
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    object.matrixWorld.decompose(position, quaternion, scale);
    const count = Math.max(16, Math.floor(Number(meta.count ?? params.count ?? 16)));
    systems.push({
      format: GAME_PARTICLE_FORMAT,
      version: GAME_PARTICLE_VERSION,
      name: object.name || 'Particle System',
      preset: meta.preset || 'embers',
      count,
      params: {
        mode: Number(params.mode ?? 0),
        size: Number(params.size ?? 5.5),
        spread: Number(params.spread ?? 2.2),
        rise: Number(params.rise ?? 3.4),
        speed: Number(params.speed ?? 0.35),
        gravity: Number(params.gravity ?? 0),
        turbulence: Number(params.turbulence ?? 0.35),
        colorA: params.colorA || '#ff7a18',
        colorB: params.colorB || '#ffd28a',
        opacity: Number(params.opacity ?? 0.95),
        emission: Number(params.emission ?? 1),
        blending: params.blending === 'normal' ? 'normal' : 'additive',
      },
      extras: {
        collision: Boolean(extras.collision),
        collisionBounce: Number(extras.collisionBounce),
        sheetFrames: Number(extras.sheetFrames),
        spriteSheet: Boolean(extras.spriteSheet),
      },
      transform: {
        position: position.toArray().map(round),
        quaternion: quaternion.toArray().map(round),
        scale: scale.toArray().map(round),
      },
      attributes: {
        position: attributeArray(object.geometry, 'position'),
        seed: attributeArray(object.geometry, 'aSeed'),
        scale: attributeArray(object.geometry, 'aScale'),
      },
    });
    points.push(object);
  });
  return { systems, points };
}

/** Visible, named fallbacks for authored features the export cannot carry. */
export function particleExportWarnings(systems = []) {
  return systems
    .filter((system) => system.extras?.spriteSheet)
    .map(
      (system) =>
        `“${system.name}” uses a sprite-sheet texture that the standalone game cannot carry; it renders with the default soft particle sprite.`,
    );
}

/**
 * Runtime source embedded in the exported HTML. It rebuilds each particle
 * system from its document with the studio shader and per-frame `uTime`.
 */
export const PARTICLE_RUNTIME_SOURCE = `
const GAME_PARTICLE_VERT = ${JSON.stringify(PARTICLE_VERTEX_SHADER)};
const GAME_PARTICLE_FRAG = ${JSON.stringify(PARTICLE_FRAGMENT_SHADER)};
function createGameParticleSystem(THREE, def) {
  const params = def.params || {};
  const extras = def.extras || {};
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(def.attributes.position, 3));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(def.attributes.seed, 1));
  geometry.setAttribute('aScale', new THREE.Float32BufferAttribute(def.attributes.scale, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: GAME_PARTICLE_VERT,
    fragmentShader: GAME_PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: params.blending === 'normal' ? THREE.NormalBlending : THREE.AdditiveBlending,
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
      uCollisionBounce: { value: extras.collisionBounce ?? 0.45 },
      uSheet: { value: null },
      uUseSheet: { value: 0 },
      uFrames: { value: extras.sheetFrames || 4 },
      uColorA: { value: new THREE.Color(params.colorA || '#ff7a18') },
      uColorB: { value: new THREE.Color(params.colorB || '#ffd28a') },
      uOpacity: { value: params.opacity ?? 1 },
      uEmission: { value: params.emission ?? 1 },
    },
  });
  material.name = 'TGG ' + (def.preset || 'particles');
  const points = new THREE.Points(geometry, material);
  points.name = def.name || 'Particle System';
  const transform = def.transform || {};
  points.position.fromArray(transform.position || [0, 0, 0]);
  points.quaternion.fromArray(transform.quaternion || [0, 0, 0, 1]);
  points.scale.fromArray(transform.scale || [1, 1, 1]);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}
`;
