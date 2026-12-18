/**
 * TGG Interior Reality — venue interiors.
 *
 * Walkable interiors for the Midtown venue types that previously had only a
 * storefront: recording studios, businesses, restaurants and entertainment
 * venues. Each interior reuses the PBR families from reality/pbr-materials.js
 * (studio foam panels, restaurant leather booths, business glass partitions,
 * entertainment neon and stage wood) so every venue reads as its own place
 * without downloading unique art.
 *
 * Geometry-only, collider-bearing, door-exit wired: the session owns the
 * activity, this module owns the room.
 */
import * as THREE from 'three';
import { box, material, signBoard } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { pbrMaterial } from '../reality/pbr-materials.js';

const CEILING = 3.4;
const WALL = 0.3;

/** Shared shell: four walls, floor, ceiling, and a south-wall door opening. */
function shell(root, colliders, w, d, wallMat, floorMat, ceilingMat) {
  const hw = w / 2;
  const hd = d / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilingMat);
  ceiling.rotation.x = -Math.PI / 2;
  ceiling.position.y = CEILING;
  root.add(ceiling);

  solid(root, colliders, w, CEILING, WALL, wallMat, [0, CEILING / 2, -hd], 'wall-north');
  const DOOR_HALF = 1.4;
  const jambW = hw - DOOR_HALF;
  solid(root, colliders, jambW, CEILING, WALL, wallMat, [-DOOR_HALF - jambW / 2, CEILING / 2, hd], 'wall-south-left');
  solid(root, colliders, jambW, CEILING, WALL, wallMat, [DOOR_HALF + jambW / 2, CEILING / 2, hd], 'wall-south-right');
  solid(root, colliders, WALL, CEILING, d, wallMat, [-hw, CEILING / 2, 0], 'wall-west');
  solid(root, colliders, WALL, CEILING, d, wallMat, [hw, CEILING / 2, 0], 'wall-east');
}

function solid(root, colliders, w, h, d, mat, [x, y, z], tag) {
  const mesh = box(w, h, d, mat, [x, y, z]);
  root.add(mesh);
  if (tag) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y, top: y + h, tag, maxY: y + h });
  }
  return mesh;
}

/** Recording studio interior: vocal booth, acoustic foam, mixing desk, mic. */
export function buildRecordingStudio({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'venue-recording-studio';
  const colliders = [];
  const wallMat = pbrMaterial('plaster-rough', { color: 0x1a1a1a, roughness: 0.95 });
  const floorMat = pbrMaterial('carpet', { color: 0x2b1a1a, roughness: 1 });
  const ceilingMat = pbrMaterial('plaster', { color: 0x2a2a2a, roughness: 0.9 });
  shell(root, colliders, 12, 10, wallMat, floorMat, ceilingMat);

  // Vocal booth in the north-east corner: glass front, acoustic foam inside.
  const boothX = 4.2, boothZ = -3.8;
  solid(root, colliders, 2.6, CEILING, 0.12, wallMat, [boothX + 1.3, CEILING / 2, boothZ], 'booth-wall-east');
  solid(root, colliders, 0.12, CEILING, 2.6, wallMat, [boothX, CEILING / 2, boothZ + 1.3], 'booth-wall-north');
  root.add(box(2.3, CEILING - 0.6, 0.08, pbrMaterial('glass-mirror'), [boothX + 1.15, CEILING / 2, boothZ]));
  root.add(box(0.08, CEILING - 0.6, 2.3, pbrMaterial('glass-mirror'), [boothX, CEILING / 2, boothZ + 1.15]));
  for (let i = 0; i < 6; i += 1) {
    root.add(box(0.55, 0.55, 0.04, pbrMaterial('acoustic-foam'), [boothX + 0.4 + (i % 2) * 1.1, 1.6, boothZ + 0.4 + Math.floor(i / 2) * 1.1]));
  }

  // Mixing desk along the south wall.
  const deskX = 0, deskZ = 3.4;
  solid(root, colliders, 4.0, 0.9, 0.7, pbrMaterial('oak-dark'), [deskX, 0.45, deskZ], 'mixing-desk');
  root.add(box(4.2, 0.05, 0.75, pbrMaterial('steel-dark'), [deskX, 0.92, deskZ]));
  // Mixing console surface with faders.
  for (let i = 0; i < 8; i += 1) {
    root.add(box(0.35, 0.12, 0.06, material('#1a1a1a'), [deskX - 1.5 + i * 0.45, 1.05, deskZ + 0.3]));
  }
  // Studio monitors.
  root.add(box(0.45, 0.35, 0.3, material('#2a2a2a'), [deskX - 1.6, 1.15, deskZ + 0.4]));
  root.add(box(0.45, 0.35, 0.3, material('#2a2a2a'), [deskX + 1.6, 1.15, deskZ + 0.4]));

  // Microphone on a stand in front of the booth.
  root.add(box(0.04, 0.9, 0.04, material('#2a2a2a'), [-1.2, 1.35, -0.4]));
  root.add(box(0.1, 0.04, 0.14, pbrMaterial('neon-glass'), [-1.15, 1.75, -0.3]));
  root.add(box(0.16, 0.12, 0.02, material('#dfe6e9'), [-1.18, 1.75, -0.38]));

  // Accent: neon sign above the door.
  const studioSign = signBoard('STUDIO\\nB', { width: 3.2, height: 1.0, color: '#7cf6c9', background: '#1a1a1a' });
  studioSign.position.set(0, CEILING - 0.4, 4.9);
  root.add(studioSign);

  return {
    root,
    colliders,
    spawn: { x: 0, z: -4, heading: 0 },
    freeRoamSpawn: { x: 0, z: -4, heading: 0 },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -7, maxX: 7, minZ: -6, maxZ: 6 },
    venue: { id: 'recording-studio', kind: 'studio', label: 'Recording Studio' },
  };
}

