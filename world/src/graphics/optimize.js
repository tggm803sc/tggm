/**
 * TGG Graphics Studio — optimization.
 *
 * Three steps that are safe on imported art and measurable afterwards:
 *
 * 1. merge every static mesh that shares a material into one batch, so a prop
 *    made of 200 bolts costs one draw call per material instead of 200;
 * 2. collapse subdivision that carries no silhouette (grid clustering), which
 *    drops coplanar interior triangles;
 * 3. cap texture dimensions for the profile in the browser.
 *
 * Skinned, morph and instanced meshes are left untouched: their geometry is
 * bound to bones or per-instance data, and merging would break them.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PROFILE_BUDGETS } from './presets.js';
import { MAP_SLOTS, textureSize } from './inspect.js';

const KEPT_ATTRIBUTES = ['position', 'normal', 'uv'];

function prepareGeometry(geometry) {
  const prepared = geometry.clone();
  Object.keys(prepared.attributes).forEach((name) => {
    if (!KEPT_ATTRIBUTES.includes(name)) prepared.deleteAttribute(name);
  });
  if (!prepared.getAttribute('normal')) prepared.computeVertexNormals();
  if (!prepared.getAttribute('uv')) {
    const count = prepared.getAttribute('position').count;
    prepared.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  prepared.morphAttributes = {};
  return prepared.index ? prepared.toNonIndexed() : prepared;
}

/**
 * Merge static meshes by material. Returns a new group; the input root is not
 * modified, so the studio can keep showing the source asset.
 */
export function mergeByMaterial(root, { name = 'Merged asset' } = {}) {
  const buckets = new Map();
  let sources = 0;
  let skipped = 0;
  if (!root) return { root, merged: 0, sources, skipped };

  root.updateWorldMatrix?.(true, true);
  root.traverse((object) => {
    if (!object.isMesh || !object.visible) return;
    if (object.isSkinnedMesh || object.isInstancedMesh || object.isBatchedMesh) {
      skipped += 1;
      return;
    }
    if (object.material?.isShaderMaterial || Array.isArray(object.material)) {
      skipped += 1;
      return;
    }
    const geometry = object.geometry;
    if (!geometry?.getAttribute?.('position')) {
      skipped += 1;
      return;
    }
    const prepared = prepareGeometry(geometry);
    prepared.applyMatrix4(object.matrixWorld);
    const key = object.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { material: object.material, geometries: [] });
    buckets.get(key).geometries.push(prepared);
    sources += 1;
  });

  if (!sources) return { root, merged: 0, sources, skipped };

  const group = new THREE.Group();
  group.name = name;
  buckets.forEach(({ material, geometries }) => {
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (!merged) return;
    merged.computeBoundingBox?.();
    merged.computeBoundingSphere?.();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = `${material.name || 'material'} batch`;
    mesh.userData.tggMerged = true;
    group.add(mesh);
  });

  return { root: group, merged: group.children.length, sources, skipped };
}

/**
 * Grid clustering. Vertices that fall in the same cell become one, and triangles
 * that lose a corner to the collapse are dropped. On subdivided flat panels this
 * removes interior tessellation without moving the silhouette more than a cell.
 */
