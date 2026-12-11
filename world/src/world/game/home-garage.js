/**
 * The Stackhouse family garage: fit-out, lighting and vehicle access.
 *
 * The bay itself is authored in `family-home.js` — slab, walls, carriage doors,
 * workbench and tool chest. This module adds what the reference garage has and
 * the prototype was missing: a pegboard of tools, steel shelving, storage totes,
 * a spare wheel, task lights, bay markings and a drain.
 *
 * It also makes the bay drivable. The apron's south fence gets a vehicle gate,
 * and a concrete drive links the existing west driveway to that gate, so the
 * family car can be driven around the front of the house, through the open
 * carriage doors and parked in the bay.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';

/** The existing bay, kept in one place for the fit-out and the tests. */
export const GARAGE_BAY = Object.freeze({ minX: 10.4, maxX: 13.6, minZ: -0.9, maxZ: 4.2 });

/** The gate in the apron fence and the drive that reaches it. */
export const GARAGE_DRIVE = Object.freeze({
  gate: { minX: 10.8, maxX: 13.6, z: 9.54 },
  strip: { minX: -8.3, maxX: 14.6, minZ: 9.4, maxZ: 13.0 },
  entry: { x: 12.2, z: 8.4, heading: 0 },
});

export function buildGarageFitout({ root, colliders, withLight = true }) {
  // The bay's own steel and timber calls, so the fit-out joins their batches.
  const steel = material('#565e60', { roughness: 0.46, metalness: 0.36 });
  const timber = material('#705745', { roughness: 0.84 });
  const tote = new THREE.MeshStandardMaterial({ color: '#2f5f7a', roughness: 0.62, metalness: 0.02 });
  const carton = timber;

  // --- tools on the pegboard above the bench ------------------------------
  // Hammer, screwdriver set, a hand saw and loose bench items, hung where a
  // person working at the bench would reach them.
  root.add(box(0.035, 0.44, 0.035, timber, [11.05, 1.5, -2.37]));
  root.add(box(0.14, 0.09, 0.05, steel, [11.05, 1.68, -2.37]));
  for (let i = 0; i < 4; i += 1) {
    root.add(box(0.028, 0.2, 0.028, steel, [11.42 + i * 0.08, 1.5, -2.37]));
    root.add(box(0.03, 0.028, 0.09, steel, [11.42 + i * 0.08, 1.6, -2.37]));
  }
  root.add(box(0.035, 0.14, 0.55, steel, [11.95, 1.42, -2.37]));
  root.add(box(0.04, 0.09, 0.4, steel, [11.95, 1.5, -2.37]));
  root.add(box(0.03, 0.26, 0.03, timber, [12.26, 1.58, -2.37]));
  root.add(box(0.2, 0.05, 0.06, steel, [10.7, 0.96, -1.9]));
  root.add(box(0.09, 0.15, 0.09, steel, [11.0, 1.01, -1.85]));
  root.add(box(0.28, 0.17, 0.17, steel, [12.2, 1.01, -1.85]));
  root.add(box(0.06, 0.06, 0.02, steel, [12.34, 1.03, -1.93]));

  // --- shelving on the east wall ------------------------------------------
  // Shallow shelves (0.5 m) on the east wall: they leave the driver's door a
  // clear lane out of a 3.2 m bay.
  for (const z of [0.5, 2.55]) {
    root.add(box(0.06, 2.0, 0.06, steel, [14.34, 1.0, z]));
    root.add(box(0.06, 2.0, 0.06, steel, [14.15, 1.0, z]));
  }
  for (let i = 0; i < 4; i += 1) {
    root.add(box(0.5, 0.05, 2.1, steel, [14.245, 0.32 + i * 0.56, 1.52]));
  }
  colliders.push({ minX: 14.0, maxX: 14.65, minZ: 0.3, maxZ: 2.75, tag: 'garage-shelving' });
  const rows = [0.38, 0.94, 1.5, 2.06];
  rows.forEach((y, row) => {
    for (let i = 0; i < 4; i += 1) {
      const z = 0.72 + i * 0.52;
      if ((row + i) % 3 === 0) root.add(box(0.3, 0.2, 0.26, tote, [14.245, y + 0.1, z]));
      else if ((row + i) % 3 === 1) {
        const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 12), steel);
        tin.position.set(14.245, y + 0.1, z);
        root.add(tin);
      } else root.add(box(0.28, 0.18, 0.24, carton, [14.245, y + 0.09, z]));
    }
  });

  // --- storage in the west corner -----------------------------------------
  // Clear of the bay: the parking rectangle stays empty.
  root.add(box(0.62, 0.42, 0.52, tote, [9.55, 0.27, -1.9]));
  root.add(box(0.62, 0.42, 0.52, tote, [9.55, 0.69, -1.9]));
  root.add(box(0.5, 0.34, 0.44, carton, [9.7, 0.23, -2.3]));
  root.add(box(0.5, 0.3, 0.44, carton, [9.7, 0.55, -2.3]));
  colliders.push({ minX: 9.2, maxX: 10.25, minZ: -2.4, maxZ: -1.55, tag: 'garage-storage' });
  root.add(box(0.34, 0.48, 0.34, steel, [9.6, 0.24, 0.35]));
  root.add(box(0.05, 1.5, 0.05, timber, [9.32, 0.75, 1.1]));
  root.add(box(0.2, 0.1, 0.06, steel, [9.32, 0.1, 1.1]));
  root.add(box(0.32, 0.28, 0.28, tote, [9.35, 0.14, 1.55]));
  // A steel ring reads as the spare wheel's rim and joins the metal batch, so
  // the garage keeps its character without a mesh of its own.
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.1, 8, 20), steel);
  tyre.rotation.y = Math.PI / 2;
  tyre.position.set(9.34, 0.41, 2.0);
  root.add(tyre);

  // --- lighting -----------------------------------------------------------
  // The bay already hangs two ceiling strips built with the room; the fit-out
  // adds the warm practicals a person works under.
  if (withLight) {
    const bayLight = new THREE.PointLight('#e8f1ff', 2.4, 8, 2);
    bayLight.position.set(12.0, 2.2, 2.0);
    root.add(bayLight);
    const benchLight = new THREE.PointLight('#ffe2b8', 1.8, 4.5, 2);
    benchLight.position.set(11.4, 2.15, -1.6);
    root.add(benchLight);
  }

  // --- floor detail -------------------------------------------------------
  const drain = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.02, 0.38), steel);
  drain.position.set(12.9, 0.015, 1.1);
  root.add(drain);
  for (let i = 0; i < 5; i += 1) root.add(box(0.34, 0.006, 0.02, steel, [12.9, 0.026, 0.97 + i * 0.065]));

  // --- vehicle gate and drive --------------------------------------------
  // The apron fence keeps a 2.6 m gate at the south edge; a concrete drive
  // joins that gate to the existing driveway by the porch.
  const strip = GARAGE_DRIVE.strip;
  // Same material call as the west driveway, so the two slabs batch together.
  root.add(box(strip.maxX - strip.minX, 0.06, strip.maxZ - strip.minZ,
    material('#5c6065', { roughness: 0.98 }),
    [(strip.minX + strip.maxX) / 2, 0.03, (strip.minZ + strip.maxZ) / 2]));

  return {
    grounds: [
      { minX: strip.minX, maxX: strip.maxX, minZ: strip.minZ, maxZ: strip.maxZ, top: 0.06, y: 0.06, tag: 'garage-drive' },
    ],
    gate: GARAGE_DRIVE.gate,
    entry: GARAGE_DRIVE.entry,
    lights: withLight ? 2 : 0,
  };
}
