/**
 * __PROJECT_NAME__ — deterministic terrain core.
 *
 * Pure heightfield maths: the browser mesh, collision checks and unit tests
 * all read the same seed, preset and size. No Three.js or DOM dependency.
 */
import { TERRAIN_PRESETS } from './world-document.js';

const TAU = Math.PI * 2;
const DEFAULT_SEED = 7;

const numeric = (value, fallback) => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, numeric(value, min)));

export function terrainSettings(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    preset: TERRAIN_PRESETS[source.preset] ? source.preset : 'rolling-hills',
    seed: Math.max(0, Math.round(numeric(source.seed, DEFAULT_SEED))),
    size: clamp(source.size, 20, 300),
    segments: Math.round(clamp(source.segments, 16, 128)),
    height: clamp(source.height, 0, 40),
  };
}

function phases(seed) {
  const offset = Math.max(0, Math.round(Number(seed) || 0)) * 0.017;
  return { a: offset, b: offset * 1.73, c: offset * 0.61 };
}

function wave(x, z, size, seed) {
  const { a, b, c } = phases(seed);
  const u = (x / Math.max(1, size)) * TAU;
  const v = (z / Math.max(1, size)) * TAU;
  return (
    Math.sin(u * 1.2 + a) * 0.34 +
    Math.cos(v * 1.65 - b) * 0.3 +
    Math.sin((u + v) * 0.82 + c) * 0.22 +
    Math.cos((u - v) * 2.1 + a * 0.5) * 0.14
  );
}

/**
 * Height in metres at a world-space x/z coordinate.
 */
export function heightAt(input = {}, x = 0, z = 0) {
  const settings = terrainSettings(input);
  if (settings.preset === 'flat' || settings.height === 0) return 0;
  const half = settings.size / 2;
  const px = clamp(x, -half, half);
  const pz = clamp(z, -half, half);
  const edge = Math.max(Math.abs(px), Math.abs(pz)) / Math.max(1, half);
  const base = wave(px, pz, settings.size, settings.seed);
  if (settings.preset === 'valley') {
    const bowl = Math.min(1, Math.hypot(px, pz) / Math.max(1, half * 0.78));
    return Math.max(0, settings.height * (0.08 + bowl * bowl * 0.82 + base * 0.08));
  }
  if (settings.preset === 'city-basin') {
    return Math.max(0, settings.height * (0.06 + Math.pow(edge, 2) * 0.78 + base * 0.08));
  }
  return Math.max(0, settings.height * (0.5 + base * 0.42));
}

export function slopeAt(input = {}, x = 0, z = 0) {
  const settings = terrainSettings(input);
  const step = Math.max(0.25, settings.size / settings.segments);
  const dx = (heightAt(settings, x + step, z) - heightAt(settings, x - step, z)) / (step * 2);
  const dz = (heightAt(settings, x, z + step) - heightAt(settings, x, z - step)) / (step * 2);
  return {
    dx,
    dz,
    degrees: (Math.atan(Math.hypot(dx, dz)) * 180) / Math.PI,
  };
}

export function terrainStats(input = {}) {
  const settings = terrainSettings(input);
  const cells = settings.segments * settings.segments;
  return {
    preset: settings.preset,
    size: settings.size,
    segments: settings.segments,
    height: settings.height,
    vertices: (settings.segments + 1) ** 2,
    triangles: cells * 2,
    bounds: settings.size / 2,
  };
}

/**
 * Positions are flat [x, y, z] triples, indexed for a Three.js BufferGeometry.
 */
export function buildTerrainGrid(input = {}) {
  const settings = terrainSettings(input);
  const row = settings.segments + 1;
  const half = settings.size / 2;
  const cell = settings.size / settings.segments;
  const positions = new Float32Array(row * row * 3);
  const indices = new Uint32Array(settings.segments * settings.segments * 6);
  for (let iz = 0; iz < row; iz += 1) {
    for (let ix = 0; ix < row; ix += 1) {
      const index = iz * row + ix;
      const x = -half + ix * cell;
      const z = -half + iz * cell;
      positions[index * 3] = x;
      positions[index * 3 + 1] = heightAt(settings, x, z);
      positions[index * 3 + 2] = z;
    }
  }
  let cursor = 0;
  for (let iz = 0; iz < settings.segments; iz += 1) {
    for (let ix = 0; ix < settings.segments; ix += 1) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[cursor++] = a;
      indices[cursor++] = c;
      indices[cursor++] = b;
      indices[cursor++] = b;
      indices[cursor++] = c;
      indices[cursor++] = d;
    }
  }
  return { ...terrainStats(settings), settings, positions, indices, row, cell, half };
}

export function clampToTerrain(input = {}, x = 0, z = 0) {
  const settings = terrainSettings(input);
  const half = settings.size / 2;
  return {
    x: clamp(x, -half, half),
    z: clamp(z, -half, half),
    y: heightAt(settings, x, z),
  };
}

export function terrainColor(input = {}) {
  const settings = terrainSettings(input);
  return TERRAIN_PRESETS[settings.preset]?.color || '#31573e';
}

export function isTerrainWalkable(input = {}, x = 0, z = 0, maxSlopeDegrees = 40) {
  const settings = terrainSettings(input);
  const half = settings.size / 2;
  if (Math.abs(x) > half || Math.abs(z) > half) return false;
  return slopeAt(settings, x, z).degrees <= maxSlopeDegrees;
}
