/**
 * Harborline — pier rooms hotel interior.
 *
 * Glass tower on the waterfront: lobby with reception and coffee bar, plus
 * corridor-accessible pier rooms. Walkable public floor.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { pbrMaterial } from '../reality/pbr-materials.js';

const CEILING = 4.0;

const FRAME = pbrMaterial('oak-dark', { roughness: 0.86 });
const OAK = pbrMaterial('oak-dark', { roughness: 0.84 });
const GLASS_DARK = pbrMaterial('glass', { transparent: true, opacity: 0.5 });
const STEEL = pbrMaterial('steel-brushed', { metalness: 0.65, roughness: 0.45 });
const TERRAZZO = pbrMaterial('concrete-polished', { color: 0xeef0f2, roughness: 0.4 });
const CONCRETE = pbrMaterial('concrete-polished', { roughness: 0.5 });
const PLY = pbrMaterial('plywood', { roughness: 0.88 });
const FABRIC = pbrMaterial('fabric', { roughness: 1.0 });
const LEATHER = pbrMaterial('leather', { roughness: 0.7 });
const LINEN = pbrMaterial('linen', { roughness: 0.96 });
const DUVET = pbrMaterial('duvet', { roughness: 0.98 });
const TILE = pbrMaterial('tile-matte', { roughness: 0.78 });
const PORCELAIN = pbrMaterial('porcelain', { roughness: 0.36 });

export function buildHarborline({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-harborline';
  const colliders = [];

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 40), TERRAZZO);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  root.add(floor);

  const thick = 0.2;
  const wallH = CEILING;
  const plaster = pbrMaterial('plaster', { color: 0xece9e0, roughness: 0.88 });

  function wall(x1, z1, x2, z2, mat = plaster, height = wallH, tag = 'wall') {
    const length = Math.hypot(x2 - x1, z2 - z1);
    if (length < 0.05) return;
    const horiz = Math.abs(z2 - z1) < 0.01;
    const m = box(
      horiz ? length : thick,
      height,
      horiz ? thick : length,
      mat,
      [(x1 + x2) / 2, height / 2, (z1 + z2) / 2],
    );
    root.add(m);
    colliders.push({
      minX: Math.min(x1, x2) - (horiz ? 0 : thick / 2),
      maxX: Math.max(x1, x2) + (horiz ? 0 : thick / 2),
      minZ: Math.min(z1, z2) - (horiz ? thick / 2 : 0),
      maxZ: Math.max(z1, z2) + (horiz ? thick / 2 : 0),
      top: height,
      y: 0,
      tag,
      maxY: height,
    });
  }

  wall(-18, -20, 18, -20, GLASS_DARK, wallH, 'wall');
  wall(-18, 20, 18, 20, plaster, wallH, 'wall');
  wall(-18, -20, -18, 20, plaster, wallH, 'wall');
  wall(18, -20, 18, 20, plaster, wallH, 'wall');

  // Reception desk (north wall), coffee bar (south-east).
  solid(root, colliders, { x: -4, z: 6, w: 5, d: 1.2, h: 1.15, color: '#2b2f38', tag: 'reception' });
  root.add(box(5.4, 0.08, 1.4, material('#8f9aa0', { roughness: 0.78 }), [-4, 1.19, 6]));
  root.add(box(0.05, 0.7, 0.6, STEEL, [-3.3, 1.6, 6 + 0.5]));
  root.add(box(4.2, 0.95, 0.08, GLASS_DARK, [-4, 1.75, 6 + 0.7]));

  solid(root, colliders, { x: 7, z: 2, w: 4, d: 1.4, h: 1.0, color: '#4a352c', tag: 'coffee-bar' });
  root.add(box(4.4, 0.06, 1.6, PLY, [7, 1.03, 2]));
  root.add(box(0.05, 0.65, 0.7, STEEL, [6.3, 1.4, 2 + 0.5]));
  root.add(box(1.4, 0.06, 0.85, material('#e8c76a', { roughness: 0.85 }), [7 + 1.3, 1.11, 2 + 0.3]));

  // Seating area: armchairs, coffee table.
  const seatX = -10, seatZ = -2;
  solid(root, colliders, { x: seatX, z: seatZ, w: 1.4, d: 1.0, h: 0.9, color: '#43515b', tag: 'armchair' });
  root.add(box(1.4, 0.92, 0.22, FABRIC, [seatX, 1.36, seatZ + 0.4]));
  solid(root, colliders, { x: seatX + 1.8, z: seatZ, w: 1.4, d: 1.0, h: 0.9, color: '#43515b', tag: 'armchair' });
  root.add(box(1.4, 0.92, 0.22, FABRIC, [seatX + 1.8, 1.36, seatZ + 0.4]));
  root.add(box(0.8, 0.05, 0.8, OAK, [seatX + 0.9, 0.41, seatZ - 0.6]));

  // Pier rooms along west corridor: door + bed inside each.
  const roomDepth = 5;
  const roomWidth = 4;
  const roomZ = [-12, -4, 4, 12];
  roomZ.forEach((z) => {
    const doorX = -15;
    wall(doorX, z - roomDepth / 2, doorX, z + roomDepth / 2, plaster, wallH, 'wall-room');
    // room interior: bed + nightstand
    const bedX = -13, bedZ = z;
    solid(root, colliders, { x: bedX, z: bedZ, w: 1.6, d: 1.6, h: 0.5, color: '#2b2f38', tag: 'bed' });
    root.add(box(1.72, 0.22, 1.72, FRAME, [bedX, 0.28, bedZ]));
    root.add(box(1.42, 0.20, 1.42, DUVET, [bedX, 0.66, bedZ]));
    root.add(box(0.48, 0.16, 0.40, LINEN, [bedX - 0.24, 0.75, bedZ + 0.42]));
    root.add(box(0.48, 0.16, 0.40, LINEN, [bedX + 0.24, 0.75, bedZ + 0.42]));
    root.add(box(1.74, 0.92, 0.16, FRAME, [bedX, 0.92, bedZ + 0.82]));
    solid(root, colliders, { x: bedX + 1.3, z: bedZ + 0.9, w: 0.5, d: 0.5, h: 0.62, color: '#8a8378', tag: 'nightstand' });
    root.add(box(0.62, 0.66, 0.62, OAK, [bedX + 1.3, 0.34, bedZ + 0.9]));
  });

  // Lighting.
  const addLight = (x, z, color = '#ffe2b8') => {
    const light = new THREE.PointLight(color, 8, 10, 2);
    light.position.set(x, CEILING - 0.35, z);
    root.add(light);
  };
  addLight(-4, 6);
  addLight(7, 2);
  addLight(-10, -2);
  roomZ.forEach((z) => addLight(-13, z, '#ffe9c8'));

  const sign = box(9, 2.0, 0.06, material('#d9a24a', { roughness: 0.2 }), [0, CEILING + 0.5, -20 - 0.4]);
sign.rotation.y = Math.PI;
const signBack = box(9, 2.0, 0.06, material('#0b0e14', { roughness: 0.9 }), [0, CEILING + 0.5, -20 - 0.46]);
signBack.rotation.y = Math.PI;
root.add(signBack);
root.add(sign);

  const anchors = [
    { id: 'reception', label: 'Reception', prompt: 'Check in at reception', x: -4, z: 6, radius: 2.0 },
    { id: 'coffee', label: 'Coffee bar', prompt: 'Order a coffee', x: 7, z: 2, radius: 1.8 },
    { id: 'seating', label: 'Seating', prompt: 'Sit in the lobby', x: -10, z: -2, radius: 1.6 },
    { id: 'rooms', label: 'Pier rooms', prompt: 'Visit the pier rooms', x: -14, z: 0, radius: 3.0 },
    { id: 'door', label: 'Pier', prompt: 'Step out onto the pier', x: 0, z: -18.5, radius: 1.8 },
  ];

  return {
    root,
    colliders,
    spawn: { x: 0, z: -18.5, heading: 0 },
    freeRoamSpawn: { x: 0, z: -18.5, heading: 0 },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -19, maxX: 19, minZ: -21, maxZ: 21 },
    homeAnchors: anchors,
    map: {
      roads: [{ from: { x: -30, z: -1 }, to: { x: 30, z: -1 }, width: 7 }],
      buildings: [{ x: 40, z: 105, w: 34, d: 46, label: 'Harborline' }],
      zones: anchors.map((row) => ({ x: row.x, z: row.z, r: row.radius, label: row.label })),
    },
    doors: [],
    doorExit: defineDoorExit({
      from: 'scene-harborline',
      to: 'scene-district',
      axis: 'z',
      z: -20,
      minX: -0.95,
      maxX: 0.95,
      spawn: { x: 40, z: 130.2, heading: Math.PI },
      event: 'venue-leave',
      label: 'Left Harborline · Pier approach',
    }),
  };
}

function solid(root, colliders, { x, z, w, d, h = 1, color = '#41352c', y = 0, tag = 'prop' }) {
  root.add(box(w, h, d, pbrMaterial('concrete-rough', { color: new THREE.Color(color), roughness: 0.85 }), [x, y + h / 2, z]));
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y, top: y + h, tag, maxY: y + h });
}
