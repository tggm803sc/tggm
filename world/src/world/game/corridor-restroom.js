import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { architecturalSurface } from '../reality/architectural-surface.js';

// Off the parking aisles and outside the existing shelter footprints.
// Local u is positive from the entrance toward the back wall. The northbound
// structure is mirrored in x so both entries face their own parking lot.
export const RICHBURG_RESTROOMS = Object.freeze([
  Object.freeze({ id: 'north', x: -52, z: 342, direction: -1, label: 'Richburg Northbound Restrooms' }),
  Object.freeze({ id: 'south', x: 72, z: 342, direction: 1, label: 'Richburg Southbound Restrooms' }),
]);

const FLOOR = 0.11;
const stucco = material('#c1b49a', { roughness: 0.92 });
const plinth = material('#414c43', { roughness: 0.92 });
const rubber = material('#777768', { roughness: 0.96 });
const ceramic = material('#e4e6dc', { roughness: 0.45 });
const steel = material('#9ca6a5', { metalness: 0.45, roughness: 0.5 });
const leaf = material('#405d38', { roughness: 1 });
const lamp = new THREE.MeshBasicMaterial({ color: '#e9cf96' });

export const richburgFloor = low => architecturalSurface('restroom-tile', {width:10.5, depth:7.2, low});

export function addRichburgRestroom(root, colliders, grounds, restroom, tile = richburgFloor(true)) {
  const { id, x, z, direction } = restroom;
  const tag = 'richburg-' + id + '-restroom';
  const wx = u => x + direction * u;
  const piece = (u, y, v, w, h, d, mat, name) => {
    const mesh = box(w, h, d, mat, [wx(u), y, z + v]);
    if (name) mesh.name = tag + '-' + name;
    root.add(mesh);
    return mesh;
  };
  const extents = (u, v, w, d) => ({ minX: wx(u) - w / 2, maxX: wx(u) + w / 2,
    minZ: z + v - d / 2, maxZ: z + v + d / 2 });
  const solid = (u, v, w, d, h, label, base = FLOOR) => {
    colliders.push({ ...extents(u, v, w, d), minY: base, maxY: h, tag: tag + '-' + label });
  };
  const ground = (u, v, w, d, top, name = 'floor') => grounds.push({
    ...extents(u, v, w, d), top, y: top, tag: tag + '-' + name,
  });
  const wall = (u, v, w, d, label = 'wall') => {
    piece(u, 1.44, v, w, 2.66, d, stucco);
    piece(u, 0.37, v, w + 0.04, 0.54, d + 0.04, plinth);
    solid(u, v, w + 0.04, d + 0.04, 2.77, label);
  };

  piece(5.15, FLOOR - 0.04, 0, 10.5, 0.08, 7.2, tile, 'floor');
  ground(5.15, 0, 10.5, 7.2, FLOOR);
  // Smooth 1:56 threshold ramp from the existing 6 cm lot to the interior.
  // Small matching query strips preserve the height for the foot solver.
  const run = 2.8;
  const rise = FLOOR - 0.06;
  const approach = piece(-run / 2 + 0.05, (FLOOR + 0.06) / 2 - 0.035,
    0, Math.hypot(run, rise), 0.07, 2.55, rubber, 'approach');
  approach.rotation.z = direction * Math.atan2(rise, run);
  for (let i = 0; i < 8; i += 1) {
    const f = (i + 0.5) / 8;
    ground(-run + 0.05 + run * f, 0, run / 8 + 0.02, 2.55, 0.06 + rise * f, 'approach');
  }

  wall(10.2, 0, 0.28, 7.05);
  wall(5.14, -3.45, 10.38, 0.24);
  wall(5.14, 3.45, 10.38, 0.24);
  wall(0.15, -2.38, 0.28, 2.12);
  wall(0.15, 2.38, 0.28, 2.12);
  // Privacy screen hides fixtures from the road but leaves the accessible
  // middle/right approach and a turning pocket between sink and stall.
  wall(3.5, -2.15, 0.23, 2.45, 'privacy-screen');

  piece(5.05, 2.93, 0, 11.0, 0.28, 7.68, plinth);
  piece(5.3, 2.785, 0, 10.35, 0.045, 7.07, stucco, 'ceiling');
  for (const u of [2.5, 6.2, 9.1]) piece(u, 2.74, 0, 0.13, 0.05, 2.32, lamp);
  piece(-0.52, 2.66, 0, 2.1, 0.17, 3.3, plinth);
  piece(-0.78, 2.555, 0, 0.16, 0.045, 1.28, lamp);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 0.48),
    readableSignMaterial('RESTROOM', { bg: '#2e4c45' }));
  sign.position.set(wx(-1.6), 2.65, z);
  sign.rotation.y = -direction * Math.PI / 2;
  sign.name = tag + '-sign';
  root.add(sign);

  piece(8.4, 0.75, 2.8, 1.54, 0.16, 0.85, ceramic, 'sink');
  piece(8.95, 0.915, 2.85, 0.1, 0.13, 0.11, steel);
  piece(8.15, 1.22, 3.28, 1.4, 0.74, 0.07, steel);
  solid(8.4, 2.8, 1.54, 0.85, 0.83, 'sink', 0.67);
  piece(9.15, 0.47, -2.45, 0.68, 0.7, 0.74, ceramic);
  piece(8.61, 0.31, -2.45, 0.84, 0.4, 0.65, ceramic, 'toilet');
  piece(8.5, 0.95, -3.17, 1.2, 0.09, 0.09, steel);
  piece(9.79, 0.95, -2.41, 0.09, 0.09, 1.36, steel);
  solid(8.94, -2.45, 1.49, 0.8, 0.83, 'toilet');
  for (const v of [-2.62, 2.62]) {
    piece(-0.82, 0.21, v, 0.74, 0.27, 0.68, plinth);
    piece(-0.82, 0.46, v, 0.68, 0.36, 0.62, leaf);
  }
  return {
    footprint: { x: wx(5.15), z, w: 10.5, d: 7.2, label: restroom.label },
    entrance: { x: wx(-2.75), z, r: 3.5, label: restroom.label },
  };
}
