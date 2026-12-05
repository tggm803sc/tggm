/**
 * Small, real scene assemblies built from the existing primitive/prop/terrain
 * libraries. They are groups, so they can be expanded, edited, saved to the
 * shared catalog as reusable templates and inserted into other projects.
 *
 * These are authored starter sets, not procedural city generators and not an
 * open-world engine.
 */
import * as THREE from 'three';
import { commit, newId, registerObject, setSelection } from '../core/state.js';
import { view } from '../core/scene.js';
import { createProp } from './primitives.js';
import { createTerrain, terrainHeightAt } from './terrain.js';
import { createLight } from './lights.js';

export const SCENE_TEMPLATES = [
  {
    id: 'streetCorner',
    label: 'Street Corner',
    hint: 'Flat ground, building, bench, car and practical lights',
  },
  {
    id: 'forestClearing',
    label: 'Forest Clearing',
    hint: 'Hillside, trees, rocks and a warm camp light',
  },
  {
    id: 'backstage',
    label: 'Backstage Set',
    hint: 'Stage deck, speakers, neon and spotlights',
  },
  {
    id: 'room',
    label: 'Room Shell',
    hint: 'Walls, floor, ambient fill and a window key',
  },
];

function placeProp(kind, options) {
  const prop = createProp(kind, options);
  return prop;
}

function streetCorner() {
  const group = new THREE.Group();
  group.name = 'Street Corner';
  const terrain = createTerrain({ name: 'Street Ground', size: 30, segments: 32, preset: 'flats', seed: 4, position: [0, 0, 0] });
  terrain.material.color?.set?.('#5d5b56');
  group.add(terrain);
  group.add(placeProp('building', { position: [-4.5, 0, -2.2], rotation: 0.25 }));
  group.add(placeProp('building', { position: [4.8, 0, -3.4], rotation: -0.5, scale: 0.82 }));
  group.add(placeProp('bench', { position: [0.8, 0, 2.2], rotation: -0.4 }));
  group.add(placeProp('car', { position: [2.2, 0, 4.4], rotation: 0.15 }));
  group.add(placeProp('lamp', { position: [-2.4, 0, 2.8] }));
  group.add(placeProp('lamp', { position: [4.2, 0, 1.2] }));
  const key = createLight('directional', { name: 'Street Key', position: [-6, 9, 5], intensity: 1.9 });
  group.add(key);
  return group;
}

function forestClearing() {
  const group = new THREE.Group();
  group.name = 'Forest Clearing';
  const terrain = createTerrain({ name: 'Forest Ground', size: 32, segments: 56, preset: 'hills', seed: 21, position: [0, 0, 0] });
  group.add(terrain);
  const at = (x, z) => terrainHeightAt(terrain, x, z) ?? 0;
  const treeSpots = [
    [-7, -5, 1.25],
    [-4.5, 3.5, 1.0],
    [5.5, -4.5, 1.15],
    [7.5, 2.5, 0.9],
    [1.5, -8, 1.1],
    [-8, 6, 0.85],
  ];
  treeSpots.forEach(([x, z, scale], index) => {
    group.add(placeProp('tree', { position: [x, at(x, z), z], rotation: index * 0.7, scale }));
  });
  [[-3, 0.45, 0.9], [3.8, -1.4, 0.7], [0.5, 4.2, 0.55], [6, 5.5, 0.6]].forEach(([x, scale, z]) => {
    group.add(placeProp('rock', { position: [x, at(x, z) + 0.1, z], rotation: x, scale }));
  });
  group.add(placeProp('plant', { position: [1.8, at(1.8, 1.2), 1.2] }));
  group.add(placeProp('crystal', { position: [-1.6, at(-1.6, -2.4), -2.4], scale: 0.55 }));
  const camp = createLight('point', { name: 'Camp Light', position: [0, at(0, 0) + 1.2, 0], intensity: 22, color: '#ffb46a', distance: 14 });
  group.add(camp);
  return group;
}

