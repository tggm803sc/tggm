/**
 * TGG Reality Engine — architectural detail.
 *
 * The district's facades are painted atlas textures on box shells: the window
 * grid, brick courses and streaks are pixels, and the only real geometry was a
 * cornice, pilasters, a plinth and a downpipe. At walking height a wall with
 * painted sills reads flat, because nothing in front of it catches a streetlight
 * or casts a 2 cm shadow.
 *
 * This module puts the missing millimetres back, aligned exactly to the painted
 * grid so a building never shows two windows in the same place:
 *
 *   - window surrounds (jambs + head), sills, lintels and a centre mullion
 *   - planted window boxes on a share of residential panes
 *   - service-door assemblies with a real step and handle
 *   - cornice brackets under the parapet
 *   - chimneys on the brick and warehouse stock
 *
 * Everything is an `InstancedMesh`: nine draw calls for the whole district,
 * whatever the window count. The planner is pure and is what the tests read.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** The painter's grid, mirrored from `midtown-art.js` so the two cannot drift. */
export const FACADE_FLOOR_HEIGHT = 3.4;
export const FACADE_BAY_WIDTH = 4.2;
/** Painted pane: 0.16 from the floor top, 0.56 tall, 0.6 wide. */
export const PANE_TOP_OFFSET = 0.16;
export const PANE_HEIGHT = 0.56;
export const PANE_WIDTH = 0.6;

