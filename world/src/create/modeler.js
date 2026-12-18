/**
 * Geometry operations for the Create workspace. Modifiers are destructive but
 * undoable, and the result is stored as raw buffers so importing/exporting is
 * lossless for the current mesh.
 */
import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import { commit, getSelectedObject, setSelection } from '../core/state.js';
import { view } from '../core/scene.js';
import { makeGeometry } from './primitives.js';

function editableGeometry(object) {
  if (!object) return null;
  if (object.isSkinnedMesh) return null;
  if (object.isMesh) return object.geometry;
  return null;
}

export function markGeometryDirty(mesh) {
  if (!mesh?.geometry) return;
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
  mesh.userData.geo = { kind: 'raw' };
  view.helpers.updateMatrixWorld();
  commit(`Edit ${mesh.name}`);
  view.selectionBox && view.renderer?.render(view.scene, view.camera);
}

function requireMesh(object = getSelectedObject()) {
  const geo = editableGeometry(object);
  if (!geo) {
    throw new Error('Select a mesh (not a skinned character) to edit its geometry.');
  }
  return { mesh: object, geo };
}

export const MODIFIERS = [
  { id: 'subdivide', label: 'Tessellate', hint: 'Adds detail for sculpting' },
  { id: 'simplify', label: 'Simplify', hint: 'Reduces polygon count' },
  { id: 'smooth', label: 'Relax', hint: 'Smooths scanned surfaces' },
  { id: 'displace', label: 'Displace', hint: 'Procedural surface noise' },
  { id: 'mirror', label: 'Mirror X', hint: 'Mirrors across the X axis' },
  { id: 'spherify', label: 'Spherify', hint: 'Inflates toward a sphere' },
  { id: 'twist', label: 'Twist', hint: 'Twists around Y' },
  { id: 'flatten', label: 'Flatten Base', hint: 'Clamps the lowest vertices' },
  { id: 'recenter', label: 'Recenter', hint: 'Centres the pivot' },
];

export function applyModifier(kind, options = {}) {
  const object = options.object || getSelectedObject();
  if (!object || !object.isMesh) {
    return { ok: false, message: 'Select a mesh first.' };
  }
  const { mesh } = requireMesh(object);
  let geo = mesh.geometry.clone();

  try {
    switch (kind) {
      case 'subdivide': {
        const modifier = new TessellateModifier(options.maxEdge ?? 0.14, options.iterations ?? 1);
        geo = modifier.modify(geo);
        break;
      }
      case 'simplify': {
        const count = Math.max(12, Math.floor((geo.attributes.position.count * (options.ratio ?? 0.5)) / 3) * 3);
        const modifier = new SimplifyModifier();
        geo = modifier.modify(geo, count);
        break;
      }
      case 'smooth': {
        geo = smoothGeometry(geo, options.iterations ?? 2, options.strength ?? 0.45);
        break;
      }
      case 'displace': {
        displaceGeometry(geo, options.amount ?? 0.08, options.frequency ?? 5.5, options.seed ?? 1);
        break;
      }
      case 'mirror': {
        geo = mirrorGeometry(geo);
        break;
      }
      case 'spherify': {
        spherifyGeometry(geo, options.amount ?? 0.6);
        break;
      }
      case 'twist': {
        twistGeometry(geo, options.amount ?? 0.6);
        break;
      }
      case 'flatten': {
        flattenGeometry(geo, options.amount ?? 0.02);
        break;
      }
      case 'recenter': {
        geo.computeBoundingBox();
        const center = new THREE.Vector3();
        geo.boundingBox.getCenter(center);
        geo.translate(-center.x, -geo.boundingBox.min.y, -center.z);
        mesh.position.x += center.x;
        mesh.position.z += center.z;
        break;
      }
      case 'reset': {
        const desc = mesh.userData.originalGeo;
        if (!desc) throw new Error('No original construction to restore.');
        geo.dispose();
        geo = makeGeometry(desc.kind, desc.params);
        mesh.userData.geo = { ...desc };
        break;
      }
      default:
        throw new Error(`Unknown modifier ${kind}`);
    }
  } catch (err) {
    geo.dispose?.();
    return { ok: false, message: err.message || String(err) };
  }

  if (!mesh.userData.originalGeo && mesh.userData.geo && mesh.userData.geo.kind !== 'raw') {
    mesh.userData.originalGeo = { ...mesh.userData.geo };
  }
  mesh.geometry.dispose();
  mesh.geometry = geo;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  mesh.userData.geo = { kind: 'raw' };
  commit(options.label || `Modifier: ${kind}`);
  return { ok: true, message: `${kind} applied (${geo.attributes.position.count.toLocaleString()} verts)` };
}

