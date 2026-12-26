/**
 * East Lofts — residential loft interior.
 *
 * A converted brick warehouse over two floors: ground-floor loft units with
 * kitchen, living and bedroom areas, plus a second-floor mezzanine landing.
 * Built as a walkable scene the player enters from Meridian Avenue.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { pbrMaterial } from '../reality/pbr-materials.js';

const CEILING = 3.4;
const MEZZANINE = CEILING + 0.4;

const FRAME = pbrMaterial('oak-dark', { roughness: 0.86 });
const OAK = pbrMaterial('oak-light', { roughness: 0.82 });
const CONCRETE = pbrMaterial('concrete-polished', { roughness: 0.55 });
const PLASTER = pbrMaterial('plaster', { color: 0xe6e2d9, roughness: 0.88 });
const BRICK = pbrMaterial('brick', { roughness: 0.92 });
const STEEL = pbrMaterial('steel-brushed', { metalness: 0.65, roughness: 0.45 });
const GLASS = pbrMaterial('glass', { transparent: true, opacity: 0.42 });
const LINEN = pbrMaterial('linen', { roughness: 0.96 });
const FABRIC = pbrMaterial('fabric', { roughness: 1.0 });
const DUVET = pbrMaterial('duvet', { roughness: 0.98 });
const TILE = pbrMaterial('tile-matte', { roughness: 0.78 });
const PORCELAIN = pbrMaterial('porcelain', { roughness: 0.36 });
const WARM = pbrMaterial('warmShade', { roughness: 0.6 });

export function buildEastLofts({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-east-lofts';
  const colliders = [];

  // Ground floor slab: concrete, one level.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 34), CONCRETE);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  root.add(floor);

  // Perimeter walls: exposed brick, plaster inside.
  const wallH = CEILING;
  const thick = 0.24;
  const wallMat = PLASTER;

  function wall(x1, z1, x2, z2, mat = wallMat, height = wallH, tag = 'wall') {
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
      maxY: height,
      tag,
    });
    return m;
  }

  // Exterior brick face (south), plaster elsewhere.
  wall(-15, -17, -0.95, -17, BRICK, wallH, 'wall');
  wall(0.95, -17, 15, -17, BRICK, wallH, 'wall');
  wall(-15, 17, 15, 17, wallMat, wallH, 'wall');
  wall(-15, -17, -15, 17, wallMat, wallH, 'wall');
  wall(15, -17, 15, 17, wallMat, wallH, 'wall');

  // Partitions: kitchen at north-west, bath at north-east, bedroom mezzanine.
  wall(-9, -7, -9, 3, wallMat, wallH, 'wall');
  wall(-9, 3, 3, 3, wallMat, wallH, 'wall');
  wall(3, 3, 3, -4, wallMat, wallH, 'wall');
  wall(3, -4, 9, -4, wallMat, wallH, 'wall');

  // Front door opening on south wall: gap at x=0, z=-17.
  // Door leaf.
  const doorGroup = new THREE.Group();
  doorGroup.name = 'east-lofts-front-door';
  doorGroup.position.set(-0.95, 0, -17 + thick / 2);
  doorGroup.rotation.y = -Math.PI / 2;
  const doorLeaf = box(0.9, 2.2, thick, FRAME, [0.45, 1.1, 0]);
  doorLeaf.castShadow = true;
  doorGroup.add(doorLeaf);
  root.add(doorGroup);


  // Kitchen: counter, sink, fridge, table.
  const kitchenX = -6, kitchenZ = -2;
  solid(root, colliders, { x: kitchenX, z: kitchenZ, w: 2.4, d: 1.0, h: 0.9, color: '#4a4f55', tag: 'counter' });
  root.add(box(2.6, 0.08, 1.08, pbrMaterial('tile-matte', { color: 0x8f9aa0, roughness: 0.78 }), [kitchenX, 0.94, kitchenZ]));
  root.add(box(0.4, 0.05, 0.52, STEEL, [kitchenX + 0.3, 0.99, kitchenZ + 0.2]));
  solid(root, colliders, { x: kitchenX + 1.8, z: kitchenZ + 0.4, w: 0.7, d: 0.7, h: 1.85, color: '#c9cfd4', tag: 'fridge' });
  root.add(box(0.05, 0.72, 0.05, STEEL, [kitchenX + 1.55, 1.18, kitchenZ + 0.05]));
  root.add(box(1.4, 0.7, 0.9, FABRIC, [kitchenX - 1.2, 0.4, kitchenZ + 0.4]));
  root.add(box(1.5, 0.06, 1.0, OAK, [kitchenX - 1.2, 0.81, kitchenZ + 0.4]));

  // Living area: sofa, coffee table, TV, rug.
  const livingX = 1, livingZ = 2;
  solid(root, colliders, { x: livingX, z: livingZ, w: 2.4, d: 0.9, h: 0.48, color: '#43515b', tag: 'sofa' });
  root.add(box(2.4, 0.62, 0.22, FABRIC, [livingX, 0.76, livingZ + 0.35]));
  root.add(box(1.2, 0.06, 0.7, OAK, [livingX, 0.41, livingZ - 0.5]));
  root.add(box(3.4, 0.018, 2.4, material('#6a4a42', { roughness: 1 }), [livingX, 0.04, livingZ + 1.2]));
  solid(root, colliders, { x: livingX + 1.5, z: livingZ - 0.2, w: 0.5, d: 1.2, h: 1.6, color: '#2c2723', tag: 'tv-stand' });
  root.add(box(0.06, 0.78, 1.1, material('#0d1014', { roughness: 0.35 }), [livingX + 2.05, 1.15, livingZ + 0.4]));

  // Bedroom mezzanine: bed, nightstand, dresser.
  const bedX = -2, bedZ = 8;
  const mezzFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), CONCRETE);
  mezzFloor.rotation.x = -Math.PI / 2;
  mezzFloor.position.set(0, MEZZANINE, 0);
  root.add(mezzFloor);
  colliders.push({ minX: -8, maxX: 8, minZ: 3, maxZ: 13, top: MEZZANINE + 0.04, y: MEZZANINE, tag: 'floor' });

  wall(-8, 3, 8, 3, wallMat, wallH, 'wall'); // mezzanine front railing wall
  wall(-8, 3, -8, 13, wallMat, wallH, 'wall');
  wall(8, 3, 8, 13, wallMat, wallH, 'wall');

  // Staircase up to mezzanine.
  const stairStartZ = -6;
  for (let i = 0; i < 10; i += 1) {
    const top = (CEILING / 10) * (i + 1);
    const z = stairStartZ - i * 0.34;
    root.add(box(2.8, 0.12, 0.5, material('#8a8378'), [2, top - 0.06, z]));
    colliders.push({ minX: 0.6, maxX: 3.4, minZ: z - 0.25, maxZ: z + 0.25, top, y: top, tag: 'stair' });
  }

  solid(root, colliders, { x: bedX, z: bedZ + 2, w: 1.8, d: 1.8, h: 0.5, color: '#2b2f38', tag: 'bed' });
  root.add(box(1.92, 0.22, 1.92, FRAME, [bedX, 0.28, bedZ + 2]));
  root.add(box(1.62, 0.20, 1.42, DUVET, [bedX, 0.66, bedZ + 1.76]));
  root.add(box(0.68, 0.16, 0.40, LINEN, [bedX - 0.34, 0.75, bedZ + 2.42]));
  root.add(box(0.68, 0.16, 0.40, LINEN, [bedX + 0.34, 0.75, bedZ + 2.42]));
  root.add(box(1.94, 0.92, 0.16, FRAME, [bedX, 0.92, bedZ + 2.82]));
  root.add(box(0.5, 0.9, 0.4, OAK, [bedX - 1.1, 0.45, bedZ + 1.8]));
  root.add(box(0.52, 0.06, 0.44, pbrMaterial('tile-matte', { color: 0x8f9aa0, roughness: 0.78 }), [bedX - 1.1, 0.96, bedZ + 1.8]));

  // Bathroom: toilet, sink, shower.
  const bathX = 4, bathZ = -2;
  solid(root, colliders, { x: bathX, z: bathZ, w: 0.6, d: 0.7, h: 0.78, color: '#e7ebed', tag: 'toilet' });
  root.add(box(0.6, 0.55, 0.22, PORCELAIN, [bathX, 0.92, bathZ + 0.14]));
  solid(root, colliders, { x: bathX + 1.2, z: bathZ + 0.2, w: 0.9, d: 0.45, h: 0.84, color: '#e7ebed', tag: 'bath-sink' });
  root.add(box(1.0, 0.08, 0.52, pbrMaterial('tile-matte', { color: 0x8f9aa0, roughness: 0.78 }), [bathX + 1.2, 0.9, bathZ + 0.2]));
  root.add(box(0.94, 0.9, 0.04, GLASS, [bathX + 1.2, 1.55, bathZ + 0.4]));
  solid(root, colliders, { x: bathX + 2.2, z: bathZ + 0.45, w: 0.9, d: 1.0, h: 0.12, color: '#dfe3e6', tag: 'shower-tray' });
  root.add(box(0.98, 0.06, 1.08, PORCELAIN, [bathX + 2.2, 0.14, bathZ + 0.45]));
  root.add(box(0.05, 1.75, 1.0, GLASS, [bathX + 1.75, 0.9, bathZ + 0.45]));

  // Windows on exterior wall.
  [-8, -2, 4, 10].forEach((x) => {
    root.add(box(2.2, 1.6, 0.08, GLASS, [x, 1.9, -17 + 0.06]));
  });

  // Lighting.
  const addLight = (x, z, color = '#ffe2b8') => {
    const light = new THREE.PointLight(color, 8, 10, 2);
    light.position.set(x, CEILING - 0.35, z);
    root.add(light);
  };
  addLight(-6, -2);
  addLight(2, 2);
  addLight(0, 8, '#ffe9c8');

  // Signage.
const sign = box(8, 1.6, 0.06, material('#f0a35e', { roughness: 0.2 }), [0, CEILING + 0.5, -17 - 0.4]);
sign.rotation.y = Math.PI;
const signBack = box(8, 1.6, 0.06, material('#0b0e14', { roughness: 0.9 }), [0, CEILING + 0.5, -17 - 0.46]);
signBack.rotation.y = Math.PI;
root.add(signBack);
root.add(sign);

  const anchors = [
    { id: 'kitchen', label: 'Kitchen', prompt: 'Stock the kitchen', x: -6, z: -2, radius: 1.8 },
    { id: 'living', label: 'Living room', prompt: 'Sit in the living room', x: 2, z: 2, radius: 1.8 },
    { id: 'bed', label: 'Bedroom', prompt: 'Set up the bed', x: -2, z: 10, radius: 1.8 },
    { id: 'bath', label: 'Bathroom', prompt: 'Use the bathroom', x: 4, z: -2, radius: 1.6 },
    { id: 'stairs', label: 'Mezzanine', prompt: 'Go up to the mezzanine', x: 2, z: -6, radius: 1.6 },
    { id: 'door', label: 'Street', prompt: 'Walk out to Meridian Avenue', x: 0, z: -15.5, radius: 1.8 },
  ];

  return {
    root,
    colliders,
    spawn: { x: 0, z: -15.5, heading: 0 },
    freeRoamSpawn: { x: 0, z: -15.5, heading: 0 },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -17, maxX: 17, minZ: -19, maxZ: 19 },
    homeAnchors: anchors,
    map: {
      roads: [{ from: { x: -30, z: -1 }, to: { x: 30, z: -1 }, width: 7 }],
      buildings: [{ x: 124, z: -61, w: 36, d: 46, label: 'East Lofts' }],
      zones: anchors.map((row) => ({ x: row.x, z: row.z, r: row.radius, label: row.label })),
    },
    doors: [], // The narrow leaf stays open against the jamb; the opening is walkable.
    doorExit: defineDoorExit({
      from: 'scene-east-lofts',
      to: 'scene-district',
      axis: 'z',
      direction: -1,
      z: -17,
      minX: -0.95,
      maxX: 0.95,
      spawn: { x: 124, z: -35.8, heading: Math.PI },
      event: 'venue-leave',
      label: 'Left East Lofts · Meridian Avenue',
    }),
  };
}

function solid(root, colliders, { x, z, w, d, h = 1, color = '#41352c', y = 0, tag = 'prop' }) {
  root.add(box(w, h, d, pbrMaterial('concrete-rough', { color: new THREE.Color(color), roughness: 0.85 }), [x, y + h / 2, z]));
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y, top: y + h, tag, maxY: y + h });
}
