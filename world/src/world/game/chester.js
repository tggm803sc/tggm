/**
 * The Chester neighbourhood, in 3D.
 *
 * Built from `life/neighborhood.js`, so the shops the hub lists are the shops on
 * the street. Main Street runs east–west past the family home, the driveway
 * holds the player's actual car (the session spawns the selected vehicle there),
 * and the park, the bus stop and the three shops are all walkable.
 *
 * Traffic is three low-poly cars that loop along Main; they are scenery with a
 * collider, not a new vehicle system.
 */
import * as THREE from 'three';
import { box, readableSignMaterial } from './meshes.js';
import { attachRealPlace } from '../geo/district.js';
import { travelRoadMaterial, tileTravelRoad } from './travel-road-surface.js';
import { pbrMaterial } from '../reality/pbr-materials.js';
import { createTree, createGrassClump, createBush } from './vegetation.js';
import {
  NEIGHBORHOOD,
  STREETS,
  HOUSES,
  STORES,
  PARK,
  BUS_STOP,
  PARKING,
  NEIGHBOURS,
  NEIGHBORHOOD_ANCHORS,
  TOWN_EXIT,
} from '../life/neighborhood.js';

const GROUND = 0;

const HOUSE_WALL = pbrMaterial('plaster', { roughness: 0.92, metalness: 0.0 });
const HOUSE_ROOF = pbrMaterial('asphalt-faded', { roughness: 0.98, metalness: 0.0 });
const HOUSE_DOOR = pbrMaterial('oak-dark', { roughness: 0.82, metalness: 0.0 });
const HOUSE_WINDOW = pbrMaterial('glass-tinted', { metalness: 0.55, roughness: 0.12 });
const HOUSE_PORCH = pbrMaterial('concrete', { roughness: 0.9, metalness: 0.0 });
const HOUSE_COLUMN = pbrMaterial('oak-dark', { roughness: 0.8, metalness: 0.0 });
const DRIVEWAY = pbrMaterial('asphalt', { roughness: 0.94, metalness: 0.0 });
const STORE_WALL = pbrMaterial('brick-painted', { roughness: 0.88, metalness: 0.0 });
const STORE_TRIM = pbrMaterial('plaster-rough', { roughness: 0.95, metalness: 0.0 });
const STORE_GLASS = pbrMaterial('glass', { metalness: 0.5, roughness: 0.15 });
const STORE_DOOR = pbrMaterial('oak-dark', { roughness: 0.78, metalness: 0.0 });
const STORE_AWNING = pbrMaterial('fabric', { roughness: 0.85, metalness: 0.0 });
const STREET_SLAB = pbrMaterial('concrete', { roughness: 0.95, metalness: 0.02 });
const TREE_TRUNK = pbrMaterial('concrete-rough', { color: 0x3d2c22, roughness: 0.95, metalness: 0.0 });
const TREE_LEAF = pbrMaterial('grass', { roughness: 1.0, metalness: 0.0 });
const PARK_COURT = pbrMaterial('asphalt', { roughness: 0.94, metalness: 0.0 });
const BUS_STOP_POLE = pbrMaterial('steel-dark', { roughness: 0.6, metalness: 0.7 });
const BUS_STOP_SIGN = pbrMaterial('steel', { roughness: 0.3, metalness: 0.72 });

function pbrColor(color) {
  return typeof color === 'string' ? parseInt(color.replace('#', ''), 16) : color;
}

function slab(root, { x, z, w, d, y = 0.02, color = '#3d4438', roughness = 1, name = null }) {
  const mesh = box(w, 0.08, d, pbrMaterial('concrete', { color: pbrColor(color), roughness }), [x, y, z]);
  if (name) mesh.name = name;
  root.add(mesh);
  return mesh;
}

function collider(colliders, { x, z, w, d, tag = 'building' }) {
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, tag, maxY: 4 });
}