function smoothGeometry(geometry, iterations, strength) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = geo.attributes.position;
  const index = geo.index;
  if (!index) return geo;
  for (let iter = 0; iter < iterations; iter += 1) {
    const neighborSum = new Float32Array(pos.count * 3);
    const neighborCount = new Uint32Array(pos.count);
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      for (const [x, y] of [[a, b], [a, c], [b, a], [b, c], [c, a], [c, b]]) {
        neighborSum[x * 3] += pos.getX(y);
        neighborSum[x * 3 + 1] += pos.getY(y);
        neighborSum[x * 3 + 2] += pos.getZ(y);
        neighborCount[x] += 1;
      }
    }
    for (let i = 0; i < pos.count; i += 1) {
      const n = neighborCount[i];
      if (!n) continue;
      const lx = neighborSum[i * 3] / n;
      const ly = neighborSum[i * 3 + 1] / n;
      const lz = neighborSum[i * 3 + 2] / n;
      pos.setXYZ(
        i,
        THREE.MathUtils.lerp(pos.getX(i), lx, strength),
        THREE.MathUtils.lerp(pos.getY(i), ly, strength),
        THREE.MathUtils.lerp(pos.getZ(i), lz, strength),
      );
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function displaceGeometry(geometry, amount, frequency, seed) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      Math.sin(x * frequency + seed) * Math.cos(y * frequency * 1.31 + seed) +
      Math.sin(z * frequency * 0.72 + seed * 2.7) * 0.5;
    const dir = new THREE.Vector3(x, y, z).normalize();
    if (!Number.isFinite(dir.x) || dir.lengthSq() < 1e-8) continue;
    pos.setXYZ(i, x + dir.x * n * amount, y + dir.y * n * amount, z + dir.z * n * amount);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.center();
  return geo;
}

function mirrorGeometry(geometry) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const mirrored = geo.clone();
  const pos = mirrored.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setX(i, -pos.getX(i));
  const normals = mirrored.attributes.normal;
  if (normals) {
    for (let i = 0; i < normals.count; i += 1) normals.setX(i, -normals.getX(i));
  }
  for (let i = 0; i < pos.count; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const x = pos.getX(i + 1 + k);
      const y = pos.getY(i + 1 + k);
      const z = pos.getZ(i + 1 + k);
      pos.setXYZ(i + 1 + k, pos.getX(i + 2 - k), pos.getY(i + 2 - k), pos.getZ(i + 2 - k));
      pos.setXYZ(i + 2 - k, x, y, z);
    }
  }
  pos.needsUpdate = true;
  const merged = mergeSimple(geo, mirrored);
  merged.computeVertexNormals();
  return merged;
}

