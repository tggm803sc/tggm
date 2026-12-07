import * as THREE from 'three';
import { getProfile } from './vehicle-geometry.js';
import { buildBody } from './vehicle-body.js';
import { buildInterior } from './vehicle-interior.js';
import { paintMaterial, rubberMaterial } from './vehicle-materials.js';

export function buildVehicleMesh(id) {
  const p = getProfile(id);
  const g = new THREE.Group();
  g.name = id;
  g.add(buildBody(id));
  g.add(buildInterior(id));
  // wheels
  const wr = p.wheelRadius;
  let positions;
  if (p.cabin === 'bike') {
    positions = [[0, wr, p.length * 0.4], [0, wr, -p.length * 0.35]];
  } else {
    positions = [
      [-p.width * 0.4, wr, p.length * 0.32],
      [p.width * 0.4, wr, p.length * 0.32],
      [-p.width * 0.4, wr, -p.length * 0.32],
      [p.width * 0.4, wr, -p.length * 0.32],
    ];
  }
  const wheelCount = p.wheels;
  for (let i = 0; i < wheelCount && i < positions.length; i++) {
    const [x, y, z] = positions[i];
    const w = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.2, 12), rubberMaterial());
    w.position.set(x, y, z);
    w.rotation.z = Math.PI / 2;
    w.name = 'wheel';
    g.add(w);
  }
  g.traverse((c) => { if (c.isMesh && !c.material) c.material = paintMaterial(0x336699); });
  g.userData.profile = p;
  g.userData.id = id;
  return g;
}

export function meshBounds(mesh) {
  const box3 = new THREE.Box3().setFromObject(mesh);
  const size = new THREE.Vector3();
  box3.getSize(size);
  return { x: size.x, y: size.y, z: size.z };
}
