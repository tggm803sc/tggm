/**
 * West Annex — warehouse interior.
 *
 * Single-storey warehouse: high ceiling, loading dock doors, pallet racks,
 * workbench and office mezzanine. Industrial but walkable.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { pbrMaterial } from '../reality/pbr-materials.js';

const CEILING = 6.5;
const MEZZANINE = CEILING - 1.2;

const CONCRETE = pbrMaterial('concrete-rough', { roughness: 0.82 });
const STEEL = pbrMaterial('steel-dark', { metalness: 0.7, roughness: 0.35 });
const IRON = pbrMaterial('iron-cast', { roughness: 0.8 });
const PLY = pbrMaterial('plywood', { roughness: 0.88 });
const GALV = pbrMaterial('steel', { metalness: 0.6, roughness: 0.45 });
const OAK = pbrMaterial('oak-dark', { roughness: 0.84 });
const FABRIC = pbrMaterial('fabric', { roughness: 1.0 });

export function buildWestAnnex({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-west-annex';
  const colliders = [];

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 48), CONCRETE);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  root.add(floor);

  const thick = 0.3;
  const wallH = CEILING;
  const plaster = pbrMaterial('plaster', { color: 0xe4e1d8, roughness: 0.88 });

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

  wall(-22, -24, -0.95, -24, IRON, wallH, 'wall');
  wall(0.95, -24, 22, -24, IRON, wallH, 'wall');
  wall(-22, 24, 22, 24, plaster, wallH, 'wall');
  wall(-22, -24, -22, 24, plaster, wallH, 'wall');
  wall(22, -24, 22, 24, plaster, wallH, 'wall');

  // Loading dock doors on south wall (two bays).
  [-9, 9].forEach((cx) => {
    wall(cx - 1.6, -24, cx + 1.6, -24, IRON, wallH, 'wall');
    root.add(box(3.4, 3.2, 0.06, STEEL, [cx, 1.6, -24 + 0.04]));
    root.add(box(0.08, 3.2, 0.3, STEEL, [cx - 1.66, 1.6, -24 + 0.15]));
    root.add(box(0.08, 3.2, 0.3, STEEL, [cx + 1.66, 1.6, -24 + 0.15]));
  });

  // Pallet racks along east wall.
  [14, 6, -2].forEach((z) => {
    solid(root, colliders, { x: 18, z, w: 1.0, d: 2.6, h: 4.2, color: '#4a4f55', tag: 'rack' });
    root.add(box(1.1, 4.4, 2.8, STEEL, [18, 2.2, z]));
    root.add(box(0.9, 0.12, 2.6, PLY, [18, 1.1, z]));
    root.add(box(0.9, 0.12, 2.6, PLY, [18, 2.3, z]));
    root.add(box(0.9, 0.12, 2.6, PLY, [18, 3.5, z]));
  });

  // Workbench + vice (centre floor).
  solid(root, colliders, { x: -6, z: -4, w: 2.4, d: 0.9, h: 0.9, color: '#3b322c', tag: 'workbench' });
  root.add(box(2.52, 0.06, 1.02, OAK, [-6, 0.93, -4]));
  root.add(box(0.06, 0.72, 0.06, STEEL, [-5.2, 1.29, -4 + 0.3]));
  root.add(box(0.06, 0.72, 0.06, STEEL, [-5.2, 1.29, -4 - 0.3]));

  // Office mezzanine (north-west corner).
  const mezzW = 12, mezzD = 10;
  const mezzFloor = new THREE.Mesh(new THREE.PlaneGeometry(mezzW, mezzD), PLY);
  mezzFloor.rotation.x = -Math.PI / 2;
  mezzFloor.position.set(-9, MEZZANINE, 8);
  root.add(mezzFloor);

  wall(-15, 3, -3, 3, plaster, wallH, 'wall');
  wall(-15, 3, -15, 13, plaster, wallH, 'wall');
  wall(-3, 3, -3, 13, plaster, wallH, 'wall');

  // Staircase up to mezzanine.
  const stairStartZ = -6;
  for (let i = 0; i < 12; i += 1) {
    const top = (CEILING / 12) * (i + 1);
    const z = stairStartZ - i * 0.34;
    root.add(box(2.6, 0.14, 0.5, material('#8a8378'), [-2, top - 0.07, z]));
    colliders.push({ minX: -3.3, maxX: -0.7, minZ: z - 0.25, maxZ: z + 0.25, top, y: top, tag: 'stair' });
  }

  // Office desk + chair on mezzanine.
  solid(root, colliders, { x: -8, z: 6, w: 1.6, d: 0.8, h: 0.78, color: '#41352c', tag: 'office-desk' });
  root.add(box(1.72, 0.06, 0.92, OAK, [-8, 0.84, 6]));
  root.add(box(0.6, 1.45, 0.55, FABRIC, [-7.1, 0.75, 6 + 0.5]));
  root.add(box(0.58, 0.04, 0.53, material('#2c2723', { roughness: 0.6 }), [-7.1, 1.43, 6 + 0.5]));

  // Lighting: high-bay industrial.
  const addLight = (x, z, color = '#f0f0e8') => {
    const light = new THREE.PointLight(color, 12, 14, 2);
    light.position.set(x, CEILING - 0.5, z);
    root.add(light);
  };
  addLight(-10, -12);
  addLight(10, -12);
  addLight(-10, 12);
  addLight(10, 12);
  addLight(-8, 10, '#ffe9c8');

  const sign = box(10, 2.2, 0.06, material('#8fb6c9', { roughness: 0.2 }), [0, CEILING + 0.6, -24 - 0.4]);
sign.rotation.y = Math.PI;
const signBack = box(10, 2.2, 0.06, material('#0b0e14', { roughness: 0.9 }), [0, CEILING + 0.6, -24 - 0.46]);
signBack.rotation.y = Math.PI;
root.add(signBack);
root.add(sign);

  const anchors = [
    { id: 'dock-a', label: 'Loading dock A', prompt: 'Open dock door A', x: -9, z: -23, radius: 2.0 },
    { id: 'dock-b', label: 'Loading dock B', prompt: 'Open dock door B', x: 9, z: -23, radius: 2.0 },
    { id: 'rack', label: 'Pallet racks', prompt: 'Check the pallet racks', x: 18, z: 6, radius: 2.2 },
    { id: 'bench', label: 'Workbench', prompt: 'Use the workbench', x: -6, z: -4, radius: 1.8 },
    { id: 'mezzanine', label: 'Office mezzanine', prompt: 'Go up to the office', x: -3, z: -6, radius: 1.6 },
    { id: 'door', label: 'Street', prompt: 'Walk out to Meridian Avenue', x: 0, z: -22.5, radius: 1.8 },
  ];

  return {
    root,
    colliders,
    spawn: { x: 0, z: -22.5, heading: 0 },
    freeRoamSpawn: { x: 0, z: -22.5, heading: 0 },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -23, maxX: 23, minZ: -25, maxZ: 25 },
    homeAnchors: anchors,
    map: {
      roads: [{ from: { x: -30, z: -1 }, to: { x: 30, z: -1 }, width: 7 }],
      buildings: [{ x: -124, z: 105, w: 36, d: 46, label: 'West Annex' }],
      zones: anchors.map((row) => ({ x: row.x, z: row.z, r: row.radius, label: row.label })),
    },
    doors: [],
    doorExit: defineDoorExit({
      from: 'scene-west-annex',
      to: 'scene-district',
      axis: 'z',
      direction: -1,
      z: -24,
      minX: -0.95,
      maxX: 0.95,
      spawn: { x: -124, z: 130.2, heading: Math.PI },
      event: 'venue-leave',
      label: 'Left West Annex · Meridian Avenue',
    }),
  };
}

function solid(root, colliders, { x, z, w, d, h = 1, color = '#41352c', y = 0, tag = 'prop' }) {
  root.add(box(w, h, d, pbrMaterial('concrete-rough', { color: new THREE.Color(color), roughness: 0.85 }), [x, y + h / 2, z]));
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y, top: y + h, tag, maxY: y + h });
}