/** Business interior: reception desk, glass partition, office chairs. */
export function buildBusinessInterior({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'venue-business';
  const colliders = [];
  const wallMat = pbrMaterial('plaster', { color: 0xe6e2d9, roughness: 0.88 });
  const floorMat = pbrMaterial('carpet', { color: 0x4a4a5a, roughness: 1 });
  const ceilingMat = pbrMaterial('plaster', { color: 0xeaeaea, roughness: 0.9 });
  shell(root, colliders, 14, 12, wallMat, floorMat, ceilingMat);

  // Reception desk at the south wall.
  const deskX = 0, deskZ = 4.6;
  solid(root, colliders, 3.6, 1.1, 0.8, pbrMaterial('oak-light'), [deskX, 0.55, deskZ], 'reception-desk');
  root.add(box(3.8, 0.06, 0.84, pbrMaterial('glass-mirror'), [deskX, 1.12, deskZ]));
  root.add(box(2.0, 0.04, 0.34, material('#efe6d2'), [deskX - 0.7, 1.16, deskZ + 0.2]));
  // Glass partition behind reception.
  solid(root, colliders, 4.0, CEILING * 0.7, 0.08, pbrMaterial('glass-tinted'), [0, CEILING * 0.35, 2.6], 'glass-partition');

  // Waiting chairs.
  for (let i = 0; i < 4; i += 1) {
    root.add(box(0.6, 0.45, 0.6, pbrMaterial('leather'), [-4.2 + i * 0.9, 0.22, -1.4]));
    root.add(box(0.5, 0.8, 0.5, pbrMaterial('steel-dark'), [-4.2 + i * 0.9, 0.62, -1.0]));
  }

  // Office door on the west wall.
  root.add(box(0.9, 2.2, 0.08, pbrMaterial('oak-dark'), [-6.6, 1.1, -1.0]));
  root.add(box(0.14, 2.4, 0.14, pbrMaterial('steel-dark'), [-6.15, 1.2, -1.0]));

  return {
    root,
    colliders,
    spawn: { x: 0, z: -5, heading: 0 },
    freeRoamSpawn: { x: 0, z: -5, heading: 0 },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -8, maxX: 8, minZ: -7, maxZ: 7 },
    venue: { id: 'business', kind: 'business', label: 'Business Office' },
  };
}

