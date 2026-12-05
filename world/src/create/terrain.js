/**
 * Editable heightfield terrain. Heights live in the mesh position buffer and
 * layer colours in the vertex-colour buffer, so terrain is serialized by the
 * same raw-geometry path as scanned meshes and survives project save/load.
 *
 * This is a real heightfield editor, not a shader-only backdrop: sculpting,
 * smoothing, flattening, procedural presets, layer colours and mobile
 * resolution reduction all modify the geometry that is exported.
 */
import * as THREE from 'three';
import { app, commit, newId, registerObject, setSelection, touch } from '../core/state.js';
import { attachTransform, onFrame, setOrbitLock, view } from '../core/scene.js';
import {
  DEFAULT_TERRAIN_LAYERS,
  installTerrainLayerShader,
  syncTerrainLayerShader,
  TERRAIN_DEFAULT_TILING,
  terrainTextureCount,
} from './terrain-layers.js';

export { DEFAULT_TERRAIN_LAYERS };

export const TERRAIN_PRESETS = {
  hills: { label: 'Rolling Hills', amplitude: 2.4, scale: 2.1, ridged: false },
  dunes: { label: 'Desert Dunes', amplitude: 1.5, scale: 1.35, ridged: false, dune: true },
  mountains: { label: 'Mountain Ridge', amplitude: 4.2, scale: 1.65, ridged: true },
  island: { label: 'Island Shelf', amplitude: 2.8, scale: 2.4, island: true },
  flats: { label: 'Salt Flats', amplitude: 0.35, scale: 1.2, ridged: false },
  valley: { label: 'Valley Floor', amplitude: 2.1, scale: 2.8, valley: true },
};

export const terrainBrush = {
  active: false,
  mode: 'raise',
  radius: 2.4,
  strength: 0.45,
};

let initialized = false;
let cursor = null;
let sculpting = false;
let strokeChanged = false;
let target = null;

function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Even segment counts between 8 and `max`, so every grid shares one layout. */
function evenSegments(value, max = 192) {
  return Math.max(8, Math.min(max, Math.round(value / 2) * 2));
}

function valueNoise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const tx = smooth(x - xi);
  const ty = smooth(y - yi);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
}

