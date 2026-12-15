// Shared Chester seating geometry. Position and ownership stay with the caller.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box } from './meshes.js';

export function buildChesterDiningChair(wood) {
  const chair = new THREE.Group();
  function rounded(name, size, radius, position) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, radius), wood);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    chair.add(mesh);
  }
  rounded('dining-chair-seat', [0.42, 0.075, 0.42], 0.025, [0, 0.4125, 0]);
  for (const x of [-0.16, 0.16]) for (const z of [-0.16, 0.16]) {
    chair.add(box(0.045, 0.375, 0.045, wood, [x, 0.1875, z]));
  }
  for (const x of [-0.17, 0.17]) chair.add(box(0.045, 0.48, 0.045, wood, [x, 0.67, -0.18]));
  rounded('dining-chair-back', [0.37, 0.20, 0.055], 0.02, [0, 0.82, -0.18]);
  return chair;
}
