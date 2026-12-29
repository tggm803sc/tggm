/**
 * Backyard and porch dressing for the Stackhouse house.
 *
 * `family-home.js` builds the lawn, patio, picnic set, fences, porch and drive.
 * This kit adds the lived-in layer the blockout lacks: a garden bed on the west
 * fence, stepping stones from the back step to the patio, a timber shed, a
 * washing line, porch handrails, lanterns and path lights.
 *
 * Two rules: every material repeats a call already used in the scene, so the
 * props join the static batches and the mobile mesh budget does not move; new
 * colliders stay off the verified routes (back door -> patio -> east lawn).
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { FAMILY_BACKYARD_REAR_Z } from '../life/chester-property-layout.js';

export const HOME_SHED = Object.freeze({ minX: -6.6, maxX: -5.0, minZ: -9.55, maxZ: -7.95 });

export function buildHomeGrounds({ root, colliders, withLight = true }) {
  const timber = material('#6a5541', { roughness: 0.95 });
  const stone = material('#797770', { roughness: 0.95 });
  const bush = material('#33492f', { roughness: 1 });
  const steel = material('#565e60', { roughness: 0.46, metalness: 0.36 });
  const glow = material('#ffdCA8', { roughness: 0.5 });
  const blob = (mat, r, x, y, z, squash = 1) => {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat);
    mesh.position.set(x, y, z);
    mesh.scale.y = squash;
    root.add(mesh);
  };

  // Garden bed along the west fence.
  colliders.push({ minX: -9.05, maxX: -8.25, minZ: -11.75, maxZ: -8.35, tag: 'garden-bed' });
  root.add(box(0.8, 0.3, 3.4, timber, [-8.65, 0.16, -10.05]));
  root.add(box(0.68, 0.06, 3.28, bush, [-8.65, 0.33, -10.05]));
  for (const z of [-11.4, -10.7, -10.0, -9.3, -8.6]) blob(bush, 0.32, -8.66 + (z % 0.2), 0.42, z);
  for (const z of [-11.1, -9.65, -8.45]) blob(glow, 0.12, -8.55, 0.42, z);

  // Stepping stones from the back step to the patio.
  for (const [x, z] of [[0.05, -8.35], [0.45, -8.75], [0.85, -9.1], [1.2, -9.5]]) {
    root.add(box(0.52, 0.05, 0.4, stone, [x, 0.07, z]));
  }

  // Timber shed in the west lawn, clear of the ensuite extension.
  const shed = HOME_SHED;
  const cx = (shed.minX + shed.maxX) / 2;
  const cz = (shed.minZ + shed.maxZ) / 2;
  const w = shed.maxX - shed.minX;
  const d = shed.maxZ - shed.minZ;
  colliders.push({ minX: shed.minX, maxX: shed.maxX, minZ: shed.minZ, maxZ: shed.maxZ, tag: 'yard-shed' });
  root.add(box(w, 0.12, d, stone, [cx, 0.06, cz]));
  for (const [px, pz] of [[shed.minX + 0.06, shed.minZ + 0.06], [shed.maxX - 0.06, shed.minZ + 0.06],
    [shed.minX + 0.06, shed.maxZ - 0.06], [shed.maxX - 0.06, shed.maxZ - 0.06]]) {
    root.add(box(0.1, 2.2, 0.1, timber, [px, 1.16, pz]));
  }
  root.add(box(0.07, 2.05, d, timber, [shed.minX, 1.1, cz]));
  root.add(box(w, 2.05, 0.07, timber, [cx, 1.1, shed.minZ]));
  root.add(box(w, 2.05, 0.07, timber, [cx, 1.1, shed.maxZ]));
  root.add(box(0.07, 2.05, d, timber, [shed.maxX, 1.1, cz]));
  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.07, d / 2 + 0.15), timber);
    slope.position.set(cx, 2.42, cz + side * (d / 4));
    slope.rotation.x = side * 0.42;
    root.add(slope);
  }
  root.add(box(w + 0.34, 0.07, 0.1, timber, [cx, 2.62, cz]));
  // Steel-clad door and a small window, facing the patio.
  root.add(box(0.04, 1.86, 0.82, steel, [shed.minX - 0.05, 1.0, cz + 0.12]));
  for (const z of [cz + 0.56, cz - 0.32]) root.add(box(0.06, 1.96, 0.06, timber, [shed.minX - 0.03, 1.03, z]));
  root.add(box(0.06, 0.06, 0.9, timber, [shed.minX - 0.03, 1.99, cz + 0.12]));
  root.add(box(0.03, 0.16, 0.03, steel, [shed.minX - 0.09, 1.02, cz + 0.42]));
  root.add(box(0.03, 0.5, 0.55, material('#cfe3ea', { metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.35 }), [shed.minX - 0.03, 1.55, cz - 0.35]));

  // Washing line along the back fence.
  const lineZ=FAMILY_BACKYARD_REAR_Z+.48;
  for (const x of [0.6, 4.4]) {
    root.add(box(0.08, 1.85, 0.08, timber, [x, 0.93, lineZ]));
    root.add(box(0.1, 0.08, 0.7, timber, [x, 1.83, lineZ]));
  }
  for (const z of [lineZ-.17, lineZ+.17]) root.add(box(3.9, 0.012, 0.012, steel, [2.5, 1.8, z]));

  // Porch handrails and wall lanterns beside the front door.
  for (const x of [-1.18, 1.18]) {
    root.add(box(0.09, 0.95, 0.09, timber, [x, 0.5, 9.62]));
    root.add(box(0.1, 0.09, 2.2, timber, [x, 0.98, 8.62]));
    root.add(box(0.09, 0.95, 0.09, timber, [x, 0.5, 7.6]));
  }
  for (const x of [-1.25, 1.25]) {
    root.add(box(0.12, 0.24, 0.12, glow, [x, 2.2, 7.28]));
    root.add(box(0.16, 0.05, 0.16, steel, [x, 2.34, 7.28]));
  }

  // Path lights: geometry always, practicals only when lights are allowed.
  const bollards = [[0.7, -8.1], [1.35, -9.75]];
  for (const [x, z] of bollards) {
    root.add(box(0.11, 0.55, 0.11, steel, [x, 0.28, z]));
    root.add(box(0.15, 0.1, 0.15, glow, [x, 0.6, z]));
  }
  if (withLight) {
    for (const [x, z] of bollards) {
      const light = new THREE.PointLight('#ffd9a8', 1.1, 3.2, 2);
      light.position.set(x, 0.75, z);
      root.add(light);
    }
    const porch = new THREE.PointLight('#ffd39a', 2.0, 5, 2);
    porch.position.set(0, 2.1, 7.6);
    root.add(porch);
  }

  // Low shrubs against the back wall.
  for (const [x, z] of [[-6.2, -7.65], [2.9, -7.55], [-5.4, -7.75], [5.2, -7.6]]) blob(bush, 0.42, x, 0.36, z, 0.78);

  return { shed: HOME_SHED, beds: 1, lights: withLight ? 3 : 0 };
}
