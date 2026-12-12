/** 721 East exterior arrival and building-edge fixtures. Decorative changes
 * must preserve the live west driveway and courtyard collision. */
import * as THREE from 'three';
import { box, material, signTexture } from './meshes.js';
import { pbrMaterial } from '../reality/pbr-materials.js';

const FRONT = Object.freeze({ x: -12, z: 1.4 });
const PERGOLA = Object.freeze({ x: -13, z: 11, w: 3.8, d: 2.2 });
const LOT = Object.freeze({ minX: -15, maxX: 15, minZ: 17, maxZ: 27 });

export function buildComplexEdge({ root, colliders, withLight = false }) {
  const brick = pbrMaterial('brick', { color: new THREE.Color('#8f5a44'), roughness: 0.94 });
  const stone = pbrMaterial('concrete', { color: new THREE.Color('#c6bfb2'), roughness: 0.9 });
  const metal = pbrMaterial('steel-dark', { color: new THREE.Color('#4b5359'), metalness: 0.65, roughness: 0.42 });
  const hedge = pbrMaterial('grass', { color: new THREE.Color('#3f5a3a'), roughness: 1 });
  const paving = material('#8a8378');
  const asphalt = material('#3a3d41', { roughness: 0.96 });
  const pavement = material('#9b9485', { roughness: 0.88 });
  const pavementJoint = material('#777165', { roughness: 0.91 });
  const stripe = material('#d8ceaf', { roughness: 0.94 });
  const visitorPaint = material('#dfae64', { roughness: 0.94 });
  const signBack = material('#233b35', { roughness: 0.78 });
  const foliage = material('#4e6841', { roughness: 0.95 });
  const rail = material('#5b6066');
  const timber = material('#6b4f34');
  const lamp = new THREE.MeshStandardMaterial({ color: '#ffe6bb', emissive: '#ffc477', emissiveIntensity: 1.2, roughness: 0.6 });
  const prop = (name, w, h, d, mat, x, y, z) => {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.name = name;
    root.add(mesh);
    return mesh;
  };
  const solid = (tag, x, z, w, d, h) => {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y: 0, top: h, maxY: h, tag });
  };

  // Follow the existing stop-and-walk route, not a new shortcut. These are
  // surface finishes (tops under 6.5 cm), never raised drive or walk barriers.
  prop('apartment-edge-west-apron', 7.0, 0.02, 5.0, asphalt, -18.5, 0.029, 24.0);
  for (const z of [21.73, 26.27]) {
    prop('apartment-edge-west-apron-edge', 6.7, 0.005, 0.085, stripe, -18.5, 0.043, z);
  }
  for (const x of [-20.95, -18.0, -15.35]) {
    prop('apartment-edge-west-apron-joint', 0.024, 0.004, 4.35, pavementJoint, x, 0.042, 24.0);
  }
  for (const z of [18.0, 19.25, 20.5, 21.75, 23.0, 24.25, 25.5]) {
    prop('apartment-edge-resident-crossing-stripe', 1.40, 0.006, 0.31, stripe, -10.0, 0.054, z);
  }
  prop('apartment-edge-courtyard-walk', 1.66, 0.012, 12.185, pavement, -10.0, 0.0535, 10.9075);
  prop('apartment-edge-walk-to-porch', 3.64, 0.012, 1.59, pavement, -10.98, 0.0535, 4.02);
  for (const z of [5.1, 6.32, 7.54, 8.76, 9.98, 11.20, 12.42, 13.64, 14.86, 16.08]) {
    prop('apartment-edge-courtyard-control-joint', 1.61, 0.003, 0.026, pavementJoint, -10, 0.061, z);
  }
  // Porch meets the existing step at z=-2.6 and the courtyard path at z=4.
  prop('apartment-edge-front-walk', 2.6, 0.05, 6.6, paving, FRONT.x, 0.028, 0.70);
  for (const x of [-13.23, -10.77]) {
    prop('apartment-edge-front-walk-band', 0.08, 0.005, 6.46, stripe, x, 0.056, 0.70);
  }
  for (let z = -1.9; z < 3.85; z += 0.73) {
    prop('apartment-edge-porch-control-joint', 2.40, 0.003, 0.025, pavementJoint, FRONT.x, 0.055, z);
  }
  for (const x of [FRONT.x - 1.9, FRONT.x + 1.9]) {
    prop('apartment-edge-front-planter', 1.2, 0.55, 1.2, brick, x, 0.275, FRONT.z + 0.4);
    prop('apartment-edge-front-planter-cap', 1.3, 0.08, 1.3, stone, x, 0.59, FRONT.z + 0.4);
    prop('apartment-edge-planter-soil', 0.93, 0.035, 0.93, timber, x, 0.645, FRONT.z + 0.4);
    // Gently overlapping low-poly foliage lobes, all inside the existing
    // plant bed. Same palette and regular batching instead of alpha cards.
    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    for (const [i, [dx, y, dz, size]] of [[-.27,.88,.09,.24],[.27,.88,.09,.24],[.06,.94,-.26,.26],[0,1.11,.08,.29]].entries()) {
      const lobe = new THREE.Mesh(i ? leafGeo.clone() : leafGeo, foliage);
      lobe.name = i ? 'apartment-edge-front-shrub-lobe-' + i : 'apartment-edge-front-shrub';
      lobe.position.set(x + dx, y, FRONT.z + 0.4 + dz);
      lobe.scale.set(size, size * 0.88, size * 0.92);
      root.add(lobe);
    }
    solid('apartment-edge-planter', x, FRONT.z + 0.4, 1.3, 1.3, 0.9);
  }

  // Parcel locker on the lobby's east wall.
  prop('apartment-edge-parcel-locker', 0.9, 1.75, 0.72, metal, -2.72, 0.87, -6.0);
  for (const y of [0.45, 0.95, 1.45]) prop('apartment-edge-parcel-door', 0.66, 0.42, 0.03, stone, -2.72, y, -6.35);
  prop('apartment-edge-parcel-screen', 0.2, 0.14, 0.03, lamp, -2.72, 1.62, -6.35);
  solid('apartment-edge-parcel', -2.72, -6.0, 0.9, 0.74, 1.75);

  // Courtyard pergola over the bench pair, with bulb strings.
  const px = PERGOLA.w / 2 - 0.1;
  const pz = PERGOLA.d / 2 - 0.1;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = PERGOLA.x + dx * px;
    const z = PERGOLA.z + dz * pz;
    prop('apartment-edge-pergola-post', 0.16, 2.45, 0.16, timber, x, 1.22, z);
    solid('apartment-edge-post', x, z, 0.2, 0.2, 2.45);
  }
  for (const dz of [-1, 1]) prop('apartment-edge-pergola-beam', PERGOLA.w, 0.15, 0.16, timber, PERGOLA.x, 2.5, PERGOLA.z + dz * pz);
  for (let i = 0; i < 7; i += 1) {
    prop('apartment-edge-pergola-slat', 0.1, 0.1, PERGOLA.d, timber, PERGOLA.x - px + (i * 2 * px) / 6, 2.62, PERGOLA.z);
  }
  for (let i = 0; i < 6; i += 1) {
    prop('apartment-edge-string-bulb', 0.1, 0.12, 0.1, lamp, PERGOLA.x - px + 0.4 + i * 0.6, 2.3 - (i % 2) * 0.12, PERGOLA.z);
  }
  prop('apartment-edge-pergola-east-sign-mullion', 0.12, 0.16, 2.16, timber, PERGOLA.x + px, 2.20, PERGOLA.z);
  const leasingMap = typeof document === 'undefined' ? null : signTexture('LEASING →', { sub: 'FRONT LOBBY', width: 512, height: 160, background: '#233b35', color: '#ffe7b5' });
  const leasingSign = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.37),
    new THREE.MeshBasicMaterial({ map: leasingMap, color: leasingMap ? '#ffffff' : '#233b35', toneMapped: false }));
  leasingSign.name = 'apartment-edge-walk-leasing-sign';
  leasingSign.position.set(PERGOLA.x + px + 0.073, 2.20, PERGOLA.z);
  leasingSign.rotation.y = Math.PI / 2;
  root.add(leasingSign);
  prop('apartment-edge-pergola-string-carrier', PERGOLA.w - 0.3, 0.025, 0.027, rail, PERGOLA.x, 2.43, PERGOLA.z);
  for (let i = 0; i < 6; i += 1) {
    const height = 0.07 + (i % 2) * 0.12;
    prop('apartment-edge-pergola-string-drop', 0.025, height, 0.024, rail, PERGOLA.x - px + 0.4 + i * 0.6, 2.43 - height / 2, PERGOLA.z);
  }
  if (withLight) {
    const glow = new THREE.PointLight('#ffd9a8', 1.6, 6, 2);
    glow.position.set(PERGOLA.x, 2.2, PERGOLA.z);
    root.add(glow);
  }

  // Lot entrance sign on two posts, between the bike rack and the south kerb.
  // Place the welcome sign on the verge, outside the two-way driveway.
  const signZ = 30.1;
  for (const dz of [-0.65, 0.65]) prop('apartment-edge-sign-post', 0.12, 2.2, 0.12, rail, -16.4, 1.1, signZ + dz);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.1),
    new THREE.MeshBasicMaterial({
      map: typeof document === 'undefined' ? null : signTexture('721 EAST', { sub: 'RESIDENT / VISITOR PARKING', background: '#233b35', color: '#ffe7b5', width: 512, height: 224 }),
      color: typeof document === 'undefined' ? '#233b35' : '#ffffff',
      toneMapped: false,
    }),
  );
  face.name = 'apartment-edge-lot-sign';
  // Same protected verge and collider as #407; the panel now has a back
  // fixed across both posts with the outbound route completely untouched.
  prop('apartment-edge-lot-sign-back', 0.13, 1.12, 2.62, signBack, -16.4, 2.0, signZ);
  face.position.set(-16.47, 2.0, signZ);
  face.rotation.y = -Math.PI / 2;
  root.add(face);
  solid('apartment-edge-sign', -16.4, signZ, 0.3, 1.7, 2.2);

  // Kerb, grass verge, wheel stops, bay numbers and two lot lights.
  prop('apartment-edge-kerb', LOT.maxX - LOT.minX + 0.6, 0.16, 0.3, stone, 0, 0.08, LOT.maxZ + 0.35);
  prop('apartment-edge-verge', LOT.maxX - LOT.minX + 0.6, 0.06, 2.2, hedge, 0, 0.03, LOT.maxZ + 1.7);
  for (let i = 0; i < 8; i += 1) {
    const x = -12 + i * 3.2;
    prop('apartment-edge-wheel-stop', 1.5, 0.12, 0.22, stone, x, 0.06, 24.5);
    const reserve = i < 2 ? visitorPaint : stripe;
    // Existing bay centres and stops stay in place. A two-way travel lane
    // and the pedestrian strip remain open; these markings have no colliders.
    prop('apartment-edge-bay-number', 0.28, 0.005, 0.42, reserve, x, 0.06, 21.24);
    for (let n = 0; n < ((i % 3) + 1); n += 1) {
      prop('apartment-edge-bay-dash', 0.045, 0.005, 0.40, asphalt, x - 0.065 + n * 0.064, 0.066, 21.24);
    }
    const edgeX = x - 1.6;
    if (Math.abs(edgeX + 10) > 0.9) {
      prop('apartment-edge-bay-boundary', 0.072, 0.006, 3.9, reserve, edgeX, 0.054, 21.7);
    }
  }
  for (const [i, [x, text, color]] of [[-12, 'VISITOR', visitorPaint], [2.4, 'RESIDENT', stripe]].entries()) {
    const signMap = typeof document === 'undefined' ? null : signTexture(text, { width: 256, height: 104, background: '#3a3d41', color: i ? '#e8dfc7' : '#eab35f' });
    const stencil = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 0.68),
      new THREE.MeshBasicMaterial({ map: signMap, color: signMap ? '#ffffff' : color.color, toneMapped: false }));
    stencil.name = 'apartment-edge-stall-class-' + i;
    stencil.rotation.x = -Math.PI / 2;
    stencil.position.set(x, 0.059, 18.65);
    root.add(stencil);
  }
  for (const [x, z] of [[-14.4, 26.4], [13.4, 26.4]]) {
    prop('apartment-edge-lot-light', 0.18, 4.2, 0.18, rail, x, 2.1, z);
    prop('apartment-edge-lot-lamp', 0.5, 0.18, 0.36, lamp, x, 4.24, z - 0.3);
    solid('apartment-edge-lot-light', x, z, 0.24, 0.24, 4.2);
  }

  // Roof water tank on four legs.
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.5, 16), metal);
  tank.name = 'apartment-edge-roof-tank';
  tank.position.set(-10.8, 4.62, -12.4);
  root.add(tank);
  for (const [dx, dz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
    prop('apartment-edge-tank-leg', 0.1, 0.42, 0.1, rail, -10.8 + dx, 3.66, -12.4 + dz);
  }
  prop('apartment-edge-tank-cap', 1.9, 0.1, 1.9, rail, -10.8, 5.42, -12.4);

  return { pergola: PERGOLA, frontWalk: FRONT, lights: withLight ? 1 : 0 };
}