/** Deterministic hash; the same building always gets the same detail. */
export function facadeHash(seed) {
  const value = Math.sin(Number(seed) * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * The painted facade grid for one building. `columns` is derived from the
 * building width for every face, because the atlas tile is mapped whole onto
 * each face of the box — that is what keeps the 3D surrounds on the paint.
 */
export function facadeGrid(building = {}) {
  const height = Math.max(4, Number(building.height) || 12);
  const width = Math.max(4, Number(building.w) || 10);
  const depth = Math.max(4, Number(building.d) || 10);
  return {
    height,
    width,
    depth,
    floors: Math.max(3, Math.round(height / FACADE_FLOOR_HEIGHT)),
    columns: Math.max(3, Math.round(width / FACADE_BAY_WIDTH)),
  };
}

/** World-space centre of painted pane (row, col) on a face of known length. */
export function paneAt(building, grid, row, col, faceLength) {
  const { height, floors, columns } = grid;
  const y = height * (1 - (row + PANE_TOP_OFFSET + PANE_HEIGHT / 2) / floors);
  const x = ((col + 0.5) / columns - 0.5) * faceLength;
  return {
    y,
    offset: x,
    width: (faceLength * PANE_WIDTH) / columns,
    height: (height * PANE_HEIGHT) / floors,
  };
}

/** Which faces get 3D surrounds: both long faces plus the avenue-facing end. */
export function detailFaces(building) {
  const faces = [
    { id: 'z+', axis: 'z', sign: 1, rotationY: 0, length: building.w },
    { id: 'z-', axis: 'z', sign: -1, rotationY: 0, length: building.w },
  ];
  const towardAvenue = Number(building.x) >= 0 ? -1 : 1;
  faces.push({
    id: towardAvenue > 0 ? 'x+' : 'x-',
    axis: 'x',
    sign: towardAvenue,
    rotationY: Math.PI / 2,
    length: building.d,
  });
  return faces;
}

/**
 * Plan every piece of facade detail for one building. Pure: no THREE, no DOM.
 * The result is in building-local metres; the builder centres it on the
 * building's own transform.
 */
export function planFacadeDetail(building, { profile, seed = 0 } = {}) {
  if (!building || building.style === 'lot' || building.custom) return null;
  const grid = facadeGrid(building);
  if (grid.height < 5) return null;
  const faces = detailFaces(building);
  const windows = [];
  const planterShare = profile?.planterShare ?? 0.12;
  const floorsToDress = Math.min(grid.floors - 1, profile?.facadeFloors ?? 6);

  // Interior floors only: the ground row belongs to the shopfront and the
  // plinth, and a surround there would cut through the fascia.
  for (let row = 0; row < floorsToDress; row += 1) {
    faces.forEach((face) => {
      for (let col = 0; col < grid.columns; col += 1) {
        const pane = paneAt(building, grid, row, col, face.length);
        // Openings narrower than 0.7 m read as slots, not windows.
        if (pane.width < 0.7 || pane.height < 0.7) continue;
        const key = `${building.id || building.x}:${row}:${col}:${face.id}`;
        const tone = facadeHash(seed + key.length * 3.1 + row * 12.7 + col * 5.3);
        windows.push({
          face: face.id,
          axis: face.axis,
          sign: face.sign,
          rotationY: face.rotationY,
          x: face.axis === 'z' ? pane.offset : face.sign * (building.w / 2 + 0.03),
          y: pane.y,
          z: face.axis === 'z' ? face.sign * (building.d / 2 + 0.03) : pane.offset,
          width: pane.width,
          height: pane.height,
          planter: face.axis === 'z' && row >= Math.max(0, grid.floors - 4) && tone < planterShare,
          tone,
        });
      }
    });
  }

  // Budget: thin deterministically by the pane's own tone, so the surviving
  // windows are spread over the elevation instead of all on the first floor.
  const cap = Math.max(0, profile?.windowsPerBuilding ?? 60);
  const kept = windows.length > cap
    ? windows.slice().sort((a, b) => (a.tone - b.tone) || (a.y - b.y) || (a.x - b.x)).slice(0, cap)
    : windows;

  // Service doors on the non-storefront stock, on the end facing the avenue.
  const doors = [];
  if (!building.storefront) {
    const end = faces[2];
    doors.push({
      axis: end.axis,
      sign: end.sign,
      rotationY: end.rotationY,
      x: end.sign * (building.w / 2 + 0.16),
      y: 1.2 + 0.22,
      z: -building.d * 0.22,
    });
  }

  // Cornice brackets under the parapet, on the two long faces.
  const brackets = [];
  const bracketCount = Math.max(0, profile?.bracketsPerFace ?? 3);
  for (let i = 0; i < bracketCount; i += 1) {
    const x = bracketCount === 1 ? 0 : -building.w / 2 + 1.2 + ((building.w - 2.4) * i) / (bracketCount - 1);
    [-1, 1].forEach((sign) => {
      brackets.push({
        rotationY: 0,
        x,
        y: building.height - 0.78,
        z: sign * (building.d / 2 + 0.16),
      });
    });
  }

  // Chimneys, only where a real roof would have one.
  const chimneys = [];
  if (building.style === 'brick' || building.style === 'warehouse' || building.style === 'bank') {
    const count = Math.max(0, profile?.chimneysPerBuilding ?? 0);
    for (let i = 0; i < count; i += 1) {
      chimneys.push({
        x: -building.w * 0.28 + (building.w * 0.56 * i) / Math.max(1, count - 1 || 1),
        y: building.height + 0.78,
        z: building.d * 0.18 * (i % 2 ? 1 : -1),
      });
    }
  }

  return {
    id: building.id || `building-${building.x}-${building.z}`,
    // The plan is local to the building; the instanced meshes join the district
    // root, so the builder adds this origin when it emits an instance.
    origin: { x: Number(building.x) || 0, z: Number(building.z) || 0 },
    grid,
    windows: kept,
    droppedWindows: windows.length - kept.length,
    doors,
    brackets,
    chimneys,
  };
}

/** Plan the whole district. */
export function planDistrictFacades(buildings = [], { profile, seed = 808 } = {}) {
  const plans = buildings.map((building) => planFacadeDetail(building, { profile, seed }));
  return plans.filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

function barGeometry(width, height, depth) {
  return new THREE.BoxGeometry(width, height, depth);
}

/** Four bars of unit outer size 1×1 in the XY plane, 0.18 deep. */
function frameUnit() {
  const thickness = 0.1;
  const depth = 0.18;
  const parts = [
    barGeometry(1, thickness, depth).translate(0, 0.5 - thickness / 2, 0),
    barGeometry(1, thickness, depth).translate(0, -0.5 + thickness / 2, 0),
    barGeometry(thickness, 1 - thickness * 2, depth).translate(-0.5 + thickness / 2, 0, 0),
    barGeometry(thickness, 1 - thickness * 2, depth).translate(0.5 - thickness / 2, 0, 0),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** A service door: two jambs, a head, a panel, a kickplate, a handle and a step. */
function doorUnit() {
  const parts = [
    barGeometry(0.1, 2.4, 0.24).translate(-0.575, 0, 0),
    barGeometry(0.1, 2.4, 0.24).translate(0.575, 0, 0),
    barGeometry(1.15, 0.12, 0.24).translate(0, 1.14, 0),
    barGeometry(0.92, 2.16, 0.08).translate(0, -0.06, -0.03),
    barGeometry(0.86, 0.16, 0.05).translate(0, -1.02, 0.02),
    barGeometry(0.06, 0.06, 0.16).translate(0.33, 0.02, 0.1),
    barGeometry(1.5, 0.16, 0.62).translate(0, -1.28, 0.18),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

function bracketUnit() {
  const parts = [
    barGeometry(0.14, 0.55, 0.26).translate(0, -0.27, 0),
    barGeometry(0.36, 0.12, 0.26).translate(0.09, 0.02, 0),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

function chimneyUnit() {
  const parts = [
    barGeometry(0.9, 1.6, 0.9),
    barGeometry(1.1, 0.16, 1.1).translate(0, 0.86, 0),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** A small planted mound, used in window boxes and kerbside planters. */
function plantingUnit() {
  const parts = [
    new THREE.IcosahedronGeometry(0.3, 1).translate(-0.16, 0, 0.02),
    new THREE.IcosahedronGeometry(0.24, 1).translate(0.15, 0.03, 0),
    new THREE.IcosahedronGeometry(0.2, 1).translate(0.01, 0.1, -0.1),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

function instanced(name, geometry, material, items, { shadow = true } = {}) {
  if (!items.length) {
    geometry.dispose();
    return null;
  }
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.name = name;
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const axisY = new THREE.Vector3(0, 1, 0);
  items.forEach((item, index) => {
    quaternion.setFromAxisAngle(axisY, item.rotationY || 0);
    position.set(item.x, item.y, item.z);
    scale.set(item.scaleX ?? 1, item.scaleY ?? 1, item.scaleZ ?? 1);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(index, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = Boolean(shadow);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function trianglesOf(geometry, count) {
  const index = geometry.getIndex?.();
  const position = geometry.getAttribute?.('position');
  const per = Math.round((index ? index.count : position?.count || 0) / 3);
  return per * count;
}

/**
 * Build the district's facade detail as instanced meshes.
 *
 * @param {{buildings: object[], profile: object, surfaces: object, seed?: number}} input
 * @returns {{group: THREE.Group, stats: object}}
 */
export function buildFacadeDetail({
  buildings = [],
  profile,
  surfaces,
  seed = 808,
} = {}) {
  if (!profile || !surfaces) throw new TypeError('buildFacadeDetail needs a profile and surfaces');
  const plans = planDistrictFacades(buildings, { profile, seed });
  const group = new THREE.Group();
  group.name = 'reality-architecture';

  const frames = [];
  const stone = [];
  const mullions = [];
  const boxes = [];
  const planting = [];
  const doors = [];
  const brackets = [];
  const chimneys = [];

  plans.forEach((plan) => {
    const ox = plan.origin?.x || 0;
    const oz = plan.origin?.z || 0;
    plan.windows.forEach((win) => {
      frames.push({
        x: win.x + ox,
        y: win.y,
        z: win.z + oz,
        rotationY: win.rotationY,
        scaleX: win.width + 0.12,
        scaleY: win.height + 0.12,
        scaleZ: 1,
      });
      // Sill below the pane, lintel above it: same stone, one instanced mesh.
      const sillY = win.y - win.height / 2 - 0.07;
      const lintelY = win.y + win.height / 2 + 0.08;
      const out = win.axis === 'z'
        ? { x: win.x + ox, z: win.z + oz + win.sign * 0.1 }
        : { x: win.x + ox + win.sign * 0.1, z: win.z + oz };
      stone.push({
        x: out.x,
        y: sillY,
        z: out.z,
        rotationY: win.rotationY,
        scaleX: win.width + 0.3,
        scaleY: 0.12,
        scaleZ: 0.32,
      });
      stone.push({
        x: out.x,
        y: lintelY,
        z: out.z,
        rotationY: win.rotationY,
        scaleX: win.width + 0.36,
        scaleY: 0.14,
        scaleZ: 0.34,
      });
      mullions.push({
        x: win.x + ox,
        y: win.y,
        z: win.z + oz,
        rotationY: win.rotationY,
        scaleX: 1,
        scaleY: win.height * 0.92,
        scaleZ: 1,
      });
      if (win.planter) {
        const boxY = sillY - 0.14;
        boxes.push({
          x: out.x,
          y: boxY,
          z: out.z,
          rotationY: win.rotationY,
          scaleX: win.width * 0.72,
          scaleY: 1,
          scaleZ: 1,
        });
        planting.push({
          x: out.x,
          y: boxY + 0.16,
          z: out.z,
          rotationY: win.rotationY,
          scaleX: win.width * 0.94,
          scaleY: 1.1,
          scaleZ: 0.95,
        });
      }
    });
    plan.doors.forEach((door) => {
      doors.push({ ...door, x: door.x + ox, z: door.z + oz, scaleX: 1, scaleY: 1, scaleZ: 1 });
    });
    plan.brackets.forEach((bracket) => {
      brackets.push({ ...bracket, x: bracket.x + ox, z: bracket.z + oz, scaleX: 1, scaleY: 1, scaleZ: 1 });
    });
    plan.chimneys.forEach((chimney) => {
      chimneys.push({ ...chimney, x: chimney.x + ox, z: chimney.z + oz, scaleX: 1, scaleY: 1, scaleZ: 1 });
    });
  });

  const meshes = [
    instanced('reality-window-frames', frameUnit(), surfaces.metalTrim(), frames),
    instanced('reality-stone-trim', new THREE.BoxGeometry(1, 1, 1), surfaces.stoneTrim(), stone),
    instanced('reality-mullions', new THREE.BoxGeometry(0.055, 1, 0.055), surfaces.metalTrim(), mullions, { shadow: false }),
    instanced('reality-window-boxes', new THREE.BoxGeometry(1, 0.22, 0.28), surfaces.planterBox(), boxes, { shadow: false }),
    instanced('reality-window-planting', plantingUnit(), surfaces.planterLeaf(), planting, { shadow: false }),
    instanced('reality-service-doors', doorUnit(), surfaces.doorTimber(), doors),
    instanced('reality-cornice-brackets', bracketUnit(), surfaces.stoneTrim(), brackets),
    instanced('reality-chimneys', chimneyUnit(), surfaces.stoneTrim(), chimneys),
  ].filter(Boolean);

  meshes.forEach((mesh) => group.add(mesh));

  const stats = {
    buildings: plans.length,
    windows: frames.length,
    stoneTrim: stone.length,
    mullions: mullions.length,
    windowBoxes: boxes.length,
    doors: doors.length,
    brackets: brackets.length,
    chimneys: chimneys.length,
    droppedWindows: plans.reduce((sum, plan) => sum + plan.droppedWindows, 0),
    meshes: meshes.length,
    triangles: meshes.reduce((sum, mesh) => sum + trianglesOf(mesh.geometry, mesh.count), 0),
  };

  return { group, stats, plans };
}
