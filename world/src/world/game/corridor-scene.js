import { buildRockHillPiedmontVisitor } from './rock-hill-piedmont-visitor.js';
import { buildRockHillWilsonPost } from './rock-hill-wilson-post.js';
import { buildRockHillCrossPointe } from './rock-hill-cross-pointe.js';
import { buildRockHillFireMuseum } from './rock-hill-fire-museum.js';
import { buildRockHillMainLibrary } from './rock-hill-main-library.js';
import { mountSodiumLenses } from './street-sodium.js';
import { mountYorkExits } from './i77-york-links.js';
import { YORK_I77_EXITS } from '../data/i77-york-links.js';
import { mountSouthernMouth } from './i77-southern.js';
import { addExit13Mouths } from './exit13-i85.js';
import { addI277Connector } from './i277-connector.js';
import { I277_CORRIDOR_GRADING } from '../data/i277-connector.js';
import { addCatawbaCrossing, CATAWBA_CHANNEL } from './catawba-crossing.js';
import { ROCK_HILL_COLLEGES, buildRockHillCollegeCampuses } from './rock-hill-college-campuses.js';
import { avoidsRockHillReturnTrees, mountRockHillReturnFrontage, ROCK_RETURN_OPENING } from './rock-hill-return-frontage.js';
import { OLD_TOWN_ROCK_HILL, mountRockHillOldTown } from './rock-hill-old-town.js';
import { addExit65Structures, addExit65Ramp, addJerseyDivider, makeInterstateVehicle, EXIT65_NORTH as NORTH, EXIT65_SOUTH as SOUTH, EXIT65_LANES } from './exit65-interchange.js';
import { buildChesterOutboundApproach } from './chester-outbound-approach.js';
import { corridorTrafficClearance, corridorTrafficYield, corridorTrafficWrapOccupied } from './corridor-traffic-clearance.js';
/**
 * I-77 North, Chester → Charlotte: a manually drivable corridor.
 *
 * This is not the travel planner's progress bar. It is a real scene with a
 * divided carriageway, three lanes each way, shoulders, lane markings, an
 * overpass, a Rock Hill exit and fuel stop, a state-line sign and a Charlotte
 * arrival gate. The selected vehicle is spawned at the Chester end, so the
 * player gets in with E and drives it with the normal vehicle controls.
 *
 * Distances are compressed for play (900 m of scene stands for the corridor's
 * 26 playable miles), and the arrival anchor completes the same travel record
 * the planner writes.
 */
import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { attachRealPlace } from '../geo/district.js';
import { createCorridorForestStream } from '../geo/corridor-forest-stream.js';
import { addOverpasses, createOverpassDetailStream, overpassClearings, I77_OVERPASSES } from '../geo/corridor-overpasses.js';
import { travelRoadMaterial, tileTravelRoad } from './travel-road-surface.js';
import { TOWN_EXIT } from '../life/neighborhood.js';
import { createTree, createGrassClump, createBush } from './vegetation.js';
import { batchStaticScene } from './static-batch.js';
import { exit78Dressing, mountNextgenSceneDressing } from './nextgen-scene-dressing.js';
import { addRichburgRestroom, richburgFloor, RICHBURG_RESTROOMS } from './corridor-restroom.js';
import { RICHBURG_NORTH_SERVICE_LANE, RICHBURG_NORTH_SERVICE_WIDTH } from './corridor-service-layout.js';

import { clipCorridorPaintOutsideX, planI77Markings, SC9_DECK, SC9_NORTH_APRON, SC9_FORK_APRON } from './corridor-markings.js';

const LENGTH = 900;
const CHESTER_TRAFFIC_ENTRY_Z = 40;
// A northbound wrap in the outside lane must land on the mainline, not
// emerge behind the southbound Exit 78 crossing from an unpaved position.
const CHESTER_OUTER_TRAFFIC_ENTRY_Z = 112;

// Population extracts draw scenery, not extra drivable lanes. Keep each
// extract's buildings and streets near its own leg of the compressed highway.
// Its elevation and water still use the wider terrain radius for continuity.
export const I77_DISTRICT_FEATURE_BANDS = Object.freeze({
  rockHill: Object.freeze({ minZ: 260, maxZ: 790 }),
  fortMill: Object.freeze({ minZ: 640, maxZ: 960 }),
});

/**
 * The places the corridor calls out to a driver, declared once.
 *
 * The sign, the ground it stands on, the map zone, the arrival anchor and the
 * guidance milestone all read these, so the HUD cannot name a place at a z the
 * scene did not build: Exit 82's sign and its instruction are the same number.
 */
export const CORRIDOR_LANDMARKS = Object.freeze({
  exit79: Object.freeze({ x: 4, z: 425, label: 'Exit 79 · Dave Lyle Boulevard' }),
  exit82: Object.freeze({ x: -4, z: 480, label: 'Exit 82 · Rock Hill' }),
  fortMill: Object.freeze({ x: 28, z: 725, label: 'Exit 85 · Fort Mill' }),
  stateLine: Object.freeze({ x: 7, z: 739, label: 'NC state line' }),
  arrival: Object.freeze({ x: 7, z: 916, label: '721 East Apartments' }),
  // The way home: the southbound carriageway leaves at Exit 78 and crosses to
  // SC-9 at the Chester end. The sign and the guidance read this one point.
  exit84: Object.freeze({ x: 25, z: 150, label: 'Exit 78 · Chester · SC-9' }),
});

/**
 * The physical southbound off-ramp: from the southbound carriageway at Exit 78
 * down to the SC-9 pavement at the Chester end. Before this existed the return
 * drive left the built road at z 86 and crossed 74 m of verge to reach the gate.
 */
const OFF_RAMP = Object.freeze({
  diverge: Object.freeze({ x: CORRIDOR_LANDMARKS.exit84.x, z: CORRIDOR_LANDMARKS.exit84.z }),
  join: Object.freeze({ x: 2.4, z: 48 }),
  width: 7.6,
});

// The northbound outside edge is x < 0. The old fuel lot was on the
// far side of the opposite carriageway and behind the continuous median.
// These points are shared by the asphalt, minimap and driveability tests.
const ROCK_HILL_DRIVE = Object.freeze([
  { x: 2.6, z: 456 }, { x: -8, z: 501 }, { x: -36, z: 585 },
  { x: -36, z: 619 }, { x: -12, z: 704 }, { x: 2.6, z: 753 },
].map(Object.freeze));
const FUEL_PULL_IN = Object.freeze({ x: -36, z: 605 });
// This is an authored rest stop in the compressed Richburg segment, not a
// claim that a surveyed real-world rest area or exit exists at this point.
const RICHBURG_REST = Object.freeze({ x: -46, z: 320, label: 'Richburg Rest Area' });
// Paired facilities use separate shoulders. The simulated van has no vertical
// road following: forcing an overpass would only put a drawing over the car.
const RICHBURG_SOUTH_DRIVE = Object.freeze([
  { x: 29.4, z: 454 }, { x: 43, z: 417 }, { x: 57, z: 366 },
  { x: 57, z: 307 }, { x: 53, z: 286 }, { x: 42, z: 265 }, { x: 29.4, z: 227 },
].map(Object.freeze));
const RICHBURG_SOUTH = Object.freeze({ x: 68, z: 326, label: 'Richburg Southbound Rest Area' });
const LANE_WHITE = '#f1ecdd';
const LANE_YELLOW = '#eab952';
const paintMaterials = new Map();
function paintMaterial(color) {
  if (!paintMaterials.has(color)) {
    paintMaterials.set(color, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  }
  return paintMaterials.get(color);
}

const [LANES_N, LANES_S] = EXIT65_LANES;
const RETURN_ROAD = { from: { x: 25, z: 130 }, to: { x: 2, z: 58 }, width: 7, label: 'Exit 78 · Chester' };

/**
 * Is a point on the drive-home ramp? The ramp's last stretch to SC-9 is also
 * the northbound on-ramp's, so anything solid or parked there would close the
 * only way back to Chester.
 */
/**
 * How far a point sits from the drive-home lane: `t` is how far along the ramp
 * (−0.3 is the mouth before its start), `lateral` the signed distance from the
 * centreline. Measured against the line, not the clamped segment: clamping the
 * anchor to the ramp's end turned a car 18 m out into "3 m from the anchor".
 */
function returnLaneOffset(x, z) {
  const { from, to } = RETURN_ROAD;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSq = dx * dx + dz * dz;
  if (!(lengthSq > 0)) return { t: 0, lateral: Infinity };
  const length = Math.sqrt(lengthSq);
  const px = x - from.x;
  const pz = z - from.z;
  return {
    t: (px * dx + pz * dz) / lengthSq,
    lateral: (px * -dz + pz * dx) / length,
  };
}

/**
 * Does a solid stand in the drive-home lane? A racing line either side of the
 * centreline is the road; anything reaching over the pavement is an obstacle.
 * Tested on the box's own corners, since the van's bumper meets the corner.
 */
function insideReturnLane(x, z, margin = 4.5, box = null) {
  const halfPavement = RETURN_ROAD.width / 2 + margin;
  if (!box) {
    const point = returnLaneOffset(x, z);
    return point.t >= -0.3 && point.t <= 1.15 && Math.abs(point.lateral) <= halfPavement;
  }
  const corners = [
    [box.minX, box.minZ],
    [box.minX, box.maxZ],
    [box.maxX, box.minZ],
    [box.maxX, box.maxZ],
  ].map(([cx, cz]) => returnLaneOffset(cx, cz));
  const inRange = corners.some((point) => point.t >= -0.3 && point.t <= 1.15);
  if (!inRange) return false;
  const offsets = corners.map((point) => point.lateral);
  return Math.min(...offsets) <= halfPavement && Math.max(...offsets) >= -halfPavement;
}
// The turnaround is before the Charlotte gate at z=908. Both median
// openings use these same intervals for geometry and guardrail dressing.
const TURNAROUND = { from: { x: 7, z: 860 }, to: { x: 25, z: 860 }, width: 36, label: 'Chester return turnaround' };
const MEDIAN_SEGMENTS = [[140, 842], [878, LENGTH]];

function signBoard(root, label, { x, y, z, w = 5.6, h = 2.1, bg = '#1d5a38', rotation = 0 } = {}) {
  const front = readableSignMaterial(label, { bg });
  const edge = material('#5b6166', { metalness: 0.4, roughness: 0.6 });
  // BoxGeometry has independently oriented UVs on its two z faces.
  // Keep the face visible from either approach without a coplanar back panel.
  const board = box(w, h, 0.14, [edge, edge, edge, edge, front, front], [x, y, z]);
  board.rotation.y = rotation;
  board.name = 'corridor-sign-' + label.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  board.userData.tggSignText = label;
  root.add(board);
  return board;
}

export function corridorMarkings() {
  return planI77Markings({ north: NORTH, south: SOUTH, lanesNorth: LANES_N,
    lanesSouth: LANES_S, length: LENGTH, exitRamp: OFF_RAMP });
}

function paintSegment(root, { from, to, width, color }) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  paintBox(root, { x: (from.x + to.x)/2, z: (from.z + to.z)/2, w: width,
    d: Math.hypot(dx,dz), y: .094, color, rotation: Math.atan2(dx,dz) });
}