// Each plaque is driven by the same authored label as the map and interaction.
function plaque(root, id, label, { x, y, z, w, h, rotation = 0, bg = '#202d36' }) {
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    readableSignMaterial(label, { bg, width: 512, height: 128 }));
  panel.name = 'chester-sign-' + id;
  panel.userData.tggSignText = label;
  panel.position.set(x, y, z);
  panel.rotation.y = rotation;
  root.add(panel);
  return panel;
}

function house(root, colliders, row) {
  const wallColor = pbrColor(row.color);
  const body = box(row.w, 3.0, row.d, HOUSE_WALL.clone(), [row.x, 1.5, row.z]);
  body.material.color.setHex(wallColor);
  root.add(body);
  // Roof: a shallow slab overhanging the walls.
  root.add(box(row.w + 0.8, 0.45, row.d + 0.8, HOUSE_ROOF, [row.x, 3.18, row.z]));
  // Door on the street side (+z).
  root.add(box(1.0, 2.05, 0.1, HOUSE_DOOR, [row.x, 1.02, row.z + row.d / 2 + 0.02]));
  plaque(root, row.id, row.label, { x: row.x, y: 2.48, z: row.z + row.d / 2 + 0.085, w: Math.min(3.4, row.w * 0.45), h: 0.46 });
  // Windows.
  for (const offset of [-row.w / 3, row.w / 3]) {
    root.add(box(1.3, 1.1, 0.06, HOUSE_WINDOW, [row.x + offset, 1.7, row.z + row.d / 2 + 0.03]));
  }
  if (row.porch) {
    root.add(box(row.w + 1.2, 0.14, 2.2, HOUSE_PORCH, [row.x, 0.07, row.z + row.d / 2 + 1.15]));
    for (const side of [-1, 1]) {
      root.add(box(0.14, 2.3, 0.14, HOUSE_COLUMN, [row.x + side * (row.w / 2 - 0.3), 1.15, row.z + row.d / 2 + 2.1]));
    }
    root.add(box(row.w + 1.2, 0.16, 2.4, HOUSE_PORCH, [row.x, 2.4, row.z + row.d / 2 + 1.2]));
    const porchLamp = box(0.38, 0.14, 0.38, new THREE.MeshStandardMaterial({ color: '#ffe3b1', emissive: '#ffbc69', emissiveIntensity: 0.8, roughness: 0.6 }), [row.x, 2.25, row.z + row.d / 2 + 1.1]);
    porchLamp.name = 'chester-porch-fixture-'+row.id;
    root.add(porchLamp);
  }
  if (row.driveway) {
    slab(root, { x: row.driveway.x, z: row.driveway.z, w: 4.6, d: 6.2, color: '#565a5e' });
  }
  collider(colliders, { x: row.x, z: row.z, w: row.w, d: row.d, tag: 'house' });
}

function store(root, colliders, row) {
  const wallColor = pbrColor(row.color);
  const body = box(row.w, 3.2, row.d, STORE_WALL.clone(), [row.x, 1.6, row.z]);
  body.material.color.setHex(wallColor);
  root.add(body);
  root.add(box(row.w + 0.6, 0.5, row.d + 0.6, STORE_TRIM, [row.x, 3.35, row.z]));
  // Window band and door.
  root.add(box(row.w - 1.4, 1.3, 0.08, STORE_GLASS, [row.x - 0.4, 1.65, row.z - row.d / 2 - 0.03]));
  root.add(box(1.1, 2.1, 0.1, STORE_DOOR, [row.x + row.w / 2 - 1.2, 1.05, row.z - row.d / 2 - 0.04]));
  // Awning.
  const awningColor = pbrColor('#b8543f');
  const awning = box(row.w - 0.6, 0.12, 1.5, pbrMaterial('fabric', { color: awningColor, roughness: 0.85 }), [row.x, 2.55, row.z - row.d / 2 - 0.8]);
  awning.material.color.setHex(awningColor);
  awning.rotation.x = -0.12;
  root.add(awning);
  plaque(root, row.id, row.label, { x: row.x, y: 2.94, z: row.z - row.d / 2 - 0.09, w: row.w - 1.1, h: 0.47, rotation: Math.PI });
  collider(colliders, { x: row.x, z: row.z, w: row.w, d: row.d, tag: row.kind });
}

