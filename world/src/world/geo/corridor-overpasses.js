import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const I77_OVERPASSES = Object.freeze([360, 640]);
const WEST = -48, EAST = 89, WEST_TIE = -103, EAST_TIE = 143;
const SURFACE = 6.675, FLOOR = -0.06, HALF_WIDTH = 5;
const SECTIONS = [[WEST_TIE, FLOOR + 0.12], [WEST, SURFACE], [EAST, SURFACE], [EAST_TIE, FLOOR + 0.12]];

export function overpassClearings() {
  return I77_OVERPASSES.map(z => ({ minX: WEST_TIE, maxX: EAST_TIE, minZ: z - 8.8, maxZ: z + 8.8 }));
}

function material(color, roughness, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function mesh(geometry, mat, name, target) {
  const result = new THREE.Mesh(geometry, mat);
  result.name = name;
  result.receiveShadow = true;
  target.add(result);
  return result;
}

function solid(positions, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const split = geometry.toNonIndexed();
  geometry.dispose();
  split.computeVertexNormals();
  return split;
}

function strip(z, offset = 0, width = HALF_WIDTH, start = 0, end = SECTIONS.length) {
  const pos = [], triangles = [], uv = [];
  for (const [x, y] of SECTIONS.slice(start, end)) {
    pos.push(x, y + offset, z - width, x, y + offset, z + width);
    uv.push(x / 4, (z - width) / 4, x / 4, (z + width) / 4);
  }
  for (let i = 0; i + 2 < pos.length / 3; i += 2) triangles.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

function approach(z, a, b) {
  // Closed wedge to grade with shoulders wider at the toe and below the deck.
  const pos = [];
  for (const [x, y] of [a, b]) {
    pos.push(x, FLOOR, z - 8.2, x, FLOOR, z + 8.2,
      x, y - 0.06, z - HALF_WIDTH, x, y - 0.06, z + HALF_WIDTH);
  }
  return solid(pos, [0,2,4,4,2,6,1,5,3,5,7,3,0,1,2,1,3,2,4,6,5,5,6,7]);
}

const boxAt = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function combined(parts) {
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

/** Permanent grade-to-grade bridge silhouette. No new drivable/traffic lane:
 * the existing solver still handles only the I-77 deck underneath. */
export function addOverpasses(root, colliders, roadMaterial) {
  const concrete = material('#a8a39a', 0.91);
  const earth = material('#6b7054', 1);
  const rail = material('#aaa79d', 0.88);
  for (const z of I77_OVERPASSES) {
    const bridge = new THREE.Group();
    bridge.name = 'i77-overpass-' + z;
    root.add(bridge);
    const span = boxAt(EAST - WEST, 0.74, 10, (WEST + EAST) / 2, SURFACE - 0.37, z);
    const solids = [span];
    for (const x of [-18, 42]) {
      solids.push(boxAt(2.4, SURFACE - 0.47, 3.2, x, (SURFACE - 0.47) / 2, z));
      // Match the historic pier collision bounds. The approaches must not
      // touch the ramp or through-road path underneath the bridge.
      colliders.push({ minX: x - 1.2, maxX: x + 1.2, minZ: z - 1.6, maxZ: z + 1.6, tag: 'overpass-pier', maxY: 6 });
    }
    for (const x of [WEST, EAST]) {
      solids.push(boxAt(0.85, 5.96, 10.16, x, 2.98, z));
      const w = 0.85;
      colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - 5.08, maxZ: z + 5.08, tag: 'overpass-abutment', maxY: 5.96 });
    }
    mesh(combined(solids), concrete, bridge.name + '-span', bridge);
    mesh(combined([approach(z, SECTIONS[0], SECTIONS[1]), approach(z, SECTIONS[2], SECTIONS[3])]),
      earth, bridge.name + '-embankments', bridge);
    mesh(strip(z, 0.015), roadMaterial, bridge.name + '-road', bridge);
    mesh(combined([-4.7, 4.7].map(offset =>
      boxAt(EAST - WEST, 0.92, 0.38, (WEST + EAST) / 2, SURFACE + 0.46, z + offset))),
      rail, bridge.name + '-parapets', bridge);
  }
}

function detail(z, metal, paint) {
  const group = new THREE.Group();
  group.name = 'i77-overpass-detail-' + z;
  const beams = [];
  const marks = [];
  for (const offset of [-3.6, -1.2, 1.2, 3.6])
    beams.push(boxAt(EAST - WEST - 0.2, 0.25, 0.17, (WEST + EAST) / 2, SURFACE - 0.85, z + offset));
  for (let x = WEST + 3; x < EAST - 2; x += 7)
    marks.push(boxAt(3.2, 0.01, 0.12, x, SURFACE + 0.031, z));
  for (const offset of [-3.7, 3.7])
    marks.push(boxAt(EAST - WEST, 0.01, 0.12, (WEST + EAST) / 2, SURFACE + 0.031, z + offset));
  mesh(combined(beams), metal, group.name + '-girders', group);
  mesh(combined(marks), paint, group.name + '-paint', group);
  return group;
}

/** Stream only the secondary geometry. The unbroken road and silhouette never
 * drop out; at most one bridge's two detail draws is resident on mobile. */
export function createOverpassDetailStream(root, { mobile = false } = {}) {
  let disposed = false;
  const active = new Map();
  let materials = null;
  let lastBucket = null;
  const load = mobile ? 145 : 230;
  const unload = load + 31;
  function drop(z) {
    const group = active.get(z);
    root.remove(group);
    group.traverse(child => child.geometry?.dispose());
    active.delete(z);
  }
  return {
    update(position) {
      if (disposed || !Number.isFinite(position?.z)) return;
      const bucket = Math.floor(position.z / 4);
      if (lastBucket === bucket) return;
      lastBucket = bucket;
      const candidates = I77_OVERPASSES.filter(z => Math.abs(z - position.z) <= (active.has(z) ? unload : load))
        .sort((a, b) => Math.abs(a - position.z) - Math.abs(b - position.z) || a - b)
        .slice(0, mobile ? 1 : 2);
      for (const z of active.keys()) if (!candidates.includes(z)) drop(z);
      for (const z of candidates) {
        if (active.has(z)) continue;
        materials ??= [material('#665d54', 0.77, 0.24), material('#e6cf8d', 0.96)];
        const group = detail(z, ...materials);
        root.add(group);
        active.set(z, group);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const z of active.keys()) drop(z);
      materials?.forEach(mat => mat.dispose());
    },
  };
}
