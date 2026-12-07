import * as THREE from 'three';

export function buildInterior(id) {
  const g = new THREE.Group();
  g.name = id + '-interior';
  // dashboard
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.15, 0.3), new THREE.MeshStandardMaterial({ color: 0x222222 }));
  dash.position.set(0, 0.75, 0.5);
  g.add(dash);
  // steering wheel
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 8, 16), new THREE.MeshStandardMaterial({ color: 0x111111 }));
  wheel.position.set(-0.35, 0.85, 0.6);
  wheel.rotation.y = Math.PI / 2;
  g.add(wheel);
  // seats
  for (const side of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.15, 0.45), new THREE.MeshStandardMaterial({ color: 0x3a2a1a }));
    seat.position.set(side * 0.35, 0.45, -0.1);
    g.add(seat);
  }
  // pedals
  for (const x of [-0.2, 0, 0.2]) {
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.12), new THREE.MeshStandardMaterial({ color: 0x888888 }));
    pedal.position.set(x, 0.35, 0.75);
    g.add(pedal);
  }
  return g;
}
