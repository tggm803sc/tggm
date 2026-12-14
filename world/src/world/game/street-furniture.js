/**
 * Street furniture that the district was still missing.
 *
 * The street already had trees, benches, planters, hydrants, bins, crosswalk
 * paint, tactile pads and one bus shelter. Two things were absent at every
 * junction: a dropped kerb a wheelchair or bike could actually use, and bike
 * parking on the footway. This module adds both as a small number of merged
 * meshes, with no lights and no collider changes.
 *
 * Placement is pure data first. The tests can prove that a rack is on a
 * footway, clear of the carriageway, away from an intersection and not inside a
 * tree pit before any geometry exists. The builder then bakes the accepted
 * sites into one mesh per material.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const STREET_FURNITURE_PROFILES = Object.freeze({
  pc: Object.freeze({ rackSpacing: 22, maxRacks: 12, rackClearance: 1.05, rampLength: 1.15 }),
  balanced: Object.freeze({ rackSpacing: 30, maxRacks: 8, rackClearance: 1.15, rampLength: 1.1 }),
  mobile: Object.freeze({ rackSpacing: 42, maxRacks: 4, rackClearance: 1.25, rampLength: 1.0 }),
});

const MATERIALS = new Map();

function sharedMaterial(key, options) {
  if (!MATERIALS.has(key)) MATERIALS.set(key, new THREE.MeshStandardMaterial(options));
  return MATERIALS.get(key);
}

/** The exact materials every build reuses, so two districts cannot drift. */
export function streetFurnitureMaterials() {
  return {
    ramp: sharedMaterial('ramp', { color: '#8a8880', roughness: 0.92, metalness: 0.02 }),
    rack: sharedMaterial('rack', { color: '#242a30', roughness: 0.46, metalness: 0.62 }),
    bollard: sharedMaterial('bollard', { color: '#30363d', roughness: 0.4, metalness: 0.66 }),
  };
}

function insideRect(rect, x, z, pad = 0) {
  return Math.abs(x - rect.x) <= rect.w / 2 - pad
    && Math.abs(z - rect.z) <= rect.d / 2 - pad;
}

function expanded(rect, pad) {
  return { x: rect.x, z: rect.z, w: rect.w + pad * 2, d: rect.d + pad * 2 };
}

/** True only when the point is inside a footway with `pad` metres to spare. */
export function onFootway(footways, x, z, pad = 0.4) {
  return footways.some((rect) => insideRect(rect, x, z, pad));
}

/** True when the point is clear of every carriageway by `clearance` metres. */
export function clearOfCarriageway(carriageways, x, z, clearance = 0.5) {
  return !carriageways.some((rect) => insideRect(expanded(rect, clearance), x, z, 0));
}

function distanceToRect(rect, x, z) {
  const dx = Math.max(rect.x - rect.w / 2 - x, 0, x - (rect.x + rect.w / 2));
  const dz = Math.max(rect.z - rect.d / 2 - z, 0, z - (rect.z + rect.d / 2));
  return Math.hypot(dx, dz);
}

function distanceToPoint(point, x, z) {
  return Math.hypot((Number(point.x) || 0) - x, (Number(point.z) || 0) - z);
}

/**
 * Candidate bike-rack sites on the middle of the pavement.
 *
 * A 4.5 m footway has room for a 1.5 m rack on its centreline with over a metre
 * either side. Sites are stepped along the long axis, kept away from junction
 * mouths and tree pits, then spread evenly so the PC profile does not put every
 * rack on the first block.
 */
export function bikeRackSites(footways = [], {
  carriageways = [],
  intersections = [],
  trees = [],
  spacing = 22,
  max = 12,
  clearance = 1.05,
  intersectionClearance = 6.5,
  treeClearance = 2.1,
} = {}) {
  const candidates = [];
  const step = Math.max(12, Number(spacing) || 22);
  footways.forEach((rect) => {
    if (!(rect.w > 8 || rect.d > 8)) return;
    const alongX = rect.w >= rect.d;
    const length = alongX ? rect.w : rect.d;
    const from = -length / 2 + 3.2;
    const to = length / 2 - 3.2;
    for (let offset = from; offset <= to; offset += step) {
      const x = alongX ? rect.x + offset : rect.x;
      const z = alongX ? rect.z : rect.z + offset;
      if (!onFootway([rect], x, z, 1.1)) continue;
      if (!clearOfCarriageway(carriageways, x, z, clearance)) continue;
      if (intersections.some((point) => distanceToPoint(point, x, z) < intersectionClearance)) continue;
      if (trees.some((tree) => distanceToPoint(tree, x, z) < treeClearance)) continue;
      if (candidates.some((point) => Math.hypot(point.x - x, point.z - z) < 9)) continue;
      candidates.push({ x, z, rotation: alongX ? 0 : Math.PI / 2, axis: alongX ? 'x' : 'z' });
    }
  });
  const limit = Math.max(0, Math.floor(max));
  if (candidates.length <= limit) return candidates;
  const every = Math.max(1, Math.floor(candidates.length / limit));
  return candidates.filter((_, index) => index % every === 0).slice(0, limit);
}