function addFlatDeck(root, deck, material, height) {
  const {minX,maxX,minZ,maxZ}=deck;
  root.add(box(maxX-minX,.08,maxZ-minZ,material,[(minX+maxX)/2,height,(minZ+maxZ)/2]));
}

/**
 * A flat painted marking. Paint sits just above its pavement, so one material
 * and one 15 mm box is enough for edge lines, centre dashes and gore hatching.
 */
function paintBox(root, { x, z, w, d, y = 0.082, color = LANE_WHITE, rotation = 0, name = null }) {
  const mark = box(w, 0.015, d, paintMaterial(color), [x, y, z]);
  mark.rotation.y = rotation;
  if (name) mark.name = name;
  root.add(mark);
  return mark;
}

/**
 * W-beam guardrail: one beam plus instanced posts. The posts used to be one mesh
 * each (about 150 boxes over the corridor); instancing them keeps the barrier
 * at three draw calls for the whole road.
 */
function guardRail(root, x, fromZ, toZ, color = '#9aa1a6') {
  const length = toZ - fromZ;
  if (!(length > 0.5)) return null;
  const beam = box(0.12, 0.28, length, material(color, { metalness: 0.55, roughness: 0.4 }), [x, 0.62, (fromZ + toZ) / 2]);
  beam.name = 'i77-guardrail-beam';
  root.add(beam);
  const count = Math.max(1, Math.floor(length / 12) + 1);
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.1, 0.72, 0.1),
    material('#6e7479', { metalness: 0.4 }),
    count,
  );
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i += 1) {
    const z = count === 1 ? fromZ : fromZ + (length * i) / (count - 1);
    posts.setMatrixAt(i, matrix.makeTranslation(x, 0.36, z));
  }
  posts.name = 'i77-guardrail-posts';
  posts.computeBoundingSphere();
  root.add(posts);
  return beam;
}

function lightPole(root, x, z, side = 1) {
  root.add(box(0.16, 9.2, 0.16, material('#6f767c', { metalness: 0.4 }), [x, 4.6, z]));
  const arm = box(2.6, 0.14, 0.14, material('#6f767c', { metalness: 0.4 }), [x + side * 1.3, 9.1, z]);
  root.add(arm);
  const lens=box(0.7,0.12,0.34,material('#f3e2b6',{roughness:.4}),[x+side*2.5,9.02,z]);
  lens.name='i77-overhead-sodium-lens';root.add(lens);
}

function trafficCar(color, truck = false) {
  const group = new THREE.Group();
  if (truck) {
    group.add(box(2.5, 1.1, 4.2, material(color, { roughness: 0.55, metalness: 0.25 }), [0, 0.85, 2.4]));
    group.add(box(2.3, 2.2, 2.4, material('#d7d9da', { roughness: 0.6 }), [0, 1.5, -1.0]));
    group.add(box(2.2, 0.7, 1.6, material('#20262c', { roughness: 0.25 }), [0, 2.3, -0.1]));
    group.add(box(2.55, 0.5, 6.6, material('#2c3135'), [0, 0.3, 0.4]));
  } else {
    group.add(box(1.9, 0.62, 4.3, material(color, { roughness: 0.35, metalness: 0.4 }), [0, 0.55, 0]));
    group.add(box(1.66, 0.58, 2.2, material('#1a2229', { roughness: 0.12, metalness: 0.2 }), [0, 1.12, -0.1]));
    group.add(box(1.96, 0.22, 4.34, material('#14181c'), [0, 0.3, 0]));
  }
  return group;
}