function backstage() {
  const group = new THREE.Group();
  group.name = 'Backstage Set';
  group.add(placeProp('stage', { position: [0, 0, 0] }));
  group.add(placeProp('speaker', { position: [-3.2, 0, 1.4], rotation: 0.3 }));
  group.add(placeProp('speaker', { position: [3.2, 0, 1.4], rotation: -0.3 }));
  group.add(placeProp('neon', { position: [-1.8, 1.6, -1.8] }));
  group.add(placeProp('drum', { position: [1.4, 0.3, -0.8] }));
  group.add(placeProp('microphone', { position: [0.2, 0.3, 0.9] }));
  const spot = createLight('spot', { name: 'Stage Spot', position: [0, 6.2, 3.2], intensity: 60, angle: Math.PI / 7, penumbra: 0.5, color: '#ffd9a0' });
  group.add(spot);
  const rim = createLight('point', { name: 'Stage Rim', position: [0, 2.6, -2.2], intensity: 18, color: '#ff4fa3', distance: 9 });
  group.add(rim);
  return group;
}

function room() {
  const group = new THREE.Group();
  group.name = 'Room Shell';
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.15, 12),
    new THREE.MeshStandardMaterial({ color: '#6d5a44', roughness: 0.82 }),
  );
  floorMesh.name = 'Floor';
  floorMesh.position.y = -0.075;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);
  const wallMaterial = new THREE.MeshStandardMaterial({ color: '#b7b0a2', roughness: 0.9 });
  const addWall = (name, geometry, position, rotation) => {
    const wall = new THREE.Mesh(geometry, wallMaterial.clone());
    wall.name = name;
    wall.position.fromArray(position);
    wall.rotation.y = rotation;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  };
  addWall('Back wall', new THREE.BoxGeometry(12, 4, 0.18), [0, 2, -6], 0);
  addWall('Side wall', new THREE.BoxGeometry(12, 4, 0.18), [-6, 2, 0], Math.PI / 2);
  addWall('Half wall', new THREE.BoxGeometry(5.5, 4, 0.18), [3.2, 2, 6], 0);
  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.8, 0.08),
    new THREE.MeshStandardMaterial({ color: '#d8e8ef', roughness: 0.15, metalness: 0.1, emissive: '#a8c8e0', emissiveIntensity: 0.3 }),
  );
  windowFrame.name = 'Window';
  windowFrame.position.set(-2.4, 2.4, -5.88);
  group.add(windowFrame);
  group.add(placeProp('bench', { position: [0.6, 0, 0.6], rotation: 0.2 }));
  group.add(placeProp('plant', { position: [-3.4, 0, -2.2] }));
  const key = createLight('directional', { name: 'Window Key', position: [-2.4, 4, 3.4], intensity: 1.7, color: '#dcefff' });
  group.add(key);
  const fill = createLight('ambient', { name: 'Room Fill', intensity: 0.6, color: '#c9d6e4' });
  group.add(fill);
  return group;
}

const BUILDERS = { streetCorner, forestClearing, backstage, room };

export function buildSceneTemplate(id) {
  const builder = BUILDERS[id];
  if (!builder) throw new Error(`Unknown scene template: ${id}`);
  const group = builder();
  group.userData.id = newId('template');
  group.userData.group = true;
  group.userData.collection = true;
  group.userData.template = id;
  group.position.set(view.controls?.target?.x || 0, 0, view.controls?.target?.z || 0);
  group.traverse((object) => {
    if (object !== group && (object.isMesh || object.isLight || object.userData?.terrain) && !object.userData.id) {
      object.userData.id = newId('node');
    }
  });
  return group;
}

export function insertSceneTemplate(id) {
  const group = buildSceneTemplate(id);
  view.world.add(group);
  registerObject(group);
  setSelection([group]);
  commit(`Insert ${group.name} template`);
  return group;
}
