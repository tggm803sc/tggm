/**
 * 721 East: units 2A and 2C on the new second floor.
 *
 * `apartment-floors.js` builds the slab, the corridor and the unit shells. This
 * kit furnishes both units so they read as homes rather than empty boxes: a bed,
 * storage, a kitchenette, a table and a bath pod in each, with the small things
 * that make a room used.
 *
 * Every prop sits inside its unit footprint and clear of the door swing. The
 * colliders carry `minY`/`maxY` at the upper floor, so the laundry below is not
 * affected.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { pbrMaterial } from '../reality/pbr-materials.js';
import { UPPER, WING } from './apartment-floors.js';

export function buildApartmentUnits({ root, colliders }) {
  const F = WING.floor;
  const oak = pbrMaterial('oak-light', { roughness: 0.82 });
  const frame = pbrMaterial('oak-dark', { roughness: 0.86 });
  const linen = pbrMaterial('linen', { roughness: 0.96 });
  const duvet = pbrMaterial('duvet', { roughness: 0.98 });
  const fabric = pbrMaterial('fabric', { roughness: 1 });
  const stone = pbrMaterial('tile-matte', { roughness: 0.58 });
  const tile = pbrMaterial('tile-gloss', { roughness: 0.7 });
  const porcelain = pbrMaterial('porcelain', { roughness: 0.36 });
  const steel = pbrMaterial('steel-brushed', { metalness: 0.72, roughness: 0.3 });
  const glass = pbrMaterial('glass', { transparent: true, opacity: 0.42 });
  const leaf = pbrMaterial('grass', { roughness: 0.95 });
  const terracotta = pbrMaterial('terracotta', { roughness: 0.9 });
  const shade = pbrMaterial('warmShade', { roughness: 0.6 });
  const ink = material('#182128', { roughness: 0.72 });

  const prop = (name, w, h, d, mat, x, y, z, ry = 0) => {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.name = name;
    mesh.rotation.y = ry;
    root.add(mesh);
    return mesh;
  };
  const solid = (tag, x, z, w, d, h) => {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y: F, minY: F, maxY: F + h, top: F + h, tag });
  };
  const plant = (name, x, z, scale = 1) => {
    prop(`${name}-pot`, 0.3 * scale, 0.32 * scale, 0.3 * scale, terracotta, x, F + 0.16 * scale, z);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.3 * scale, 10, 7), leaf);
    crown.name = `${name}-leaf`;
    crown.position.set(x, F + 0.72 * scale, z);
    crown.scale.set(1, 0.8, 0.9);
    root.add(crown);
  };
  const bed = (name, x, z) => {
    prop(`${name}-base`, 1.5, 0.26, 2.1, frame, x, F + 0.13, z);
    prop(`${name}-mattress`, 1.42, 0.2, 2.0, linen, x, F + 0.36, z);
    prop(`${name}-duvet`, 1.36, 0.12, 1.5, duvet, x, F + 0.5, z - 0.2);
    prop(`${name}-pillow`, 0.6, 0.14, 0.36, linen, x, F + 0.52, z + 0.78);
    prop(`${name}-headboard`, 1.54, 0.8, 0.1, frame, x, F + 0.4, z + 1.06);
    solid(`${name}`, x, z, 1.54, 2.14, 0.55);
  };
  const kitchenette = (name, x, z, width) => {
    prop(`${name}-counter`, width, 0.88, 0.6, frame, x, F + 0.44, z);
    prop(`${name}-top`, width + 0.06, 0.06, 0.64, stone, x, F + 0.91, z);
    prop(`${name}-sink`, 0.42, 0.04, 0.34, steel, x - width / 4, F + 0.95, z);
    prop(`${name}-tap`, 0.05, 0.24, 0.05, steel, x - width / 4, F + 1.06, z - 0.16);
    prop(`${name}-upper`, width * 0.7, 0.6, 0.34, frame, x, F + 1.85, z - 0.1);
    prop(`${name}-hob`, 0.5, 0.03, 0.4, ink, x + width / 4, F + 0.95, z);
    solid(`${name}`, x, z, width, 0.62, 0.92);
  };
  const bathPod = (name, x, z) => {
    prop(`${name}-tray`, 0.9, 0.1, 0.9, porcelain, x, F + 0.05, z);
    prop(`${name}-screen`, 0.04, 1.7, 0.9, glass, x + 0.47, F + 0.85, z);
    prop(`${name}-toilet`, 0.42, 0.42, 0.6, porcelain, x - 0.9, F + 0.21, z);
    prop(`${name}-basin`, 0.5, 0.12, 0.4, porcelain, x - 0.9, F + 0.82, z + 0.9);
    prop(`${name}-vanity`, 0.56, 0.72, 0.46, frame, x - 0.9, F + 0.36, z + 0.9);
    prop(`${name}-mirror`, 0.5, 0.7, 0.03, glass, x - 0.9, F + 1.5, z + 1.14);
    solid(`${name}-tray`, x, z, 0.94, 0.94, 0.12);
    solid(`${name}-toilet`, x - 0.9, z, 0.46, 0.64, 0.45);
    solid(`${name}-vanity`, x - 0.9, z + 0.9, 0.6, 0.5, 0.86);
  };

  // --- unit 2A: a studio that sleeps and cooks in one room -----------------
  const a = UPPER.unit2A;
  bed('apartment-2a-bed', a.minX + 2.6, a.minZ + 1.6);
  prop('apartment-2a-nightstand', 0.44, 0.5, 0.4, oak, a.minX + 3.7, F + 0.25, a.minZ + 0.75);
  prop('apartment-2a-lamp', 0.24, 0.3, 0.24, shade, a.minX + 3.7, F + 0.65, a.minZ + 0.75);
  prop('apartment-2a-wardrobe', 1.2, 2.0, 0.55, frame, a.minX + 5.0, F + 1.0, a.minZ + 0.35);
  solid('apartment-2a-wardrobe', a.minX + 5.0, a.minZ + 0.35, 1.2, 0.58, 2.0);
  kitchenette('apartment-2a-kitchenette', a.maxX - 1.6, a.minZ + 0.4, 2.2);
  prop('apartment-2a-table', 0.9, 0.06, 0.9, oak, a.maxX - 2.0, F + 0.72, a.maxZ - 1.0);
  prop('apartment-2a-table-leg', 0.08, 0.7, 0.08, frame, a.maxX - 2.0, F + 0.35, a.maxZ - 1.0);
  solid('apartment-2a-table', a.maxX - 2.0, a.maxZ - 1.0, 0.94, 0.94, 0.75);
  for (const [dx, dz] of [[-0.75, 0], [0.75, 0]]) {
    prop('apartment-2a-chair', 0.42, 0.06, 0.42, fabric, a.maxX - 2.0 + dx, F + 0.45, a.maxZ - 1.0 + dz);
    prop('apartment-2a-chair-back', 0.42, 0.5, 0.06, fabric, a.maxX - 2.0 + dx, F + 0.72, a.maxZ - 1.0 + dz + 0.18);
  }
  prop('apartment-2a-rug', 2.6, 0.02, 1.8, material('#5b3a3a', { roughness: 1 }), a.minX + 2.4, F + 0.02, a.maxZ - 1.1);
  prop('apartment-2a-art', 0.9, 0.6, 0.04, material('#c8a55a', { roughness: 0.7 }), a.minX + 2.4, F + 1.6, a.minZ + 0.14);
  plant('apartment-2a-plant', a.maxX - 0.5, a.maxZ - 0.5, 0.9);
  bathPod('apartment-2a-bath', a.minX + 1.2, a.maxZ - 1.4);

  // --- unit 2C: living, work and sleep in a long room ----------------------
  const c = UPPER.unit2C;
  prop('apartment-2c-sofa-base', 2.2, 0.42, 0.85, fabric, c.maxX - 1.2, F + 0.21, c.maxZ - 0.6);
  prop('apartment-2c-sofa-back', 2.2, 0.5, 0.2, fabric, c.maxX - 1.2, F + 0.62, c.maxZ - 0.25);
  solid('apartment-2c-sofa', c.maxX - 1.2, c.maxZ - 0.6, 2.2, 0.88, 0.62);
  prop('apartment-2c-coffee-table', 1.1, 0.06, 0.6, oak, c.minX + 5.2, F + 0.4, c.maxZ - 0.7);
  prop('apartment-2c-coffee-leg', 0.08, 0.38, 0.08, frame, c.minX + 5.2, F + 0.19, c.maxZ - 0.7);
  solid('apartment-2c-coffee-table', c.minX + 5.2, c.maxZ - 0.7, 1.14, 0.64, 0.42);
  bed('apartment-2c-bed', c.minX + 1.6, c.maxZ - 1.2);
  prop('apartment-2c-desk', 1.3, 0.06, 0.6, oak, c.maxX - 2.6, F + 0.74, c.minZ + 0.4);
  prop('apartment-2c-desk-leg', 0.08, 0.72, 0.08, frame, c.maxX - 2.6, F + 0.36, c.minZ + 0.4);
  prop('apartment-2c-monitor', 0.6, 0.36, 0.05, ink, c.maxX - 2.6, F + 1.0, c.minZ + 0.22);
  solid('apartment-2c-desk', c.maxX - 2.6, c.minZ + 0.4, 1.34, 0.64, 0.78);
  kitchenette('apartment-2c-kitchenette', c.minX + 3.4, c.minZ + 0.4, 2.0);
  prop('apartment-2c-rug', 2.4, 0.02, 1.6, material('#3d4248', { roughness: 1 }), c.minX + 5.2, F + 0.02, c.maxZ - 1.4);
  prop('apartment-2c-shelf', 1.0, 0.05, 0.3, oak, c.minX + 4.6, F + 1.5, c.maxZ - 0.2);
  plant('apartment-2c-plant', c.minX + 0.5, c.maxZ - 0.6, 1.0);
  bathPod('apartment-2c-bath', c.minX + 1.2, c.minZ + 0.5);

  return { units: ['2A', '2C'], floor: F };
}