export function buildCorridor({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-corridor';
  const colliders = [];
  const grounds = [];
  const traffic = [];

  // Land either side of the road.
  const verge=material('#40503a',{roughness:1});
  for(const [minZ,maxZ] of [[-120,CATAWBA_CHANNEL.minZ],[CATAWBA_CHANNEL.maxZ,LENGTH+120]]) {
    root.add(box(320,.1,maxZ-minZ,verge,[10,-.07,(minZ+maxZ)/2]));
    grounds.push({minX:-150,maxX:170,minZ:Math.max(-40,minZ),maxZ:Math.min(LENGTH+80,maxZ),top:0,y:0,tag:'verge'});
  }

  const roadMat = travelRoadMaterial(settings);
  // Chester street, then the on-ramp.
  addFlatDeck(root, SC9_DECK, roadMat, .02);
  // The on-ramp has to reach the carriageway it feeds. It used to be 10.5 m
  // wide on the city centreline and stop at x 7.65, 5.4 m short of the near
  // northbound lane, so a car merged straight onto the verge.
  // Separate overlapping render planes by millimeters so the merge does
  // not flicker; ground height queries and the physical route are unchanged.
  addFlatDeck(root, SC9_NORTH_APRON, roadMat, .034);
  grounds.push({ minX: -5.2, maxX: 5.2, minZ: 0, maxZ: 86, top: 0.06, y: 0.06, tag: 'sc9' });
  grounds.push({ minX: -2.6, maxX: 13.8, minZ: 80, maxZ: 118, top: 0.06, y: 0.06, tag: 'on-ramp' });

  // Divided carriageway: two 13.2 m roadways with a 4.8 m median.
  root.add(box(NORTH.maxX - NORTH.minX, 0.08, LENGTH - 80, roadMat, [(NORTH.minX + NORTH.maxX) / 2, 0.03, 80 + (LENGTH - 80) / 2]));
  const southboundDeck=box(SOUTH.maxX - SOUTH.minX, 0.08, LENGTH - 80, roadMat, [(SOUTH.minX + SOUTH.maxX) / 2, 0.03, 80 + (LENGTH - 80) / 2]);
  southboundDeck.name='i77-southbound-pbr-asphalt';
  root.add(southboundDeck);
  for (const [from, to] of MEDIAN_SEGMENTS) {
    const median = box(4.4, 0.12, to - from, material('#53604c', { roughness: 1 }), [16, 0.06, (from + to) / 2]);
    median.name = 'i77-raised-median';
    root.add(median);
  }
  grounds.push({ minX: NORTH.minX - 1.6, maxX: NORTH.maxX + 1.6, minZ: 74, maxZ: LENGTH, top: 0.07, y: 0.07, tag: 'i77-north' });
  grounds.push({ minX: SOUTH.minX - 1.6, maxX: SOUTH.maxX + 1.6, minZ: 74, maxZ: LENGTH, top: 0.07, y: 0.07, tag: 'i77-south' });

  const laneMarkings = corridorMarkings();
  for (const mark of laneMarkings) {
    if (!/^(north-apron-outside-edge|north-taper-line|north-gore-chevron)$/.test(mark.kind)) paintSegment(root, mark);
  }
  addExit65Ramp(root,roadMat,grounds);

  // Open only the northbound outside shoulder where the access roads meet it.
  guardRail(root, -0.9, 120, 217);
  guardRail(root, -0.9, 266, 395);
  guardRail(root, -0.9, 510, 691);
  // Keep the upstream I-277 ramp gaps and open only the coach footprint here.
  guardRail(root, -0.9, ROCK_RETURN_OPENING.toZ, 875);
  guardRail(root, -0.9, 892, LENGTH);
  // Two openings on the southbound outer shoulder, no crossing of the median.
  guardRail(root, 32.9, 78, 217);
  guardRail(root, 32.9, 270, 425);
  guardRail(root, 32.9, 464, 697);
  guardRail(root, 32.9, 740, 844);
  guardRail(root, 32.9, 873, LENGTH);
  // Reflect delineators with one instanced, fog-aware draw, not extra lights.
  const studs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.032, 0.32), paintMaterial('#dfd9c1'), 108);
  const studMatrix = new THREE.Matrix4();
  let stud = 0;
  const edgeStripes = laneMarkings.filter(mark => /^i77-\w+-edge-(?:white|yellow)$/.test(mark.kind));
  for (const {from, to} of edgeStripes) for(let z= Math.ceil((from.z+1)/30)*30; z<to.z-1; z+=30) {
    studs.setMatrixAt(stud++, studMatrix.makeTranslation(from.x, .101, z));
  }
  studs.count = stud;
  studs.name = 'i77-lane-delineators';
  studs.computeBoundingSphere();
  root.add(studs);
  for (const [from, to] of MEDIAN_SEGMENTS) {
    addJerseyDivider(root,from,to);
    // The visible divider must also stop a vehicle. Both authored openings
    // remain clear; the collision interval is identical to the rail mesh.
    colliders.push({ minX: 15.54, maxX: 16.46, minZ: from, maxZ: to, tag: 'median-guardrail', maxY: 0.93 });
  }

  // --- The road out of town -------------------------------------------------
  // The first 78 m of SC-9 and the on-ramp were bare asphalt with grass to the
  // edge: no edge line, no shoulder, no barrier. A driver saw a farm track, not
  // the road that becomes I-77. Everything here is paint or gravel above the
  // existing pavement; no ground box moves and no collider is added.
  const gravel = material('#6d675c', { roughness: 1 });
  const outbound=buildChesterOutboundApproach({roadMat});
  root.add(outbound.root);grounds.push(...outbound.grounds);colliders.push(...outbound.colliders);
  addExit65Structures(root,{colliders,roadMat});
  root.add(box(2.2, 0.05, 86, gravel, [-6.1, 0.03, 43]));
  root.add(box(2.2, 0.05, 86, gravel, [6.1, 0.03, 43]));
  guardRail(root, -8.4, 6, 80);
  // The east rail stops at z 62: past that the drive-home ramp swings out to
  // x 8 and the rail would cut across the pavement the player drives home on.
  guardRail(root, 8.4, 6, 62);
  // The edge line now has a paved shoulder before the outside barrier.
  // Its footprint stays inside the previously drivable shoulder bounds.
  const outerShoulderWidth = 1.08;
  addFlatDeck(root, { minX: NORTH.minX-outerShoulderWidth, maxX: NORTH.minX,
    minZ: SC9_NORTH_APRON.maxZ, maxZ: LENGTH }, roadMat, .028);
  addFlatDeck(root, { minX: SOUTH.maxX, maxX: SOUTH.maxX+outerShoulderWidth,
    minZ: 82, maxZ: LENGTH }, roadMat, .028);
  root.add(box(2.4, 0.05, LENGTH - 86, gravel, [-2.2, 0.025, 82 + (LENGTH - 86) / 2]));
  root.add(box(2.4, 0.05, LENGTH - 86, gravel, [34.2, 0.025, 82 + (LENGTH - 86) / 2]));
  // A flush median begins below the raised median. No dashed cross stripes
  // across the active return connector.
  root.add(box(4.2, 0.05, 16, material('#3f4740', { roughness: 1 }), [16, 0.03, 132]));

  // Street lights every 70 m.
  for (let z = 140; z < LENGTH; z += 70) {
    if (z < 217 || (z > 266 && z < 408) || (z > 510 && z < 691) || z > 760) lightPole(root, -1.5, z, 1);
    const southLampZ = z + 30;
    if (southLampZ < 217 || (southLampZ > 270 && southLampZ < 425) || southLampZ > 464) {
      lightPole(root, 33.6, southLampZ, -1);
    }
  }

  // Overhead gantry and I-77 shield at the start of the interstate.
  root.add(box(0.3, 7.2, 0.3, material('#767d83', { metalness: 0.4 }), [-0.9, 3.6, 190]));
  root.add(box(0.3, 7.2, 0.3, material('#767d83', { metalness: 0.4 }), [33.4, 3.6, 190]));
  root.add(box(35, 0.35, 0.35, material('#767d83', { metalness: 0.4 }), [16.2, 7.2, 190]));
  signBoard(root, 'Rock Hill  12\nFort Mill  20', { x: 25.4, y: 5.95, z: 189, w: 6.4, h: 2.1 });

  addOverpasses(root, colliders, roadMat);
  const overpassDetails = createOverpassDetailStream(root, { mobile: settings.mobile });
  for (const z of I77_OVERPASSES) {
    signBoard(root, 'BRIDGE\nROAD', { x: 8, y: 8.0, z, w: 3.4, h: 1.4, bg: '#22492f' });
  }

  // Two paved, marked ramp mouths and a through aisle connect the fuel stop
  // directly to northbound traffic, without opening the median or crossing southbound.
  signBoard(root, 'EXIT 82\nRock Hill · Fuel →', { x: -4, y: 4.1, z: 465, w: 6.5, h: 2.3, rotation: Math.PI }).name = 'corridor-sign-exit-82-rock-hill';
  signBoard(root, 'I-77 NORTH\nCharlotte ↑', { x: -29, y: 3.6, z: 626, w: 5.6, h: 2.0 });
  const i277Roads = addI277Connector(root,{roadMat,grounds,colliders});
  const exit13Roads = addExit13Mouths(root,{roadMat,grounds});
  const southernRoads = mountSouthernMouth(root,{roadMat,grounds});
  const yorkRoads = mountYorkExits(root,{roadMat,grounds});
  const serviceRoads = [];
  const addServiceRoute = (points, name, label, tag) => {
    for (let i = 1; i < points.length; i += 1) {
      const from = points[i - 1];
      const to = points[i];
      const x = (from.x + to.x) / 2;
      const z = (from.z + to.z) / 2;
      const d = Math.hypot(to.x - from.x, to.z - from.z);
      const rotation = Math.atan2(to.x - from.x, to.z - from.z);
      const width = tag === 'richburg-ramp' ? RICHBURG_NORTH_SERVICE_WIDTH : 8.2;
      const deck = box(width, 0.07, d + 1.6, roadMat, [x, 0.04, z]);
      deck.rotation.y = rotation;
      deck.name = name + i;
      root.add(deck);
      serviceRoads.push({ from, to, width, label });
      for (const side of [-1, 1]) {
        const paint = {
          x: x + Math.cos(rotation) * side * 3.7,
          z: z - Math.sin(rotation) * side * 3.7,
          w: 0.22, d: d - 1.5, y: 0.092, color: side === 1 ? LANE_YELLOW : LANE_WHITE, rotation,
        };
        // The southbound Richburg entrance and return share the through lane
        // briefly. Trim the visual stripe, not the deck or drivable surface.
        const visible = tag === 'richburg-south-ramp'
          ? clipCorridorPaintOutsideX(paint, SOUTH.maxX)
          : paint;
        if (visible) paintBox(root, visible);
      }
      // Small footprint strips approximate the diagonal deck for ground queries.
      const slices = Math.ceil(d / 3);
      for (let j = 0; j <= slices; j += 1) {
        const f = j / slices;
        const gx = from.x + (to.x - from.x) * f;
        const gz = from.z + (to.z - from.z) * f;
        grounds.push({ minX: gx - 4, maxX: gx + 4, minZ: gz - 2, maxZ: gz + 2,
          top: 0.075, y: 0.075, tag });
      }
    }
  };
  addServiceRoute(ROCK_HILL_DRIVE, 'i77-rock-hill-deck-', 'Rock Hill Fuel & Go', 'exit-ramp');
  addServiceRoute(RICHBURG_NORTH_SERVICE_LANE, 'i77-richburg-deck-', RICHBURG_REST.label, 'richburg-ramp');
  addServiceRoute(RICHBURG_SOUTH_DRIVE, 'i77-richburg-south-deck-', RICHBURG_SOUTH.label, 'richburg-south-ramp');
  signBoard(root, 'RICHBURG\nREST AREA →', { x: -4, y: 4.65, z: 216, w: 7.1, h: 2.3, rotation: Math.PI, bg: '#274a7a' });
  signBoard(root, 'I-77 NORTH\nCHARLOTTE ↑', { x: -41, y: 3.6, z: 340, w: 5.8, h: 2.0, bg: '#274a7a' });
  addCatawbaCrossing(root,{north:NORTH,south:SOUTH,serviceRoads,
    colliders,low:settings.mobile||settings.detail==='low'});
  const restLot = box(33, 0.07, 56, roadMat, [-48, 0.025, 319]);
  restLot.name = 'richburg-parking-forecourt';
  root.add(restLot);
  grounds.push({ minX: -64.5, maxX: -31.5, minZ: 291, maxZ: 347, top: 0.06, y: 0.06, tag: 'richburg-parking' });
  // Park perpendicular to the through aisle. No stalls, curb or bollards block
  // the ramp, and the passenger can walk from the stalls to the shelter entry.
  for (let i = 0; i < 5; i += 1) paintBox(root, { x: -46, z: 329 + i * 2.6, w: 5.8, d: 0.14, y: 0.083 });
  paintBox(root, { x: -46, z: 326.7, w: 5.8, d: 0.15, y: 0.084, color: LANE_YELLOW });
  const shelterTrim = material('#3c493f', { roughness: 0.9 });
  const shelterWall = material('#b6a288', { roughness: 0.96 });
  const shelterSlab = material('#b0a899', { roughness: 0.95 });
  const restFloor = box(15, 0.08, 12, shelterSlab, [-54.5, 0.08, 312]);
  restFloor.name = 'richburg-shelter-floor';
  root.add(restFloor);
  grounds.push({ minX: -62, maxX: -47, minZ: 306, maxZ: 318, top: 0.12, y: 0.12, tag: 'richburg-shelter' });
  const wall = (x, z, w, d) => {
    root.add(box(w, 2.85, d, shelterWall, [x, 1.54, z]));
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY: 0.12, maxY: 2.965, tag: 'richburg-shelter-wall' });
  };
  wall(-61.4, 312, 0.32, 11.5);
  wall(-54.4, 306.3, 14.25, 0.32);
  wall(-54.4, 317.7, 14.25, 0.32);
  wall(-47.4, 308.4, 0.32, 3.8);
  wall(-47.4, 315.6, 0.32, 3.8);
  root.add(box(16.4, 0.35, 13.1, shelterTrim, [-54.5, 3.13, 312]));
  root.add(box(16.8, 0.12, 13.4, shelterTrim, [-54.5, 3.34, 312]));
  const shelterSign = signBoard(root, 'RICHBURG\nREST SHELTER', { x: -47.15, y: 2.66, z: 312, w: 3.5, h: 0.55, rotation: Math.PI / 2, bg: '#345446' });
  shelterSign.name = 'richburg-shelter-entry-sign';
  const wood = material('#77563c', { roughness: 0.96 });
  for (const z of [308.6, 315.4]) {
    root.add(box(3.2, 0.14, 0.62, wood, [-57.5, 0.58, z]));
    root.add(box(3.2, 0.5, 0.13, wood, [-57.5, 0.85, z - 0.25]));
    root.add(box(0.17, 0.48, 0.47, shelterTrim, [-58.72, 0.29, z]));
    root.add(box(0.17, 0.48, 0.47, shelterTrim, [-56.28, 0.29, z]));
    colliders.push({ minX: -59.1, maxX: -55.9, minZ: z - 0.36, maxZ: z + 0.31, maxY: 1.1, tag: 'richburg-bench' });
  }
  const walk = box(9.4, 0.08, 2.8, shelterSlab, [-43.3, 0.065, 312]);
  walk.name = 'richburg-parking-to-shelter';
  root.add(walk);
  grounds.push({ minX: -48, maxX: -38.6, minZ: 310.6, maxZ: 313.4, top: 0.105, y: 0.105, tag: 'richburg-shelter-walk' });

  // This counterpart is in the same scene and has its own southbound exit,
  // visitor walk and return slip lane. The through lane stays clear of bays.
  signBoard(root, 'RICHBURG SOUTH\nREST AREA →', { x: 37, y: 4.65, z: 472, w: 7, h: 2.25, bg: '#274a7a' })
    .name = 'richburg-south-entry-sign';
  signBoard(root, 'I-77 SOUTH\nCHESTER ↑', { x: 62.5, y: 3.6, z: 300, w: 6, h: 2.05, rotation: Math.PI, bg: '#274a7a' })
    .name = 'richburg-south-rejoin-sign';
  const southLot = box(36, 0.07, 58, roadMat, [68, 0.025, 327]);
  southLot.name = 'richburg-south-parking';
  root.add(southLot);
  grounds.push({ minX: 50, maxX: 86, minZ: 298, maxZ: 356, top: 0.06, y: 0.06, tag: 'richburg-south-parking' });
  for (let i = 0; i < 6; i += 1) paintBox(root, { x: 65, z: 337.2 + i * 2.8, w: 7, d: 0.14, y: 0.083 });
  // Wheel stops are low dressing; the east end also gets a raised pedestrian way.
  const wheelStop = material('#b7ad99', { roughness: 0.96 });
  for (let i = 0; i < 5; i += 1) root.add(box(0.22, 0.095, 1.55, wheelStop, [68.4, 0.10, 338.6 + i * 2.8]));
  const southWalk = box(8.8, 0.08, 2.8, shelterSlab, [63.4, 0.065, 325]);
  southWalk.name = 'richburg-south-parking-to-shelter';
  root.add(southWalk);
  grounds.push({ minX: 59, maxX: 67.8, minZ: 323.6, maxZ: 326.4, top: 0.105, y: 0.105, tag: 'richburg-south-walk' });
  const southFloor = box(15, 0.08, 12, shelterSlab, [74.5, 0.08, 325]);
  southFloor.name = 'richburg-south-shelter-floor';
  root.add(southFloor);
  grounds.push({ minX: 67, maxX: 82, minZ: 319, maxZ: 331, top: 0.12, y: 0.12, tag: 'richburg-south-shelter' });
  const southWall = (x, z, w, d) => {
    root.add(box(w, 2.85, d, shelterWall, [x, 1.54, z]));
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY: 0.12, maxY: 2.965, tag: 'richburg-south-wall' });
  };
  southWall(81.7, 325, 0.32, 11.5);
  southWall(74.4, 319.3, 14.4, 0.32);
  southWall(74.4, 330.7, 14.4, 0.32);
  southWall(67.3, 321.3, 0.32, 3.8);
  southWall(67.3, 328.7, 0.32, 3.8);
  root.add(box(16.5, 0.38, 13.5, shelterTrim, [74.5, 3.13, 325]));
  const kioskColor = material('#325865', { roughness: 0.7 });
  for (const z of [322.45, 327.55]) {
    root.add(box(0.8, 1.9, 1.18, kioskColor, [80.6, 1.07, z]));
    root.add(box(0.025, 0.9, 0.98, paintMaterial('#9abbba'), [80.19, 1.36, z]));
    colliders.push({ minX: 80.17, maxX: 81.02, minZ: z - 0.62, maxZ: z + 0.62, maxY: 2.03, tag: 'richburg-south-vending-prop' });
  }
  const info = signBoard(root, 'PIEDMONT\nChester · SC-9', { x: 78.5, y: 1.6, z: 329.4, w: 4.6, h: 1.8, bg: '#345446' });
  info.name = 'richburg-south-piedmont-info';
  for (const z of [310, 314.5]) {
    root.add(box(3.2, 0.16, 0.8, wood, [75.5, 0.73, z]));
    for (const x of [74.25, 76.75]) root.add(box(0.13, 0.65, 0.72, shelterTrim, [x, 0.34, z]));
    colliders.push({ minX: 73.9, maxX: 77.1, minZ: z - 0.47, maxZ: z + 0.47, maxY: 0.81, tag: 'richburg-south-picnic' });
  }
  const restroomTile = richburgFloor(settings.mobile || settings.detail === 'low');
  const restrooms = RICHBURG_RESTROOMS.map((restroom) => addRichburgRestroom(root, colliders, grounds, restroom, restroomTile));
  root.add(box(34, 0.07, 46, roadMat, [-48, 0.025, 604]));
  grounds.push({ minX: -65, maxX: -31, minZ: 581, maxZ: 627, top: 0.06, y: 0.06, tag: 'fuel-forecourt' });
  for (const x of [-52, -48, -44]) paintBox(root, { x, z: 614, w: 0.15, d: 5, y: 0.08 });
  // Canopy, pumps, store.
  root.add(box(18, 0.6, 12, material('#d8dcdd', { roughness: 0.55 }), [-48, 4.4, 602]));
  root.add(box(0.4, 4.1, 0.4, material('#7b8288', { metalness: 0.4 }), [-40, 2.05, 597]));
  root.add(box(0.4, 4.1, 0.4, material('#7b8288', { metalness: 0.4 }), [-56, 2.05, 597]));
  for (const x of [-43, -48, -53]) {
    root.add(box(0.7, 1.8, 0.7, material('#c4c9cb', { roughness: 0.5 }), [x, 0.9, 602]));
    root.add(box(0.42, 0.7, 0.2, material('#1d2328'), [x, 1.35, 602.4]));
  }
  root.add(box(13, 4.2, 9, material('#d7d0bf', { roughness: 0.85 }), [-62, 2.1, 606]));
  root.add(box(11, 1.1, 0.14, material('#20323a', { metalness: 0.3, roughness: 0.2 }), [-62, 2.5, 601.4]));
  root.add(box(1.4, 2.4, 0.14, material('#404a50'), [-58, 1.2, 601.4]));
  signBoard(root, 'FUEL & GO\nRock Hill', { x: -48, y: 5.0, z: 596, w: 7.2, h: 1.6, bg: '#7c2f24' });
  colliders.push({ minX: -69, maxX: -55, minZ: 601, maxZ: 611, tag: 'fuel-store', maxY: 4.2 });
  colliders.push({ minX: -57, maxX: -39, minZ: 598, maxZ: 606, tag: 'fuel-canopy', maxY: 4.7 });

  const oldTown = mountRockHillOldTown(root, colliders, grounds, { roadMat, low: settings.mobile || settings.detail === 'low' });
  const library=buildRockHillMainLibrary({mobile:settings.mobile||settings.detail==='low'});
  root.add(library.root);
  grounds.push(...library.grounds);
  colliders.push(...library.colliders);
  const fireMuseum = buildRockHillFireMuseum({mobile:settings.mobile || settings.detail==='low'});
  root.add(fireMuseum.root);
  grounds.push(...fireMuseum.grounds);
  colliders.push(...fireMuseum.colliders);
  const crossPointe = buildRockHillCrossPointe();
  root.add(crossPointe.root);
  grounds.push(...crossPointe.grounds);
  colliders.push(...crossPointe.colliders);
  const wilsonPost = buildRockHillWilsonPost({mobile:settings.mobile || settings.detail==='low'});
  root.add(wilsonPost.root);
  grounds.push(...wilsonPost.grounds);
  colliders.push(...wilsonPost.colliders);
  const piedmontVisitor = buildRockHillPiedmontVisitor({mobile:settings.mobile || settings.detail==="low"});
  root.add(piedmontVisitor.root);
  grounds.push(...piedmontVisitor.grounds);
  colliders.push(...piedmontVisitor.colliders);
  const rockHillReturnFrontage=mountRockHillReturnFrontage(root,grounds,colliders,{roadMat});
  const colleges = buildRockHillCollegeCampuses({ roadMat, mobile: settings.mobile || settings.detail === 'low' });
  root.add(colleges.root);
  grounds.push(...colleges.grounds);
  colliders.push(...colleges.colliders);

  // Southbound off-ramp: Exit 78 to SC-9. Paved, marked and railed, so the
  // drive home stays on the road the GPS is counting down.
  let exitRampDeck;
  {
    const from = OFF_RAMP.diverge;
    const to = OFF_RAMP.join;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const ramp = box(OFF_RAMP.width, 0.08, length, roadMat, [(from.x + to.x) / 2, 0.035, (from.z + to.z) / 2]);
    ramp.rotation.y = angle;
    ramp.name='exit-78-pbr-ramp';
    root.add(ramp);
    exitRampDeck=ramp;
    // The shared fork has one set of markings, planned with the through lanes.
    addFlatDeck(root, SC9_FORK_APRON, roadMat, .027);
    // Barriers both sides, as a chain of short posts so the collision boxes can
    // stay axis-aligned while the road runs diagonally. The return ramp crosses
    // this one, so a post that would stand in the drive-home lane is left out:
    // the two exits share their last stretch to SC-9, and a barrier there
    // stopped the car mid-ramp with its wheels still on the pavement.
    for (const side of [-1, 1]) {
      const ox = Math.cos(angle) * side * (OFF_RAMP.width / 2 + 1.1);
      const oz = -Math.sin(angle) * side * (OFF_RAMP.width / 2 + 1.1);
      for (let t = 0.08; t < 0.96; t += 0.11) {
        const x = from.x + dx * t + ox;
        const z = from.z + dz * t + oz;
        if (insideReturnLane(x, z, 2.4, { minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.9, maxZ: z + 0.9 })) continue;
        root.add(box(0.16, 0.72, 1.5, material('#9aa1a6', { metalness: 0.5, roughness: 0.4 }), [x, 0.36, z]));
        colliders.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.9, maxZ: z + 0.9, tag: 'off-ramp-barrier', maxY: 0.8 });
      }
    }
    // The drivable and walkable surface, as axis-aligned steps along the ramp.
    grounds.push({ minX: 18, maxX: 32, minZ: 74, maxZ: 160, top: 0.07, y: 0.07, tag: 'off-ramp' });
    grounds.push({ minX: 10, maxX: 30, minZ: 70, maxZ: 130, top: 0.07, y: 0.07, tag: 'off-ramp' });
    grounds.push({ minX: 3, maxX: 20, minZ: 50, maxZ: 100, top: 0.07, y: 0.07, tag: 'off-ramp' });
    grounds.push({ minX: -2, maxX: 10, minZ: 34, maxZ: 70, top: 0.07, y: 0.07, tag: 'off-ramp' });
  }
  // --- Southbound exit back to Chester -------------------------------------
  // The corridor used to be one-way in practice: the south carriageway ran out
  // of road at the Chester end and the player had no way home except a menu.
  // This is the physical exit, from the southbound lane onto SC-9 and back into
  // the block.
  const { from: rampFrom, to: rampTo, width: rampWidth } = RETURN_ROAD;
  const rampDx = rampTo.x - rampFrom.x;
  const rampDz = rampTo.z - rampFrom.z;
  const returnRamp = box(rampWidth, 0.08, Math.hypot(rampDx, rampDz) + 4, roadMat,
    [(rampFrom.x + rampTo.x) / 2, 0.04, (rampFrom.z + rampTo.z) / 2]);
  returnRamp.rotation.y = Math.atan2(rampDx, rampDz);
  returnRamp.name = 'sc9-return-ramp';
  root.add(returnRamp);
  const returnApron = box(17, 0.08, 16, roadMat, [1.5, 0.03, -4]);
  returnApron.name = 'sc9-return-apron';
  root.add(returnApron);
  grounds.push({ minX: -6, maxX: 34, minZ: 44, maxZ: 132, top: 0.06, y: 0.06, tag: 'chester-return' });
  grounds.push({ minX: -7, maxX: 10, minZ: -12, maxZ: 3, top: 0.06, y: 0.06, tag: 'chester-return-gate' });
  // In the compressed southbound approach there is room for one advance
  // notice and one exit marker, not two signs on top of each other at z=150.
  // Keep both the panel and its supports outside the drivable shoulder.
  const exitZ = CORRIDOR_LANDMARKS.exit84.z;
  const exitSignX = SOUTH.maxX + 5.2;
  const supportMaterial = material('#767d83', { metalness: 0.4, roughness: 0.65 });
  for (const {id, z, label, height} of [
    { id: 'advance', z: exitZ + 75, label: 'EXIT 78 AHEAD\nChester · SC-9', height: 2.1 },
    { id: 'exit', z: exitZ, label: 'EXIT 78\nChester · SC-9', height: 1.9 },
  ]) {
    const y = 4.05;
    const name = 'chester-exit-78-' + id;
    const panel = signBoard(root, label, { x: exitSignX, y, z, w: 5.5, h: height, rotation: Math.PI });
    panel.name = name;
    const postHeight = y - height / 2 + 0.13;
    for (const side of [-1, 1]) {
      const post = box(0.16, postHeight, 0.16, supportMaterial, [
        exitSignX + side * 1.95, postHeight / 2, z + 0.13,
      ]);
      post.name = name + '-post-' + (side === -1 ? 'west' : 'east');
      root.add(post);
    }
  }
  signBoard(root, 'CHESTER\nSC-9 WEST', { x: 9, y: 4.4, z: 62, w: 4.6, h: 1.8, bg: '#274a7a' });
  root.add(box(0.2, 4.0, 0.2, material('#767d83'), [7, 2.0, 62]));

  // A broad paved crossover before the arrival threshold lets a driver
  // turn back without leaving the road or touching the raised median.
  const turnaround = box(32, 0.08, TURNAROUND.width, roadMat, [16, 0.04, TURNAROUND.from.z]);
  turnaround.name = 'i77-return-turnaround';
  root.add(turnaround);
  grounds.push({ minX: 0, maxX: 32, minZ: 842, maxZ: 878, top: 0.08, y: 0.08, tag: 'return-turnaround' });
  signBoard(root, 'CHESTER\nRETURN TURN', { x: 2, y: 3.4, z: 834, w: 4.8, h: 1.8 });

  // State line.
  signBoard(root, 'WELCOME TO\nNORTH CAROLINA', { x: 8, y: 4.4, z: CORRIDOR_LANDMARKS.stateLine.z, w: 6.6, h: 2.3, bg: '#274a7a' });
  root.add(box(0.22, 4.0, 0.22, material('#767d83'), [4.2, 2.0, CORRIDOR_LANDMARKS.stateLine.z]));
  root.add(box(0.22, 4.0, 0.22, material('#767d83'), [11.8, 2.0, CORRIDOR_LANDMARKS.stateLine.z]));

  // Charlotte skyline and the arrival gate.
  signBoard(root, '721 EAST\nAPARTMENTS', { x: 8, y: 4.4, z: CORRIDOR_LANDMARKS.arrival.z, w: 5.6, h: 2.1, bg: '#1a2a3a' });
  root.add(box(0.22, 4.0, 0.22, material('#767d83'), [4.2, 2.0, CORRIDOR_LANDMARKS.arrival.z]));
  root.add(box(0.22, 4.0, 0.22, material('#767d83'), [11.8, 2.0, CORRIDOR_LANDMARKS.arrival.z]));

  // --- Near tree line, mileposts, water towers and roadside signs -----------
  // The far tree rows sat 85 m out, so the verge beside the car looked bare.
  // This row runs 22–34 m off the carriageway as two instanced meshes (trunks
  // and crowns), and keeps clear of the exit ramp, the fuel forecourt and the
  // Charlotte gate.
  {
    const spots = [];
    for (let i = 0; i < 44; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 34 + Math.floor(i / 2) * 44;
      const jitter = ((i * 37) % 11) - 5;
      const x = side < 0 ? -22 - (i % 4) * 3.5 + jitter * 0.6 : 38 + (i % 4) * 3.5 + jitter * 0.6;
      if (side < 0 && ((z > 230 && z < 445) || (z > 450 && z < 760))) continue; // service-ramp corridors
      if (side > 0 && z > 220 && z < 465) continue; // southbound ramps and visitor plaza
      if (z > 880) continue;                        // Charlotte gate
      spots.push({ x, z, scale: 0.8 + ((i * 13) % 7) * 0.08 });
    }
    if (spots.length) {
      const trunks = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.16, 0.24, 3.2, 6),
        material('#4a3a2c', { roughness: 1 }),
        spots.length,
      );
      const crowns = new THREE.InstancedMesh(
        new THREE.ConeGeometry(2.1, 5.4, 7),
        material('#2f4a30', { roughness: 1 }),
        spots.length,
      );
      const matrix = new THREE.Matrix4();
      spots.forEach((spot, index) => {
        trunks.setMatrixAt(index, matrix.makeScale(spot.scale, spot.scale, spot.scale).setPosition(spot.x, 1.6 * spot.scale, spot.z));
        crowns.setMatrixAt(index, matrix.makeScale(spot.scale, spot.scale, spot.scale).setPosition(spot.x, 5.6 * spot.scale, spot.z));
      });
      trunks.name = 'i77-verge-trunks';
      crowns.name = 'i77-verge-crowns';
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      root.add(trunks, crowns);
    }
  }

  // Mileposts on the right shoulder, one every 150 m: a post and a plate, each
  // instanced once.
  {
    const mileZ = [];
    for (let z = 210; z < 880; z += 150) mileZ.push(z);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), material('#2f4a30', { roughness: 0.85 }), mileZ.length);
    const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.5, 0.04), material('#e7e2cf', { roughness: 0.8 }), mileZ.length);
    const matrix = new THREE.Matrix4();
    mileZ.forEach((z, index) => {
      posts.setMatrixAt(index, matrix.makeTranslation(35.8, 0.6, z));
      plates.setMatrixAt(index, matrix.makeTranslation(35.8, 1.32, z));
    });
    posts.name = 'i77-mileposts';
    plates.name = 'i77-milepost-plates';
    posts.computeBoundingSphere();
    plates.computeBoundingSphere();
    root.add(posts, plates);
  }

  // Two water towers give the corridor distance cues at either end.
  const waterTower = (x, z) => {
    const steel = material('#8d979c', { metalness: 0.35, roughness: 0.55 });
    const tower = new THREE.Group();
    tower.name = 'i77-water-tower';
    for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
      tower.add(box(0.5, 12, 0.5, steel, [dx, 6, dz]));
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 4.4, 14), material('#c3c9c8', { roughness: 0.6 }));
    tank.position.y = 14.2;
    tower.add(tank);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.6, 14), steel);
    cap.position.y = 17.2;
    tower.add(cap);
    tower.position.set(x, 0, z);
    root.add(tower);
  };
  waterTower(-64, 330);
  waterTower(76, 720);

  // Roadside distance signs, so the driver passing the trees still knows how
  // far Charlotte is. Both stand outside the southbound edge line.
  signBoard(root, 'Charlotte  18\nRock Hill  12', { x: 37.4, y: 3.3, z: 280, w: 5.0, h: 1.9 });
  root.add(box(0.18, 3.0, 0.18, material('#767d83', { metalness: 0.4 }), [37.4, 1.5, 280]));
  signBoard(root, 'Fort Mill  6\nCharlotte  18', { x: 37.4, y: 3.3, z: 700, w: 5.0, h: 1.9 });
  root.add(box(0.18, 3.0, 0.18, material('#767d83', { metalness: 0.4 }), [37.4, 1.5, 700]));

  // A maintenance truck and cones on the fuel forecourt: a stopped vehicle the
  // driver actually sees, clear of every lane and the pumps.
  {
    const truck = trafficCar('#d8a13a', true);
    truck.position.set(-62, 0.06, 620);
    truck.rotation.y = Math.PI / 2;
    truck.name = 'i77-forecourt-truck';
    root.add(truck);
    const cones = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.22, 0.7, 8),
      material('#e06a2b', { roughness: 0.8 }),
      4,
    );
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 4; i += 1) cones.setMatrixAt(i, matrix.makeTranslation(-57 + i * 1.4, 0.35, 619));
    cones.name = 'i77-forecourt-cones';
    cones.computeBoundingSphere();
    root.add(cones);
  }

  // Roadside vegetation: trees and grass clumps line the verges so the
  // interstate reads as a real highway cutting through countryside, not a
  // floating road on empty green. Placed off the carriageway and clear of
  // the drive-home ramp and every landmark.
  const vergeTrees = [];
  const vergeZ = [120, 190, 260, 330, 400, 470, 540, 610, 680, 750, 820, 890];
  const vergeX = [-85, 115];
  for (const z of vergeZ) {
    for (const x of vergeX) {
      if (x<0&&z===820) continue;
      const kind = z % 3 === 0 ? 'pine' : 'oak';
      const season = z % 4 === 0 ? 'autumn' : 'summer';
      const tree = createTree({ x, z, kind, season, height: 4 + (z % 7), trunkRadius: 0.22 });
      tree.position.y = 0;
      root.add(tree);
      vergeTrees.push(tree);
      // Grass clump beside each tree.
      root.add(createGrassClump({ x: x + (x < 0 ? -2.5 : 2.5), z, radius: 0.6 }));
    }
  }

  // A paved forecourt carries the carriageway under the gate; without it the
  // last 24 m of the drive fell onto the verge.
  root.add(box(38, 0.08, 72, roadMat, [16, 0.03, 928]));
  root.add(box(0.16, 0.02, 32, material('#ded9c5', { roughness: 0.8 }), [8.2, 0.078, 908]));
  grounds.push({ minX: -3, maxX: 35, minZ: 892, maxZ: 964, top: 0.07, y: 0.07, tag: 'arrival-forecourt' });
  const towerColors = ['#7e8c96', '#6e7c88', '#8a949c', '#67737d', '#94a0a7'];
  for (let i = 0; i < 11; i += 1) {
    // Skyline blocks sit well clear of both carriageways and behind the gate.
    const x = i < 6 ? -82 + i * 9.2 : 66 + (i - 6) * 9.2;
    const z = 986 + (i % 2) * 14;
    const height = 18 + ((i * 13) % 38);
    const depth = 8 + (i % 3) * 3;
    root.add(box(7.2, height, depth, material(towerColors[i % towerColors.length], { roughness: 0.7, metalness: 0.15 }), [x, height / 2, z]));
    for (let row = 2; row < height - 2; row += 3.2) {
      root.add(box(6.4, 0.55, 0.06, material('#243440', { roughness: 0.25, metalness: 0.2 }), [x, row, z - depth / 2 - 0.04]));
    }
  }

  root.add(box(3.0, 11, 3.0, material('#c9b16a', { metalness: 0.5, roughness: 0.35 }), [-4, 5.5, 930]));
  signBoard(root, '721 EAST\nAPARTMENTS', { x: 7, y: 6.0, z: 924, w: 10.0, h: 2.6, bg: '#6b3f2a' });
  root.add(box(0.5, 9.2, 0.5, material('#6b4f34'), [-1, 4.6, 924]));
  root.add(box(0.5, 9.2, 0.5, material('#6b4f34'), [15, 4.6, 924]));
  root.add(box(17, 0.5, 0.6, material('#6b4f34'), [7, 9.2, 924]));

  // Moving traffic: northbound and southbound, sedans, SUVs and semis.
  const colors = ['#8c4a45', '#3f5f7a', '#6d7175', '#b8b3a3', '#2f4a3d', '#7a5c3e'];
  for (let i = 0; i < 9; i += 1) {
    const northbound = i % 2 === 0;
    const truck = i === 2 || i === 5 || i === 7;
    const kind=truck?'semi':i%3===1?'suv':'sedan';
    const car = makeInterstateVehicle(kind,colors[i % colors.length]);
    root.add(car);
    let x = northbound ? LANES_N[i % 3] : LANES_S[i % 3];
    let z = [91,124,176,324,412,500,588,676,764][i];
    // Every car sits on its own carriageway, and nosing its way onto SC-9 it
    // shares the merge with the drive-home ramp: a car parked there blocks the
    // return trip before it has left the corridor. Each one keeps its own lane,
    // just further down the road, so a crowded merge never removes traffic.
    const halfWidth = truck ? 1.3 : 1.05;
    const halfLength = truck ? 6.05 : kind==='suv'?2.29:2.16;
    const swath = { minX: x - halfWidth, maxX: x + halfWidth, minZ: z - halfLength, maxZ: z + halfLength };
    while (insideReturnLane(x, z, 4.5, { ...swath, minZ: z - halfLength, maxZ: z + halfLength })) {
      z = northbound ? z + 34 : z - 34;
    }
    car.position.set(x,.04,z);car.rotation.y=northbound?0:Math.PI;
    const collider = { minX: x - halfWidth, maxX: x + halfWidth, minZ: z - halfLength, maxZ: z + halfLength, tag: 'traffic', maxY: truck ? 3.85 : kind==='suv'?1.72:1.5 };
    colliders.push(collider);
    traffic.push({
      mesh: car,
      x,
      z,
      speed: truck ? 15 + (i % 3) : 21 + (i % 4) * 2,
      baseSpeed: truck ? 15 + (i % 3) : 21 + (i % 4) * 2,
      direction: northbound ? 1 : -1,
      halfWidth,
      halfLength,
      collider,
    });
  }

  // Real Piedmont around the compressed carriageway: the I-77 extract's own
  // elevation, waterways and the Rock Hill settlement that the exit serves.
  // The playable lanes stay authored, so the fabric is flattened along them and
  // no real footprint is allowed inside the driving corridor.
  const geoQuality = settings.detail === 'low' ? 'low' : settings.detail === 'ultra' ? 'high' : 'balanced';
  // Keep the coarse real terrain (including streamed place layers) below
  // both carriageways, the return apron and the Rock Hill service ramps.
  const bridgeClearings = [...overpassClearings(), CATAWBA_CHANNEL, I277_CORRIDOR_GRADING, ...YORK_I77_EXITS.map(exit=>exit.zone), ...library.clearings, ...fireMuseum.clearings, ...crossPointe.clearings, ...wilsonPost.clearings, ...piedmontVisitor.clearings,
    { minX:-82,maxX:6,minZ:860,maxZ:897 }, { minX:24,maxX:83,minZ:829,maxZ:901 }];
  const gradedDeck = [
    ...bridgeClearings, OLD_TOWN_ROCK_HILL.grading, ROCK_HILL_COLLEGES.clearing,
    { minX: -69, maxX: 37, minZ: -12, maxZ: 964 },
    { minX: 28, maxX: 86, minZ: 217, maxZ: 465 },
  ];
  const geo = attachRealPlace(root, 'i77', {
    quality: geoQuality,
    radius: 1400,
    transform: { x: 16, z: 450 },
    layers: {
      flattenWorld: gradedDeck,
      terrainCutoutsWorld: [CATAWBA_CHANNEL],
      streets: false,
      flatten: [
        { x: 0, z: -400, r: 140 }, { x: 0, z: -150, r: 140 },
        { x: 0, z: 100, r: 140 }, { x: 0, z: 350, r: 140 },
      ],
      clearings: [...bridgeClearings, OLD_TOWN_ROCK_HILL.grading, ROCK_HILL_COLLEGES.clearing, { minX: -69, maxX: 120, minZ: -140, maxZ: 1040 }],
      exaggerate: 1.8,
    },
  });

  // Rock Hill and Fort Mill, from their own extracts, at their real places on
  // the corridor: Rock Hill around Exit 82, Fort Mill up by the state line.
  const geoRockHill = attachRealPlace(root, 'rock-hill', {
    quality: geoQuality,
    radius: settings.mobile ? 450 : 750,
    residency: settings.mobile ? { x: 16, z: 520, loadWithin: 210, releaseBeyond: 300 } : null,
    transform: { x: 16, z: 520 },
    layers: {
      flattenWorld: gradedDeck,
      terrainCutoutsWorld: [CATAWBA_CHANNEL],
      flatten: [
        { x: 0, z: -80, r: 150 }, { x: 0, z: 170, r: 150 }, { x: 0, z: 420, r: 150 },
      ],
      featureBand: I77_DISTRICT_FEATURE_BANDS.rockHill,
      clearings: [...bridgeClearings, OLD_TOWN_ROCK_HILL.grading, ROCK_HILL_COLLEGES.clearing, { minX: -69, maxX: 130, ...I77_DISTRICT_FEATURE_BANDS.rockHill }],
      exaggerate: 1.8,
    },
  });
  const geoFortMill = attachRealPlace(root, 'fort-mill', {
    quality: geoQuality,
    radius: settings.mobile ? 400 : 620,
    residency: settings.mobile ? { x: 16, z: CORRIDOR_LANDMARKS.fortMill.z, loadWithin: 185, releaseBeyond: 270 } : null,
    transform: { x: 16, z: CORRIDOR_LANDMARKS.fortMill.z },
    layers: {
      flattenWorld: gradedDeck,
      terrainCutoutsWorld: [CATAWBA_CHANNEL],
      flatten: [{ x: 0, z: -100, r: 160 }, { x: 0, z: 160, r: 160 }],
      featureBand: I77_DISTRICT_FEATURE_BANDS.fortMill,
      clearings: [...bridgeClearings, OLD_TOWN_ROCK_HILL.grading, ROCK_HILL_COLLEGES.clearing, { minX: -60, maxX: 130, ...I77_DISTRICT_FEATURE_BANDS.fortMill }],
      exaggerate: 1.8,
    },
  });

  // Real instanced backcountry meshes enter and leave the live scene through
  // the existing residency hook. These decorative hillsides never alter roads.
  let forestTerrain = null;
  let forestPlaces = [null, null, null];
  const terrainForForest = () => {
    if (geo.place === forestPlaces[0] && geoRockHill.place === forestPlaces[1] &&
      geoFortMill.place === forestPlaces[2]) return forestTerrain;
    const next = [geo.place, geoRockHill.place, geoFortMill.place];
    forestPlaces = next;
    forestTerrain = {
      heightAt(x, z) {
        let y = -0.06;
        if (next[0]) y = Math.max(y, next[0].heightAt(x, z));
        if (next[1] && Math.abs(z - 520) <= (settings.mobile ? 450 : 750)) {
          y = Math.max(y, next[1].heightAt(x, z));
        }
        if (next[2] && Math.abs(z - CORRIDOR_LANDMARKS.fortMill.z) <= (settings.mobile ? 400 : 620)) {
          y = Math.max(y, next[2].heightAt(x, z));
        }
        return y;
      },
    };
    return forestTerrain;
  };
  const forest = createCorridorForestStream(root, {
    mobile: settings.mobile,
    sampleTerrain: terrainForForest,
    exclude: (x, z) => avoidsRockHillReturnTrees(x,z) || [...bridgeClearings, OLD_TOWN_ROCK_HILL.grading, ROCK_HILL_COLLEGES.clearing].some(b => x > b.minX - 3 && x < b.maxX + 3 && z > b.minZ - 3 && z < b.maxZ + 3),
  });

  root.traverse(node => { if (node.isMesh && node.material === roadMat) tileTravelRoad(node); });
  const npcs = [];

  // The verges, plantings, mileposts and service dressing are static. Merge
  // them, but never the asphalt: the weather system drives that material
  // through its own handle and the wetness test counts its meshes.
  const sodium=mountSodiumLenses(root,['i77-overhead-sodium-lens']);
  const batching = batchStaticScene(root, { protectMaterials: [roadMat] });

  const nextgenDressing=mountNextgenSceneDressing(root,exit78Dressing({
    signX:exitSignX,signZ:exitZ,ramp:OFF_RAMP,
  }),[southboundDeck,exitRampDeck,returnRamp]);
  return {
    root,
    nextgenDressing,
    nextgenReflectors:nextgenDressing.getReflectors,
    batching,
    rockHillReturnFrontage,
    roads: [roadMat],
    colliders,
    npcs,
    geo,
    geoPlaces: [geo, geoRockHill, geoFortMill, forest, overpassDetails],
    spawn: { x: -1.2, z: 9, heading: 0 },
    freeRoamSpawn: { x: -1.2, z: 9, heading: 0 },
    // The selected vehicle waits in the near lane at the Chester end.
    vanSpawn: { x: 2.6, z: 9, heading: 0 },
    bounds: { minX: -174, maxX: 120, minZ: -10, maxZ: 1020 },
    grounds,
    cameraRooms: [...colleges.cameraRooms,...library.rooms,...fireMuseum.rooms,crossPointe.room,wilsonPost.room,piedmontVisitor.room],
    weatherExclusions: [...library.rooms,...fireMuseum.rooms,crossPointe.room,wilsonPost.room,piedmontVisitor.room],
    roadsideFood: crossPointe.menu,
    chesterFuelBay: crossPointe.bay,
    civicPlaces: [...library.places,...fireMuseum.places,...wilsonPost.places,...piedmontVisitor.places],
    homeAnchors: [
      { id: 'drive-car', label: 'Your car', prompt: 'Get in and drive to Charlotte', x: 2.6, z: 9, radius: 4.6 },
      { id: 'fuel-stop', label: 'Fuel & Go', prompt: 'Pull in at the Rock Hill fuel stop', ...FUEL_PULL_IN, radius: 7 },
      {
        id: 'arrive-charlotte',
        label: 'Charlotte',
        prompt: 'Arrive in Charlotte · 721 East Apartments',
        x: CORRIDOR_LANDMARKS.arrival.x,
        z: CORRIDOR_LANDMARKS.arrival.z,
        radius: 11,
      },
    ],
    traffic,
    // Where the southbound drive becomes the drive back into Downtown Chester.
    // `z` must equal SCENE_GATES['scene-corridor'].inbound.at, and the spawn sits
    // west of Chester's outbound gate so arrival cannot bounce straight back out.
    returnExit: {
      z: TOWN_EXIT.returnSpawn.z,
      spawn: TOWN_EXIT.returnSpawn,
    },
    // Guidance milestones come from the places this scene actually built.
    milestones: [
      CORRIDOR_LANDMARKS.exit79,
      CORRIDOR_LANDMARKS.exit82,
      CORRIDOR_LANDMARKS.fortMill,
      CORRIDOR_LANDMARKS.stateLine,
      CORRIDOR_LANDMARKS.arrival,
      CORRIDOR_LANDMARKS.exit84,
    ],
    // The anchor belongs to the drive to Charlotte: on the return leg it is the
    // far end of the road, not the destination.
    arrival: { ...CORRIDOR_LANDMARKS.arrival, radius: 18, destination: 'charlotte' },
    fuelStop: { ...FUEL_PULL_IN, radius: 12 },
    update(delta, context = {}) {
      sodium.update(context.hour);
      const playerVehicle = context.vehicle;
      for (const car of traffic) {
        const lanes = car.direction > 0 ? LANES_N : LANES_S;
        const yieldToPlayer = corridorTrafficYield(car, playerVehicle, lanes, traffic);
        if (yieldToPlayer.lane != null) car.targetX = yieldToPlayer.lane;
        if (car.targetX != null) {
          const step = Math.sign(car.targetX - car.x) * Math.min(Math.abs(car.targetX - car.x), delta * 3.2);
          car.x += step;
          if (Math.abs(car.targetX - car.x) < 0.05) car.targetX = null;
          car.collider.minX = car.x - car.halfWidth;
          car.collider.maxX = car.x + car.halfWidth;
        }
        // A leased coach crossover acts as a real northbound red signal.
        // Drivers already past the stop line finish clearing the junction;
        // no vehicle is removed, relocated, or exempted from the swept check.
        const signalGap=rockHillReturnFrontage.holdTraffic&&car.direction>0&&car.z+car.halfLength<=rockHillReturnFrontage.stopLine
          ?Math.max(0,rockHillReturnFrontage.stopLine-car.z-car.halfLength-.55):Infinity;
        const wanted=Math.min(yieldToPlayer.speed,Math.sqrt(8*signalGap));
        car.speed += (wanted - car.speed) * Math.min(1, delta * 2.6);
        const intended = car.speed * delta;
        const travel = Math.min(intended, corridorTrafficClearance(car, playerVehicle), signalGap);
        const nextZ = car.z + travel * car.direction;
        if (travel < intended && delta > 0) car.speed = travel / delta;
        if (car.direction > 0 && nextZ > LENGTH + 20) {
          // Still at the far end: a continuous-travel clearance check here
          // cannot protect the Chester landing after this discontinuous move.
          const landing = car.x > (LANES_N[1] + LANES_N[2]) / 2
            ? CHESTER_OUTER_TRAFFIC_ENTRY_Z
            : CHESTER_TRAFFIC_ENTRY_Z;
          const occupied = corridorTrafficWrapOccupied(car, playerVehicle, landing) ||
            (landing === CHESTER_OUTER_TRAFFIC_ENTRY_Z && traffic.some(other =>
              other !== car && corridorTrafficWrapOccupied(car, other, landing)));
          if (occupied) {
            car.speed = 0;
          } else {
            car.z = landing;
            car.speed = car.baseSpeed;
          }
        } else {
          car.z = nextZ;
        }
        if (car.direction < 0 && car.z < 30) car.z = LENGTH + 10;
        car.mesh.position.set(car.x, 0.04, car.z);
        car.mesh.rotation.y = car.direction > 0 ? 0 : Math.PI;
        car.collider.minZ = car.z - car.halfLength;
        car.collider.maxZ = car.z + car.halfLength;
      }
    },
    map: {
      // The paved departure mouths, not the earlier sign, define a missed exit.
      homewardExit: {
        label: CORRIDOR_LANDMARKS.exit84.label,
        south: { ...SOUTH },
        rampMouthZ: RETURN_ROAD.from.z,
        ramps: [{ from: OFF_RAMP.diverge, to: OFF_RAMP.join, width: OFF_RAMP.width }, RETURN_ROAD],
      },
      roads: [
        { from: { x: 0, z: 0 }, to: { x: 0, z: 86 }, width: 10 },
        { from: { x: 7, z: 86 }, to: { x: 7, z: LENGTH }, width: 13 },
        { from: { x: 25, z: 86 }, to: { x: 25, z: LENGTH }, width: 13 },
        // The built southbound off-ramp, published so the guide can follow it.
        { from: { ...OFF_RAMP.diverge }, to: { ...OFF_RAMP.join }, width: OFF_RAMP.width },
        { from: { ...OFF_RAMP.join }, to: { x: 0, z: 12 }, width: 8 },
        RETURN_ROAD,
        TURNAROUND,
        ...serviceRoads, ...i277Roads, ...exit13Roads, ...southernRoads, ...yorkRoads, oldTown.road, ...colleges.roads,
      ],
      buildings: [
        { x: -54.5, z: 312, w: 15, d: 12, label: 'Richburg Rest Shelter' },
        { x: 74.5, z: 325, w: 15, d: 12, label: 'Richburg Southbound Visitor Shelter' },
        ...restrooms.map(({footprint}) => footprint), oldTown.courthouse, library.building, fireMuseum.building, crossPointe.building, wilsonPost.building, piedmontVisitor.building, ...colleges.buildings,
        { x: -48, z: 602, w: 18, d: 12, label: 'Rock Hill Fuel & Go' },
        { x: -62, z: 606, w: 13, d: 9, label: 'Fuel & Go store' },
      ],
      zones: [
        { x:16,z:(CATAWBA_CHANNEL.minZ+CATAWBA_CHANNEL.maxZ)/2,r:15,label:'Catawba River' },
        { ...RICHBURG_REST, r: 13 },
        { ...RICHBURG_SOUTH, r: 13 },
        ...restrooms.map(({entrance}) => entrance), oldTown.park, library.zone, fireMuseum.zone, crossPointe.zone, wilsonPost.zone, piedmontVisitor.zone, ...colleges.zones,
        { ...FUEL_PULL_IN, r: 7, label: 'Fuel & Go' },
        { x: CORRIDOR_LANDMARKS.arrival.x, z: CORRIDOR_LANDMARKS.arrival.z, r: 11, label: '721 East Apartments' },
      ],
    },
  };
}