function tree(root, x, z, scale = 1) {
  root.add(box(0.3 * scale, 2.4 * scale, 0.3 * scale, TREE_TRUNK, [x, 1.2 * scale, z]));
  // Three overlapping low-poly crowns, no alpha blending or extra lights.
  for (const [dx, dy, dz, s] of [[0, 2.9, 0, 1.05], [-0.65, 2.55, 0.1, 0.8], [0.55, 2.65, -0.25, 0.85]]) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(scale * s, 1), TREE_LEAF);
    crown.position.set(x + dx * scale, dy * scale, z + dz * scale);
    crown.scale.set(1, 0.88, 1);
    root.add(crown);
  }
}

function playArea(root) {
  slab(root, { x: PARK.x, z: PARK.z, w: 12, d: 8, color: '#3a5f45', name: 'park-court' });
  root.add(box(0.2, 3.2, 0.2, BUS_STOP_POLE, [PARK.x - 5.4, 1.6, PARK.z]));
  root.add(box(0.2, 3.2, 0.2, BUS_STOP_POLE, [PARK.x + 5.4, 1.6, PARK.z]));
  root.add(box(0.5, 0.7, 0.08, pbrMaterial('plaster', { color: 0xd8d2c4, roughness: 0.8 }), [PARK.x - 5.0, 3.0, PARK.z]));
  root.add(box(0.5, 0.7, 0.08, pbrMaterial('plaster', { color: 0xd8d2c4, roughness: 0.8 }), [PARK.x + 5.0, 3.0, PARK.z]));
  for (const offset of [-7, -4, 4, 7]) {
    root.add(box(1.8, 0.5, 0.6, HOUSE_PORCH, [PARK.x + offset, 0.25, PARK.z + 6]));
  }
  tree(root, PARK.x - 8, PARK.z + 5, 1.2);
  tree(root, PARK.x + 8, PARK.z + 5, 1.1);
}

// Signs face west, toward eastbound traffic. MeshBasicMaterial stays readable
// at night; the pole is outside the road and does not obstruct the exit.
function highwaySign(root, x, lines) {
  const label = lines.join('\n');
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2.2),
    readableSignMaterial(label, { width: 768, height: 256 }));
  panel.name = 'chester-highway-exit-sign';
  panel.userData.tggSignText = label;
  panel.position.set(x, 5.3, 12);
  panel.rotation.y = -Math.PI / 2;
  root.add(panel);
  root.add(box(0.15, 6.4, 0.15, pbrMaterial('steel-dark', { color: 0x727a80, metalness: 0.6, roughness: 0.5 }), [x, 3.2, 18]));
}