/** Restaurant interior: booths, tables, counter, kitchen pass. */
export function buildRestaurantInterior({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'venue-restaurant';
  const colliders = [];
  const wallMat = pbrMaterial('brick-painted', { color: 0xc8c0b4, roughness: 0.9 });
  const floorMat = pbrMaterial('tile-matte', { color: 0x8f9aa0, roughness: 0.78 });
  const ceilingMat = pbrMaterial('plaster', { color: 0xeaeaea, roughness: 0.9 });
  shell(root, colliders, 16, 14, wallMat, floorMat, ceilingMat);

  // Booths along the north wall.
  for (let i = 0; i < 3; i += 1) {
    const bx = -6 + i * 6;
    solid(root, colliders, 4.2, 0.9, 0.9, pbrMaterial('leather-worn'), [bx, 0.45, -6.1], 'booth');
    root.add(box(4.4, 0.9, 0.06, pbrMaterial('leather-worn'), [bx, 0.92, -6.6]));
    solid(root, colliders, 3.6, 0.45, 0.7, pbrMaterial('oak-dark'), [bx, 0.75, -5.2], 'table');
  }

  // Counter along the west wall.
  solid(root, colliders, 0.9, 1.1, 8.0, pbrMaterial('oak-dark'), [-7.4, 0.55, 0], 'counter');
  root.add(box(0.94, 0.06, 8.4, pbrMaterial('tile-matte', { color: 0x8f9aa0 }), [-7.4, 1.12, 0]));
  // Stools.
  for (let i = 0; i < 3; i += 1) {
    root.add(box(0.34, 0.9, 0.34, pbrMaterial('steel-dark'), [-6.6, 0.45, -3 + i * 3]));
    root.add(box(0.5, 0.04, 0.5, pbrMaterial('leather'), [-6.6, 0.94, -3 + i * 3]));
  }

  // Kitchen pass window on the east wall.
  root.add(box(2.4, 1.6, 0.08, pbrMaterial('steel-dark'), [7.4, 1.3, 2.0]));

  return {
    root,
    colliders,
    spawn: { x: 0, z: -6, heading: 0 },
    freeRoamSpawn: { x: 0, z: -6, heading: 0 },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -9, maxX: 9, minZ: -8, maxZ: 8 },
    venue: { id: 'restaurant', kind: 'restaurant', label: 'Restaurant' },
  };
}

/** Entertainment venue interior: stage, curtain, neon, sound panel. */
export function buildEntertainmentInterior({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'venue-entertainment';
  const colliders = [];
  const wallMat = pbrMaterial('plaster-rough', { color: 0x141414, roughness: 0.95 });
  const floorMat = pbrMaterial('stage-wood', { color: 0x6b4a30, roughness: 0.9 });
  const ceilingMat = pbrMaterial('plaster', { color: 0x1a1a1a, roughness: 0.9 });
  shell(root, colliders, 18, 14, wallMat, floorMat, ceilingMat);

  // Stage at the north end.
  const stageZ = -5.6;
  solid(root, colliders, 12, 0.9, 3.0, pbrMaterial('stage-wood'), [0, 0.45, stageZ], 'stage');
  root.add(box(12, 0.06, 3.2, pbrMaterial('stage-curtain'), [0, 1.0, stageZ - 1.6]));

  // Neon sign above stage.
  const neonSign = signBoard('LIVE\\nTONIGHT', { width: 5.0, height: 1.2, color: '#ffd700', background: '#0a0a0a' });
  neonSign.position.set(0, CEILING - 0.5, -6.5);
  root.add(neonSign);

  // Sound panels on side walls.
  for (let i = 0; i < 4; i += 1) {
    root.add(box(1.1, 1.1, 0.06, pbrMaterial('sound-panel'), [-8.4, 1.8, -4 + i * 2.6]));
    root.add(box(1.1, 1.1, 0.06, pbrMaterial('sound-panel'), [8.4, 1.8, -4 + i * 2.6]));
  }

  // Audience chairs.
  for (let i = 0; i < 6; i += 1) {
    root.add(box(0.5, 0.45, 0.5, pbrMaterial('fabric'), [-6.5 + i * 1.8, 0.22, 2.0]));
  }

  return {
    root,
    colliders,
    spawn: { x: 0, z: 4, heading: Math.PI },
    freeRoamSpawn: { x: 0, z: 4, heading: Math.PI },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -10, maxX: 10, minZ: -8, maxZ: 8 },
    venue: { id: 'entertainment', kind: 'entertainment', label: 'Entertainment Venue' },
  };
}

/** Registry of venue builders by kind. */
export const VENUE_BUILDERS = {
  studio: buildRecordingStudio,
  business: buildBusinessInterior,
  restaurant: buildRestaurantInterior,
  entertainment: buildEntertainmentInterior,
};

export const VENUE_KINDS = Object.keys(VENUE_BUILDERS);