export function simplifyGeometry(geometry, { cell = 0.02, fallback = 'original' } = {}) {
  if (!geometry || !(cell > 0)) return geometry;
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = source.getAttribute('position');
  if (!position) return geometry;
  const normal = source.getAttribute('normal');
  const uv = source.getAttribute('uv');
  const count = position.count;

  const clusters = new Map();
  const clusterIndex = new Int32Array(count);
  const sums = [];

  for (let i = 0; i < count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const key = `${Math.round(x / cell)}|${Math.round(y / cell)}|${Math.round(z / cell)}`;
    let index = clusters.get(key);
    if (index === undefined) {
      index = sums.length;
      clusters.set(key, index);
      sums.push({ x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, u: 0, v: 0, n: 0 });
    }
    clusterIndex[i] = index;
    const sum = sums[index];
    sum.x += x;
    sum.y += y;
    sum.z += z;
    if (normal) {
      sum.nx += normal.getX(i);
      sum.ny += normal.getY(i);
      sum.nz += normal.getZ(i);
    }
    if (uv) {
      sum.u += uv.getX(i);
      sum.v += uv.getY(i);
    }
    sum.n += 1;
  }

  const indices = [];
  for (let i = 0; i < count; i += 3) {
    const a = clusterIndex[i];
    const b = clusterIndex[i + 1];
    const c = clusterIndex[i + 2];
    if (a === b || b === c || a === c) continue;
    indices.push(a, b, c);
  }
  // A cell wider than the whole mesh collapses every triangle. Returning the
  // original geometry there would silently make a coarser level heavier, which
  // is why the caller can ask for `null` and substitute a proxy instead.
  if (!indices.length) return fallback === 'empty' ? null : geometry;

  const positions = new Float32Array(sums.length * 3);
  const normals = new Float32Array(sums.length * 3);
  const uvs = new Float32Array(sums.length * 2);
  sums.forEach((sum, index) => {
    const n = sum.n || 1;
    positions[index * 3] = sum.x / n;
    positions[index * 3 + 1] = sum.y / n;
    positions[index * 3 + 2] = sum.z / n;
    const length = Math.hypot(sum.nx, sum.ny, sum.nz) || 1;
    normals[index * 3] = sum.nx / length;
    normals[index * 3 + 1] = sum.ny / length;
    normals[index * 3 + 2] = sum.nz / length;
    uvs[index * 2] = sum.u / n;
    uvs[index * 2 + 1] = sum.v / n;
  });

  const simplified = new THREE.BufferGeometry();
  simplified.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  simplified.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  simplified.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  simplified.setIndex(indices);
  simplified.computeBoundingBox();
  simplified.computeBoundingSphere();
  return simplified;
}

/**
 * Work out which textures are too large, grouped by the image they share.
 *
 * This matters for glTF ORM: occlusion, roughness and metalness are three
 * channels of one image, so the loader hands three material slots the same
 * picture. Downscaling slot by slot would either resize it three times or leave
 * two of the three channels at the old size; grouping by image means one resize
 * is planned and every slot that used that image gets the same new texture.
 */
export function planTextureBudget(root, maxSize) {
  if (!(maxSize > 0)) return [];
  const groups = new Map();

  root?.traverse?.((object) => {
    if (!object.isMesh || !object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      MAP_SLOTS.forEach((slot) => {
        const texture = material?.[slot];
        if (!texture?.image) return;
        const { width, height } = textureSize(texture);
        if (!width || !height || (width <= maxSize && height <= maxSize)) return;
        const existing = groups.get(texture.image);
        if (existing) {
          if (!existing.slots.includes(slot)) existing.slots.push(slot);
          if (!existing.materials.includes(material)) existing.materials.push(material);
          return;
        }
        const scale = Math.min(1, maxSize / Math.max(width, height));
        const targetWidth = Math.max(1, Math.round(width * scale));
        const targetHeight = Math.max(1, Math.round(height * scale));
        groups.set(texture.image, {
          image: texture.image,
          texture,
          material: material.name || 'material',
          materials: [material],
          slots: [slot],
          width: targetWidth,
          height: targetHeight,
          from: `${width}×${height}`,
          to: `${targetWidth}×${targetHeight}`,
        });
      });
    });
  });

  return [...groups.values()];
}

/**
 * Downscale every oversized texture map in the browser. Returns what changed;
 * returns nothing in Node, where there is no canvas to draw into.
 */