export function buildNeighbourhood({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-neighborhood';
  const colliders = [];
  const roadMat = travelRoadMaterial(settings);

  // Ground and the streets. The ground runs past the east end of Main because
  // the block does not stop where the houses do: SC-9 carries on out of town.
  root.add(box(200, 0.1, 120, pbrMaterial('grass', { color: 0x3c4a34, roughness: 1, metalness: 0.0 }), [10, -0.05, 14]));
  for (const street of STREETS) {
    const horizontal = Math.abs(street.from.z - street.to.z) < 0.01;
    const length = Math.hypot(street.to.x - street.from.x, street.to.z - street.from.z);
    root.add(
      box(
        horizontal ? length : street.width,
        0.06,
        horizontal ? street.width : length,
        roadMat,
        [(street.from.x + street.to.x) / 2, 0.03, (street.from.z + street.to.z) / 2],
      ),
    );
    // Centre line.
    const lineCount = Math.max(2, Math.floor(length / 8));
    for (let i = 0; i < lineCount; i += 1) {
      const t = (i + 0.5) / lineCount;
      const x = street.from.x + (street.to.x - street.from.x) * t;
      const z = street.from.z + (street.to.z - street.from.z) * t;
      root.add(box(horizontal ? 2.4 : 0.14, 0.02, horizontal ? 0.14 : 2.4, pbrMaterial('concrete', { color: 0xc9c2a6 }), [x, 0.07, z]));
    }
    // Sidewalk slabs along both edges.
    for (const side of [-1, 1]) {
      const offset = street.width / 2 + 1.2;
      root.add(
        box(
          horizontal ? length : 2.4,
          0.12,
          horizontal ? 2.4 : length,
          pbrMaterial('concrete', { color: 0x8d8c84, roughness: 0.95 }),
          [horizontal ? (street.from.x + street.to.x) / 2 : street.from.x + side * offset, 0.06, horizontal ? street.from.z + side * offset : (street.from.z + street.to.z) / 2],
        ),
      );
    }
  }

  highwaySign(root, 35, ['SC-9 EAST / I-77 NORTH', 'CHARLOTTE  ↑']);
  highwaySign(root, 57, ['I-77 NORTH', 'CONTINUE STRAIGHT  ↑']);

  HOUSES.forEach((row) => house(root, colliders, row));
  STORES.forEach((row) => store(root, colliders, row));
  playArea(root);

  // --- SC-9: the road out of town -----------------------------------------
  // Main Street's east end becomes SC-9 and meets the I-77 on-ramp. Without this
  // the block simply stopped at an invisible wall, which is why the player could
  // drive to the last house and find nothing beyond it.
  const exitRoad = box(
    TOWN_EXIT.to.x - TOWN_EXIT.from.x + 4,
    0.06,
    TOWN_EXIT.width,
    roadMat,
    [(TOWN_EXIT.from.x + TOWN_EXIT.to.x) / 2, 0.03, TOWN_EXIT.from.z],
  );
  exitRoad.name = 'sc9-exit-road';
  root.add(exitRoad);
  for (let x = TOWN_EXIT.from.x + 4; x < TOWN_EXIT.to.x; x += 8) {
    root.add(box(2.4, 0.02, 0.14, pbrMaterial('concrete', { color: 0xc9c2a6 }), [x, 0.07, TOWN_EXIT.from.z]));
  }
  // Highway gantry: the sign a driver actually sees before the on-ramp.
  for (const postZ of [TOWN_EXIT.from.z - 7.2, TOWN_EXIT.from.z + 7.2]) {
    root.add(box(0.28, 6.4, 0.28, pbrMaterial('steel-dark', { color: 0x767d83, metalness: 0.4, roughness: 0.6 }), [TOWN_EXIT.signX, 3.2, postZ]));
  }
  root.add(box(0.32, 0.32, 15.2, pbrMaterial('steel-dark', { color: 0x767d83, metalness: 0.4, roughness: 0.6 }), [TOWN_EXIT.signX, 6.2, TOWN_EXIT.from.z]));
  // One readable sign, on the approach, not a blank panel and not a second set:
  // the return leg is already signed by the corridor's own Exit 78 board.
  const exitLabel = 'SC-9 EAST / I-77 N\nCHARLOTTE ↑';
  const exitFace = readableSignMaterial(exitLabel, { width: 768, height: 256 });
  const exitSign = box(7.4, 2.2, 0.14, exitFace, [TOWN_EXIT.signX, 5.0, TOWN_EXIT.from.z]);
  exitSign.rotation.y = -Math.PI / 2;
  exitSign.name = 'sign-sc9-east';
  exitSign.userData.tggSignText = exitLabel;
  root.add(exitSign);

  // Parking lot with painted spaces.
  const lot = PARKING[0];
  slab(root, { x: lot.x, z: 24, w: 16, d: 12, color: '#3a3d41' });
  for (let i = 0; i < 8; i += 1) {
    root.add(box(0.12, 0.02, 4.6, pbrMaterial('concrete', { color: 0xc9c2a6 }), [lot.x - 7 + i * 2, 0.09, 24]));
  }

  // Bus stop: pole, sign, bench.
  root.add(box(0.1, 2.6, 0.1, BUS_STOP_POLE, [BUS_STOP.x, 1.3, BUS_STOP.z]));
  const busSign = box(1.65, 0.66, 0.06, readableSignMaterial('BUS STOP\n77X CHARLOTTE', { bg: '#243e58' }), [BUS_STOP.x, 2.3, BUS_STOP.z]);
  busSign.name = 'chester-sign-bus-stop';
  busSign.userData.tggSignText = 'BUS STOP\n77X CHARLOTTE';
  root.add(busSign);
  root.add(box(2.0, 0.12, 0.5, HOUSE_PORCH, [BUS_STOP.x + 1.4, 0.45, BUS_STOP.z]));
  root.add(box(0.12, 1.4, 0.12, HOUSE_PORCH, [BUS_STOP.x + 0.5, 0.7, BUS_STOP.z + 0.2]));

  // Streetlights and the odd tree on the verge.
  for (const x of [-48, -24, 0, 24, 48]) {
    root.add(box(0.12, 4.4, 0.12, pbrMaterial('steel-dark', { color: 0x5b6066, metalness: 0.6, roughness: 0.5 }), [x, 2.2, 8.4]));
    root.add(box(0.5, 0.12, 1.4, pbrMaterial('steel-dark', { color: 0x5b6066, metalness: 0.6, roughness: 0.5 }), [x, 4.4, 8.9]));
    root.add(box(0.3, 0.16, 0.5, pbrMaterial('plaster', { color: 0xf0e0b0, roughness: 0.7 }), [x, 4.32, 9.5]));
  }
  for (const [x, z] of [[-12, 7.4], [12, 7.4], [-30, 17.4], [30, 17.4], [60, 18]]) tree(root, x, z, 0.9);

  // Three moving cars. Their meshes and their loop state are returned so the
  // session can advance them on the same clock as the rest of the world.
  const traffic = [];
  const carColors = ['#8a4a4a', '#4a6a8a', '#6a6a6a'];
  for (let i = 0; i < 3; i += 1) {
    const car = new THREE.Group();
    const bodyColor = pbrColor(carColors[i]);
    car.add(box(1.9, 0.7, 4.2, pbrMaterial('steel', { color: bodyColor, roughness: 0.5, metalness: 0.3 }), [0, 0.55, 0]));
    car.add(box(1.6, 0.55, 2.0, pbrMaterial('concrete-rough', { color: 0x1d2429, roughness: 0.3, metalness: 0.0 }), [0, 1.15, -0.2]));
    root.add(car);
    traffic.push({ mesh: car, offset: i * 24, speed: 8 + i * 2, lane: i % 2 === 0 ? 14.8 : 9.2, direction: i % 2 === 0 ? -1 : 1 });
  }

  const npcs = NEIGHBOURS.map((person) => ({
    id: person.id,
    castId: person.castId,
    position: { x: person.x, z: person.z },
    heading: person.heading,
    label: person.name,
    name: person.name,
    role: person.role,
    lines: person.lines,
  }));

  // Real Chester, from the OSM extract: the town's own street network, building
  // footprints, waterways and elevation surround this authored block. The
  // fabric is placed 430 m north so it reads as the town beyond the yards, and
  // the flatten circle keeps the playable street dead level under the player.
  const geo = attachRealPlace(root, 'chester', {
    quality: settings.quality === 'high' ? 'high' : settings.quality === 'low' ? 'low' : 'balanced',
    radius: 900,
    // 70 m north: inside the session's 220 m draw distance, so the town reads
    // from the street, while the authored block stays clear of real footprints.
    transform: { x: 0, z: -70 },
    layers: {
      // Include a coarse DEM cell of padding so triangles cannot rise through
      // the playable road or the on-ramp even on the lowest quality tier.
      flatten: [{ x: 10, z: 84, r: 190 }],
      clearings: [{ minX: -90, maxX: 110, minZ: -35, maxZ: 65 }],
    },
  });

  const grounds = [
    { minX: -70, maxX: 70, minZ: -16, maxZ: 44, top: 0, y: 0, tag: 'ground' },
    { minX: 62, maxX: 88, minZ: 6, maxZ: 18, top: 0.06, y: 0.06, tag: 'sc9-exit' },
    { minX: -8.3, maxX: -2.9, minZ: 6.6, maxZ: 12.6, top: 0.06, y: 0.06, tag: 'driveway' },
    { minX: -9.2, maxX: 9.2, minZ: 6.6, maxZ: 8.6, top: 0.08, y: 0.08, tag: 'porch' },
  ];

  // Street trees line Main Street and the park, so Chester reads as a real
  // neighborhood with shade and leaf cover, not bare geometry. Placed clear of
  // driveways, doors and the SC-9 crossing.
  const treeZs = [-60, -45, -30, -15, 0, 30];
  for (const z of treeZs) {
    for (const side of [-1, 1]) {
      const x = side * 58;
      const kind = z % 2 === 0 ? 'oak' : 'pine';
      const season = z % 3 === 0 ? 'autumn' : 'summer';
      root.add(createTree({ x, z, kind, season, height: 4.5, trunkRadius: 0.26 }));
      root.add(createGrassClump({ x: x + side * 2.5, z, radius: 0.7 }));
    }
  }
  // A small copse in the park block.
  for (let i = 0; i < 6; i += 1) {
    const px = -30 + i * 12;
    const pz = -40;
    root.add(createTree({ x: px, z: pz, kind: 'oak', season: 'summer', height: 4, trunkRadius: 0.24 }));
    root.add(createGrassClump({ x: px, z: pz, radius: 0.8 }));
  }

  root.traverse(node => { if (node.isMesh && node.material === roadMat) tileTravelRoad(node); });

  return {
    root,
    roads: [roadMat],
    colliders,
    npcs,
    geo,
    spawn: { x: -1.4, z: 10.4, heading: Math.PI },
    freeRoamSpawn: { x: -1.4, z: 10.4, heading: Math.PI },
    // The east bound reaches past the SC-9 crossing point, so the car and the
    // walker can leave the block instead of meeting a wall at the last house.
    bounds: { minX: -66, maxX: 78, minZ: -12, maxZ: 42 },
    exitRoute: TOWN_EXIT,
    homeAnchors: NEIGHBORHOOD_ANCHORS,
    grounds,
    vanSpawn: { x: -5.6, z: 9.6, heading: Math.PI / 2 },
    driveway: { x: -5.6, z: 9.6, heading: Math.PI / 2 },
    neighbourhood: NEIGHBORHOOD,
    traffic,
    update(delta) {
      for (const car of traffic) {
        car.offset = (car.offset + car.speed * delta * car.direction + 140) % 140;
        car.mesh.position.set(car.offset - 70, 0, car.lane);
        car.mesh.rotation.y = car.direction > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
    },
    map: {
      roads: [
        ...STREETS.map((row) => ({ from: row.from, to: row.to, width: row.width })),
        { from: TOWN_EXIT.from, to: TOWN_EXIT.to, width: TOWN_EXIT.width, label: 'SC-9 East' },
      ],
      buildings: [
        ...HOUSES.map((row) => ({ x: row.x, z: row.z, w: row.w, d: row.d, label: row.label })),
        ...STORES.map((row) => ({ x: row.x, z: row.z, w: row.w, d: row.d, label: row.label })),
        { x: PARK.x, z: PARK.z, w: PARK.w, d: PARK.d, label: PARK.label },
      ],
      zones: NEIGHBORHOOD_ANCHORS.map((row) => ({ x: row.x, z: row.z, r: row.radius, label: row.label })),
    },
  };
}
