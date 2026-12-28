/**
 * TGG World — per-venue interior detail.
 *
 * `interior-dressing.js` gives every room the same finish. This module is the
 * other half: the things that tell you *which* room you are standing in — the
 * door furniture at the exit, the service run in the ceiling, and the working
 * clutter each trade leaves behind (coffee machine in the diner, record bins in
 * the shop, softboxes in the casting studio).
 *
 * It never adds a light, a collider or a gameplay point. A room keeps its
 * spawn, exit, activity and shift coordinates and its walkable rectangle; the
 * detail is attached at wall, ceiling and counter height, or sits in the empty
 * south third where nothing walks.
 *
 * Cost is bounded by construction: one shell pass of ~22 meshes plus a
 * kind-specific pass of 14–35, and the test suite asserts the total stays under
 * `DETAIL_LIMIT`. Materials are shared through a module cache so a room full of
 * bottles still costs a handful of programs.
 */

import * as THREE from 'three';
import { box, material } from './meshes.js';

/** Hard ceiling on meshes this module may add to one room. */
export const DETAIL_LIMIT = 80;

const matCache = new Map();

function mat(color, options = {}) {
  const key = `${color}:${JSON.stringify(options)}`;
  if (!matCache.has(key)) matCache.set(key, material(color, options));
  return matCache.get(key);
}

const glowCache = new Map();
function glow(color, intensity = 0.9) {
  const key = `${color}:${intensity}`;
  if (!glowCache.has(key)) {
    glowCache.set(key, new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.42,
      metalness: 0.05,
    }));
  }
  return glowCache.get(key);
}

function addMesh(parent, mesh) {
  parent.add(mesh);
  return mesh;
}

/** A plain box in room coordinates. */
function cube(parent, w, h, d, color, pos, options = {}) {
  return addMesh(parent, box(w, h, d, typeof color === 'string' ? mat(color, options) : color, pos));
}

function cylinder(parent, rTop, rBottom, height, segments, color, pos, rotation = null, options = {}) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBottom, height, segments),
    typeof color === 'string' ? mat(color, options) : color,
  );
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  return addMesh(parent, mesh);
}

function torus(parent, radius, tube, color, pos, rotation = null, options = {}) {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 6, 16),
    typeof color === 'string' ? mat(color, options) : color,
  );
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  return addMesh(parent, mesh);
}

function sphere(parent, radius, color, pos, options = {}) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), typeof color === 'string' ? mat(color, options) : color);
  mesh.position.set(pos[0], pos[1], pos[2]);
  return addMesh(parent, mesh);
}

/* -------------------------------------------------------------------------- */
/* Shell — the same contract in every room                                    */
/* -------------------------------------------------------------------------- */

/**
 * Door furniture, ceiling services and wall plates. These are the details that
 * were missing from every room at once: an exit you could see was a door, air
 * that came from somewhere, and sockets that existed before the set dresser
 * arrived. They are placed from `bounds` and `venue.exit` only, so they cannot
 * drift when a room's furniture changes.
 */
function buildShell(ctx) {
  const { group, bounds, ceiling, venue } = ctx;
  const doorX = venue?.exit?.x ?? 0;
  const doorZ = bounds.maxZ + 0.72;
  const doorH = 3.4;
  const doorW = 3.2;
  const frame = mat('#2b3038', { metalness: 0.55, roughness: 0.38 });

  // Exit frame, threshold and push bar. The door slab itself belongs to the
  // room builder; this is the joinery that makes it read as a door.
  cube(group, 0.14, doorH + 0.16, 0.22, frame, [doorX - doorW / 2 - 0.07, (doorH + 0.16) / 2, doorZ]);
  cube(group, 0.14, doorH + 0.16, 0.22, frame, [doorX + doorW / 2 + 0.07, (doorH + 0.16) / 2, doorZ]);
  cube(group, doorW + 0.28, 0.16, 0.24, frame, [doorX, doorH + 0.16, doorZ]);
  cube(group, doorW + 0.2, 0.06, 0.6, '#20242a', [doorX, 0.03, doorZ - 0.24]);
  cube(group, 1.5, 0.09, 0.1, mat('#c3c8ce', { metalness: 0.7, roughness: 0.3 }), [doorX, 1.15, doorZ - 0.18]);
  [-0.62, 0.62].forEach((dx) => {
    cube(group, 0.06, 0.2, 0.14, frame, [doorX - doorW / 2 + dx, 1.15, doorZ - 0.02]);
  });
  cube(group, 0.9, 0.26, 0.1, glow('#7cf6c9', 0.75), [doorX, doorH + 0.55, doorZ - 0.2]);
  cube(group, 1.0, 0.06, 0.16, frame, [doorX, doorH + 0.4, doorZ - 0.18]);

  // Ceiling services. Two duct runs and a cable tray read as a working
  // building above the furniture, and they cost no light.
  const ductX = [bounds.minX + 3.3, bounds.maxX - 3.3];
  ductX.forEach((x) => {
    cube(group, 0.62, 0.52, 13.4, '#343a41', [x, ceiling - 0.34, 0]);
    [-4.8, 0, 4.8].forEach((z) => {
      cube(group, 0.08, 0.34, 0.08, '#262b31', [x, ceiling - 0.06, z]);
    });
    cube(group, 0.8, 0.05, 0.8, '#23282e', [x, ceiling - 0.62, 3.6]);
  });
  cube(group, 0.36, 0.12, 12.2, '#2c3238', [bounds.maxX - 1.5, ceiling - 0.18, -0.6]);
  [-4.4, 4.4].forEach((z) => {
    cube(group, 0.34, 0.22, 0.08, '#262b31', [bounds.maxX - 1.5, ceiling - 0.34, z]);
  });

  // Wall band: dado rails and the sockets a room needs to have been built.
  [bounds.minX + 0.08, bounds.maxX - 0.08].forEach((x) => {
    cube(group, 0.06, 0.12, 13.6, '#3a3f46', [x, 1.02, 0]);
  });
  [-4.6, -3.9, 5.0].forEach((x) => {
    cube(group, 0.18, 0.24, 0.04, '#c9ccd2', [x, 0.34, bounds.maxZ + 0.86]);
    cube(group, 0.08, 0.1, 0.02, '#1b1e22', [x, 0.34, bounds.maxZ + 0.89]);
  });
  [-1, 1].forEach((side) => {
    cube(group, 0.12, 2.4, 0.12, '#3a3f46', [side * (bounds.maxX - 0.2), 1.3, bounds.maxZ + 0.72]);
  });
}