function fbm(x, y, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise(x * freq, y * freq, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

/**
 * Deterministic height generation on a square grid. Returns (segments+1)^2
 * heights in local Y units, row-major by Z then X.
 */
export function generateTerrainHeights({
  segments = 64,
  size = 24,
  preset = 'hills',
  seed = 7,
  amplitude,
  scale,
} = {}) {
  const seg = evenSegments(segments);
  const def = TERRAIN_PRESETS[preset] || TERRAIN_PRESETS.hills;
  const amp = Number.isFinite(Number(amplitude)) ? Number(amplitude) : def.amplitude;
  const freq = Number.isFinite(Number(scale)) ? Number(scale) : def.scale;
  const grid = seg + 1;
  const heights = new Float32Array(grid * grid);
  for (let gz = 0; gz < grid; gz += 1) {
    for (let gx = 0; gx < grid; gx += 1) {
      const nx = (gx / seg - 0.5) * 2;
      const nz = (gz / seg - 0.5) * 2;
      const r = Math.min(1, Math.hypot(nx, nz));
      let h = fbm(nx * freq + 9.2, nz * freq - 3.7, seed, 4);
      if (def.ridged) {
        h = 1 - Math.abs(h * 2 - 1);
        h = h ** 1.7;
      }
      if (def.dune) {
        h = h * 0.35 + Math.sin(nx * 7.5 + h * 5 + seed) * 0.22 + 0.35;
      }
      if (def.island) h *= Math.max(0, 1 - Math.pow(r / 0.92, 2.2));
      if (def.valley) h = h * 0.55 + Math.pow(r, 2) * 0.55;
      h = Math.max(0, h * amp);
      heights[gz * grid + gx] = h;
    }
  }
  return heights;
}

function buildTerrainGeometry({ size = 24, segments = 64, heights }) {
  const seg = evenSegments(segments);
  const grid = seg + 1;
  const count = grid * grid;
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = new Uint32Array(seg * seg * 6);
  let p = 0;
  for (let gz = 0; gz < grid; gz += 1) {
    for (let gx = 0; gx < grid; gx += 1) {
      const i = gz * grid + gx;
      positions[p] = (gx / seg - 0.5) * size;
      positions[p + 1] = heights?.[i] ?? 0;
      positions[p + 2] = (gz / seg - 0.5) * size;
      uvs[i * 2] = gx / seg;
      uvs[i * 2 + 1] = gz / seg;
      p += 3;
    }
  }
  let k = 0;
  for (let gz = 0; gz < seg; gz += 1) {
    for (let gx = 0; gx < seg; gx += 1) {
      const a = gz * grid + gx;
      const b = a + 1;
      const c = a + grid;
      const d = c + 1;
      // Counter-clockwise from above so normals point +Y.
      indices[k] = a;
      indices[k + 1] = c;
      indices[k + 2] = b;
      indices[k + 3] = b;
      indices[k + 4] = c;
      indices[k + 5] = d;
      k += 6;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function terrainMaterial(layers = DEFAULT_TERRAIN_LAYERS) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: false,
  });
  material.userData.terrainLayers = { ...DEFAULT_TERRAIN_LAYERS, ...layers };
  return material;
}

function mixColor(out, a, b, t) {
  out.setRGB(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t,
  );
  return out;
}

/**
 * Bake height/slope layer colours into a geometry's vertex-colour attribute.
 * Pure geometry in, colours + height range out, so LOD levels can be coloured
 * with exactly the same thresholds as the live mesh.
 */
export function terrainLayerColors(geometry, layers = DEFAULT_TERRAIN_LAYERS) {
  const position = geometry?.attributes?.position;
  if (!position) return null;
  const merged = { ...DEFAULT_TERRAIN_LAYERS, ...layers };
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const normal = geometry.attributes.normal;
  geometry.computeBoundingBox();
  const minY = geometry.boundingBox?.min.y ?? 0;
  const span = Math.max(1e-5, (geometry.boundingBox?.max.y ?? 1) - minY);
  const colors = new Float32Array(position.count * 3);
  const low = new THREE.Color(merged.low);
  const mid = new THREE.Color(merged.mid);
  const high = new THREE.Color(merged.high);
  const rock = new THREE.Color(merged.rock);
  const out = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const h = THREE.MathUtils.clamp((position.getY(i) - minY) / span, 0, 1);
    const slope = 1 - Math.abs(normal.getY(i));
    const lowMix = 1 - THREE.MathUtils.smoothstep(h, merged.lowStart, merged.lowEnd);
    const highMix = THREE.MathUtils.smoothstep(h, merged.highStart, merged.highEnd);
    mixColor(out, mid, low, lowMix);
    mixColor(out, out, high, highMix);
    mixColor(out, out, rock, THREE.MathUtils.smoothstep(slope, merged.rockSlope, Math.min(0.95, merged.rockSlope + 0.3)));
    colors[i * 3] = out.r;
    colors[i * 3 + 1] = out.g;
    colors[i * 3 + 2] = out.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.attributes.color.needsUpdate = true;
  return { colors, minY, span, layers: merged };
}

/**
 * Bake layer colours onto the live mesh and sync the layered shader's height
 * range so image maps and vertex tint use the same thresholds.
 */
export function applyTerrainColors(mesh, layers = mesh?.material?.userData?.terrainLayers || DEFAULT_TERRAIN_LAYERS) {
  if (!mesh?.geometry) return null;
  const merged = { ...DEFAULT_TERRAIN_LAYERS, ...layers };
  if (mesh.material) mesh.material.userData.terrainLayers = merged;
  const result = terrainLayerColors(mesh.geometry, merged);
  if (!result) return null;
  syncTerrainLayerShader(mesh.material, { range: { minY: result.minY, span: result.span }, layers: merged });
  if (mesh.material) {
    mesh.material.vertexColors = true;
    mesh.material.roughness = 0.94;
    mesh.material.needsUpdate = true;
  }
  return result.colors;
}

export function createTerrain({
  name = 'Terrain',
  size = 24,
  segments = 64,
  preset = 'hills',
  seed = 7,
  amplitude,
  scale,
  layers = DEFAULT_TERRAIN_LAYERS,
  position = null,
  id = null,
} = {}) {
  const seg = evenSegments(segments);
  const heights = generateTerrainHeights({ segments: seg, size, preset, seed, amplitude, scale });
  const geometry = buildTerrainGeometry({ size, segments: seg, heights });
  const mesh = new THREE.Mesh(geometry, terrainMaterial(layers));
  mesh.name = name;
  mesh.userData.id = id || newId('terrain');
  mesh.userData.geo = { kind: 'raw' };
  mesh.userData.gameTag = 'terrain';
  mesh.userData.terrain = {
    size,
    segments: seg,
    preset,
    seed,
    amplitude: Number.isFinite(Number(amplitude)) ? Number(amplitude) : null,
    scale: Number.isFinite(Number(scale)) ? Number(scale) : null,
    layers: { ...DEFAULT_TERRAIN_LAYERS, ...layers },
  };
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  applyTerrainColors(mesh, layers);
  if (position) mesh.position.fromArray(position);
  else mesh.position.set(view.controls.target.x, 0, view.controls.target.z);
  return mesh;
}

export function addTerrain(options = {}) {
  const mesh = createTerrain(options);
  view.world.add(mesh);
  registerObject(mesh);
  setSelection([mesh]);
  commit('Add terrain');
  return mesh;
}

export function terrainHeightAt(mesh, x, z) {
  const meta = mesh?.userData?.terrain;
  if (!meta) return null;
  const position = baseTerrainGeometry(mesh)?.attributes?.position;
  if (!position) return null;
  const seg = meta.segments;
  const grid = seg + 1;
  const gx = THREE.MathUtils.clamp(((x / meta.size) + 0.5) * seg, 0, seg);
  const gz = THREE.MathUtils.clamp(((z / meta.size) + 0.5) * seg, 0, seg);
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const x1 = Math.min(seg, x0 + 1);
  const z1 = Math.min(seg, z0 + 1);
  const tx = gx - x0;
  const tz = gz - z0;
  const h = (ix, iz) => position.getY(iz * grid + ix);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(h(x0, z0), h(x1, z0), tx),
    THREE.MathUtils.lerp(h(x0, z1), h(x1, z1), tx),
    tz,
  );
}

/* ------------------------------------------------------------------ *
 * Distance LOD
 * ------------------------------------------------------------------ */

export const TERRAIN_LOD_RATIOS = Object.freeze([1, 0.5, 0.25]);
const TERRAIN_LOD_LABELS = Object.freeze(['High', 'Medium', 'Low']);
let lodInitialized = false;
let lodTimer = 0;

function baseTerrainGeometry(mesh) {
  return mesh?.userData?.terrainLod?.base || mesh?.geometry;
}

function terrainCameraDistance(mesh) {
  const position = mesh.getWorldPosition(new THREE.Vector3());
  return view.camera ? view.camera.position.distanceTo(position) : 0;
}

function lodIndexForDistance(distance, size) {
  if (distance > Math.max(24, size * 4)) return 2;
  if (distance > Math.max(8, size * 1.4)) return 1;
  return 0;
}

/** Unique high/medium/low segment counts for a full-resolution grid. */
function terrainLodChain(fullSegments) {
  const chain = [];
  TERRAIN_LOD_RATIOS.forEach((ratio) => {
    const segments = ratio >= 1 ? fullSegments : evenSegments(fullSegments * ratio, fullSegments);
    if (!chain.some((entry) => entry.segments === segments)) chain.push({ ratio, segments });
  });
  return chain;
}

/** Bilinear height samples for a square grid, taken from full detail. */
function sampleTerrainHeights(mesh, segments) {
  const meta = mesh.userData.terrain;
  const heights = new Float32Array((segments + 1) ** 2);
  for (let gz = 0; gz <= segments; gz += 1) {
    for (let gx = 0; gx <= segments; gx += 1) {
      const x = (gx / segments - 0.5) * meta.size;
      const z = (gz / segments - 0.5) * meta.size;
      heights[gz * (segments + 1) + gx] = terrainHeightAt(mesh, x, z) ?? 0;
    }
  }
  return heights;
}

function buildTerrainLodGeometry(mesh, segments) {
  const meta = mesh.userData.terrain;
  const geometry = buildTerrainGeometry({ size: meta.size, segments, heights: sampleTerrainHeights(mesh, segments) });
  terrainLayerColors(geometry, meta.layers);
  return geometry;
}

/** Build (or reuse) the high/medium/low geometry chain without changing display. */
export function ensureTerrainLod(mesh) {
  const meta = mesh?.userData?.terrain;
  if (!meta) return null;
  const existing = mesh.userData.terrainLod;
  const base = existing?.base || mesh.geometry;
  if (existing && existing.baseSegments === meta.segments) return existing;
  if (existing) {
    existing.levels.forEach(({ geometry }) => {
      if (geometry !== existing.base) geometry.dispose();
    });
  }
  const levels = terrainLodChain(meta.segments).map(({ segments }) => ({
    segments,
    geometry: segments === meta.segments ? base : buildTerrainLodGeometry(mesh, segments),
  }));
  mesh.userData.terrainLod = { base, baseSegments: meta.segments, levels, active: 0, auto: existing?.auto !== false };
  return mesh.userData.terrainLod;
}

/** Current LOD facts for the inspector and diagnostics. */
export function terrainLodReport(mesh, { distance = null } = {}) {
  const meta = mesh?.userData?.terrain;
  if (!meta) return null;
  const state = mesh.userData.terrainLod;
  const range = distance ?? terrainCameraDistance(mesh);
  const activeIndex = state?.active ?? 0;
  const auto = state?.auto !== false;
  const triangles = state
    ? (state.levels[activeIndex]?.geometry.index?.count || 0) / 3
    : (mesh.geometry.index?.count || 0) / 3;
  const fullTriangles = meta.segments * meta.segments * 2;
  return {
    auto,
    active: activeIndex,
    level: TERRAIN_LOD_LABELS[activeIndex] || 'High',
    distance: Math.round(range * 10) / 10,
    segments: state?.levels[activeIndex]?.segments ?? meta.segments,
    triangles,
    fullTriangles,
    savings: fullTriangles ? Math.round((1 - triangles / fullTriangles) * 100) / 100 : 0,
    chain: terrainLodChain(meta.segments).map(({ segments }) => ({
      segments,
      triangles: segments * segments * 2,
      cached: !!state?.levels.some((level) => level.segments === segments),
    })),
  };
}

/** Restore the authoritative full-resolution geometry before any edit or save. */
export function ensureTerrainFullDetail(mesh) {
  const state = mesh?.userData?.terrainLod;
  if (!state) return;
  mesh.geometry = state.base;
  state.active = 0;
}

/** Drop the cached chain (after sculpting, regeneration or resizing). */
export function resetTerrainLod(mesh) {
  const state = mesh?.userData?.terrainLod;
  if (!state) return;
  mesh.geometry = state.base;
  state.levels.forEach(({ geometry }) => {
    if (geometry !== state.base) geometry.dispose();
  });
  delete mesh.userData.terrainLod;
}

/** Switch to a specific LOD level; manual selection disables auto mode. */
export function setTerrainLodLevel(mesh, index) {
  const state = ensureTerrainLod(mesh);
  if (!state) return null;
  const next = Math.max(0, Math.min(state.levels.length - 1, Math.round(Number(index) || 0)));
  state.active = next;
  state.auto = false;
  mesh.geometry = state.levels[next].geometry;
  mesh.geometry.computeBoundingSphere();
  return terrainLodReport(mesh);
}

/** 'auto' follows camera distance; a numeric value pins one level. */
export function setTerrainLodMode(mesh, mode) {
  if (mode === 'auto') {
    const state = mesh.userData.terrainLod;
    if (state) state.auto = true;
    updateTerrainLod(mesh, { distance: terrainCameraDistance(mesh) });
    return terrainLodReport(mesh);
  }
  return setTerrainLodLevel(mesh, Number(mode));
}

/** Apply the distance-appropriate level. Near terrain keeps full detail and builds nothing. */
export function updateTerrainLod(mesh, { distance = null } = {}) {
  const meta = mesh?.userData?.terrain;
  if (!meta) return null;
  if (mesh.userData.terrainLod?.auto === false || terrainBrush.active) {
    return terrainLodReport(mesh, { distance });
  }
  const range = distance ?? terrainCameraDistance(mesh);
  let state = mesh.userData.terrainLod;
  const index = Math.min(TERRAIN_LOD_RATIOS.length - 1, lodIndexForDistance(range, meta.size));
  if (index === 0) {
    if (state) {
      state.active = 0;
      mesh.geometry = state.base;
    }
    return terrainLodReport(mesh, { distance: range });
  }
  state = ensureTerrainLod(mesh);
  if (!state) return null;
  state.auto = true;
  const active = Math.min(index, state.levels.length - 1);
  if (state.active !== active) {
    state.active = active;
    mesh.geometry = state.levels[active].geometry;
    mesh.geometry.computeBoundingSphere();
  }
  return terrainLodReport(mesh, { distance: range });
}

export function updateSceneTerrainLod() {
  view.world?.traverse?.((object) => {
    if (isTerrain(object)) updateTerrainLod(object);
  });
}

/** Half-second distance update; cheap because the chain is cached and near terrain skips it. */
export function initTerrainLod() {
  if (lodInitialized) return;
  lodInitialized = true;
  onFrame((delta, elapsed) => {
    if (elapsed - lodTimer < 0.35) return;
    lodTimer = elapsed;
    updateSceneTerrainLod();
  });
}

function terrainGridIndex(mesh, i) {
  const seg = mesh?.userData?.terrain?.segments || 0;
  return seg ? { gx: i % (seg + 1), gz: Math.floor(i / (seg + 1)) } : null;
}

/** Sample the pre-stroke height buffer at a grid cell, clamped to the edge. */
function heightAt(before, seg, gx, gz) {
  const x = THREE.MathUtils.clamp(gx, 0, seg);
  const z = THREE.MathUtils.clamp(gz, 0, seg);
  return before[z * (seg + 1) + x];
}

/**
 * Apply one terrain brush stroke. Coordinates are local to the terrain mesh.
 * Modes: raise, lower, smooth, flatten, noise.
 */
export function sculptTerrain(mesh, { x = 0, z = 0, radius = 2.4, strength = 0.45, mode = 'raise' } = {}) {
  if (!mesh?.userData?.terrain) return { changed: 0 };
  ensureTerrainFullDetail(mesh);
  resetTerrainLod(mesh);
  const position = mesh.geometry?.attributes?.position;
  if (!position) return { changed: 0 };
  const seg = mesh.userData.terrain.segments;
  const grid = seg + 1;
  const r = Math.max(0.05, Number(radius) || 2.4);
  const amount = Math.max(0.001, Number(strength) || 0.45);
  const centerY = terrainHeightAt(mesh, x, z) ?? 0;
  const before = new Float32Array(position.count);
  for (let i = 0; i < position.count; i += 1) before[i] = position.getY(i);
  let changed = 0;
  for (let i = 0; i < position.count; i += 1) {
    const px = position.getX(i);
    const pz = position.getZ(i);
    const dist = Math.hypot(px - x, pz - z);
    if (dist > r) continue;
    const falloff = (1 - dist / r) ** 2;
    let y = before[i];
    if (mode === 'raise') y += falloff * amount * 0.9;
    else if (mode === 'lower') y -= falloff * amount * 0.9;
    else if (mode === 'flatten') y = THREE.MathUtils.lerp(y, centerY, falloff * Math.min(1, amount * 1.4));
    else if (mode === 'noise') y += (hash2(i, Math.round(x * 13 + z * 7), 11) - 0.5) * falloff * amount * 1.2;
    else if (mode === 'smooth') {
      const cell = terrainGridIndex(mesh, i);
      if (!cell) continue;
      // Average the pre-stroke heights: reading the live buffer here made the
      // result depend on vertex order instead of the neighbourhood.
      const avg =
        (heightAt(before, seg, cell.gx - 1, cell.gz) +
          heightAt(before, seg, cell.gx + 1, cell.gz) +
          heightAt(before, seg, cell.gx, cell.gz - 1) +
          heightAt(before, seg, cell.gx, cell.gz + 1)) /
        4;
      y = THREE.MathUtils.lerp(y, avg, falloff * Math.min(1, amount * 1.8));
    }
    if (Math.abs(y - before[i]) > 1e-6) {
      position.setY(i, Math.max(0, y));
      changed += 1;
    }
  }
  if (changed) {
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
    applyTerrainColors(mesh);
    mesh.userData.geo = { kind: 'raw' };
  }
  return { changed };
}

export function smoothTerrain(mesh, iterations = 1) {
  if (!mesh?.userData?.terrain) return 0;
  ensureTerrainFullDetail(mesh);
  resetTerrainLod(mesh);
  const position = mesh.geometry.attributes.position;
  const seg = mesh.userData.terrain.segments;
  const grid = seg + 1;
  let changed = 0;
  for (let it = 0; it < Math.max(1, iterations); it += 1) {
    const source = Float32Array.from({ length: position.count }, (_, i) => position.getY(i));
    for (let gz = 0; gz < grid; gz += 1) {
      for (let gx = 0; gx < grid; gx += 1) {
        const i = gz * grid + gx;
        const left = source[gz * grid + Math.max(0, gx - 1)];
        const right = source[gz * grid + Math.min(seg, gx + 1)];
        const up = source[Math.max(0, gz - 1) * grid + gx];
        const down = source[Math.min(seg, gz + 1) * grid + gx];
        const avg = (left + right + up + down) / 4;
        const next = THREE.MathUtils.lerp(source[i], avg, 0.35);
        if (Math.abs(next - source[i]) > 1e-6) changed += 1;
        position.setY(i, Math.max(0, next));
      }
    }
  }
  position.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
  applyTerrainColors(mesh);
  mesh.userData.geo = { kind: 'raw' };
  return changed;
}

export function setTerrainLayerTextures(mesh, patch = {}) {
  const material = mesh?.material;
  if (!material) return null;
  const maps = { ...(material.userData.terrainTextures || {}), ...(patch.maps || {}) };
  Object.keys(maps).forEach((key) => {
    if (!maps[key]) delete maps[key];
  });
  const tiling = { ...(material.userData.terrainTiling || TERRAIN_DEFAULT_TILING), ...(patch.tiling || {}) };
  const installed = installTerrainLayerShader(material, {
    maps,
    tiling,
    layers: material.userData.terrainLayers,
    range: material.userData.terrainRange,
  });
  mesh.userData.geo = { kind: 'raw' };
  return { ...installed, tiling, count: installed.count };
}

export function setTerrainLayers(mesh, patch = {}) {
  if (!mesh?.userData?.terrain) return null;
  ensureTerrainFullDetail(mesh);
  resetTerrainLod(mesh);
  mesh.userData.terrain.layers = { ...DEFAULT_TERRAIN_LAYERS, ...mesh.userData.terrain.layers, ...patch };
  applyTerrainColors(mesh, mesh.userData.terrain.layers);
  mesh.userData.geo = { kind: 'raw' };
  return mesh.userData.terrain.layers;
}

export function regenerateTerrain(mesh, { preset, seed, amplitude } = {}) {
  const meta = mesh?.userData?.terrain;
  if (!meta) return null;
  resetTerrainLod(mesh);
  const next = {
    preset: preset || meta.preset,
    seed: Number.isFinite(Number(seed)) ? Number(seed) : meta.seed,
    amplitude: Number.isFinite(Number(amplitude)) ? Number(amplitude) : meta.amplitude,
  };
  const heights = generateTerrainHeights({
    segments: meta.segments,
    size: meta.size,
    preset: next.preset,
    seed: next.seed,
    amplitude: next.amplitude,
    scale: meta.scale,
  });
  const geometry = buildTerrainGeometry({ size: meta.size, segments: meta.segments, heights });
  mesh.geometry.dispose();
  mesh.geometry = geometry;
  mesh.userData.terrain = { ...meta, ...next };
  mesh.userData.geo = { kind: 'raw' };
  applyTerrainColors(mesh, meta.layers);
  return mesh;
}

/**
 * Reduce terrain for mobile by resampling the current heights onto a coarser
 * grid. Detail is lost intentionally, but the visible shape and layer colours
 * are retained.
 */
export function optimizeTerrainForMobile(mesh, { maxSegments = 48 } = {}) {
  const meta = mesh?.userData?.terrain;
  if (!meta) return { ok: false, message: 'Select a terrain first.' };
  resetTerrainLod(mesh);
  const segments = evenSegments(maxSegments, maxSegments);
  if (segments >= meta.segments) {
    return { ok: true, message: `Terrain is already at ${meta.segments} segments.`, segments: meta.segments };
  }
  const geometry = buildTerrainGeometry({ size: meta.size, segments, heights: sampleTerrainHeights(mesh, segments) });
  mesh.geometry.dispose();
  mesh.geometry = geometry;
  mesh.userData.terrain = { ...meta, segments };
  mesh.userData.geo = { kind: 'raw' };
  applyTerrainColors(mesh, meta.layers);
  return {
    ok: true,
    message: `Terrain reduced to ${segments}×${segments}.`,
    segments,
  };
}

export function terrainStats(mesh) {
  if (!mesh?.geometry) return null;
  const triangles = mesh.geometry.index ? mesh.geometry.index.count / 3 : 0;
  const meta = mesh.userData?.terrain || {};
  return {
    vertices: mesh.geometry.attributes.position?.count || 0,
    triangles,
    segments: meta.segments || null,
    size: meta.size || null,
    preset: meta.preset || null,
    layers: meta.layers || null,
    textures: terrainTextureCount(mesh.material),
    lodLevel: mesh.userData.terrainLod?.active ?? 0,
    lodCached: !!mesh.userData.terrainLod,
  };
}

export function isTerrain(object) {
  return !!object?.userData?.terrain;
}

/* ------------------------------------------------------------------ *
 * Viewport brush
 * ------------------------------------------------------------------ */

export function initTerrainSculpt() {
  if (initialized) return;
  initialized = true;
  const geometry = new THREE.RingGeometry(0.94, 1, 56);
  geometry.rotateX(-Math.PI / 2);
  cursor = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: '#7ed6b1',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthTest: false,
    }),
  );
  cursor.renderOrder = 999;
  cursor.visible = false;
  cursor.userData.helper = true;
  view.helpers.add(cursor);

  const dom = view.renderer.domElement;
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
}