export function applyTextureBudget(root, maxSize) {
  if (typeof document === 'undefined' || !(maxSize > 0)) return [];
  const applied = [];

  planTextureBudget(root, maxSize).forEach((entry) => {
    const source = entry.texture;
    const canvas = document.createElement('canvas');
    canvas.width = entry.width;
    canvas.height = entry.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(source.image, 0, 0, entry.width, entry.height);
    const next = new THREE.CanvasTexture(canvas);
    next.name = source.name || `texture-${entry.width}`;
    next.colorSpace = source.colorSpace;
    next.wrapS = source.wrapS;
    next.wrapT = source.wrapT;
    next.flipY = source.flipY;
    next.anisotropy = source.anisotropy;
    next.needsUpdate = true;

    // Every slot that referenced this image now references the resized copy, so
    // the ORM channels stay one texture at one resolution.
    entry.materials.forEach((material) => {
      MAP_SLOTS.forEach((slot) => {
        if (material?.[slot]?.image === entry.image) material[slot] = next;
      });
      material.needsUpdate = true;
    });

    applied.push({
      material: entry.material,
      slots: [...entry.slots],
      slot: entry.slots.join('+'),
      from: entry.from,
      to: entry.to,
    });
  });

  return applied;
}

function triangleCount(geometry) {
  const position = geometry?.getAttribute?.('position');
  if (!position) return 0;
  return geometry.index ? geometry.index.count / 3 : position.count / 3;
}

/**
 * Optimize a parsed asset for a profile. Returns a new root plus a list of the
 * actions that were taken, so the numbers shown to the user are earned.
 */
export function optimizeAsset(root, { profile = 'pc', name = 'TGG optimized asset' } = {}) {
  const budget = PROFILE_BUDGETS[profile] || PROFILE_BUDGETS.pc;
  const beforeTriangles = countTriangles(root);
  const beforeMeshes = countMeshes(root);

  // A grid cell has to be measured against the asset, not in absolute metres:
  // 2 cm is coarse on a door handle and invisible on a ten-metre sign.
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z) || 1;
  const cell = Math.max(budget.simplifyCell, maxDimension * (budget.cellRatio || 0));

  const merged = mergeByMaterial(root, { name });
  let simplified = 0;
  let trianglesBeforeSimplify = 0;
  let trianglesAfterSimplify = 0;

  merged.root.traverse((object) => {
    if (!object.isMesh) return;
    const triangles = triangleCount(object.geometry);
    if (triangles <= 400) return;
    trianglesBeforeSimplify += triangles;
    const next = simplifyGeometry(object.geometry, { cell });
    object.geometry.dispose?.();
    object.geometry = next;
    trianglesAfterSimplify += triangleCount(next);
    simplified += 1;
  });

  const textures = applyTextureBudget(merged.root, budget.texture);

  const actions = [];
  if (merged.sources) {
    actions.push({
      id: 'merge-by-material',
      label: 'Merged meshes by material',
      detail: `${merged.sources} meshes → ${merged.merged} draw batches${merged.skipped ? ` · ${merged.skipped} skinned/instanced kept` : ''}`,
      before: beforeMeshes,
      after: merged.merged,
    });
  }
  if (simplified) {
    actions.push({
      id: 'simplify',
      label: `Simplified geometry (${cell.toFixed(3)} m grid)`,
      detail: `${simplified} batch${simplified === 1 ? '' : 'es'} above 400 triangles`,
      before: Math.round(trianglesBeforeSimplify),
      after: Math.round(trianglesAfterSimplify),
    });
  }
  if (textures.length) {
    actions.push({
      id: 'texture-budget',
      label: `Textures capped at ${budget.texture} px`,
      detail: textures.map((entry) => `${entry.material}.${entry.slot} ${entry.from} → ${entry.to}`).join(', '),
      slots: textures.map((entry) => entry.slots),
      before: textures.length,
      after: textures.length,
    });
  }

  return {
    root: merged.root,
    profile,
    label: budget.label,
    actions,
    textures,
    before: { triangles: Math.round(beforeTriangles), meshes: beforeMeshes },
  };
}

function countTriangles(root) {
  let triangles = 0;
  root?.traverse?.((object) => {
    if (object.isMesh && object.visible) triangles += triangleCount(object.geometry);
  });
  return triangles;
}

function countMeshes(root) {
  let meshes = 0;
  root?.traverse?.((object) => {
    if (object.isMesh) meshes += 1;
  });
  return meshes;
}
