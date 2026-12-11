/**
 * 721 East Apartments: the site around the building.
 *
 * Adds the front walk and planters, a parcel locker in the lobby, a courtyard
 * pergola with string lights, a signed lot entrance with kerb, verge, wheel
 * stops and two lot lights, and a roof water tank. New solids stay off the
 * verified routes, materials repeat the scene's own calls so props batch, and
 * no dynamic light is added without a budget.
 */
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
  const asphalt = material('#3a3d41');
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

  // Front walk: pavers and two brick planters either side of the door line.
  prop('apartment-edge-front-walk', 2.6, 0.05, 5.2, paving, FRONT.x, 0.028, FRONT.z);
  for (const x of [FRONT.x - 1.9, FRONT.x + 1.9]) {
    prop('apartment-edge-front-planter', 1.2, 0.55, 1.2, brick, x, 0.275, FRONT.z + 0.4);
    prop('apartment-edge-front-planter-cap', 1.3, 0.08, 1.3, stone, x, 0.59, FRONT.z + 0.4);
    prop('apartment-edge-front-shrub', 0.86, 0.62, 0.86, hedge, x, 0.92, FRONT.z + 0.4);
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
      map: typeof document === 'undefined' ? null : signTexture('721 EAST', { sub: 'RESIDENT PARKING', background: '#233b35', color: '#ffe7b5', width: 512, height: 224 }),
      color: typeof document === 'undefined' ? '#233b35' : '#ffffff',
      toneMapped: false,
    }),
  );
  face.name = 'apartment-edge-lot-sign';
  face.position.set(-16.32, 2.0, signZ);
  face.rotation.y = -Math.PI / 2;
  root.add(face);
  solid('apartment-edge-sign', -16.4, signZ, 0.3, 1.7, 2.2);

  // Kerb, grass verge, wheel stops, bay numbers and two lot lights.
  prop('apartment-edge-kerb', LOT.maxX - LOT.minX + 0.6, 0.16, 0.3, stone, 0, 0.08, LOT.maxZ + 0.35);
  prop('apartment-edge-verge', LOT.maxX - LOT.minX + 0.6, 0.06, 2.2, hedge, 0, 0.03, LOT.maxZ + 1.7);
  for (let i = 0; i < 8; i += 1) {
    const x = -12 + i * 3.2;
    prop('apartment-edge-wheel-stop', 1.5, 0.12, 0.22, stone, x, 0.06, 24.5);
    prop('apartment-edge-bay-number', 0.28, 0.02, 0.5, asphalt, x, 0.055, 25.4);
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