/**
 * Two dropped-kerb ramps per corner: one for each crosswalk direction.
 *
 * The ramp's high edge sits on the footway, its low edge meets the carriageway
 * at the kerb line. `descent` points from the footway toward the road. The
 * centre stays outside the carriageway, which is what the placement test holds.
 */
export function curbRampSpecs(intersections = [], roadsX = [], roadsZ = [], { length = 1.15 } = {}) {
  const specs = [];
  intersections.forEach((intersection) => {
    const xRoad = roadsX.find((road) => Math.abs(intersection.z - road.z) <= road.d / 2
      && Math.abs(intersection.x - road.x) <= road.w / 2);
    const zRoad = roadsZ.find((road) => Math.abs(intersection.x - road.x) <= road.w / 2
      && Math.abs(intersection.z - road.z) <= road.d / 2);
    if (!xRoad || !zRoad) return;
    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        // Curb cut over the cross street: high on the footway east/west of the
        // vertical road, low at its kerb.
        const edgeX = intersection.x + sx * zRoad.w / 2;
        specs.push({
          kind: 'ramp',
          x: edgeX + sx * length / 2,
          z: intersection.z + sz * (xRoad.d / 2 + 0.68),
          rotation: Math.atan2(-sx, 0),
          length,
          crossing: 'z',
          edgeX,
          sideX: sx,
        });
        // Curb cut over the avenue: high on the footway north/south of the
        // horizontal road, low at its kerb.
        const edgeZ = intersection.z + sz * xRoad.d / 2;
        specs.push({
          kind: 'ramp',
          x: intersection.x + sx * (zRoad.w / 2 + 0.68),
          z: edgeZ + sz * length / 2,
          rotation: Math.atan2(0, -sz),
          length,
          crossing: 'x',
          edgeZ,
          sideZ: sz,
        });
      });
    });
  });
  return specs;
}

/**
 * Remove junction-ramp holes from a long kerb run.
 *
 * A dropped kerb is not a wedge painted over a raised stone: the stone has to
 * stop. Kerb runs are axis-aligned and holes are wider than the 0.32 m stone,
 * so splitting along the run's long axis produces at most two pieces per hole
 * and never leaves a sliver across the ramp.
 */
export function subtractRectHoles(rect, holes = []) {
  let pieces = [{ x: rect.x, z: rect.z, w: rect.w, d: rect.d }];
  for (const hole of holes) {
    const hx1 = hole.x - hole.w / 2;
    const hx2 = hole.x + hole.w / 2;
    const hz1 = hole.z - hole.d / 2;
    const hz2 = hole.z + hole.d / 2;
    const next = [];
    for (const piece of pieces) {
      const px1 = piece.x - piece.w / 2;
      const px2 = piece.x + piece.w / 2;
      const pz1 = piece.z - piece.d / 2;
      const pz2 = piece.z + piece.d / 2;
      if (hx2 <= px1 || hx1 >= px2 || hz2 <= pz1 || hz1 >= pz2) {
        next.push(piece);
        continue;
      }
      if (piece.d >= piece.w) {
        const before = Math.min(hz1, pz2) - pz1;
        const after = pz2 - Math.max(hz2, pz1);
        if (before > 0.2) next.push({ x: piece.x, z: pz1 + before / 2, w: piece.w, d: before });
        if (after > 0.2) next.push({ x: piece.x, z: pz2 - after / 2, w: piece.w, d: after });
      } else {
        const before = Math.min(hx1, px2) - px1;
        const after = px2 - Math.max(hx2, px1);
        if (before > 0.2) next.push({ x: px1 + before / 2, z: piece.z, w: before, d: piece.d });
        if (after > 0.2) next.push({ x: px2 - after / 2, z: piece.z, w: after, d: piece.d });
      }
    }
    pieces = next;
  }
  return pieces;
}

