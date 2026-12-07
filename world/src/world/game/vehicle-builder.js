import * as THREE from 'three';
import { getProfile } from './vehicle-geometry.js';
import { buildBody } from './vehicle-body.js';
import { buildInterior } from './vehicle-interior.js';
import { paintMaterial, rubberMaterial, emissiveLight } from './vehicle-materials.js';

export function buildVehicleMesh(id) {
  const p = getProfile(id);
  const g = new THREE.Group();
  g.name = id;

  if (p.cabin === 'bike') {
    // dedicated motorcycle
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, p.length * 0.9), paintMaterial(0x222222));
    frame.position.set(0, p.height * 0.45, 0);
    g.add(frame);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.4), paintMaterial(0xcc3333));
    tank.position.set(0, p.height * 0.6, 0.1);
    g.add(tank);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.4), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    seat.position.set(0, p.height * 0.62, -0.35);
    g.add(seat);
    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8), new THREE.MeshStandardMaterial({ color: 0x888888 }));
    handlebar.position.set(0, p.height * 0.85, 0.5);
    handlebar.rotation.x = Math.PI / 2;
    handlebar.name = 'steering';
    g.add(handlebar);
    // wheels front/rear
    const wr = p.wheelRadius;
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.15, 12), rubberMaterial());
    fw.position.set(0, wr, p.length * 0.4);
    fw.rotation.z = Math.PI / 2;
    fw.name = 'wheel';
    g.add(fw);
    const rw = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.15, 12), rubberMaterial());
    rw.position.set(0, wr, -p.length * 0.35);
    rw.rotation.z = Math.PI / 2;
    rw.name = 'wheel';
    g.add(rw);
    // lights
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), emissiveLight(0xffffaa));
    hl.position.set(0, p.height * 0.5, p.length * 0.48);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), emissiveLight(0xff2222));
    tl.position.set(0, p.height * 0.5, -p.length * 0.48);
    g.add(tl);
  } else {
    g.add(buildBody(id));
    g.add(buildInterior(id));
    // apply paint to body meshes
    g.traverse((c) => {
      if (c.isMesh && c.parent?.name?.endsWith('-body')) c.material = paintMaterial(0x336699);
    });
    // wheels
    const wr = p.wheelRadius;
    const positions = [
      [-p.width * 0.4, wr, p.length * 0.32],
      [p.width * 0.4, wr, p.length * 0.32],
      [-p.width * 0.4, wr, -p.length * 0.32],
      [p.width * 0.4, wr, -p.length * 0.32],
    ];
    for (let i = 0; i < p.wheels && i < positions.length; i++) {
      const [x, y, z] = positions[i];
      const w = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.2, 12), rubberMaterial());
      w.position.set(x, y, z);
      w.rotation.z = Math.PI / 2;
      w.name = 'wheel';
      g.add(w);
    }
    // lights
    const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), emissiveLight(0xffffaa));
    hl1.position.set(-p.width * 0.35, p.height * 0.35, p.length * 0.46);
    g.add(hl1);
    const hl2 = hl1.clone();
    hl2.position.x = p.width * 0.35;
    g.add(hl2);
    const tl1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.05), emissiveLight(0xff2222));
    tl1.position.set(-p.width * 0.35, p.height * 0.35, -p.length * 0.46);
    g.add(tl1);
    const tl2 = tl1.clone();
    tl2.position.x = p.width * 0.35;
    g.add(tl2);
    // steering wheel name
    g.traverse((c) => { if (c.isMesh && c.geometry?.type === 'TorusGeometry') c.name = 'steering'; });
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