/* -------------------------------------------------------------------------- */
/* Kind-specific rooms                                                         */
/* -------------------------------------------------------------------------- */

const KIND_DETAIL = {
  diner(ctx) {
    const { group, palette } = ctx;
    const top = 1.22;
    // Coffee machine and its carafes: the first thing a counter has.
    cube(group, 0.86, 0.56, 0.52, mat('#26292e', { metalness: 0.45, roughness: 0.35 }), [2.6, top + 0.28, -6.25]);
    cube(group, 0.7, 0.08, 0.4, mat('#14171a', { metalness: 0.6 }), [2.6, top + 0.04, -6.0]);
    [-0.24, 0.24].forEach((dx) => {
      cylinder(group, 0.12, 0.1, 0.26, 10, mat('#c9d6da', { transparent: true, opacity: 0.55, roughness: 0.15 }), [2.6 + dx, top + 0.15, -5.94]);
      cylinder(group, 0.09, 0.09, 0.04, 8, glow('#3a1c10', 0.4), [2.6 + dx, top + 0.03, -5.94]);
    });
    cube(group, 0.05, 0.3, 0.05, mat('#c3c8ce', { metalness: 0.7 }), [3.02, top + 0.2, -6.02]);
    // Napkin dispensers and mugs along the counter.
    [-3.4, -3.9].forEach((x) => {
      cube(group, 0.18, 0.16, 0.13, '#6b382f', [x, top + 0.08, -6.2]);
      cube(group, 0.14, 0.1, 0.02, '#f2ead7', [x, top + 0.1, -6.13]);
    });
    for (let i = 0; i < 4; i += 1) {
      cylinder(group, 0.07, 0.06, 0.1, 10, '#d8d2c4', [-1.4 + i * 0.42, top + 0.05, -6.0]);
    }
    // The pie case is a solid box with a glass lid, so the pies go on the
    // counter beside it rather than inside geometry nobody can see.
    [-10.5, -9.9, -9.3, -8.7].forEach((x) => {
      cylinder(group, 0.16, 0.16, 0.06, 12, mat('#c99a52', { roughness: 0.8 }), [x, top + 0.03, -6.35]);
      cylinder(group, 0.12, 0.12, 0.04, 10, mat('#e8c76a', { roughness: 0.7 }), [x, top + 0.08, -6.35]);
    });
    // Condiments on both booths — the tabletop a booth never actually has.
    [-8.2, 8.2].forEach((x) => {
      cube(group, 0.3, 0.05, 0.2, mat('#b98a4a', { metalness: 0.5 }), [x, 0.95, 0.35]);
      cube(group, 0.06, 0.18, 0.06, '#a8321f', [x - 0.08, 1.06, 0.35]);
      cube(group, 0.06, 0.16, 0.06, '#c9a227', [x, 1.05, 0.35]);
      cube(group, 0.06, 0.14, 0.06, '#3a2f28', [x + 0.08, 1.04, 0.35]);
    });
    // Jukebox against the east wall, out of the walk line.
    const jx = 11.9;
    cube(group, 1.1, 1.7, 0.66, mat('#4a1e1c', { roughness: 0.5, metalness: 0.25 }), [jx, 0.85, 3.4]);
    torus(group, 0.44, 0.04, glow(palette?.trim || '#f0c94a', 0.8), [jx - 0.34, 1.1, 3.4], [0, Math.PI / 2, 0]);
    for (let i = 0; i < 3; i += 1) {
      cube(group, 0.02, 0.5, 0.6, glow(i % 2 ? '#f0c94a' : '#ff6a5a', 0.6), [jx - 0.34, 1.1, 3.15 + i * 0.25]);
    }
    cube(group, 0.16, 0.05, 0.34, '#14171a', [jx - 0.3, 0.55, 3.4]);
    // Stool footrests; the seats are the room's, the rings make them stools.
    [-4.5, -1.5, 1.5, 4.5].forEach((x) => {
      torus(group, 0.24, 0.02, mat('#2b2b30', { metalness: 0.5 }), [x, 0.3, -4.7], [Math.PI / 2, 0, 0]);
    });
  },

  shop(ctx) {
    const { group } = ctx;
    const top = 1.13;
    // Turntable on the counter.
    cube(group, 0.46, 0.08, 0.42, mat('#262b2c', { metalness: 0.35 }), [3.4, top + 0.04, -6.25]);
    cylinder(group, 0.18, 0.18, 0.04, 20, '#14171a', [3.4, top + 0.1, -6.25]);
    cylinder(group, 0.03, 0.03, 0.03, 8, '#c3c8ce', [3.4, top + 0.13, -6.25]);
    cylinder(group, 0.13, 0.13, 0.012, 16, '#3a2c30', [3.4, top + 0.125, -6.25]);
    cube(group, 0.02, 0.02, 0.3, mat('#c3c8ce', { metalness: 0.7 }), [3.62, top + 0.14, -6.14]);
    // Bins along the east wall, with records filed in them.
    [3.5, 4.9].forEach((z) => {
      cube(group, 0.9, 1.05, 0.9, mat('#3b3127', { roughness: 0.85 }), [11.7, 0.53, z]);
      cube(group, 0.06, 0.5, 0.86, '#2a2118', [11.7, 0.78, z]);
      for (let i = 0; i < 4; i += 1) {
        cube(group, 0.76, 0.02, 0.16, i % 2 ? '#2c3a38' : '#3a2c30', [11.7, 0.92 + i * 0.04, z - 0.3 + i * 0.18]);
      }
    });
    // Rolling ladder on the sleeve wall; the wall itself is the room's.
    [-1.1, -0.1].forEach((x) => {
      cube(group, 0.05, 2.6, 0.05, mat('#b98a4a', { metalness: 0.5 }), [x, 1.3, -8.05]);
    });
    for (let rung = 0; rung < 5; rung += 1) {
      cube(group, 1.0, 0.04, 0.04, mat('#b98a4a', { metalness: 0.5 }), [-0.6, 0.4 + rung * 0.5, -8.05]);
    }
    // Headphones at the listening sofa and a crate lid left open.
    torus(group, 0.1, 0.02, '#1b1e22', [8.4, 0.95, 1.9], [0.4, 0, 0]);
    [-0.08, 0.08].forEach((dx) => {
      cylinder(group, 0.05, 0.05, 0.04, 8, '#1b1e22', [8.4 + dx, 0.87, 1.9], [Math.PI / 2, 0, 0]);
    });
    cube(group, 1.5, 0.04, 1.5, '#2a2118', [8.5, 1.02, -2.5]);
  },

  office(ctx) {
    const { group } = ctx;
    const top = 1.08;
    // Two laptops, a desk phone and the paper that goes with a meeting.
    [-1.1, 0.9].forEach((x) => {
      cube(group, 0.46, 0.03, 0.3, mat('#2b3036', { metalness: 0.4 }), [x, top + 0.02, -6.1]);
      const screen = cube(group, 0.42, 0.28, 0.02, mat('#14181c', { metalness: 0.3 }), [x, top + 0.16, -6.24]);
      screen.rotation.x = -0.16;
    });
    cube(group, 0.24, 0.06, 0.18, mat('#1b1e22', { metalness: 0.35 }), [2.6, top + 0.04, -6.2]);
    cube(group, 0.24, 0.04, 0.05, mat('#1b1e22'), [2.6, top + 0.09, -6.26]);
    cube(group, 0.06, 0.05, 0.16, '#20242a', [2.6, top + 0.09, -6.18]);
    [-2.4, -2.2].forEach((x, index) => {
      cube(group, 0.3, 0.04 + index * 0.02, 0.42, '#e8e2d4', [x, top + 0.03, -6.0]);
    });
    for (let i = 0; i < 3; i += 1) {
      cube(group, 0.05, 0.05, 0.05, '#c9a227', [-1.6 + i * 0.07, top + 0.06, -5.9]);
    }
    // Water carafe and glasses at the head of the table.
    cylinder(group, 0.09, 0.07, 0.26, 10, mat('#cfe6f2', { transparent: true, opacity: 0.4, roughness: 0.1 }), [0, top + 0.14, -5.6]);
    [-0.3, 0.3].forEach((dx) => {
      cylinder(group, 0.05, 0.04, 0.1, 8, mat('#cfe6f2', { transparent: true, opacity: 0.4, roughness: 0.1 }), [dx, top + 0.06, -5.55]);
    });
    // Whiteboard on the west wall: the east wall is the glass partition, so a
    // board there would hang outside the room.
    cube(group, 0.06, 1.2, 2.6, '#e8e8e0', [-12.55, 2.0, -2.6]);
    cube(group, 0.1, 0.05, 2.4, '#8fb6c9', [-12.51, 1.38, -2.6]);
    [0, 0.1].forEach((dx) => {
      cube(group, 0.04, 0.04, 0.24, dx ? '#d94f8a' : '#2b3036', [-12.49, 1.43, -2.2 + dx * 2]);
    });
    // Two visitor chairs pulled up to the table.
    [-3.6, 3.6].forEach((x) => {
      cube(group, 0.5, 0.06, 0.5, '#2c3138', [x, 0.46, -4.4]);
      cube(group, 0.5, 0.5, 0.06, '#333a42', [x, 0.72, -4.66]);
      cylinder(group, 0.04, 0.04, 0.4, 6, '#1b1e22', [x, 0.22, -4.4]);
      cylinder(group, 0.22, 0.24, 0.04, 8, '#1b1e22', [x, 0.04, -4.4]);
    });
  },

  executive(ctx) {
    const { group } = ctx;
    const top = 1.13;
    cube(group, 0.48, 0.03, 0.32, mat('#2b3036', { metalness: 0.4 }), [1.2, top + 0.02, -5.0]);
    const lid = cube(group, 0.44, 0.3, 0.02, mat('#14181c', { metalness: 0.3 }), [1.2, top + 0.17, -5.16]);
    lid.rotation.x = -0.18;
    // Decanter and two glasses, because this is where the meeting happens.
    cylinder(group, 0.1, 0.06, 0.24, 12, mat('#e8c76a', { transparent: true, opacity: 0.5, metalness: 0.4 }), [-1.4, top + 0.13, -5.0]);
    sphere(group, 0.05, mat('#e8c76a', { transparent: true, opacity: 0.6 }), [-1.4, top + 0.28, -5.0]);
    [-1.75, -1.05].forEach((x) => {
      cylinder(group, 0.05, 0.04, 0.12, 8, mat('#cfe6f2', { transparent: true, opacity: 0.45 }), [x, top + 0.07, -4.85]);
    });
    // Brass desk lamp.
    cylinder(group, 0.09, 0.11, 0.03, 10, '#b98a4a', [-1.9, top + 0.02, -5.5]);
    cylinder(group, 0.02, 0.02, 0.42, 6, '#b98a4a', [-1.9, top + 0.23, -5.5]);
    const shade = cylinder(group, 0.14, 0.08, 0.12, 10, '#b98a4a', [-1.9, top + 0.46, -5.5]);
    shade.rotation.z = -0.25;
    // Two guest chairs on the near side of the desk.
    [-2.0, 2.0].forEach((x) => {
      cube(group, 0.56, 0.06, 0.54, '#241d18', [x, 0.46, -2.8]);
      cube(group, 0.56, 0.5, 0.06, '#2b2320', [x, 0.72, -3.08]);
      cylinder(group, 0.04, 0.04, 0.42, 6, '#15171b', [x, 0.22, -2.8]);
      cylinder(group, 0.24, 0.26, 0.04, 8, '#15171b', [x, 0.04, -2.8]);
    });
    // Credenza under the catalog covers.
    cube(group, 2.6, 0.68, 0.5, mat('#2b2119', { roughness: 0.45 }), [10.9, 0.34, -4.2]);
    cube(group, 2.7, 0.05, 0.55, '#b98a4a', [10.9, 0.7, -4.2]);
    [-0.7, 0.7].forEach((dz) => {
      cube(group, 0.02, 0.1, 0.3, '#b98a4a', [10.63, 0.4, -4.2 + dz]);
    });
    cube(group, 0.26, 0.2, 0.03, '#c9a96a', [10.9, 1.05, -4.2]);
  },

  salon(ctx) {
    const { group } = ctx;
    const top = 1.08;
    // Towels by the till, folded and stacked.
    for (let i = 0; i < 4; i += 1) {
      cube(group, 0.44, 0.06, 0.32, i % 2 ? '#e8dfc8' : '#d8cfbd', [-7.6, top + 0.03 + i * 0.07, -1.4]);
    }
    // Product shelf on the east wall.
    cube(group, 0.34, 0.05, 2.6, mat('#4a3a30', { roughness: 0.7 }), [12.5, 1.7, 1.6]);
    cube(group, 0.34, 0.05, 2.6, mat('#4a3a30', { roughness: 0.7 }), [12.5, 2.2, 1.6]);
    for (let i = 0; i < 4; i += 1) {
      cylinder(group, 0.05, 0.05, 0.2, 8, i % 2 ? '#3a2c30' : '#2c3a38', [12.45, 1.85, 0.6 + i * 0.5]);
      cylinder(group, 0.04, 0.04, 0.16, 8, i % 2 ? '#d94f8a' : '#9fe8d8', [12.45, 2.34, 0.6 + i * 0.5]);
    }
    // Two shampoo bowls behind the chairs, with chrome taps.
    [2.4, 5.6].forEach((x) => {
      cube(group, 0.7, 0.7, 0.6, mat('#2b2622', { roughness: 0.6 }), [x, 0.35, -4.4]);
      cylinder(group, 0.26, 0.22, 0.16, 14, '#d8d2c4', [x, 0.78, -4.25]);
      cylinder(group, 0.02, 0.02, 0.34, 6, '#c3c8ce', [x, 1.0, -4.5], [0.5, 0, 0], { metalness: 0.7 });
      cylinder(group, 0.02, 0.02, 0.2, 6, '#c3c8ce', [x, 1.16, -4.36], [0, 0, Math.PI / 2], { metalness: 0.7 });
    });
    // Mirror bulbs: unlit emissive glass, not a light.
    [-0.55, 0, 0.55].forEach((dx) => {
      sphere(group, 0.055, glow('#ffe6b8', 0.9), [2.4 + dx, 3.24, -8.06]);
      sphere(group, 0.055, glow('#ffe6b8', 0.9), [5.6 + dx, 3.24, -8.06]);
    });
    // Capes hanging at the chairs.
    [2.4, 5.6].forEach((x) => {
      cube(group, 0.34, 0.7, 0.1, mat('#2a2430', { roughness: 0.9 }), [x + 0.78, 1.3, -2.2]);
      cube(group, 0.06, 0.06, 0.06, '#c3c8ce', [x + 0.78, 1.68, -2.2], { metalness: 0.7 });
    });
  },

  club(ctx) {
    const { group } = ctx;
    // Back-bar shelf: the wall behind the bar was bare.
    cube(group, 0.36, 0.05, 9.4, mat('#2a1d33', { roughness: 0.6 }), [-12.45, 2.0, 1]);
    cube(group, 0.36, 0.05, 9.4, mat('#2a1d33', { roughness: 0.6 }), [-12.45, 2.5, 1]);
    for (let i = 0; i < 5; i += 1) {
      cylinder(group, 0.055, 0.075, 0.3, 8, i % 2 ? '#20321f' : '#2a1f12', [-12.4, 2.18, -1.6 + i * 1.2]);
      cylinder(group, 0.05, 0.07, 0.26, 8, i % 2 ? '#3a1c2a' : '#1d2a1f', [-12.4, 2.68, -1.3 + i * 1.2]);
    }
    // Taps and a drip tray on the bar top.
    [-1.4, -0.6, 0.6, 1.4].forEach((z) => {
      cylinder(group, 0.035, 0.035, 0.22, 6, '#c3c8ce', [-10.6, 1.4, z], null, { metalness: 0.8 });
      cube(group, 0.1, 0.05, 0.05, '#2a1d33', [-10.6, 1.54, z]);
    });
    cube(group, 1.4, 0.05, 0.3, mat('#1b1e22', { metalness: 0.6 }), [-10.6, 1.2, 0]);
    // Glass rack hanging over the bar.
    cube(group, 1.8, 0.04, 0.5, mat('#2a2d33', { metalness: 0.6 }), [-10.6, 3.0, 0.8]);
    [-0.6, -0.2, 0.2, 0.6].forEach((dx) => {
      cylinder(group, 0.05, 0.045, 0.16, 8, mat('#cfe6f2', { transparent: true, opacity: 0.4 }), [-10.6 + dx, 2.9, 0.8]);
    });
    // Stool footrests.
    [-3, 0, 3].forEach((z) => {
      torus(group, 0.24, 0.02, mat('#2b2233', { metalness: 0.5 }), [-7.4, 0.3, z], [Math.PI / 2, 0, 0]);
    });
    // Coiled cable by the booth and an ice bucket at the end of the bar.
    torus(group, 0.22, 0.03, '#14141a', [-5.4, 0.62, -5.2], [Math.PI / 2, 0, 0]);
    torus(group, 0.16, 0.03, '#14141a', [-5.4, 0.65, -5.2], [Math.PI / 2, 0, 0]);
    cylinder(group, 0.15, 0.12, 0.22, 12, mat('#c3c8ce', { metalness: 0.8 }), [-10.6, 1.29, -4.2]);
    cylinder(group, 0.05, 0.06, 0.24, 8, '#20321f', [-10.6, 1.44, -4.2]);
  },

  radio(ctx) {
    const { group } = ctx;
    const top = 1.13;
    // Pop filters and headphones at the two mic positions.
    [-1.6, 1.6].forEach((x) => {
      torus(group, 0.13, 0.015, '#2a2f35', [x, 1.95, -6.3], [0, Math.PI / 2, 0]);
      cube(group, 0.02, 0.28, 0.02, '#2a2f35', [x, 2.09, -6.3]);
      torus(group, 0.11, 0.02, '#1b1e22', [x + 0.5, 1.5, -6.0], [0, 0.5, 0]);
      cylinder(group, 0.045, 0.045, 0.04, 8, '#1b1e22', [x + 0.42, 1.4, -6.0], [Math.PI / 2, 0, 0]);
      cylinder(group, 0.045, 0.045, 0.04, 8, '#1b1e22', [x + 0.58, 1.4, -6.0], [Math.PI / 2, 0, 0]);
    });
    // Mugs, script printouts and a cable coil: a studio that is in use.
    [0.4, 0.8].forEach((x) => {
      cylinder(group, 0.06, 0.05, 0.09, 8, '#d8d2c4', [x, top + 0.05, -5.85]);
    });
    cube(group, 0.3, 0.02, 0.42, '#f2ead7', [-0.2, top + 0.02, -5.9]);
    torus(group, 0.2, 0.025, '#14161a', [4.4, 0.12, -6.4], [Math.PI / 2, 0, 0]);
    // A couch against the east glass for the guest who is waiting.
    cube(group, 1.5, 0.4, 0.6, mat('#223035', { roughness: 0.85 }), [10.4, 0.22, 4.6]);
    cube(group, 1.5, 0.45, 0.14, '#26363b', [10.4, 0.62, 4.94]);
    // Wall clock on the south wall; the north wall is the marquee and the
    // acoustic panels, so a clock there would hang behind them.
    cylinder(group, 0.22, 0.22, 0.04, 18, '#e8e2d4', [-7.2, 2.8, 8.52], [Math.PI / 2, 0, 0]);
    cube(group, 0.015, 0.14, 0.01, '#14161a', [-7.2, 2.85, 8.58]);
    cube(group, 0.1, 0.015, 0.01, '#14161a', [-7.16, 2.8, 8.58]);
    // Rack units and their status LEDs.
    for (let i = 0; i < 4; i += 1) {
      cube(group, 0.7, 0.11, 0.03, '#2b3037', [4.4, 0.5 + i * 0.16, -7.9]);
      sphere(group, 0.02, glow(i % 2 ? '#7cf6c9' : '#ff8f5e', 0.9), [4.1, 0.5 + i * 0.16, -7.88]);
    }
  },

  casting(ctx) {
    const { group } = ctx;
    // Two softboxes on stands: the room is a casting studio before it is a room.
    [-3.6, 3.6].forEach((x) => {
      cylinder(group, 0.03, 0.03, 1.9, 6, '#2a2a30', [x, 0.95, -3.4], null, { metalness: 0.6 });
      cylinder(group, 0.24, 0.26, 0.04, 8, '#1b1e22', [x, 0.03, -3.4]);
      const head = cube(group, 0.5, 0.5, 0.18, mat('#111318', { metalness: 0.5 }), [x, 2.0, -3.4]);
      head.rotation.x = -0.5;
      cube(group, 0.42, 0.42, 0.02, glow('#fff3d6', 0.95), [x, 2.02, -3.3]);
    });
    // Slate and script on the casting desk.
    const top = 1.08;
    cube(group, 0.34, 0.03, 0.26, '#14161a', [-1.2, top + 0.02, -6.1]);
    cube(group, 0.3, 0.02, 0.1, '#f2ead7', [-1.2, top + 0.05, -6.1]);
    cube(group, 0.02, 0.14, 0.26, '#14161a', [-1.38, top + 0.09, -6.1]);
    for (let i = 0; i < 3; i += 1) {
      cube(group, 0.28, 0.02, 0.4, '#e8e2d4', [-3.4 + i * 0.4, top + 0.02, -6.0]);
    }
    // Water cooler by the waiting chairs.
    cube(group, 0.4, 0.9, 0.4, mat('#c9ccd2', { roughness: 0.5 }), [10.9, 0.45, -0.6]);
    cylinder(group, 0.16, 0.18, 0.4, 12, mat('#cfe6f2', { transparent: true, opacity: 0.45 }), [10.9, 1.1, -0.6]);
    // Gaffer-tape marks on the floor where the read happens.
    [-1.2, 1.2].forEach((x) => {
      cube(group, 0.3, 0.01, 0.05, '#f0c94a', [x, 0.02, -5.2]);
      cube(group, 0.05, 0.01, 0.3, '#f0c94a', [x, 0.02, -5.2]);
    });
  },

  warehouse(ctx) {
    const { group } = ctx;
    // Cable coils on the wall, a dolly by the cases.
    [1.8, 2.4, 3.0].forEach((y, index) => {
      torus(group, 0.26, 0.04, '#14171a', [-8.2, y, -8.4], [0, 0, 0]);
      torus(group, 0.18, 0.035, '#20242a', [-8.2, y, -8.38], [0, 0, 0]);
    });
    cube(group, 1.3, 0.12, 0.7, mat('#2b3036', { metalness: 0.4 }), [6.4, 0.18, 2.6]);
    cylinder(group, 0.03, 0.03, 0.9, 6, '#3a3f46', [6.9, 0.6, 2.9], [0.4, 0, 0], { metalness: 0.5 });
    [-0.45, 0.45].forEach((dx) => {
      cylinder(group, 0.09, 0.09, 0.06, 10, '#14171a', [6.4 + dx, 0.09, 2.35], [Math.PI / 2, 0, 0]);
      cylinder(group, 0.09, 0.09, 0.06, 10, '#14171a', [6.4 + dx, 0.09, 2.9], [Math.PI / 2, 0, 0]);
    });
    // Case latches and handles.
    [-8.6, -6.4, 8.6].forEach((x) => {
      [-0.28, 0.28].forEach((dx) => {
        cube(group, 0.1, 0.08, 0.03, '#c3c8ce', [x + dx, 0.95, -0.74], { metalness: 0.7 });
        cube(group, 0.1, 0.08, 0.03, '#c3c8ce', [x + dx, 0.95, -2.46], { metalness: 0.7 });
      });
      cube(group, 0.3, 0.04, 0.04, '#14171a', [x, 0.7, -0.75]);
    });
    // Setlist taped to the riser and picks on an amp.
    cube(group, 0.3, 0.02, 0.4, '#e8dfc8', [0, 0.53, -5.0]);
    [0, 0.1].forEach((dx) => {
      cube(group, 0.05, 0.01, 0.04, '#d94f8a', [-4.4 + dx, 1.35, -6.42]);
    });
  },

  festival(ctx) {
    const { group } = ctx;
    // Bar taps, merch stacks and the cable ramps that keep a field safe.
    for (let i = 0; i < 5; i += 1) {
      cylinder(group, 0.025, 0.025, 0.18, 6, '#c3c8ce', [-9.8, 1.05, 0.35 + i * 0.22], null, { metalness: 0.8 });
      cube(group, 0.07, 0.04, 0.04, '#2a2018', [-9.8, 1.16, 0.35 + i * 0.22]);
    }
    for (let i = 0; i < 6; i += 1) {
      cube(group, 0.34, 0.08, 0.26, i % 2 ? '#3e4a44' : '#2a2018', [9.8 + (i % 3) * 0.36 - 0.36, 1.0, 0.9 + Math.floor(i / 3) * 0.32]);
    }
    [-2.4, 0, 2.4].forEach((x) => {
      cube(group, 0.5, 0.06, 3.4, mat('#26292c', { roughness: 0.9 }), [x, 0.03, 3.2]);
    });
    [-10.2, 10.2].forEach((x) => {
      cube(group, 0.6, 0.9, 0.6, mat('#2d3033', { metalness: 0.3 }), [x, 0.45, 5.6]);
      cube(group, 0.5, 0.05, 0.5, '#14171a', [x, 0.92, 5.6]);
    });
    cube(group, 0.8, 0.6, 0.5, mat('#3d4b52', { metalness: 0.3 }), [-6.6, 0.3, 5.8]);
    cube(group, 0.2, 0.2, 0.02, glow('#ff8f5e', 0.6), [-6.6, 0.55, 6.04]);
  },

  hall(ctx) {
    const { group } = ctx;
    // Mic on the lectern, projector overhead, coats by the door.
    cylinder(group, 0.02, 0.02, 0.5, 6, '#2a2e34', [0.3, 1.5, -5.6], [0, 0, -0.4], { metalness: 0.6 });
    sphere(group, 0.06, '#111417', [0.48, 1.68, -5.6]);
    cylinder(group, 0.12, 0.12, 0.05, 10, '#2a2e34', [0, 1.3, -5.6]);
    cube(group, 0.6, 0.22, 0.5, mat('#26292e', { metalness: 0.4 }), [0, 4.6, -3.4]);
    cube(group, 0.3, 0.16, 0.02, glow('#dfe9ff', 0.7), [0, 4.6, -3.14]);
    cube(group, 0.04, 0.3, 0.04, '#3a3f46', [0, 4.85, -3.4]);
    cylinder(group, 0.03, 0.03, 1.7, 8, '#3a2f28', [-11.6, 0.85, 3.4]);
    cylinder(group, 0.25, 0.28, 0.05, 10, '#3a2f28', [-11.6, 0.03, 3.4]);
    [-0.35, 0, 0.35].forEach((dz) => {
      cube(group, 0.05, 0.05, 0.03, '#c3c8ce', [-11.6, 1.55, 3.4 + dz], { metalness: 0.6 });
      cube(group, 0.36, 0.9, 0.12, dz ? '#2a2430' : '#3b2f2a', [-11.6, 1.05, 3.4 + dz]);
    });
    // Noticeboard with the meeting agenda pinned to it.
    cube(group, 0.05, 1.1, 2.2, '#3a3026', [12.58, 1.9, 2.4]);
    [-0.5, 0, 0.5].forEach((dz) => {
      cube(group, 0.02, 0.42, 0.34, '#e8e2d4', [12.54, 2.0, 2.4 + dz]);
    });
    cylinder(group, 0.08, 0.07, 0.24, 10, mat('#cfe6f2', { transparent: true, opacity: 0.4 }), [-8.4, 1.22, 2.6]);
    [-0.25, 0.25].forEach((dx) => {
      cylinder(group, 0.04, 0.035, 0.08, 8, '#cfe6f2', [-8.4 + dx, 1.12, 2.75]);
    });
  },

  block(ctx) {
    const { group } = ctx;
    // Street furniture on the closed block: hydrant, bin, bollards, signpost.
    const hx = 11.7;
    cylinder(group, 0.11, 0.13, 0.5, 8, '#8e3f2f', [hx, 0.25, 4.2]);
    sphere(group, 0.13, '#8e3f2f', [hx, 0.52, 4.2]);
    [-0.15, 0.15].forEach((dz) => {
      cylinder(group, 0.05, 0.05, 0.16, 8, '#8e3f2f', [hx, 0.38, 4.2 + dz], [Math.PI / 2, 0, 0]);
    });
    cylinder(group, 0.26, 0.24, 0.72, 10, '#2a2f33', [-11.5, 0.36, 4.4]);
    torus(group, 0.26, 0.02, '#3a3f46', [-11.5, 0.72, 4.4], [Math.PI / 2, 0, 0]);
    cylinder(group, 0.04, 0.04, 2.4, 8, '#3a3f46', [11.6, 1.2, 5.6], null, { metalness: 0.6 });
    cube(group, 0.5, 0.34, 0.03, '#c9b89a', [11.6, 2.2, 5.6]);
    [-1, 1].forEach((side) => {
      [1.2, 2.6].forEach((z) => {
        cylinder(group, 0.07, 0.09, 0.8, 8, '#3a3f46', [side * 6.4, 0.4, z], null, { metalness: 0.5 });
        sphere(group, 0.07, glow('#ffe9c0', 0.5), [side * 6.4, 0.82, z]);
      });
    });
  },

  flats(ctx) {
    const { group } = ctx;
    // Salt-pan clutter: cones, fuel cans, a timing board and tyre stacks.
    [-2.2, -0.8, 0.6].forEach((x, index) => {
      cylinder(group, 0.18, 0.24, 0.7, 8, '#f0a35e', [x, 0.35, 1.6 + index * 0.2]);
      cube(group, 0.36, 0.03, 0.36, '#f2ead7', [x, 0.62, 1.6 + index * 0.2]);
    });
    [-8.0, -7.4].forEach((x) => {
      cube(group, 0.32, 0.42, 0.24, '#2f3d4e', [x, 0.21, 2.4]);
      cube(group, 0.28, 0.06, 0.2, '#14171a', [x, 0.46, 2.4]);
    });
    // Timing board beside the pit, clear of the tow truck that owns (7.8, 0.4).
    cube(group, 0.9, 0.5, 0.06, '#c9b89a', [-6.6, 1.4, 2.0]);
    cube(group, 0.06, 1.2, 0.06, '#3a3f46', [-6.6, 0.62, 2.0]);
    [-0.3, 0.3].forEach((dx) => {
      cube(group, 0.06, 0.06, 0.04, '#ff8f5e', [-6.6 + dx, 1.4, 2.04]);
    });
    [9.6, 10.4].forEach((x) => {
      for (let i = 0; i < 3; i += 1) {
        torus(group, 0.3, 0.11, '#1b1e22', [x, 0.12 + i * 0.3, 3.6], [Math.PI / 2, 0, 0]);
      }
    });
  },

  pier(ctx) {
    const { group } = ctx;
    // Rope coils, lanterns and mooring bollards on the deck.
    [[6.8, 4.2], [8.0, 4.4]].forEach(([x, z]) => {
      torus(group, 0.26, 0.06, '#c9b89a', [x, 0.1, z], [Math.PI / 2, 0, 0]);
      torus(group, 0.18, 0.05, '#b8a68a', [x, 0.18, z], [Math.PI / 2, 0, 0]);
    });
    // The deck is 14 m wide, so lanterns and bollards live inside it; the old
    // positions floated over the water.
    [[-6.95, -2.4], [-6.95, 1.0]].forEach(([x, z]) => {
      cylinder(group, 0.03, 0.03, 1.6, 6, '#3a3f46', [x, 0.8, z], null, { metalness: 0.6 });
      cube(group, 0.24, 0.3, 0.24, '#2a2f33', [x, 1.7, z]);
      cube(group, 0.16, 0.2, 0.02, glow('#ffd7a0', 0.85), [x, 1.7, z + 0.13]);
    });
    [-6.4, 0, 6.4].forEach((z) => {
      cylinder(group, 0.12, 0.16, 0.6, 8, '#4a4f55', [6.7, 0.3, z], null, { metalness: 0.5 });
      torus(group, 0.18, 0.03, '#3a3f46', [6.7, 0.62, z], [Math.PI / 2, 0, 0]);
    });
    cube(group, 1.2, 0.06, 0.9, '#4a3a2c', [-8.2, 0.6, 3.4]);
  },

  studio(ctx) {
    // Studio 808's shared set already authors these accessories at the real
    // desk height. Retain the shell pass but do not double-place clutter.
    if(ctx.venue?.id==='studio-808')return;
    const { group } = ctx;
    // Small working clutter the control room was missing.
    [1.2, 1.9].forEach((x) => {
      cylinder(group, 0.06, 0.05, 0.1, 8, '#d8d2c4', [x, 1.27, -6.1]);
    });
    torus(group, 0.1, 0.02, '#1b1e22', [-4.6, 1.32, -6.0], [0, 0.4, 0]);
    cube(group, 0.3, 0.02, 0.4, '#f2ead7', [-5.4, 1.16, -6.0]);
    cube(group, 0.02, 0.02, 0.6, '#14171a', [-6.1, 0.02, -5.4]);
    sphere(group, 0.03, glow('#ff6a5a', 0.9), [-2.6, 3.66, -8.14]);
  },

  vault(ctx) {
    const { group } = ctx;
    // Lounge bar detail: taps, glassware, a bucket and the shelf behind it.
    [-2.6, -1.8, -1.0, -0.2].forEach((z) => {
      cylinder(group, 0.03, 0.03, 0.2, 6, '#c3c8ce', [-10.6, 1.35, z], null, { metalness: 0.8 });
      cube(group, 0.09, 0.04, 0.04, '#241f30', [-10.6, 1.48, z]);
    });
    for (let i = 0; i < 5; i += 1) {
      cylinder(group, 0.045, 0.04, 0.14, 8, mat('#cfe6f2', { transparent: true, opacity: 0.4 }), [-10.6, 1.25, 1.2 + i * 0.28]);
    }
    cylinder(group, 0.15, 0.12, 0.22, 12, mat('#c3c8ce', { metalness: 0.8 }), [-10.6, 1.29, 3.8]);
    cube(group, 0.34, 0.04, 8.8, mat('#2a2a3a', { roughness: 0.6 }), [-12.4, 2.2, 2]);
    for (let i = 0; i < 4; i += 1) {
      cylinder(group, 0.05, 0.07, 0.26, 8, i % 2 ? '#20321f' : '#2a1f12', [-12.35, 2.36, -0.4 + i * 1.1]);
    }
  },

  default(ctx) {
    const { group } = ctx;
    cube(group, 0.3, 0.04, 0.2, '#2b3036', [0, 1.2, -6.0]);
    cube(group, 0.05, 0.12, 0.05, '#c3c8ce', [0.1, 1.28, -6.0]);
    cylinder(group, 0.09, 0.09, 0.18, 10, '#d8d2c4', [-0.4, 1.24, -6.0]);
    torus(group, 0.18, 0.03, '#14171a', [0.6, 0.1, 4.6], [Math.PI / 2, 0, 0]);
  },
};

/* -------------------------------------------------------------------------- */
/* Entry point                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Build the detail layer for one interior. Returns the group to add to the
 * room and the mesh count, so a test or a QA read-out can budget it.
 */
export function buildInteriorDetail(venue = {}, {
  bounds = { minX: -11.8, maxX: 11.8, minZ: -7.8, maxZ: 7.8 },
  ceiling = 5.4,
  palette = {},
  profile = 'pc',
} = {}) {
  const group = new THREE.Group();
  const kind = venue.kind || 'default';
  group.name = `interior-detail-${kind}`;
  const ctx = { group, venue, bounds, ceiling, palette, profile };
  buildShell(ctx);
  (KIND_DETAIL[kind] || KIND_DETAIL.default)(ctx);

  let meshes = 0;
  group.traverse((node) => {
    if (node.isMesh) meshes += 1;
  });
  return { group, meshes, kind };
}