function mergeSimple(a, b) {
  const geoA = a.index ? a.toNonIndexed() : a;
  const geoB = b.index ? b.toNonIndexed() : b;
  const posA = geoA.attributes.position.array;
  const posB = geoB.attributes.position.array;
  const norA = geoA.attributes.normal?.array;
  const norB = geoB.attributes.normal?.array;
  const uvA = geoA.attributes.uv?.array;
  const uvB = geoB.attributes.uv?.array;
  const merged = new THREE.BufferGeometry();
  const pos = new Float32Array(posA.length + posB.length);
  pos.set(posA);
  pos.set(posB, posA.length);
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (norA && norB) {
    const nor = new Float32Array(norA.length + norB.length);
    nor.set(norA);
    nor.set(norB, norA.length);
    merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  }
  if (uvA && uvB) {
    const uv = new Float32Array(uvA.length + uvB.length);
    uv.set(uvA);
    uv.set(uvB, uvA.length);
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  return merged;
}

function spherifyGeometry(geometry, amount) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = geo.attributes.position;
  geo.computeBoundingSphere();
  const radius = geo.boundingSphere.radius;
  const center = geo.boundingSphere.center;
  for (let i = 0; i < pos.count; i += 1) {
    const v = new THREE.Vector3(pos.getX(i) - center.x, pos.getY(i) - center.y, pos.getZ(i) - center.z);
    const target = v.clone().normalize().multiplyScalar(radius);
    v.lerp(target, amount);
    pos.setXYZ(i, v.x + center.x, v.y + center.y, v.z + center.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function twistGeometry(geometry, amount) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const height = Math.max(geo.boundingBox.max.y - geo.boundingBox.min.y, 0.001);
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const angle = ((y - geo.boundingBox.min.y) / height) * amount * Math.PI;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setXYZ(i, x * cos - z * sin, y, x * sin + z * cos);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function flattenGeometry(geometry, amount) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const minY = geo.boundingBox.min.y;
  for (let i = 0; i < pos.count; i += 1) {
    if (pos.getY(i) < minY + amount) pos.setY(i, minY);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function duplicateSelection() {
  if (!appHasSelection()) return;
  const copies = [];
  appSelectionCopy().forEach((obj) => {
    const clone = obj.clone(true);
    clone.userData = JSON.parse(JSON.stringify(obj.userData || {}));
    clone.userData.id = uid('dup');
    clone.position.x += 0.6;
    clone.traverse((child) => {
      if (child !== clone) child.userData.id = uid('dup');
    });
    view.world.add(clone);
    registerDeep(clone);
    copies.push(clone);
  });
  setSelection(copies);
  commit('Duplicate');
}

// Small indirections keep this module free of extra imports at the top.
import { app, registerObject as registerDeep } from '../core/state.js';
function appHasSelection() {
  return app.selection.length > 0;
}
function appSelectionCopy() {
  return [...app.selection];
}
import { newId as uid } from '../core/state.js';

export function deleteSelection({ silent = false } = {}) {
  if (!app.selection.length) return 0;
  const count = app.selection.length;
  app.selection.forEach((obj) => {
    view.world.remove(obj);
    obj.traverse?.((child) => {
      if (child.userData?.id) app.registry.delete(child.userData.id);
      if (child.userData?.character) app.characters.delete(child.userData.id);
    });
    obj.userData?.id && app.characters.delete(obj.userData.id);
  });
  setSelection([]);
  if (!silent) commit('Delete');
  return count;
}

export function groupSelection({ name = 'Group', collection = false } = {}) {
  if (!app.selection.length) return { ok: false, message: 'Select at least one object to group.' };
  const count = app.selection.length;
  const group = new THREE.Group();
  group.name = name;
  group.userData.id = uid('group');
  group.userData.group = true;
  if (collection) group.userData.collection = true;
  view.world.add(group);
  // attach() keeps the selected objects' world transforms when their parent
  // changes, so grouping never moves the scene.
  [...app.selection].forEach((object) => {
    if (object !== group && object.parent) group.attach(object);
  });
  registerDeep(group);
  setSelection([group]);
  commit(collection ? 'Create collection' : 'Group selection');
  return { ok: true, message: `${count} object${count === 1 ? '' : 's'} grouped.`, group };
}

export function createEmptyGroup({ name = 'Collection', collection = true } = {}) {
  const group = new THREE.Group();
  group.name = name;
  group.userData.id = uid('group');
  group.userData.group = true;
  if (collection) group.userData.collection = true;
  group.position.copy(view.controls.target);
  view.world.add(group);
  registerDeep(group);
  setSelection([group]);
  commit('Create group');
  return group;
}

export function ungroupSelection() {
  const groups = app.selection.filter((object) => object?.isGroup && !object.userData?.characterInstance);
  if (!groups.length) return { ok: false, message: 'Select a group to ungroup.' };
  const children = [];
  groups.forEach((group) => {
    const parent = group.parent || view.world;
    [...group.children].forEach((child) => {
      parent.attach(child);
      children.push(child);
    });
    parent.remove(group);
    if (group.userData?.id) app.registry.delete(group.userData.id);
  });
  setSelection(children);
  commit('Ungroup');
  return { ok: true, message: `Ungrouped into ${children.length} object${children.length === 1 ? '' : 's'}.`, children };
}

export function setObjectParent(child, parent) {
  if (!child || child === parent) return { ok: false, message: 'Choose a different parent.' };
  if (parent) {
    let node = parent;
    while (node) {
      if (node === child) return { ok: false, message: 'A group cannot be parented to its own child.' };
      node = node.parent;
    }
  }
  const target = parent || view.world;
  target.attach(child);
  commit(parent ? 'Set parent' : 'Unparent');
  return { ok: true, message: parent ? `Parented to ${parent.name || 'group'}.` : 'Moved to the scene root.' };
}

function translateInWorld(object, delta) {
  const world = object.getWorldPosition(new THREE.Vector3()).add(delta);
  const parent = object.parent;
  if (!parent) {
    object.position.copy(world);
    return;
  }
  parent.updateWorldMatrix(true, false);
  object.position.copy(parent.worldToLocal(world));
}

/** Align selected objects on one world axis: minimum, centre or maximum. */
export function alignSelection(axis = 'x', mode = 'center') {
  const objects = app.selection.filter(Boolean);
  if (objects.length < 2) return { ok: false, message: 'Select at least two objects to align.' };
  if (!['x', 'y', 'z'].includes(axis) || !['min', 'center', 'max'].includes(mode)) {
    return { ok: false, message: 'Unknown alignment.' };
  }
  const boxes = objects.map((object) => new THREE.Box3().setFromObject(object));
  const min = Math.min(...boxes.map((box) => box.min[axis]));
  const max = Math.max(...boxes.map((box) => box.max[axis]));
  const target = mode === 'min' ? min : mode === 'max' ? max : (min + max) / 2;
  objects.forEach((object, index) => {
    const box = boxes[index];
    const current = mode === 'min' ? box.min[axis] : mode === 'max' ? box.max[axis] : (box.min[axis] + box.max[axis]) / 2;
    const delta = new THREE.Vector3();
    delta[axis] = target - current;
    if (Math.abs(delta[axis]) > 1e-7) translateInWorld(object, delta);
  });
  commit(`Align ${axis.toUpperCase()} ${mode}`);
  return { ok: true, message: `Aligned ${objects.length} objects on ${axis.toUpperCase()}.` };
}

export function mergeSelection() {
  const meshes = app.selection.filter((o) => o.isMesh && !o.isSkinnedMesh);
  if (meshes.length < 2) return { ok: false, message: 'Select at least two meshes.' };
  const group = new THREE.Group();
  const geometries = meshes.map((m) => {
    const g = m.geometry.clone();
    m.updateMatrixWorld();
    g.applyMatrix4(m.matrixWorld);
    return g.index ? g.toNonIndexed() : g;
  });
  // Material groups are simplified to the first mesh's material.
  const merged = mergeSimple(geometries[0], geometries[1]);
  let result = merged;
  for (let i = 2; i < geometries.length; i += 1) result = mergeSimple(result, geometries[i]);
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.center();
  const mesh = new THREE.Mesh(result, meshes[0].material);
  mesh.name = 'Merged Mesh';
  mesh.userData.id = uid('mesh');
  mesh.userData.geo = { kind: 'raw' };
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  view.world.add(mesh);
  meshes.forEach((m) => {
    view.world.remove(m);
    m.traverse?.((c) => c.userData?.id && app.registry.delete(c.userData.id));
  });
  registerDeep(mesh);
  setSelection([mesh]);
  commit('Merge selection');
  return { ok: true, message: `Merged ${meshes.length} meshes.`, object: mesh };
}
