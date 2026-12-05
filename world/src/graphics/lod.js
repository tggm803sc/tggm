/**
 * TGG Graphics Studio — level-of-detail chains.
 *
 * A chain is generated from the asset the studio already holds: level 0 is the
 * asset itself, and each later level is the same hierarchy simplified with a
 * coarser grid for a stated camera distance. Generating a level never mutates
 * the source: every level owns cloned nodes, and only the clone's geometry
 * reference is replaced.
 *
 * What a level deliberately does not touch:
 * - skinned meshes, because their vertices are bound to bones;
 * - instanced and batched meshes, because their geometry is shared per instance;
 * - morph targets, because collapsing vertices destroys the target deltas.
 * Those objects are carried through unchanged and counted in `preserved`, so a
 * report can say a chain kept them rather than pretend it optimized them.
 *
 * UVs and normals survive simplification: the grid collapse averages them per
 * cluster. That keeps a texture mapped, but the averaging can soften seams, so
 * it is reported (`uvAveraged`) rather than sold as free.
 */
import * as THREE from 'three';
import { inspectObject } from './inspect.js';
import { simplifyGeometry } from './optimize.js';

/** Per-device chains. Distances are metres in asset space. */
export const LOD_PROFILES = Object.freeze({
  pc: Object.freeze({
    label: 'PC · High',
    levels: Object.freeze([
      Object.freeze({ ratio: 1, cellRatio: 0, minCell: 0, distance: 0 }),
      Object.freeze({ ratio: 0.5, cellRatio: 2, minCell: 0.005, distance: 14 }),
      Object.freeze({ ratio: 0.25, cellRatio: 4, minCell: 0.01, distance: 32 }),
      Object.freeze({ ratio: 0.1, cellRatio: 8, minCell: 0.02, distance: 70 }),
    ]),
  }),
  android: Object.freeze({
    label: 'Android · Fast',
    levels: Object.freeze([
      Object.freeze({ ratio: 1, cellRatio: 0, minCell: 0, distance: 0 }),
      Object.freeze({ ratio: 0.45, cellRatio: 3, minCell: 0.01, distance: 9 }),
      Object.freeze({ ratio: 0.15, cellRatio: 7, minCell: 0.02, distance: 22 }),
    ]),
  }),
});

/** Profile ids the studio offers, in menu order. */
export const LOD_PROFILE_IDS = Object.freeze(Object.keys(LOD_PROFILES));

/**
 * The studio's quality selector calls the mobile budget `mobile` while these
 * chains are keyed by device family (`android`). Mapping the name here keeps one
 * definition instead of two silent fallbacks to PC.
 */
const PROFILE_ALIASES = Object.freeze({ mobile: 'android' });

export function lodProfile(id) {
  return LOD_PROFILES[id] || LOD_PROFILES[PROFILE_ALIASES[id]] || LOD_PROFILES.pc;
}

function triangleCount(geometry) {
  const position = geometry?.getAttribute?.('position');
  if (!position) return 0;
  return geometry?.index ? geometry.index.count / 3 : position.count / 3;
}

/**
 * True when a mesh's geometry is owned by something other than a plain static
 * draw: bones, instances or morph targets. `simplifyGeometry` would break all
 * three, so the chain keeps them.
 */
export function isLODProtected(object) {
  if (!object?.isMesh) return false;
  if (object.isSkinnedMesh || object.isInstancedMesh || object.isBatchedMesh) return true;
  const morphs = object.geometry?.morphAttributes;
  if (morphs && Object.keys(morphs).length) return true;
  return Array.isArray(object.morphTargetInfluences) && object.morphTargetInfluences.length > 0;
}

/**
 * Bounds for a chain. A SkinnedMesh without a bound skeleton throws inside
 * Box3.setFromObject, and an imported asset can carry one, so measure the
 * static meshes when the full walk fails rather than refusing to build.
 */
function measureBounds(root) {
  try {
    const box = new THREE.Box3().setFromObject(root);
    if (!box.isEmpty()) return box;
  } catch {
    // fall through to the per-geometry union
  }
  const box = new THREE.Box3();
  root?.traverse?.((object) => {
    if (!object.isMesh || object.isSkinnedMesh || !object.geometry) return;
    const geometry = object.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (geometry.boundingBox) box.union(geometry.boundingBox.clone().applyMatrix4(object.matrixWorld));
  });
  return box;
}