function rampGeometry(width, length, top, bottom) {
  const geometry = new THREE.BoxGeometry(width, top, length);
  geometry.translate(0, top / 2, 0);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    // Local +z is downhill. Collapsing the front top edge to the road height
    // leaves a solid wedge with a flat bottom and no floating lip.
    if (position.getZ(i) > 0.001) position.setY(i, Math.max(0, bottom));
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function rackGeometry() {
  const parts = [];
  const metal = new THREE.TorusGeometry(0.44, 0.035, 5, 14, Math.PI);
  [-0.36, 0, 0.36].forEach((offset) => {
    const hoop = metal.clone();
    hoop.rotateY(Math.PI / 2);
    hoop.translate(offset, 0.46, 0);
    parts.push(hoop);
    [-0.44, 0.44].forEach((z) => {
      parts.push(new THREE.CylinderGeometry(0.035, 0.035, 0.46, 6)
        .translate(offset, 0.23, z));
    });
  });
  metal.dispose();
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

function bollardGeometry() {
  const parts = [
    new THREE.CylinderGeometry(0.085, 0.11, 0.92, 10).translate(0, 0.46, 0),
    new THREE.CylinderGeometry(0.105, 0.105, 0.07, 10).translate(0, 0.82, 0),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** New caller-owned copy of the exact static geometry used by districts. */
export function makeStreetPropGeometry(kind) {
  if (kind === 'bike-rack') return rackGeometry();
  if (kind === 'bollard') return bollardGeometry();
  return null;
}

function mergeInstances(geometry, instances, material, name) {
  if (!instances.length) return null;
  const parts = instances.map((entry) => {
    const clone = geometry.clone();
    if (entry.rotation) clone.rotateY(entry.rotation);
    clone.translate(entry.x, entry.y ?? 0, entry.z);
    return clone;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build the whole layer.
 *
 * Four merged meshes at most: ramps, racks, rack bollards and a fallback empty
 * group when a profile has no racks. No dynamic lights, no shadows and no new
 * colliders. The mobile profile keeps every ramp — accessibility is not a
 * quality setting — but halves the bike parking.
 */
export function buildStreetFurniture({
  intersections = [],
  roadsX = [],
  roadsZ = [],
  footways = [],
  carriageways = [],
  trees = [],
  quality = 'pc',
  density = 1,
  roadY = 0.04,
  footwayY = 0.22,
} = {}) {
  const profile = STREET_FURNITURE_PROFILES[quality] || STREET_FURNITURE_PROFILES.pc;
  const materials = streetFurnitureMaterials();
  const group = new THREE.Group();
  group.name = 'street-furniture';
  const meshes = [];

  const ramps = curbRampSpecs(intersections, roadsX, roadsZ, { length: profile.rampLength });
  const kerbCutouts = ramps.map((ramp) => (ramp.crossing === 'z'
    ? { x: ramp.edgeX + ramp.sideX * 0.16, z: ramp.z, w: 0.58, d: 1.9 }
    : { x: ramp.x, z: ramp.edgeZ + ramp.sideZ * 0.16, w: 1.9, d: 0.58 }));
  if (ramps.length) {
    const geometry = rampGeometry(1.42, profile.rampLength, footwayY, roadY);
    const mesh = mergeInstances(geometry, ramps, materials.ramp, 'kerb-ramps');
    geometry.dispose();
    if (mesh) {
      group.add(mesh);
      meshes.push(mesh);
    }
  }

  const racks = density >= 0.5
    ? bikeRackSites(footways, {
      carriageways,
      intersections,
      trees,
      spacing: profile.rackSpacing,
      max: Math.round(profile.maxRacks * Math.min(1, density)),
      clearance: profile.rackClearance,
    })
    : [];
  if (racks.length) {
    const geometry = rackGeometry();
    const mesh = mergeInstances(geometry, racks.map((entry) => ({ ...entry, y: footwayY })), materials.rack, 'bike-racks');
    geometry.dispose();
    if (mesh) {
      group.add(mesh);
      meshes.push(mesh);
    }

    const bollards = [];
    racks.forEach((rack) => {
      const alongX = rack.axis === 'x';
      [-0.86, 0.86].forEach((offset) => {
        bollards.push({
          x: rack.x + (alongX ? offset : 0),
          z: rack.z + (alongX ? 0 : offset),
          y: footwayY,
        });
      });
    });
    if (bollards.length) {
      const geometry = bollardGeometry();
      const mesh = mergeInstances(geometry, bollards, materials.bollard, 'rack-bollards');
      geometry.dispose();
      if (mesh) {
        group.add(mesh);
        meshes.push(mesh);
      }
    }
  }

  const triangles = meshes.reduce((total, mesh) => total + (mesh.geometry.index
    ? mesh.geometry.index.count / 3
    : mesh.geometry.attributes.position.count / 3), 0);
  return {
    group,
    meshes,
    materials,
    ramps,
    racks,
    kerbCutouts,
    stats: {
      ramps: ramps.length,
      racks: racks.length,
      bollards: racks.length * 2,
      meshes: meshes.length,
      triangles: Math.round(triangles),
      drawCalls: meshes.length,
      profile: quality,
    },
  };
}
