import * as THREE from 'three';
import { getProfile } from './vehicle-geometry.js';

export function buildBody(id) {
  const p = getProfile(id);
  const g = new THREE.Group();
  g.name = id + '-body';
  // hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.9, 0.12, p.length * 0.35), new THREE.MeshStandardMaterial({ color: 0x445566 }));
  hood.position.set(0, p.height * 0.42, p.length * 0.22);
  g.add(hood);
  // roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.75, 0.1, p.length * 0.4), new THREE.MeshStandardMaterial({ color: 0x334455 }));
  roof.position.set(0, p.height * 0.78, -p.length * 0.05);
  g.add(roof);
  // windshield (sloped via scaled box)
  const ws = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.7, 0.05, 0.5), new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.4 }));
  ws.position.set(0, p.height * 0.6, p.length * 0.2);
  ws.rotation.x = -0.5;
  ws.name = 'windshield';
  g.add(ws);
  // wheel arches
  for (const side of [-1, 1]) {
    for (const z of [p.length * 0.3, -p.length * 0.3]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(p.wheelRadius * 1.1, 0.06, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x222222 }));
      arch.position.set(side * p.width * 0.42, p.wheelRadius, z);
      arch.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(arch);
    }
  }
  return g;
}
