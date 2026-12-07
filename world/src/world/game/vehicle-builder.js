import * as THREE from 'three';
import { getProfile } from './vehicle-geometry.js';

function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

function cylinder(r, h, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), new THREE.MeshStandardMaterial({ color }));
  m.position.set(x, y, z);
  m.rotation.z = Math.PI / 2;
  return m;
}

export function buildVehicleMesh(id) {
  const p = getProfile(id);
  const g = new THREE.Group();
  g.name = id;
  // chassis
  const chassis = box(p.width * 0.95, p.height * 0.35, p.length * 0.9, 0x334455, 0, p.height * 0.3, 0);
  g.add(chassis);
  // cabin
  const cabinH = p.cabin === 'van' ? p.height * 0.7 : p.cabin === 'suv' ? p.height * 0.55 : p.height * 0.45;
  const cabin = box(p.width * 0.85, cabinH, p.length * 0.55, 0x223344, 0, p.height * 0.35 + cabinH / 2, -p.length * 0.05);
  g.add(cabin);
  // wheels
  const wr = p.wheelRadius;
  let positions;
  if (p.cabin === 'bike') {
    positions = [
      [0, wr, p.length * 0.4],
      [0, wr, -p.length * 0.35],
    ];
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
    g.add(cylinder(wr, 0.2, 0x111111, x, y, z));
  }
  // lights
  g.add(box(0.3, 0.12, 0.05, 0xffffaa, -p.width * 0.35, p.height * 0.35, p.length * 0.46));
  g.add(box(0.3, 0.12, 0.05, 0xffffaa, p.width * 0.35, p.height * 0.35, p.length * 0.46));
  g.add(box(0.3, 0.1, 0.05, 0xff2222, -p.width * 0.35, p.height * 0.35, -p.length * 0.46));
  g.add(box(0.3, 0.1, 0.05, 0xff2222, p.width * 0.35, p.height * 0.35, -p.length * 0.46));
  // motorcycle extras
  if (p.cabin === 'bike') {
    g.add(box(0.15, 0.25, 0.6, 0x444444, 0, p.height * 0.5, 0));
    g.add(box(0.4, 0.1, 0.2, 0x222222, 0, p.height * 0.75, -0.3));
  }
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
