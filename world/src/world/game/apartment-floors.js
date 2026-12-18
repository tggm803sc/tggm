/**
 * 721 East: the floors the block was missing.
 *
 * `apartment-scene.js` builds the ground floor, the hall, unit 2B, the laundry,
 * the courtyard, the roof deck and the lot. This kit adds the storeys above the
 * laundry wing: a second floor with a corridor and two units (2A and 2C), an
 * external steel stair up to it, and floors 3 and 4 as brick shells with windows
 * and a parapet.
 *
 * Rules:
 * - Every wall collider carries `minY`/`maxY`, so the laundry below stays
 *   walkable and only the new floor is enclosed.
 * - The stair is 14 rises of 0.241 m, inside the foot solver's step height, so
 *   the floor is climbed on foot.
 * - Floors 3 and 4 are shell only: brick, windows, parapet. No rooms inside.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { pbrMaterial } from '../reality/pbr-materials.js';
import { markNextgenMaterial } from '../reality/nextgen-materials.js';

export const WING = Object.freeze({ minX: -2, maxX: 10, minZ: 8, maxZ: 16, floor: 3.38, ceiling: 5.98 });
export const STAIR = Object.freeze({ minX: 10.4, maxX: 12.4, bottomZ: 16.5, topZ: 9.0, rises: 14 });
export const UPPER = Object.freeze({
  corridor: { minX: 7.6, maxX: 9.6, minZ: 8.4, maxZ: 15.6 },
  unit2A: { minX: -1.6, maxX: 7.6, minZ: 8.4, maxZ: 11.8 },
  unit2C: { minX: -1.6, maxX: 7.6, minZ: 12.2, maxZ: 15.6 },
});

export function buildApartmentFloors({ root, colliders }) {
  const brick = markNextgenMaterial(pbrMaterial('brick', { color: new THREE.Color('#8f5a44'), roughness: 0.94 }), 'brick-facade');
  const plaster = pbrMaterial('plaster', { color: new THREE.Color('#d8d1c5') });
  const stone = pbrMaterial('concrete', { color: new THREE.Color('#c6bfb2'), roughness: 0.9 });
  const steel = pbrMaterial('steel-dark', { color: new THREE.Color('#4b5359'), metalness: 0.65, roughness: 0.42 });
  const glass = pbrMaterial('glass-tinted', { color: new THREE.Color('#243139'), metalness: 0.42, roughness: 0.24 });
  const tread = material('#8a8378');
  const timber = material('#6b4f34');
  const grounds = [];
  const F = WING.floor;
  const H = 2.6;

  const prop = (name, w, h, d, mat, x, y, z) => {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.name = name;
    root.add(mesh);
    return mesh;
  };
  // A wall on the upper floor: solid to the walker, open to the laundry below.
  const wall = (tag, minX, maxX, minZ, maxZ, mat = brick, height = H) => {
    prop(`apartment-floor2-${tag}`, maxX - minX, height, maxZ - minZ, mat, (minX + maxX) / 2, F + height / 2, (minZ + maxZ) / 2);
    colliders.push({ minX, maxX, minZ, maxZ, y: F, minY: F, maxY: F + height, top: F + height, tag: 'apartment-floor2-wall' });
  };

  // --- second floor slab, ceiling and roof --------------------------------
  prop('apartment-floor2-slab', 12.4, 0.16, 8.4, stone, 4, F - 0.08, 12);
  prop('apartment-floor2-ceiling', 12.4, 0.12, 8.4, plaster, 4, F + H + 0.06, 12);
  grounds.push({ minX: WING.minX, maxX: WING.maxX, minZ: WING.minZ, maxZ: WING.maxZ, top: F, y: F, tag: 'apartment-floor-2' });

  // --- outer walls, with the stair door in the east face -------------------
  wall('north', -1.88, 9.88, 7.88, 8.12);
  wall('south', -1.88, 9.88, 15.88, 16.12);
  wall('west', -2.12, -1.88, 8, 16);
  wall('east-a', 9.88, 10.12, 8, 8.6);
  wall('east-b', 9.88, 10.12, 9.8, 16);

  // --- corridor and the two unit partitions -------------------------------
  wall('partition-units', -1.6, 7.6, 11.9, 12.1, plaster, H);
  wall('partition-2a', 7.48, 7.72, 8.4, 9.6, plaster, H);
  wall('partition-2a-b', 7.48, 7.72, 10.6, 11.8, plaster, H);
  wall('partition-2c', 7.48, 7.72, 12.2, 13.4, plaster, H);
  wall('partition-2c-b', 7.48, 7.72, 14.4, 15.6, plaster, H);

  // Doors, left open so the corridor reads as lived in.
  for (const [name, z] of [['2a', 10.1], ['2c', 13.9]]) {
    prop(`apartment-floor2-door-${name}`, 0.06, 2.05, 0.9, timber, 7.6, F + 1.03, z - 0.5);
    prop(`apartment-floor2-casing-${name}`, 0.14, 2.16, 0.1, plaster, 7.6, F + 1.08, z + 0.5);
  }
  prop('apartment-floor2-stair-door', 0.06, 2.05, 1.1, timber, 10, F + 1.03, 9.75);

  // Windows: 2A looks north, 2C looks south, the corridor looks east.
  for (const x of [0.6, 4.4]) {
    prop('apartment-floor2-window-2a', 1.2, 1.15, 0.06, glass, x, F + 1.45, 8.14);
    prop('apartment-floor2-sill-2a', 1.4, 0.08, 0.14, stone, x, F + 0.84, 8.16);
  }
  for (const x of [0.6, 4.4]) {
    prop('apartment-floor2-window-2c', 1.2, 1.15, 0.06, glass, x, F + 1.45, 15.86);
    prop('apartment-floor2-sill-2c', 1.4, 0.08, 0.14, stone, x, F + 0.84, 15.84);
  }
  prop('apartment-floor2-window-corridor', 0.06, 1.15, 1.2, glass, 9.86, F + 1.45, 12.4);

  // --- external steel stair ------------------------------------------------
  const rise = F / STAIR.rises;
  const run = (STAIR.bottomZ - STAIR.topZ) / STAIR.rises;
  for (let i = 0; i < STAIR.rises; i += 1) {
    const top = rise * (i + 1);
    const z = STAIR.bottomZ - (i + 0.5) * run;
    prop('apartment-stair-tread', STAIR.maxX - STAIR.minX, 0.08, run + 0.04, tread, (STAIR.minX + STAIR.maxX) / 2, top - 0.04, z);
    grounds.push({ minX: STAIR.minX, maxX: STAIR.maxX, minZ: z - run / 2, maxZ: z + run / 2, top, y: top, tag: 'apartment-stair' });
  }
  prop('apartment-stair-landing', STAIR.maxX - STAIR.minX, 0.12, 0.7, tread, (STAIR.minX + STAIR.maxX) / 2, F - 0.06, 8.65);
  grounds.push({ minX: STAIR.minX, maxX: STAIR.maxX, minZ: 8.3, maxZ: 9.0, top: F, y: F, tag: 'apartment-stair-landing' });
  prop('apartment-stair-pad', 2.4, 0.06, 1.2, stone, (STAIR.minX + STAIR.maxX) / 2, 0.03, STAIR.bottomZ + 0.5);
  grounds.push({ minX: STAIR.minX, maxX: STAIR.maxX, minZ: STAIR.bottomZ, maxZ: STAIR.bottomZ + 1.1, top: 0.06, y: 0.06, tag: 'apartment-stair-pad' });
  // Outer stringer and handrail.
  for (const x of [STAIR.minX + 0.05, STAIR.maxX - 0.05]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 8.1), steel);
    rail.name = 'apartment-stair-rail';
    rail.position.set(x, F / 2 + 1.05, (STAIR.bottomZ + STAIR.topZ) / 2);
    rail.rotation.x = Math.atan2(F, STAIR.bottomZ - STAIR.topZ);
    root.add(rail);
  }

  // --- floors 3 and 4: brick shells with windows and a parapet -------------
  const storey = 2.7;
  for (const [index, base] of [[3, F + H + 0.12], [4, F + H + 0.12 + storey]]) {
    prop(`apartment-floor${index}-south`, 12.4, storey, 0.3, brick, 4, base + storey / 2, 16);
    prop(`apartment-floor${index}-north`, 12.4, storey, 0.3, brick, 4, base + storey / 2, 8);
    prop(`apartment-floor${index}-west`, 0.3, storey, 8.3, brick, -2, base + storey / 2, 12);
    prop(`apartment-floor${index}-east`, 0.3, storey, 8.3, brick, 10, base + storey / 2, 12);
    for (const x of [-0.4, 2.8, 6.0, 9.2]) {
      prop(`apartment-floor${index}-window-south`, 1.1, 1.2, 0.08, glass, x, base + 1.5, 16.16);
      prop(`apartment-floor${index}-window-north`, 1.1, 1.2, 0.08, glass, x, base + 1.5, 7.84);
    }
    for (const z of [10.2, 13.8]) {
      prop(`apartment-floor${index}-window-east`, 0.08, 1.2, 1.1, glass, 10.16, base + 1.5, z);
    }
  }
  const roofTop = F + H + 0.12 + storey * 2;
  prop('apartment-floor4-roof', 12.6, 0.2, 8.5, stone, 4, roofTop + 0.1, 12);
  for (const [w, d, x, z] of [[12.6, 0.24, 4, 7.9], [12.6, 0.24, 4, 16.1], [0.24, 8.4, -2.1, 12], [0.24, 8.4, 10.1, 12]]) {
    prop('apartment-floor4-parapet', w, 0.55, d, brick, x, roofTop + 0.37, z);
  }

  return { wing: WING, stair: STAIR, upper: UPPER, grounds, top: roofTop };
}