/**
 * Mean triangle edge length, sampled from the index buffer. This is the spacing
 * the grid has to beat: a cell smaller than the edges merges nothing, and a
 * cell sized as a fraction of the whole asset says little about a small part.
 */
export function meanEdgeLength(geometry, sampleTriangles = 1500) {
  const position = geometry?.getAttribute?.('position');
  if (!position) return 0;
  const index = geometry.index;
  const total = index ? index.count : position.count;
  const stride = Math.max(3, Math.floor(total / (sampleTriangles * 3)) * 3);
  let sum = 0;
  let edges = 0;
  for (let slot = 0; slot + 2 < total; slot += stride) {
    const a = index ? index.getX(slot) : slot;
    const b = index ? index.getX(slot + 1) : slot + 1;
    const c = index ? index.getX(slot + 2) : slot + 2;
    const pairs = [[a, b], [b, c], [c, a]];
    for (const [first, second] of pairs) {
      const dx = position.getX(first) - position.getX(second);
      const dy = position.getY(first) - position.getY(second);
      const dz = position.getZ(first) - position.getZ(second);
      sum += Math.hypot(dx, dy, dz);
      edges += 1;
    }
  }
  return edges ? sum / edges : 0;
}

/**
 * The grid cell a level uses for one mesh: `cellRatio` times that mesh's mean
 * edge length, so two edge lengths merge roughly a 2×2 patch of quads.
 */
export function levelCell(level, edgeLength) {
  if (!level || !(level.cellRatio > 0)) return 0;
  const edge = Number(edgeLength) || 0;
  if (!(edge > 0)) return 0;
  return Math.max(level.minCell || 0, edge * level.cellRatio);
}

/**
 * A twelve-triangle stand-in for a mesh the grid collapsed completely. It keeps
 * the mesh's footprint and its UVs, so a far level still draws something in the
 * right place instead of silently reverting to full detail.
 */
function proxyGeometry(geometry) {
  if (!geometry?.boundingBox) geometry?.computeBoundingBox?.();
  const box = geometry?.boundingBox;
  if (!box || box.isEmpty()) return geometry;
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const proxy = new THREE.BoxGeometry(
    Math.max(size.x, 0.001),
    Math.max(size.y, 0.001),
    Math.max(size.z, 0.001),
  );
  proxy.translate(centre.x, centre.y, centre.z);
  return proxy;
}

/** Largest dimension of one mesh's own geometry, used to size its grid. */
function meshDimension(mesh) {
  const geometry = mesh?.geometry;
  if (!geometry) return 0;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) return 0;
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  return Math.max(size.x, size.y, size.z) || 0;
}

function emptyPreserved() {
  return { skinned: 0, instanced: 0, morph: 0, total: 0 };
}

function countProtected(root) {
  const preserved = emptyPreserved();
  root?.traverse?.((object) => {
    if (!object.isMesh) return;
    if (object.isSkinnedMesh) preserved.skinned += 1;
    else if (object.isInstancedMesh || object.isBatchedMesh) preserved.instanced += 1;
    else if (isLODProtected(object)) preserved.morph += 1;
  });
  preserved.total = preserved.skinned + preserved.instanced + preserved.morph;
  return preserved;
}

/**
 * Build a chain. Level 0 is a clone of the source at full detail; each later
 * level collapses the static geometry into a coarser grid sized against the
 * asset, so the same numbers mean the same thing on a door handle and a sign.
 */
