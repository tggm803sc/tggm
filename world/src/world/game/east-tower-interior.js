/**
 * East End Tower — glass high-rise interior.
 *
 * Ground floor bank and florist, with elevator lobby and office floors above.
 * Walkable public floor plus a private office suite.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { pbrMaterial } from '../reality/pbr-materials.js';

const CEILING = 4.2;

const GLASS_DARK = pbrMaterial('glass', { transparent: true, opacity: 0.55 });
const STEEL = pbrMaterial('steel-brushed', { metalness: 0.7, roughness: 0.4 });
const MARBLE = pbrMaterial('marble', { color: 0xf5f2ec, roughness: 0.3 });
const CONCRETE = pbrMaterial('concrete-polished', { roughness: 0.5 });
const PLY = pbrMaterial('plywood', { roughness: 0.88 });
const FABRIC = pbrMaterial('fabric', { roughness: 1.0 });
const OAK = pbrMaterial('oak-dark', { roughness: 0.84 });
const LEATHER = pbrMaterial('leather', { roughness: 0.7 });
const WARM = pbrMaterial('warmShade', { roughness: 0.6 });

export function buildEastTower({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-east-tower';
  const colliders = [];

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), MARBLE);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  root.add(floor);

  const thick = 0.22;
  const wallH = CEILING;
  const plaster = pbrMaterial('plaster', { color: 0xe8e6df, roughness: 0.88 });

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

  wall(-20, -20, -0.95, -20, GLASS_DARK, wallH, 'wall');
  wall(0.95, -20, 20, -20, GLASS_DARK, wallH, 'wall');
  wall(-20, 20, 20, 20, plaster, wallH, 'wall');
  wall(-20, -20, -20, 20, plaster, wallH, 'wall');
  wall(20, -20, 20, 20, plaster, wallH, 'wall');

  // Bank counter (west side), florist (east side), elevator lobby centre.
  solid(root, colliders, { x: -11, z: -4, w: 6, d: 1.4, h: 1.1, color: '#2b2f38', tag: 'bank-counter' });
  root.add(box(6.4, 0.08, 1.6, material('#8f9aa0', { roughness: 0.78 }), [-11, 1.14, -4]));
  root.add(box(0.05, 0.6, 0.6, STEEL, [-10.3, 1.5, -4 + 0.5]));
  root.add(box(0.05, 0.6, 0.6, STEEL, [-6.7, 1.5, -4 + 0.5]));
  root.add(box(4.4, 0.9, 0.08, GLASS_DARK, [-8.8, 1.7, -4 + 0.74]));

  solid(root, colliders, { x: 6, z: -4, w: 4, d: 1.6, h: 0.95, color: '#4a352c', tag: 'florist-counter' });
  root.add(box(4.4, 0.06, 1.8, OAK, [6, 0.98, -4]));
  root.add(box(1.6, 0.05, 0.9, material('#e8c76a', { roughness: 0.85 }), [6 + 1.4, 1.05, -4 + 0.35]));

  // Elevator lobby.
  const liftX = 0, liftZ = -2;
  solid(root, colliders, { x: liftX, z: liftZ, w: 1.6, d: 1.6, h: CEILING, color: '#c9cfd4', tag: 'elevator' });
  root.add(box(1.7, 0.06, 1.7, STEEL, [liftX, CEILING + 0.03, liftZ]));
  root.add(box(0.04, 2.2, 0.04, STEEL, [liftX - 0.78, 1.2, liftZ]));
  root.add(box(0.04, 2.2, 0.04, STEEL, [liftX + 0.78, 1.2, liftZ]));
  root.add(box(1.62, 0.05, 1.62, GLASS_DARK, [liftX, CEILING - 0.55, liftZ]));

  // Office suite: desk, chair, credenza, guest chairs.
  const deskX = 8, deskZ = 6;
  solid(root, colliders, { x: deskX, z: deskZ, w: 2.2, d: 1.0, h: 0.78, color: '#41352c', tag: 'desk' });
  root.add(box(2.32, 0.06, 1.12, OAK, [deskX, 0.84, deskZ]));
  root.add(box(2.1, 0.04, 0.9, material('#0d1014', { roughness: 0.35 }), [deskX, 0.88, deskZ]));
  root.add(box(0.7, 1.55, 0.6, LEATHER, [deskX + 1.2, 0.8, deskZ - 0.5]));
  root.add(box(0.68, 0.04, 0.58, material('#2c2723', { roughness: 0.6 }), [deskX + 1.2, 1.52, deskZ - 0.5]));
  solid(root, colliders, { x: deskX - 2.2, z: deskZ + 0.6, w: 1.6, d: 0.6, h: 0.78, color: '#41352c', tag: 'credenza' });
  root.add(box(1.72, 0.06, 0.72, OAK, [deskX - 1.8, 0.84, deskZ + 0.6]));

  // Waiting area: sofa, coffee table, magazines.
  const waitX = -6, waitZ = 6;
  solid(root, colliders, { x: waitX, z: waitZ, w: 2.4, d: 0.9, h: 0.48, color: '#43515b', tag: 'sofa' });
  root.add(box(2.4, 0.62, 0.22, FABRIC, [waitX, 0.76, waitZ + 0.35]));
  root.add(box(1.2, 0.06, 0.7, OAK, [waitX, 0.41, waitZ - 0.5]));

  // Lighting.
  const addLight = (x, z, color = '#f0f0e8') => {
    const light = new THREE.PointLight(color, 10, 12, 2);
    light.position.set(x, CEILING - 0.4, z);
    root.add(light);
  };
  addLight(-11, -4);
  addLight(6, -4);
  addLight(0, -2);
  addLight(8, 6, '#ffe9c8');

  const sign = box(10, 2.2, 0.06, material('#8fb6ff', { roughness: 0.2 }), [0, CEILING + 0.6, -20 - 0.4]);
sign.rotation.y = Math.PI;
const signBack = box(10, 2.2, 0.06, material('#0b0e14', { roughness: 0.9 }), [0, CEILING + 0.6, -20 - 0.46]);
signBack.rotation.y = Math.PI;
root.add(signBack);
root.add(sign);

  const anchors = [
    { id: 'bank', label: 'Bank', prompt: 'Use the ATM', x: -11, z: -4, radius: 2.0 },
    { id: 'florist', label: 'Florist', prompt: 'Browse the flowers', x: 6, z: -4, radius: 1.8 },
    { id: 'elevator', label: 'Elevator', prompt: 'Take the elevator up', x: 0, z: -2, radius: 1.6 },
    { id: 'office', label: 'Office suite', prompt: 'Enter the office', x: 8, z: 6, radius: 1.8 },
    { id: 'waiting', label: 'Waiting area', prompt: 'Sit in the waiting area', x: -6, z: 6, radius: 1.8 },
    { id: 'door', label: 'Street', prompt: 'Walk out to Meridian Avenue', x: 0, z: -18.5, radius: 1.8 },
  ];

  return {
    root,
    colliders,
    spawn: { x: 0, z: -18.5, heading: 0 },
    freeRoamSpawn: { x: 0, z: -18.5, heading: 0 },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -21, maxX: 21, minZ: -21, maxZ: 21 },
    homeAnchors: anchors,
    map: {
      roads: [{ from: { x: -30, z: -1 }, to: { x: 30, z: -1 }, width: 7 }],
      buildings: [{ x: 124, z: 23, w: 36, d: 46, label: 'East End Tower' }],
      zones: anchors.map((row) => ({ x: row.x, z: row.z, r: row.radius, label: row.label })),
    },
    doors: [],
    doorExit: defineDoorExit({
      from: 'scene-east-tower',
      to: 'scene-district',
      axis: 'z',
      direction: -1,
      z: -20,
      minX: -0.95,
      maxX: 0.95,
      spawn: { x: 124, z: 48.2, heading: Math.PI },
      event: 'venue-leave',
      label: 'Left East End Tower · Meridian Avenue',
    }),
  };
}

function solid(root, colliders, { x, z, w, d, h = 1, color = '#41352c', y = 0, tag = 'prop' }) {
  root.add(box(w, h, d, pbrMaterial('concrete-rough', { color: new THREE.Color(color), roughness: 0.85 }), [x, y + h / 2, z]));
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y, top: y + h, tag, maxY: y + h });
}
