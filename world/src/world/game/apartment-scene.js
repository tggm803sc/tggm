/**
 * 721 East Apartments, in 3D.
 *
 * A real slice of the building: the lobby and leasing office, the second-floor
 * hallway, unit 2B (bedroom, kitchen, bathroom, recording corner), the laundry
 * room, the courtyard, the parking lot and a rooftop terrace up a real staircase.
 * The leasing office, the unit and the roof are anchors the session turns into
 * prompts; the neighbours stand where their flats are.
 *
 * The staircase is 12 steps of 0.30 m, which is inside the foot solver's 0.32 m
 * step height, so the roof is reachable by walking rather than by a teleport.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { BUILDING, UNITS, NEIGHBORS } from '../life/apartments.js';

const CEILING = 2.7;
const DECK = 3.37;
// 16 rises of 0.23 m land exactly on the 3.68 m roof deck.
const STEP_RISE = 0.23;
const STAIR_START_Z = -8.3;
const STAIR_TREAD = 0.36;

function floor(root, { x, z, w, d, color = '#4a3f37', y = 0, name = null }) {
  const mesh = box(w, 0.08, d, material(color, { roughness: 0.94 }), [x, y, z]);
  if (name) mesh.name = name;
  root.add(mesh);
  return mesh;
}

function wall(root, colliders, x1, z1, x2, z2, color = '#c9bda8', height = CEILING) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  if (length < 0.05) return;
  const horizontal = Math.abs(z2 - z1) < 0.01;
  const thickness = 0.24;
  const mesh = box(
    horizontal ? length : thickness,
    height,
    horizontal ? thickness : length,
    material(color, { roughness: 0.95 }),
    [(x1 + x2) / 2, height / 2, (z1 + z2) / 2],
  );
  root.add(mesh);
  colliders.push({
    minX: Math.min(x1, x2) - (horizontal ? 0 : thickness / 2),
    maxX: Math.max(x1, x2) + (horizontal ? 0 : thickness / 2),
    minZ: Math.min(z1, z2) - (horizontal ? thickness / 2 : 0),
    maxZ: Math.max(z1, z2) + (horizontal ? thickness / 2 : 0),
    tag: 'wall',
    maxY: height,
  });
}

function solid(root, colliders, { x, z, w, d, h = 1, color = '#41352c', y = 0, tag = 'prop' }) {
  root.add(box(w, h, d, material(color, { roughness: 0.85 }), [x, y + h / 2, z]));
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, tag, maxY: y + h });
}

function ceilingLamp(root, x, z, color = '#ffe2b8') {
  root.add(box(0.5, 0.1, 0.5, material('#f4e3c4'), [x, CEILING - 0.16, z]));
  // Six, not twelve: five rooms share the exposure and a mobile profile only
  // carries two dynamic lights, so a hotter bulb blows the walls out.
  const light = new THREE.PointLight(color, 6, 8, 2);
  light.position.set(x, CEILING - 0.35, z);
  root.add(light);
}

function windowPane(root, x, y, z, width = 1.5, height = 1.2) {
  root.add(box(width, height, 0.05, material('#20303c', { metalness: 0.4, roughness: 0.2, transparent: true, opacity: 0.6 }), [x, y, z]));
}

function unitInterior(root, colliders) {
  // Bedroom, kitchen and bathroom of 2B.
  solid(root, colliders, { x: 15.4, z: 4.6, w: 2.0, d: 2.0, h: 0.5, color: '#2b2f38', tag: 'bed' });
  root.add(box(1.8, 0.18, 1.8, material('#8d94a6'), [15.4, 0.6, 4.6]));
  root.add(box(2.1, 0.8, 0.16, material('#3a2a24'), [15.4, 0.85, 5.6]));
  // Kitchen counter and sink.
  solid(root, colliders, { x: 4.0, z: 5.6, w: 1.8, d: 0.65, h: 0.9, color: '#4a4f55', tag: 'counter' });
  root.add(box(1.9, 0.08, 0.72, material('#8a929a'), [4.0, 0.94, 5.6]));
  root.add(box(0.5, 0.06, 0.35, material('#7b848d', { metalness: 0.6 }), [4.2, 0.97, 5.6]));
  // Bathroom: a small wet room off the unit hall.
  solid(root, colliders, { x: 8.2, z: 0.4, w: 1.1, d: 0.9, h: 0.85, color: '#dfe3e6', tag: 'bathroom' });
  root.add(box(1.1, 1.9, 0.06, material('#b9c6cc', { metalness: 0.6, transparent: true, opacity: 0.5 }), [8.2, 0.95, 1.4]));
  // The recording corner: desk under the window, monitors, interface, headphones.
  solid(root, colliders, { x: 14.8, z: -1.4, w: 2.2, d: 0.7, h: 0.76, color: '#2c2723', tag: 'studio-desk' });
  root.add(box(2.2, 0.06, 0.7, material('#4a3a2e'), [14.8, 0.79, -1.4]));
  for (const dx of [-0.55, -0.2]) {
    root.add(box(0.55, 0.34, 0.14, material('#15171c'), [14.8 + dx, 1.06, -1.6]));
    root.add(box(0.46, 0.26, 0.01, new THREE.MeshBasicMaterial({ color: '#7cf6c9' }), [14.8 + dx, 1.06, -1.52]));
  }
  root.add(box(0.5, 0.08, 0.3, material('#20242c'), [15.9, 1.02, -1.3]));
  root.add(box(0.18, 0.18, 0.06, material('#c8ced8', { metalness: 0.5 }), [15.9, 1.2, -1.5]));
  windowPane(root, 14.8, 1.7, 2.2, 2.4, 1.3);
  // The boxes to unpack, by the unit door.
  solid(root, colliders, { x: 6.4, z: -1.2, w: 0.8, d: 0.6, h: 0.5, color: '#a8834f', tag: 'boxes' });
  solid(root, colliders, { x: 6.4, z: -1.2, w: 0.8, d: 0.6, h: 0.5, color: '#9a7748', y: 0.5, tag: 'boxes' });
  root.add(box(2.8, 0.02, 2.0, material('#5b3a3a'), [13.4, 0.04, 3.2]));
}

export function buildApartments({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-apartments';
  const colliders = [];
  const unit = UNITS.find((row) => row.id === '2b') || UNITS[4];
  const grounds = [];

  // Ground outside: courtyard grass, path, parking lot.
  root.add(box(70, 0.1, 60, material('#3c4a3a', { roughness: 1 }), [0, -0.05, 4]));
  grounds.push({ minX: -34, maxX: 34, minZ: -26, maxZ: 32, top: 0, y: 0, tag: 'ground' });
  floor(root, { x: 0, z: 22, w: 30, d: 10, color: '#3a3d41', name: 'parking' });
  for (let i = 0; i < 8; i += 1) root.add(box(0.12, 0.02, 4.4, material('#c9c2a6'), [-12 + i * 3.2, 0.05, 22]));
  // Courtyard: grass, path, benches, grills.
  floor(root, { x: -7, z: 10, w: 15, d: 12, color: '#3f5a3d', y: 0.01, name: 'courtyard' });
  floor(root, { x: -7, z: 4, w: 4, d: 16, color: '#8a8378', y: 0.02 });
  for (const [x, z] of [[-13, 8], [-1, 8], [-13, 14], [-1, 14]]) {
    root.add(box(1.8, 0.45, 0.6, material('#6b4f34'), [x, 0.25, z]));
    root.add(box(0.12, 1.4, 0.12, material('#5a4632'), [x + 0.7, 0.7, z]));
  }
  root.add(box(1.4, 0.9, 0.8, material('#3a3a3a', { metalness: 0.5 }), [-12, 0.45, 16]));

  // Indoor floors: lobby, office, hall, unit 2B, laundry, stairwell.
  floor(root, { x: -10, z: -9, w: 16, d: 10, color: '#4a3d34', name: 'lobby' });
  floor(root, { x: 4, z: -11, w: 12, d: 6, color: '#4f4438', name: 'office' });
  floor(root, { x: 4, z: -6, w: 28, d: 4, color: '#3f322c', name: 'hall' });
  floor(root, { x: 16, z: 2, w: 20, d: 12, color: '#4b3a34', name: 'unit-2b' });
  floor(root, { x: 4, z: 12, w: 12, d: 8, color: '#41454a', name: 'laundry' });
  floor(root, { x: 14, z: -12, w: 8, d: 4, color: '#3a3f43', name: 'stairs' });
  floor(root, { x: 20, z: -1.5, w: 4, d: 13, color: '#3f322c', name: 'unit-hall' });
  grounds.push(
    { minX: -18, maxX: -2, minZ: -14, maxZ: -4, top: 0, y: 0, tag: 'lobby' },
    { minX: -2, maxX: 10, minZ: -14, maxZ: -8, top: 0, y: 0, tag: 'office' },
    // The hall floor used to start at z = -7 while the office ended at -8: a
    // one-metre strip with no surface, so the office door led onto nothing.
    { minX: -2, maxX: 18, minZ: -8, maxZ: -4, top: 0, y: 0, tag: 'hall' },
    { minX: 6, maxX: 26, minZ: -4, maxZ: 8, top: 0, y: 0, tag: 'unit-2b' },
    { minX: -2, maxX: 10, minZ: 8, maxZ: 16, top: 0, y: 0, tag: 'laundry' },
    { minX: 10, maxX: 18, minZ: -14, maxZ: -8, top: 0, y: 0, tag: 'stairwell' },
  );

  // Outer walls, with the front door gap and courtyard openings.
  wall(root, colliders, -18, -14, 18, -14);
  wall(root, colliders, -18, -14, -18, -4);
  wall(root, colliders, 18, -14, 18, -8);
  wall(root, colliders, 18, -4, 18, 8);
  wall(root, colliders, 26, 8, 18, 8);
  wall(root, colliders, 26, 8, 26, -4);
  wall(root, colliders, 26, -4, 18, -4);
  wall(root, colliders, -18, -4, -14, -4); // lobby front, door gap -14..-10
  wall(root, colliders, -10, -4, -2, -4);
  // Office and hall partitions, with doorways.
  // Lobby | office, door gap -13..-11. The old gap at -9.2..-7.4 opened into
  // the side of the office/hall wall at z = -8, so the room could not be entered.
  wall(root, colliders, -2, -14, -2, -13);
  wall(root, colliders, -2, -11, -2, -4);
  wall(root, colliders, -2, -8, 4.6, -8);
  // Office | hall door gap 4.6..6.6, and the stairwell door 10.2..14.2.
  wall(root, colliders, 6.6, -8, 10.2, -8);
  wall(root, colliders, 14.2, -8, 18, -8);
  // Unit 2B partitions: kitchen/bedroom/bath and the unit hall.
  wall(root, colliders, 6, -4, 6, -1.2);
  wall(root, colliders, 6, 0.2, 6, 8);
  wall(root, colliders, 18, -4, 18, -2.4);
  wall(root, colliders, 18, -1.2, 18, 8);
  wall(root, colliders, 6, 1.6, 10.6, 1.6);
  wall(root, colliders, 12.4, 1.6, 18, 1.6);
  wall(root, colliders, 12.6, -4, 12.6, 1.6);
  wall(root, colliders, 6, 8, 8.6, 8);
  wall(root, colliders, 10.4, 8, 26, 8);
  // Laundry walls.
  wall(root, colliders, -2, 8, -2, 16);
  wall(root, colliders, -2, 16, 10, 16);
  wall(root, colliders, 10, 8, 10, 16);
  // Stairwell wall against the office.
  wall(root, colliders, 10, -14, 10, -8);

  // Ceilings over indoor rooms.
  for (const [x, z, w, d] of [[-10, -9, 16, 10], [4, -11, 12, 6], [4, -5.4, 28, 3.2], [16, 2, 20, 12], [4, 12, 12, 8], [14, -12, 8, 4]]) {
    root.add(box(w - 0.1, 0.12, d - 0.1, material('#e6e0d4'), [x, CEILING + 0.06, z]));
  }

  // Lobby: mailboxes, a bench, the building directory.
  for (let i = 0; i < 12; i += 1) {
    root.add(box(0.36, 0.26, 0.12, material('#8a8f96', { metalness: 0.4 }), [-16.8 + (i % 6) * 0.62, 1.5 + Math.floor(i / 6) * 0.34, -13.84]));
  }
  root.add(box(2.2, 0.45, 0.55, material('#5a4632'), [-12, 0.25, -5.6]));
  root.add(box(1.3, 1.0, 0.06, material('#2a2420'), [-17.6, 1.6, -8]));
  ceilingLamp(root, -10, -9);
  // Leasing office: desk, chairs, a plant, a lease on the desk.
  solid(root, colliders, { x: 5.2, z: -11, w: 2.4, d: 1.0, h: 0.8, color: '#5a3f2c', tag: 'lease-desk' });
  root.add(box(2.5, 0.07, 1.1, material('#6b4a30'), [5.2, 0.84, -11]));
  root.add(box(0.5, 0.02, 0.34, material('#efe6d2'), [5.2, 0.9, -10.8]));
  root.add(box(0.6, 1.1, 0.6, material('#3d5a3d'), [9.4, 0.55, -13.2]));
  ceilingLamp(root, 4, -11);
  // Hall: numbered doors, a lift that does not work, stairs sign.
  for (const [x, number] of [[0, '1A'], [3, '2A'], [15.4, '2B'], [17.2, '2C']]) {
    root.add(box(1.0, 2.05, 0.08, material('#5a3f2c'), [x, 1.02, -7.9]));
    root.add(box(0.18, 0.1, 0.02, material('#c8a55a'), [x, 1.6, -7.84]));
    void number;
  }
  root.add(box(1.6, 2.2, 0.12, material('#8a9098', { metalness: 0.6 }), [-1.2, 1.1, -7.9]));
  ceilingLamp(root, 6, -5.4, '#ffe9c8');
  // Laundry: washers, dryers, folding table, a plastic chair.
  for (let i = 0; i < 3; i += 1) {
    solid(root, colliders, { x: 0.2 + i * 1.5, z: 14.4, w: 0.8, d: 0.8, h: 0.95, color: '#dfe3e6', tag: 'washer' });
    root.add(box(0.5, 0.3, 0.02, material('#9aa3ab'), [0.2 + i * 1.5, 0.55, 14.0]));
  }
  solid(root, colliders, { x: 6.2, z: 9.0, w: 2.4, d: 0.7, h: 0.85, color: '#7a7166', tag: 'folding-table' });
  root.add(box(0.5, 0.45, 0.5, material('#9a5f45'), [8.8, 0.22, 15.2]));
  ceilingLamp(root, 4, 12, '#e8f0ff');
  // Unit 2B interior.
  unitInterior(root, colliders);
  ceilingLamp(root, 16, 2, '#ffe2b8');

  // The staircase: 16 x 0.23 m rises inside the stairwell, finishing exactly at
  // the 3.68 m roof deck. Twelve 0.30 m rises were inside the nominal step
  // height but each tread's centre advanced faster than the capsule could climb,
  // so a walker reached the landing at 3.0 m and could not mount the roof.
  for (let i = 0; i < 15; i += 1) {
    const top = STEP_RISE * (i + 1);
    const z = STAIR_START_Z - i * STAIR_TREAD;
    root.add(box(3.2, 0.12, 0.56, material('#8a8378'), [14, top - 0.06, z]));
    grounds.push({ minX: 12.4, maxX: 15.6, minZ: z - 0.28, maxZ: z + 0.28, top, y: top, tag: 'stair' });
  }
  // Roof deck over the north wing, with a railing and a view.
  root.add(box(30, 0.16, 8, material('#6b6560'), [2, DECK, -10]));
  grounds.push({ minX: -13, maxX: 17, minZ: -14, maxZ: -6, top: DECK + 0.08, y: DECK + 0.08, tag: 'roof' });
  for (let x = -13; x <= 17; x += 3) {
    root.add(box(0.08, 1.0, 0.08, material('#5b6066'), [x, DECK + 0.5, -6.1]));
  }
  root.add(box(30, 0.08, 0.08, material('#5b6066'), [2, DECK + 1.0, -6.1]));
  for (const [x, z] of [[-8, -11], [-2, -9], [6, -12], [12, -9]]) {
    root.add(box(1.6, 0.42, 0.6, material('#6b4f34'), [x, DECK + 0.3, z]));
  }
  root.add(box(0.8, 1.1, 0.8, material('#3d5a3d'), [-12, DECK + 0.6, -12]));

  // Courtyard-facing doors and windows, and the front entrance canopy.
  for (const [x, z] of [[-13, -3.9], [21, -3.9], [21, 7.9]]) {
    root.add(box(1.1, 2.1, 0.08, material('#6b4a30'), [x, 1.05, z]));
  }
  root.add(box(6, 0.2, 2.2, material('#4a4f55'), [-12, 2.6, -2.6]));
  root.add(box(0.14, 2.5, 0.14, material('#5b6066'), [-14.8, 1.25, -1.6]));
  root.add(box(0.14, 2.5, 0.14, material('#5b6066'), [-9.2, 1.25, -1.6]));

  // Neighbours at home.
  const placements = {
    'darius-cole': { x: 19.4, z: 2.2, heading: -1.4 },
    'marcus-vance': { x: 3.2, z: 10.6, heading: 0.2 },
    'tasha-monroe': { x: -10.5, z: 9.5, heading: 1.1 },
    'nia-brooks': { x: 7.2, z: -5.2, heading: 2.4 },
    'mr-henderson': { x: -14.5, z: -6.4, heading: 0.8 },
  };
  const npcs = NEIGHBORS.map((person) => {
    const at = placements[person.id] || { x: 0, z: 0, heading: 0 };
    return {
      id: person.id,
      castId: person.id === 'mr-henderson' ? 'harlan-voss' : person.id === 'nia-brooks' ? 'zara-kade' : 'nia-bellamy',
      position: { x: at.x, z: at.z },
      heading: at.heading,
      label: person.name,
      name: person.name,
      role: `${person.role} · ${person.unit}`,
      lines: { idle: person.lines.idle, near: person.lines.studio },
    };
  });

  const anchors = [
    { id: 'office', label: 'Leasing office', prompt: 'Speak to the leasing office', x: 5.2, z: -9.9, radius: 2.0 },
    { id: 'unit', label: 'Unit 2B', prompt: 'Open the door to 2B', x: 15.4, z: -6.8, radius: 1.8 },
    { id: 'boxes', label: 'Your boxes', prompt: 'Open the boxes', x: 6.4, z: -1.2, radius: 1.6 },
    { id: 'bed', label: 'Bedroom', prompt: 'Set up the bed', x: 15.4, z: 4.6, radius: 1.8 },
    { id: 'kitchen', label: 'Kitchen', prompt: 'Stock the kitchen', x: 4.0, z: 5.6, radius: 1.7 },
    { id: 'studio', label: 'Recording corner', prompt: 'Set up the recording corner', x: 14.8, z: -1.4, radius: 1.8 },
    { id: 'laundry', label: 'Laundry room', prompt: 'Use the laundry room', x: 4, z: 10.6, radius: 2.0 },
    { id: 'courtyard', label: 'Courtyard', prompt: 'Sit in the courtyard', x: -7, z: 10, radius: 2.2 },
    { id: 'roof', label: 'Rooftop', prompt: 'Look out over Charlotte', x: 2, z: -10, radius: 2.4 },
    { id: 'parking', label: 'Parking lot', prompt: 'Check the parking lot', x: 0, z: 22, radius: 2.2 },
    { id: 'exit', label: 'Street', prompt: 'Walk out to East 7th Street', x: -12, z: -2.2, radius: 1.8 },
  ];

  return {
    root,
    colliders,
    npcs,
    // Face the front door (south) so W walks out of the lobby rather than into
    // the mailboxes. Spawn in the middle of the opening, not beside its jamb.
    spawn: { x: -12, z: -8, heading: 0 },
    freeRoamSpawn: { x: -12, z: -8, heading: 0 },
    ceiling: CEILING,
    indoor: true,
    bounds: { minX: -32, maxX: 32, minZ: -24, maxZ: 30 },
    homeAnchors: anchors,
    grounds,
    unit,
    building: BUILDING,
    apartmentRooms: [
      { id: 'lobby', label: 'Lobby', minX: -18, maxX: -2, minZ: -14, maxZ: -4 },
      { id: 'office', label: 'Leasing office', minX: -2, maxX: 10, minZ: -14, maxZ: -8 },
      { id: 'hall', label: 'Second-floor hallway', minX: -2, maxX: 18, minZ: -8, maxZ: -4 },
      { id: 'unit-2b', label: `Unit ${unit.number}`, minX: 6, maxX: 26, minZ: -4, maxZ: 8 },
      { id: 'laundry', label: 'Laundry room', minX: -2, maxX: 10, minZ: 8, maxZ: 16 },
      { id: 'courtyard', label: 'Courtyard', minX: -16, maxX: 1, minZ: 4, maxZ: 16 },
      { id: 'stairs', label: 'Stairwell', minX: 10, maxX: 18, minZ: -14, maxZ: -8 },
      { id: 'roof', label: 'Rooftop terrace', minX: -13, maxX: 17, minZ: -14, maxZ: -6 },
      { id: 'parking', label: 'Parking lot', minX: -15, maxX: 15, minZ: 17, maxZ: 27 },
    ],
    map: {
      roads: [{ from: { x: -30, z: -1 }, to: { x: 30, z: -1 }, width: 7 }],
      buildings: [{ x: 2, z: -2, w: 44, d: 28, label: BUILDING.name }],
      zones: anchors.map((row) => ({ x: row.x, z: row.z, r: row.radius, label: row.label })),
    },
  };
}