export function setTerrainSculptActive(active) {
  terrainBrush.active = !!active;
  if (cursor) cursor.visible = false;
  if (view.transform) {
    // The gizmo sits on the terrain origin, so an armed brush must take the
    // pointer exclusively: otherwise the same drag also moves the whole mesh
    // and records a second undo step that makes undo a no-op.
    view.transform.enabled = !terrainBrush.active;
    if (terrainBrush.active) view.transform.visible = false;
    else attachTransform(app.selection);
  }
  if (!terrainBrush.active) {
    sculpting = false;
    target = null;
    setOrbitLock('terrain', false);
  }
}

export function setTerrainBrush(patch = {}) {
  Object.assign(terrainBrush, patch);
}

function pickTerrain(event) {
  const selected = app.selection.find((object) => isTerrain(object));
  if (!selected) return null;
  const rect = view.renderer.domElement.getBoundingClientRect();
  view.raycaster.setFromCamera(
    new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ),
    view.camera,
  );
  const hit = view.raycaster.intersectObject(selected, false)[0];
  return hit ? { hit, terrain: selected } : null;
}

function onPointerDown(event) {
  if (!terrainBrush.active || event.button !== 0) return;
  const picked = pickTerrain(event);
  if (!picked) return;
  target = picked.terrain;
  sculpting = true;
  strokeChanged = false;
  setOrbitLock('terrain', true);
  view.renderer.domElement.setPointerCapture?.(event.pointerId);
  const point = target.worldToLocal(picked.hit.point.clone());
  const result = sculptTerrain(target, { x: point.x, z: point.z, radius: terrainBrush.radius, strength: terrainBrush.strength, mode: terrainBrush.mode });
  strokeChanged = result.changed > 0;
  touch('terrain sculpt');
  view.renderer.domElement.style.cursor = 'crosshair';
}

function onPointerMove(event) {
  if (!terrainBrush.active) return;
  const picked = pickTerrain(event);
  if (picked && cursor) {
    cursor.visible = true;
    cursor.position.copy(picked.hit.point);
    cursor.position.y += 0.02;
    cursor.scale.setScalar(terrainBrush.radius);
  } else if (cursor) cursor.visible = false;
  if (!sculpting || !target) return;
  const now = performance.now();
  if (now - (onPointerMove.last || 0) < 22) return;
  onPointerMove.last = now;
  if (!picked) return;
  const point = target.worldToLocal(picked.hit.point.clone());
  const result = sculptTerrain(target, { x: point.x, z: point.z, radius: terrainBrush.radius, strength: terrainBrush.strength, mode: terrainBrush.mode });
  if (result.changed) strokeChanged = true;
  touch('terrain sculpt');
}

function onPointerUp() {
  if (!sculpting) return;
  sculpting = false;
  setOrbitLock('terrain', false);
  view.renderer.domElement.style.cursor = '';
  if (target && strokeChanged) commit('Sculpt terrain');
  target = null;
  strokeChanged = false;
}