export function buildLODChain(root, { profile = 'pc', name = 'Asset' } = {}) {
  if (!root) return { ok: false, profile, error: 'No scene was supplied.' };
  const spec = lodProfile(profile);
  root.updateWorldMatrix?.(true, true);
  const bounds = measureBounds(root);
  const size = bounds.isEmpty() ? new THREE.Vector3() : bounds.getSize(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z) || 1;
  const preserved = countProtected(root);
  const source = inspectObject(root);

  const levels = spec.levels.map((level, index) => {
    const clone = root.clone(true);
    clone.name = `${name} LOD${index}`;
    let simplified = 0;
    let protectedSkipped = 0;
    let proxied = 0;
    let cell = 0;

    if (index > 0) {
      clone.traverse((object) => {
        if (!object.isMesh) return;
        if (isLODProtected(object)) {
          protectedSkipped += 1;
          return;
        }
        const triangles = triangleCount(object.geometry);
        if (triangles < 24) return;
        // The cell has to beat the mesh's own vertex spacing, so it is measured
        // against that mesh, not against the whole asset: 2 cm is coarse on a
        // handle and invisible on a ten-metre sign.
        const edge = meanEdgeLength(object.geometry);
        const dimension = meshDimension(object) || maxDimension;
        const meshCell = levelCell(level, edge > 0 ? edge : dimension * 0.05);
        // Only the clone's reference changes; the source geometry is untouched.
        const collapsed = simplifyGeometry(object.geometry, { cell: meshCell, fallback: 'empty' });
        if (collapsed) {
          object.geometry = collapsed;
        } else {
          object.geometry = proxyGeometry(object.geometry);
          proxied += 1;
        }
        cell = Math.max(cell, meshCell);
        simplified += 1;
      });
    }

    const stats = inspectObject(clone);
    return {
      index,
      label: `LOD${index}`,
      distance: level.distance,
      ratio: level.ratio,
      cell: Number(cell.toFixed(4)),
      simplifiedMeshes: simplified,
      protectedSkipped,
      proxied,
      triangles: stats.triangles,
      drawCalls: stats.drawCalls,
      meshes: stats.meshes,
      materials: stats.materials,
      maxTexture: stats.textures.maxSize,
      uvAveraged: cell > 0,
      root: clone,
    };
  });

  return {
    ok: true,
    profile,
    label: spec.label,
    name,
    source: {
      triangles: source.triangles,
      drawCalls: source.drawCalls,
      meshes: source.meshes,
      textures: source.textures,
      materials: source.materials,
    },
    maxDimension: Number(maxDimension.toFixed(3)),
    preserved,
    levels,
  };
}

/**
 * Pick the level a camera distance maps to. Levels are authored nearest-first;
 * the last threshold at or below `distance` wins, so 0 always means LOD0.
 */
export function selectLODLevel(levels, distance) {
  const value = Number(distance);
  if (!Array.isArray(levels) || !levels.length) return 0;
  if (!Number.isFinite(value) || value <= 0) return 0;
  let index = 0;
  for (let level = 0; level < levels.length; level += 1) {
    if (value >= (levels[level].distance || 0)) index = level;
  }
  return index;
}

/** True when the chain's distances actually separate the levels. */
export function lodDistancesIncrease(levels) {
  return Array.isArray(levels) && levels.every((level, index) => index === 0 || level.distance > levels[index - 1].distance);
}

/**
 * Distance-driven visibility for a generated chain. No renderer and no camera
 * object are needed, so a test can drive it with plain numbers.
 */
export function createLODSwitcher(levels, { center = null } = {}) {
  const state = {
    distance: 0,
    activeIndex: 0,
    center: center && center.isVector3 ? center : new THREE.Vector3(),
  };

  function sync() {
    levels.forEach((level, index) => {
      if (level.root) level.root.visible = index === state.activeIndex;
    });
  }

  return {
    get activeIndex() {
      return state.activeIndex;
    },
    get distance() {
      return state.distance;
    },
    get center() {
      return state.center;
    },
    levelCount() {
      return levels.length;
    },
    setDistance(value) {
      state.distance = Math.max(0, Number(value) || 0);
      state.activeIndex = selectLODLevel(levels, state.distance);
      sync();
      return state.activeIndex;
    },
    /** Drive it from a camera position; the distance is to the chain centre. */
    setCamera(position) {
      if (!position) return state.activeIndex;
      const vector = position.isVector3 ? position : new THREE.Vector3(position.x, position.y, position.z);
      return this.setDistance(vector.distanceTo(state.center));
    },
    sync,
  };
}

/** Level table for the studio panel and for records. */
export function lodTable(chain) {
  if (!chain?.levels) return [];
  return chain.levels.map((level) => ({
    level: level.label,
    distance: level.distance,
    triangles: level.triangles,
    drawCalls: level.drawCalls,
    cell: level.cell,
    maxTexture: level.maxTexture,
    preserved: level.protectedSkipped,
  }));
}

/** Measured triangle reduction from level 0, as a percentage. */
export function lodReduction(levels, index) {
  if (!Array.isArray(levels) || !levels.length) return 0;
  const base = levels[0].triangles || 0;
  const level = levels[Math.min(Math.max(index, 0), levels.length - 1)];
  if (!base) return 0;
  return Math.round(((base - level.triangles) / base) * 1000) / 10;
}
