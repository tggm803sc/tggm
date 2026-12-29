/**
 * The Chester family home.
 *
 * A real interior: six rooms, furniture you can walk into, a porch, a drive and
 * a family standing in the kitchen. A new life wakes up in the bedroom, and the
 * Moving Day chapter is played here rather than on a street corner.
 *
 * Pure geometry plus data. `anchors` are the interaction points session turns
 * into "Press E" prompts; `rooms` are the minimap and the acceptance test's
 * source of truth for where each room is.
 */
import * as THREE from 'three';
import { roofVolume } from './weather-exclusion.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, material } from './meshes.js';
import { FAMILY_BOOMBOX } from './custom-music-playback.js';
import { FAMILY_RADIO_SHELF } from './world-radio-props.js';
import { buildMusicBedroomProps } from './music-bedroom-props.js';
import { defineDoorExit } from './door-exits.js';
import { buildPassageDoor } from './door-system.js';
import { GARAGE_OVERHEAD } from './garage-overhead.mjs';
import {buildFamilyFurnishingDetails} from './family-house-furnishing-details.js';
import {FAMILY_COFFEE_TABLE,FAMILY_COFFEE_OWNER,FAMILY_SECTIONAL_OWNER} from '../life/family-fixtures.js';
import { buildFamilyGarageBayDetail } from './family-garage-bay-detail.js';
import { buildFamilyPropertyApproach, familyGarageDoor, garageConcreteGround } from './family-property-approach.js';
import { HOME_DINING_SEATS, HOME_FURNITURE_SEATS } from './furniture-seating.js';
import {buildFamilyTvRemote} from './seated-tv-remote.js';
import { pbrMaterial } from '../reality/pbr-materials.js';
import { groundResidentialFloor, dressResidentialMesh, residentialCanopy, residentialShrubBed } from '../reality/residential-finishes.js';
import { batchStaticScene } from './static-batch.js';
import { buildFamilyFrontage, buildStackhouseRoof, buildSisterAnnexRoof } from './family-frontage.js';
import { buildLivingPlant, LIVING_PLANT, SOUTH_FAMILY_FRAME, SOUTH_LIVING_WINDOW } from './home-living-finish.js';
import { GARAGE_BAY, GARAGE_DRIVE, buildGarageFitout } from './home-garage.js';
import { garageConcrete, garagePlaster, garageWorkbenchTop } from '../reality/garage-finishes.js';
import { FAMILY_PORCH_EXIT, FAMILY_FALLBACK_CAR, FAMILY_FINISHED_FLOOR_Y, FAMILY_LIVING_SLAB, FAMILY_LIVING_WING, FAMILY_SISTER_ROOM, FAMILY_SISTER_PASSAGE, FAMILY_BACKYARD_REAR_Z, FAMILY_BACKYARD_LAWN, familyToChester } from '../life/chester-property-layout.js';
import { FAMILY_DRIVEWAY, FAMILY_GARAGE_PASSAGE, FAMILY_GARAGE_START } from './family-driveway-link.js';
import { buildChesterThresholdView } from './chester.js';
import { buildHomeDetailPalette, mapHomeDetailUVs } from './home-surface-detail.js';
import { buildFamilyWindowLight } from './family-window-light.js';
import { buildHomeFloorPalette } from './home-interior-finishes.js';
import { createHomeDeskComputer,HOME_DESK_PANEL_MESH,HOME_DESK_SCREENS } from './home-desk-computer.js';
import { buildHomePhysicalControls, buildSlidingHomeWardrobe, CHESTER_SWITCHES, CHESTER_WARDROBE, markHomeCircuit } from './home-physical-controls.js';
import { finishHomePassage, homeDoorMaterial } from './home-door-finish.js';
import {FAMILY_TOILETS,FAMILY_SHOWER_TRAYS,addOpenToiletBowl} from './family-bathroom-routines.js';
import { SISTER_TV } from './home-detail-effects.js';

import {livingStructurePlan,livingStructureRoom} from '../life/family-living-structure.js';
import { createFamilyLaundry } from './family-laundry.js';

const WALL = 0.3;
const CEILING = 2.75;
const BEDROOM_WINDOW = Object.freeze({ x: -6, y: 1.6, z: -6.85, width: 2, height: 1.2 });
const KITCHEN_WINDOW = Object.freeze({ x: 5, y: 1.6, z: 6.85, width: 1.4, height: 1.1 });

/** Footprint and partitions, in metres. x is east, z is south (front of house). */
export const HOME_ROOMS = Object.freeze([
  { id: 'bedroom', label: 'Bedroom', minX: -9, maxX: -3, minZ: -7, maxZ: -0.5, floor: '#4b3a34' },
  { id: 'bathroom', label: 'Bathroom', minX: -9, maxX: -3, minZ: 0.5, maxZ: 3.2, floor: '#4a4f52' },
  { id: 'hall', label: 'Hallway', minX: -3, maxX: 3, minZ: -7, maxZ: 3.5, floor: '#3f322c' },
  { id: 'living', label: 'Living room', minX: FAMILY_LIVING_WING.minX, maxX: 3, minZ: 3.5, maxZ: 7, floor: '#4a352c' },
  { id: 'kitchen', label: 'Kitchen', minX: 3, maxX: 9, minZ: 0, maxZ: 7, floor: '#4f4740' },
  { id: 'parents-bedroom', label: 'Parents’ bedroom', minX: 3, maxX: 9, minZ: -7, maxZ: -3.6, floor: '#4b3a34' },
  FAMILY_SISTER_ROOM,
  { id: 'parents-ensuite', label: 'Parents’ ensuite', minX: 4.35, maxX: 8.25, minZ: -10.15, maxZ: -7.15, floor: '#797770' },
  { id: 'utility', label: 'Laundry', minX: 3, maxX: 9, minZ: -3.6, maxZ: 0, floor: '#41454a' },
  { id: 'garage', label: 'Family garage', minX: 9, maxX: 14.65, minZ: -2.6, maxZ: 5.6, floor: '#51565a' },
]);

// Keep the original 1.20 x 0.60 m table, but place it at the chaise's end.
// Its former center left only 0.25 m to the sofa and 0.525 m to the TV
// console, below the normal 0.84 m walking-capsule diameter. The shared
// placement keeps the solid top, feet, book, read anchor and fixture aligned.

/** The interaction points. Radius is metres, measured on the floor plane. */
export const HOME_ANCHORS = Object.freeze([
  { id: 'bed', label: 'Get out of bed', prompt: 'Get out of bed', x: -6, z: -4.4, radius: 1.7 },
  // Both points stand on clear floor in front of their furniture. The wardrobe
  // and the boxes used to contain their own interaction points, so the nearest
  // prompt could only ever be one of them and neither could be reached cleanly.
  { id: 'dress', label: 'Get dressed', prompt: 'Open the wardrobe and get dressed', x: -7.6, z: -3.2, radius: 1.4 },
  { id: 'pack', label: 'Pack your belongings', prompt: 'Pack the boxes by the window wall', x: -6.0, z: -0.9, radius: 1.5 },
  { id: 'gear', label: 'Pack the music equipment', prompt: 'Unplug and pack the studio gear', x: -3.9, z: -4.6, radius: 1.5 },
  { id: 'family', label: 'Talk to your family', prompt: 'Talk to your mother', x: 5.2, z: 3.4, radius: 1.8 },
  { id: 'breakfast', label: 'Eat breakfast', prompt: 'Eat something from the kitchen table', x: 7.2, z: 3.0, radius: 1.4 },
  { id: 'door', label: 'Leave home', prompt: 'Open the front door', x: 0, z: 6.6, radius: 1.5 },
  // The artifact, where a book would actually be: on the coffee table. It is
  // optional, it is not a mission, and the front door works whether or not you
  // ever pick it up.
  { id: 'atlas', label: 'Atlas of Echoes', prompt: 'Read the Atlas of Echoes', x: FAMILY_COFFEE_TABLE.x, z: FAMILY_COFFEE_TABLE.z, radius: 1.7 },
]);

const inside = (room, x, z, pad = 0) =>
  x >= room.minX + pad && x <= room.maxX - pad && z >= room.minZ + pad && z <= room.maxZ - pad;

export function homeRoomAt(x, z, rooms=HOME_ROOMS) {
  return rooms.find((room) => inside(room, x, z)) || null;
}

/** Call with house-local z; connected scene room rows are normalized once. */
export function familyRoomAtScene(scene,x,localZ){
  const rooms=scene?.home?.rooms??scene?.rooms;
  return rooms?homeRoomAt(x,localZ+(scene?.connectedChester?(scene.familyPlotOffsetZ??0):0),rooms):homeRoomAt(x,localZ);
}

const BREAKFAST_PLATE_X = Object.freeze([5.63, 6.31]);
const BREAKFAST_PLATE_Z = 4.55;
const BREAKFAST_REACH = HOME_ANCHORS.find(anchor => anchor.id === 'breakfast').radius;
const FAMILY_TABLE = Object.freeze({ minX: 5.25, maxX: 6.75, minZ: 4.2, maxZ: 5.2 });

export function canReachFamilyBreakfast(x, z) {
  // Leave the west kitchen aisle to Denise and the north end clear for
  // approaching a dining chair. Measurement starts at the real tabletop edge.
  if (homeRoomAt(x, z)?.id !== 'kitchen' || x < FAMILY_TABLE.minX || (x <= 5.8 && z < 3.05)) return false;
  const dx = Math.max(FAMILY_TABLE.minX - x, 0, x - FAMILY_TABLE.maxX);
  const dz = Math.max(FAMILY_TABLE.minZ - z, 0, z - FAMILY_TABLE.maxZ);
  return Math.hypot(dx, dz) <= BREAKFAST_REACH;
}

/** Extend only rendered bathroom tile to its actual interior wall faces.
 * The room's historical navigation bounds, door thresholds and save locations
 * remain unchanged; the exposed underlying strip was not finished tile. */
export function familyVisualFloorExtent(room) {
  return room.id==='bathroom'?{...room,minZ:WALL/2,maxZ:3.5-WALL/2}:room;
}

function floorSlab(room, y = 0, finish = null) {
  const width = room.maxX - room.minX;
  const depth = room.maxZ - room.minZ;
  const geometry = new THREE.PlaneGeometry(width, depth);
  const floor = new THREE.Mesh(geometry, room.id === 'garage' ? garageConcrete(room)
    : finish ? finish(room, geometry) : new THREE.MeshStandardMaterial({ color: room.floor, roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((room.minX + room.maxX) / 2, y, (room.minZ + room.maxZ) / 2);
  floor.receiveShadow = true;
  floor.name = `floor-${room.id}`;
  return floor;
}

/** A wall from (x1,z1) to (x2,z2), with its own collider. */
function wall(root, colliders, x1, z1, x2, z2, mat) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  if (length < 0.05) return null;
  const horizontal = Math.abs(z2 - z1) < 0.001;
  const width = horizontal ? length : WALL;
  const depth = horizontal ? WALL : length;
  const mesh = box(width, CEILING, depth, mat, [(x1 + x2) / 2, CEILING / 2, (z1 + z2) / 2]);
  root.add(mesh);
  colliders.push({
    minX: Math.min(x1, x2) - (horizontal ? 0 : WALL / 2),
    maxX: Math.max(x1, x2) + (horizontal ? 0 : WALL / 2),
    minZ: Math.min(z1, z2) - (horizontal ? WALL / 2 : 0),
    maxZ: Math.max(z1, z2) + (horizontal ? WALL / 2 : 0),
    tag: 'wall',
  });
  return mesh;
}

function solid(root, colliders, { x, z, w, d, h = 1, color = '#3a2f2a', tag = 'prop', y = 0 }) {
  const mesh = box(w, h, d, material(color, { roughness: 0.82 }), [x, y + h / 2, z]);
  root.add(mesh);
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, tag });
  return mesh;
}

function roomFloorY(id) {
  return id === 'garage' || id === 'parents-ensuite' ? 0 : FAMILY_FINISHED_FLOOR_Y;
}

function rug(root, x, z, w, d, color) {
  const variant = color === '#5b3a3a' ? 'merlot' : (color === '#6c7a84' || color === '#4b4b52') ? 'slate' : 'tobacco';
  const mesh = dressResidentialMesh(root, box(w, 0.03, d, null, [x, FAMILY_FINISHED_FLOOR_Y + 0.015, z]), 'textile', variant);
  root.add(mesh);
  return mesh;
}

function ceilingLamp(root, x, z, withLight, circuit=null) {
  // A 9 cd point light 0.35 m under a cream ceiling clipped the slab to pure
  // white and made every room read as fogged. The shade is now a warm diffuser
  // and the light is a soft pool that reaches the walls instead of the lid.
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.021, 0.12, 12), pbrMaterial('steel-dark'));
  cord.position.set(x, CEILING - 0.06, z);
  root.add(cord);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.24, 0.18, 24), pbrMaterial('warmShade'));
  shade.position.set(x, CEILING - 0.18, z);
  root.add(markHomeCircuit(shade,circuit));
  if (withLight) {
    const light = new THREE.PointLight('#ffdeb2', 4.4, 6, 2);
    light.name = 'family-ceiling-practical';
    light.position.set(x, CEILING - 0.48, z);
    root.add(markHomeCircuit(light,circuit));
  }
}

/** Keep the navigation/camera collider continuous, but cut a true glazed
 * opening in the visible wall. A ray through the pane sees the existing yard
 * or street geometry; no painted horizon pasted over the plaster. */
function glazedWall(root, colliders, x1, x2, z, win, mat, wingOwner=null) {
  const xL = win.x - win.width / 2 + 0.025, xR = win.x + win.width / 2 - 0.025;
  const yB = win.y - win.height / 2 + 0.025, yT = win.y + win.height / 2 - 0.025;
  for (const [left, right, bottom, top] of [
    [x1, xL, 0, CEILING], [xR, x2, 0, CEILING], [xL, xR, 0, yB], [xL, xR, yT, CEILING],
  ]) {
    const mesh=box(right - left, top - bottom, WALL, mat, [(left + right) / 2, (bottom + top) / 2, z]);
    if(wingOwner&&left===x1)mesh.userData.familyLivingOwner=wingOwner;
    root.add(mesh);
  }
  colliders.push({ minX: x1, maxX: x2, minZ: z - WALL / 2, maxZ: z + WALL / 2, tag: 'wall',...(wingOwner?{familyLivingOwner:wingOwner}:{}) });
}

function windowPane(root, { x, y, z, width, height }, rotationY = 0, openView = true) {
  const group = new THREE.Group();
  group.name = 'window';
  const frameMat = material('#45382b', { roughness: 0.73, metalness: 0 });
  const revealMat = material('#e4d7c2', { roughness: 0.86, metalness: 0 });
  const bar = (w, h, d, mat, lx, ly, lz) => group.add(box(w, h, d, mat, [lx, ly, lz]));
  const innerW = width - 0.13, innerH = height - 0.13;
  // z=0 is inside the room; frames extend backwards to the wall reveal.
  for (const side of [-1, 1]) {
    bar(width + 0.07, 0.07, 0.19, revealMat, 0, side * (height / 2 - 0.022), -0.19);
    bar(0.067, innerH, 0.19, revealMat, side * (width / 2 - 0.027), 0, -0.19);
    bar(width + 0.12, 0.063, 0.059, frameMat, 0, side * (height / 2 - 0.031), -0.063);
    bar(0.06, height, 0.059, frameMat, side * (width / 2 - 0.028), 0, -0.063);
  }
  if (openView) {
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH),
      new THREE.MeshStandardMaterial({ color: '#bad1df', roughness: 0.14, metalness: 0.05,
        transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
    glass.position.z = -0.12;
    glass.name = 'chester-glazing';
    group.add(glass);
    bar(0.052, innerH, 0.05, frameMat, 0, 0, -0.102);
    bar(innerW, 0.045, 0.048, frameMat, 0, -0.04, -0.10);
  } else {
    // The covered parents’ bedroom elevation is intentionally screened.
    for (let row = 0; row < 11; row++) {
      bar(innerW, 0.046, 0.024, revealMat, 0, (row / 10 - 0.5) * (innerH - 0.05), 0.02);
    }
  }
  bar(width + 0.25, 0.064, 0.29, revealMat, 0, -height / 2, -0.025);
  group.position.set(x, y, z);
  group.rotation.y = rotationY;
  root.add(group);
  return group;
}

function bedroom(root, colliders, withLight, detail) {
  // Keep the established collision envelope, but replace solid prototype
  // boxes with a raised platform, upholstered headboard and rounded soft goods.
  const bedBounds = { minX: -7.1, maxX: -4.9, minZ: -6.35, maxZ: -4.25 };
  colliders.push({ ...bedBounds, tag: 'bed' });
  colliders.push({ minX: -7, maxX: -5, minZ: -6.25, maxZ: -4.35, tag: 'bed-cover' });
  const wood = detail('walnut','walnut', { color: '#49352a' });
  const linen = detail('upholstery','linen', { color: '#e5dfd1' });
  const duvet = detail('upholstery','duvet', { color: '#848c99' });
  const upholstered = detail('upholstery','fabric', { color: '#a39b8f' });
  const soft = (name, w, h, d, radius, mat, x, y, z) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), mat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  for (const x of [-6.91, -5.09]) for (const z of [-6.15, -4.45]) {
    soft('bed-leg', 0.12, 0.18, 0.12, 0.02, wood, x, 0.09, z);
  }
  soft('bed-platform', 2.2, 0.32, 2.1, 0.045, wood, -6, 0.34, -5.3);
  soft('bed-mattress', 2.04, 0.19, 1.94, 0.07, linen, -6, 0.595, -5.3);
  soft('bed-duvet', 1.98, 0.045, 1.83, 0.02, duvet, -6, 0.713, -5.29);
  soft('bed-headboard', 2.2, 0.9, 0.18, 0.075, upholstered, -6, 0.75, -6.38);
  for (const x of [-6.56, -5.44]) {
    soft('bed-pillow', 0.78, 0.13, 0.39, 0.06, linen, x, 0.755, -6.04);
  }
  // A folded throw stays below the actor's established sleeping height.
  soft('bed-folded-throw', 1.98, 0.045, 0.32, 0.02,
    pbrMaterial('fabric', { color: '#394958' }), -6, 0.754, -4.56);
  // Nightstand and lamp.
  solid(root, colliders, { x: -7.6, z: -5.9, w: 0.5, d: 0.45, h: 0.55, color: '#3d2c24', tag: 'nightstand' });
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.26, 24), pbrMaterial('warmShade'));
  lampShade.position.set(-7.6, 0.87, -5.9);
  root.add(lampShade);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 12), pbrMaterial('brass'));
  lampStem.position.set(-7.6, 0.65, -5.9);
  root.add(lampStem);
  if (withLight) {
    const bedside = new THREE.PointLight('#ffd0a0', 3, 3.5, 2);
    bedside.position.set(-7.6, 0.88, -5.9);
    root.add(bedside);
  }
  const brass = pbrMaterial('brass');
  // Desk and the gear that has to be packed: two monitors, a keyboard, headphones.
  // Standing clearance follows the desk face. A matching rear infill closes the
  // otherwise inaccessible seam against the north wall, behind the electronics.
  colliders.push({ minX:-4.8,maxX:-3.15,minZ:-6.25,maxZ:-5.55,minY:0,maxY:.81,tag:'desk' });
  root.add(box(1.8, 0.06, 0.7, wood, [-3.9, 0.78, -5.9]));
  root.add(box(1.65,.73,.755,wood,[-3.975,.365,-6.6225]));
  colliders.push({minX:-4.8,maxX:-3.15,minZ:-7,maxZ:-6.245,minY:0,maxY:.73,tag:'desk-rear-storage'});
  const deskMetal = pbrMaterial('steel-dark');
  for (const x of [-4.68, -3.12]) for (const z of [-6.16, -5.64]) {
    root.add(box(0.075, 0.75, 0.075, deskMetal, [x, 0.375, z]));
  }
  root.add(box(0.48, 0.19, 0.58, wood, [-3.28, 0.655, -5.9]));
  root.add(box(0.22, 0.025, 0.035, brass, [-3.28, 0.66, -5.595]));
  const screenFrame = material('#171f24', { roughness: 0.45, metalness: 0.18 });
  const screenLed = new THREE.MeshBasicMaterial({ color: '#74a9ac' });
  // Static ISP prop on the rear shelf; no collision or network integration.
  const router=new THREE.Group();
  router.name='tgg-spectrum-internet-router';
  router.position.set(-3.46,.73,-6.6);
  router.add(box(.23,.13,.16,screenFrame,[0,.065,0]));
  for(const x of [-.061,-.029,.003])router.add(box(.012,.012,.008,screenLed,[x,.076,.081]));
  root.add(router);
  const deskPanelGeometries=[];
  [-4.48, -3.88].forEach((x, i) => {
    root.add(box(0.24, 0.018, 0.17, deskMetal, [x, 0.818, -6.076]));
    root.add(box(0.048, 0.17, 0.053, deskMetal, [x, 0.886, -6.09]));
    roundedProp(root, 'studio-monitor-frame', [0.52, 0.30, 0.06], 0.018, screenFrame, [x, 1.105, -6.05]);
    // Exact original panel dimensions and position; each occupies its own half of one atlas.
    const panel=new THREE.BoxGeometry(.467,.252,.007).translate(x,1.105,-6.016);
    const uv=panel.getAttribute('uv');
    for(let v=0;v<uv.count;v++)uv.setX(v,(i*256+.5+uv.getX(v)*255)/512);
    deskPanelGeometries.push(panel);
    root.add(box(0.012, 0.007, 0.006, screenLed, [x + 0.213, 0.964, -6.014]));
  });
  const deskPanels=new THREE.Mesh(mergeGeometries(deskPanelGeometries,true),new THREE.MeshBasicMaterial({color:'#111820',toneMapped:false}));
  deskPanelGeometries.forEach(g=>g.dispose());deskPanels.name=HOME_DESK_PANEL_MESH;
  deskPanels.userData.keep=true;deskPanels.userData.dynamic=true;deskPanels.userData.screenNames=[...HOME_DESK_SCREENS];
  root.add(deskPanels);
  const consoleMat = pbrMaterial('steel-dark', { color: '#65777c' });
  roundedProp(root, 'studio-mix-console', [0.36, 0.032, 0.15], 0.008, screenFrame, [-4.08, 0.824, -5.75]);
  for (let i = 0; i < 6; i++) {
    const x = -4.22 + i * 0.055;
    root.add(box(0.006, 0.008, 0.088, consoleMat, [x, 0.844, -5.748]));
    root.add(box(0.022, 0.014, 0.021, consoleMat, [x, 0.85, -5.77 + (i % 3) * 0.022]));
  }
  // Leave the left front desktop open for both music props in the player-side view.
  root.add(box(0.54, 0.035, 0.24, material('#20242c'), [-3.66, 0.8275, -5.7]));
  const portable = new THREE.Group();
  portable.name = 'chester-portable-studio-drive';
  portable.position.set(-3.29, .835, -5.7);
  const driveParts = [
    [new RoundedBoxGeometry(.10, .050, .15, 2, .009), '#343b43'],
    [new THREE.BoxGeometry(.037, .008, .003).translate(0, 0, .075), '#11181e'],
    [new THREE.BoxGeometry(.021, .002, .009).translate(0, .026, .041), '#aac4ba'],
  ].map(([part, hex]) => {
    const geometry = part.index ? part.toNonIndexed() : part;
    if (part !== geometry) part.dispose();
    const color = new THREE.Color(hex), values = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) color.toArray(values, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
    return geometry;
  });
  const drive = new THREE.Mesh(mergeGeometries(driveParts), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .52, metalness: .25,
  }));
  driveParts.forEach(geometry => geometry.dispose());
  drive.name = 'chester-portable-drive-shell';
  // Keep just the handheld drive out of the static bedroom batch. Heavy
  // monitors, desk electronics, and the furniture collision stay in place.
  drive.userData.dynamic = true;
  portable.add(drive);
  root.add(portable);
  root.add(buildMusicBedroomProps());
  // The boxes to pack. They used to stand in the doorway's capsule clearance:
  // the opening was wide but the boxes' radius band reached into it, so walking
  // east from the bed wedged the player at x = -5. They now sit against the west
  // wall at the foot of the bed, clear of the door lane (z -3.9..-2.1).
  solid(root, colliders, { x: -7.0, z: -1.55, w: 0.7, d: 0.55, h: 0.5, color: '#a8834f', tag: 'box' });
  solid(root, colliders, { x: -7.0, z: -1.55, w: 0.7, d: 0.55, h: 0.5, color: '#9a7748', tag: 'box', y: 0.5 });
  solid(root, colliders, { x: -7.0, z: -0.9, w: 0.7, d: 0.6, h: 0.42, color: '#b08a55', tag: 'box' });
  // Rug and a poster.
  rug(root, -6.2, -3.2, 3.4, 2.6, '#5b3a3a');
  // The previous picture was mounted inside the bedroom doorway. Move it onto solid wall.
  wallPrint(root, -3.19, 1.65, -1.6, 0.54, 0.75, -Math.PI / 2, 'studio');
  windowPane(root, BEDROOM_WINDOW).name = 'family-jordan-bedroom-window';
  ceilingLamp(root, -6, -3.4, withLight, 'chester-bedroom');
  return portable;
}

/** A framed print on the solid wall, oriented like a picture, never a floor
 * prop and not part of the actor collision. */
function wallPrint(root, x, y, z, w, h, heading, print) {
  const group = new THREE.Group();
  const wood = material('#6d5a46', { roughness: 0.7 });
  const mount = material('#e4d7c2', { roughness: 0.86, metalness: 0 });
  group.add(box(w, h, 0.046, wood));
  group.add(box(w - 0.065, h - 0.065, 0.017, mount, [0, 0, 0.029]));
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.11, h - 0.11));
  canvas.position.z = 0.039;
  group.add(dressResidentialMesh(root, canvas, 'picture', print));
  group.position.set(x, y, z);
  group.rotation.y = heading;
  root.add(group);
  return group;
}

function roofArt(root, x, y, z, face = 1) {
  root.add(box(0.06, 0.9, 0.7, material('#20242c'), [x, y, z]));
  root.add(dressResidentialMesh(root, box(0.02, 0.7, 0.5, null, [x + face * 0.045, y, z]), 'picture', x < -3 ? 'bedroom' : 'hall'));
}

function bathroom(root, colliders, detail) {
  const porcelain = pbrMaterial('plaster', { color: '#f1efe9', roughness: 0.26 });
  const vanityWood = detail('walnut','walnut', { color: '#78634e' });
  const stone = detail('quartz','tile-matte', { color: '#e7e2d8' });
  const chrome = pbrMaterial('steel-dark', { color: '#a6afb4', metalness: 0.85, roughness: 0.22 });
  colliders.push({ minX: -8.525, maxX: -8.075, minZ: 1.075, maxZ: 1.725, tag: 'toilet' });
  roundedProp(root, 'toilet-pedestal', [0.27, 0.34, 0.37], 0.08, porcelain, [-8.3, 0.17, 1.46]);
  roundedProp(root, 'toilet-cistern', [0.43, 0.43, 0.18], 0.05, porcelain, [-8.3, 0.535, 1.18]);
  addOpenToiletBowl(root,FAMILY_TOILETS[0],porcelain,chrome,{radiusX:.215,radiusZ:.225,baseY:.25});
  root.add(box(0.065, 0.012, 0.055, chrome, [-8.3, 0.756, 1.18]));
  colliders.push({ minX: -6.05, maxX: -5.15, minZ: 0.85, maxZ: 1.35, tag: 'sink' });
  roundedProp(root, 'vanity-cabinet', [0.88, 0.75, 0.48], 0.025, vanityWood, [-5.6, 0.425, 1.1]);
  roundedProp(root, 'vanity-counter', [0.90, 0.05, 0.50], 0.02, stone, [-5.6, 0.825, 1.1]);
  // A rim and inset basin, rather than a solid rectangular sink block.
  const basin = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), porcelain.clone());
  basin.material.side = THREE.DoubleSide; basin.scale.set(0.31, 0.13, 0.17);
  basin.position.set(-5.6, 0.96, 1.13); basin.name = 'vanity-basin'; root.add(basin);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 6, 24), porcelain);
  rim.rotation.x = Math.PI / 2; rim.scale.set(0.31, 0.17, 0.19);
  rim.position.set(-5.6, 0.96, 1.13); root.add(rim);
  // Plumb the existing fixtures without expanding any collision footprint.
  root.add(box(.042,.23,.043,chrome,[-5.6,1.065,.998]));
  root.add(box(.042,.035,.16,chrome,[-5.6,1.175,1.06]));
  root.add(box(.041,.047,.043,chrome,[-5.6,1.157,1.12]));
  for (const x of [-5.82, -5.38]) {
    root.add(box(0.40, 0.64, 0.025, vanityWood, [x, 0.44, 1.351]));
    root.add(box(0.12, 0.025, 0.025, chrome, [x, 0.66, 1.38]));
  }
  // Shower tray and screen.
  // Real raised walk-in tray. The eastern opening fits the normal .84 m
  // capsule; frosted return panel at the north end hides the toilet-facing
  // side, with physical glass collision matching its actual geometry.
  root.add(box(1.5,.12,1.1,material('#cfd6da',{roughness:.82}),[-7.9,.06,2.6]));
  const screen=box(1.5,2.0,.04,material('#c8e1e1',{metalness:.05,roughness:.55,transparent:true,opacity:.78}),[-7.9,1.12,2.05]);
  screen.name='family-shower-glass';root.add(screen);
  colliders.push({minX:-8.65,maxX:-7.15,minZ:2.03,maxZ:2.07,minY:.12,maxY:2.12,tag:'shower-privacy-screen'});
  for(const x of [-8.625,-7.175])root.add(box(.030,1.99,.056,chrome,[x,1.12,2.05]));
  root.add(box(1.50,.032,.056,chrome,[-7.9,2.109,2.05]));
  root.add(box(.037,.99,.038,chrome,[-8.47,1.41,2.55]));
  root.add(box(.67,.035,.049,chrome,[-8.15,1.92,2.55]));
  root.add(box(.22,.045,.17,chrome,[-7.81,1.90,2.55]));
  // Towel rail.
  root.add(box(0.6, 0.04, 0.04, material('#8a9099', { metalness: 0.7 }), [-4.4, 1.5, 2.9]));
  rug(root, -6.0, 2.0, 1.0, 0.6, '#6c7a84');
}

function hall(root, colliders, withLight, detail) {
  const wood = detail('walnut','walnut', { color: '#644937' });
  const trim = material('#6d5a46', { roughness: 0.7 });
  const iron = pbrMaterial('steel-dark');
  const ceramic = material('#eee2c8', { roughness: 0.51, metalness: 0 });
  const fabric = detail('upholstery','fabric', { color: '#748478' });
  // The existing coat-rack footprint is unchanged. Warm layers of clothing
  // hang on visible hooks, above a narrow boot tray rather than a blank box.
  colliders.push({ minX: -2.955, maxX: -2.405, minZ: 2.9, maxZ: 3.3, tag: 'coat-rack' });
  root.add(box(0.065, 1.5, 0.38, trim, [-2.812, 1.1, 3.1]));
  root.add(box(0.48, 0.13, 0.40, wood, [-2.67, 0.23, 3.1]));
  for (const z of [2.96, 3.23]) {
    root.add(box(0.08, 0.78, 0.045, wood, [-2.49, 0.41, z]));
    root.add(box(0.21, 0.028, 0.025, iron, [-2.72, 1.62, z]));
  }
  roundedProp(root, 'family-hall-bag', [0.24, 0.69, 0.26], 0.065, fabric, [-2.65, 1.25, 3.09]);
  for (const z of [2.99, 3.19]) root.add(box(0.21, 0.11, 0.11, iron, [-2.60, 0.355, z]));

  // Gallery extends along the empty, solid hall sections; the three
  // original portrait assets stay flush to wall faces and away from hinges.
  wallPrint(root,-2.82,1.67,-5.42,.72,.68,Math.PI/2,'family');
  wallPrint(root,-2.82,1.64,-.52,.64,.55,Math.PI/2,'studio');
  // The third print is the atlas's own matted paper finish (two triangles),
  // mounted flush instead of spending another model's worth of frame faces.
  const hallPrint=dressResidentialMesh(root,new THREE.Mesh(new THREE.PlaneGeometry(.58,.65)),'picture','family');
  hallPrint.position.set(2.82,1.71,-.78);hallPrint.rotation.y=-Math.PI/2;root.add(hallPrint);

  // A real table on the opposite wall from Jordan’s door is a visible
  // landing, not a prop delaying the player just beyond the hinge swing.
  colliders.push({ minX: 2.48, maxX: 2.86, minZ: -3.89, maxZ: -2.43, tag: 'hall-console' });
  roundedProp(root, 'family-hall-console', [0.375, 0.072, 1.44], 0.018, wood, [2.67, 0.89, -3.16]);
  for (const x of [2.54, 2.80]) for (const z of [-3.81, -2.51]) {
    root.add(box(0.053, 0.85, 0.053, iron, [x, 0.425, z]));
  }
  root.add(box(0.37, 0.055, 1.33, wood, [2.68, 0.18, -3.16]));
  for (const [z, w, y] of [[-2.66, 0.33, 0.279], [-2.69, 0.27, 0.362]]) {
    roundedProp(root, 'family-hall-console-basket', [0.29, 0.14, w], 0.025, trim, [2.67, y, z]);
  }
  // Reuse the sculpted waxy foliage; its pot is small enough to stay on the
  // console and no new floor blocker is needed.
  const plant = buildLivingPlant();
  plant.name = 'family-hall-console-plant';
  plant.position.set(2.66, 0.927, -3.59);
  plant.scale.setScalar(0.47);
  root.add(plant);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.073, 0.035, 20), ceramic);
  bowl.position.set(2.64, 0.944, -3.03);
  root.add(bowl);
  for (const [z, y, w, ph, print] of [
    [-3.76, 1.69, 0.62, 0.59, 'family'],
    [-3.02, 1.79, 0.59, 0.63, 'hall'],
    [-2.34, 1.57, 0.48, 0.46, 'bedroom'],
  ]) {
    wallPrint(root, 2.813, y, z, w, ph, -Math.PI / 2, print);
  }
  // A longer woven runner gives the passage a continuous foreground.
  // Replace the original dark raised runner in place; never overlay a
  // second rug. The existing route and textile batch remain intact.
  const runner=dressResidentialMesh(root,new THREE.Mesh(new THREE.PlaneGeometry(1.51,7.85)),'textile','slate');
  runner.position.set(0,FAMILY_FINISHED_FLOOR_Y+.008,-1.22);runner.rotation.x=-Math.PI/2;root.add(runner);
  for (const z of [-4.45, -1.45, 1.65]) ceilingLamp(root, -0.05, z, false);
  if (withLight) {
    const light = new THREE.PointLight('#ffdbaf', 3.1, 5, 2);
    light.position.set(-0.05, 2.27, -3.25);
    light.name = 'family-gallery-ceiling-pool';
    root.add(light);
  }
}

/** Four contoured wood blades and a glass shade, all above standing-camera
 * clearance. The light works when dynamics are available, but the ceiling
 * fixture itself remains visible in the light-free mobile profile. */
function livingFan(root, withLight, detail) {
  const wood = detail('walnut','walnut', { color: '#644937' });
  const iron = pbrMaterial('steel-dark');
  const shade = pbrMaterial('warmShade');
  const group = new THREE.Group();
  group.name = 'family-living-ceiling-fan';
  group.position.set(-5.95, 2.44, 5.54);
  const drum = (r1, r2, h, y, mat) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 20), mat);
    m.position.y = y;
    group.add(m);
  };
  drum(0.146, 0.092, 0.068, 0.270, iron);
  drum(0.021, 0.021, 0.211, 0.153, iron);
  drum(0.135, 0.164, 0.106, 0.003, iron);
  drum(0.145, 0.107, 0.068, -0.079, shade);
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i + 0.25) * Math.PI / 2;
    const arm = box(0.14, 0.035, 0.20, iron, [0, 0.01, 0.172]);
    const blade = box(0.212, 0.042, 0.59, wood, [0, 0, 0.45]);
    blade.rotation.z = 0.103;
    pivot.add(arm, blade);
    group.add(pivot);
  }
  root.add(group);
  if (withLight) {
    const bulb = new THREE.PointLight('#ffdeb2', 4.1, 5.8, 2);
    bulb.position.set(-5.95, 2.22, 5.54);
    bulb.name = 'family-living-fan-light';
    root.add(bulb);
  }
}

// Shared compact interior furniture geometry. No new external assets or lights.
function roundedProp(root, name, size, radius, mat, position) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, radius), mat);
  mesh.name = name;
  if(name.startsWith('sofa-'))mesh.userData.fixtureOwner=FAMILY_SECTIONAL_OWNER;
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

function living(root, colliders, withLight, detail) {
  // The north sofa run keeps its established seats. A west-end chaise makes
  // it a true sectional while staying away from the hall opening and table.
  const fabric = detail('upholstery','fabric', { color: '#5e6d63' });
  const seat = detail('upholstery','fabric', { color: '#748478' });
  const walnut = detail('walnut','walnut', { color: '#644937' });
  const metal = pbrMaterial('steel-dark');
  colliders.push({ minX: -7.4, maxX: -4.6, minZ: 4.15, maxZ: 5.05, tag: 'sofa' });
  roundedProp(root, 'sofa-base', [2.8, 0.29, 0.9], 0.06, fabric, [-6, 0.235, 4.6]);
  for (const x of [-6.85, -6, -5.15]) {
    roundedProp(root, 'sofa-seat', [0.78, 0.14, 0.62], 0.05, seat, [x, 0.45, 4.72]);
    roundedProp(root, 'sofa-back-cushion', [0.78, 0.48, 0.2], 0.06, fabric, [x, 0.69, 4.27]);
  }
  for (const x of [-8.49, -4.73]) {
    roundedProp(root, 'sofa-arm', [0.24, 0.49, 0.87], 0.06, fabric, [x, 0.44, 4.6]);
    for (const z of [4.25, 4.95]) {const leg=box(0.09,0.09,0.09,walnut,[x,.045,z]);leg.userData.fixtureOwner=FAMILY_SECTIONAL_OWNER;root.add(leg);}
  }
  // Key difference from widening toward the coffee table: both original seat
  // approaches still clear the walking capsule. The chaise extends to the
  // wall side of the sofa, not into either seat approach.
  colliders.push(
    { minX: -8.64, maxX: -7.40, minZ: 4.15, maxZ: 5.05, tag: 'sofa-chaise-back' },
    { minX: -8.60, maxX: -7.62, minZ: 5.03, maxZ: 5.62, tag: 'sofa-chaise' },
  );
  roundedProp(root, 'sofa-chaise-base', [1.24, 0.29, 0.90], 0.06, fabric, [-8.02, 0.235, 4.60]);
  roundedProp(root, 'sofa-chaise-base', [0.98, 0.29, 0.60], 0.06, fabric, [-8.11, 0.235, 5.32]);
  roundedProp(root, 'sofa-chaise-cushion', [0.90, 0.14, 1.19], 0.055, seat, [-8.08, 0.45, 5.00]);
  roundedProp(root, 'sofa-back-cushion', [0.95, 0.48, 0.2], 0.06, fabric, [-8.01, 0.69, 4.27]);
  for (const x of [-8.47,-7.73]) {const leg=box(.09,.09,.09,walnut,[x,.045,5.49]);leg.userData.fixtureOwner=FAMILY_SECTIONAL_OWNER;root.add(leg);}
  const {x:cx,z:cz,width:tw,depth:td}=FAMILY_COFFEE_TABLE;
  colliders.push({ minX:cx-tw/2, maxX:cx+tw/2, minZ:cz-td/2, maxZ:cz+td/2, tag:'coffee-table' });
  // Same table top dimensions, bevel radius and material; only placement changes. A compact chamfered extrusion suffices for its small corners while fitting the new TV in
  // the existing geometry and static draw budgets.
  const tableProfile=new THREE.Shape();
  tableProfile.moveTo(-.575,-.275);tableProfile.lineTo(.575,-.275);
  tableProfile.lineTo(.575,.275);tableProfile.lineTo(-.575,.275);tableProfile.closePath();
  const tableTopGeometry=new THREE.ExtrudeGeometry(tableProfile,{depth:.04,steps:1,bevelEnabled:true,bevelSize:.025,bevelThickness:.02,bevelSegments:1});
  tableTopGeometry.rotateX(-Math.PI/2);tableTopGeometry.center();
  const addCoffee=mesh=>{mesh.userData.fixtureOwner=FAMILY_COFFEE_OWNER;root.add(mesh);};
  const coffeeTop=new THREE.Mesh(tableTopGeometry,walnut);
  coffeeTop.name='coffee-table-top';coffeeTop.position.set(cx,.36,cz);
  coffeeTop.castShadow=true;coffeeTop.receiveShadow=true;addCoffee(coffeeTop);
  for (const x of [cx-.49,cx+.49]) for (const z of [cz-.21,cz+.21]) {
    addCoffee(box(0.065, 0.32, 0.065, metal, [x, 0.16, z]));
  }
  // The Atlas of Echoes: a dark book with a gold edge, lying open on the table.
  addCoffee(box(0.52, 0.06, 0.36, material('#1b2430', { roughness: 0.7 }), [cx,0.44,cz]));
  addCoffee(box(0.46, 0.02, 0.3, material('#e9d9a8', { roughness: 0.9 }), [cx,0.475,cz]));
  addCoffee(box(0.08, 0.02, 0.34, material('#c8a55a', { metalness: 0.5 }), [cx+.25,0.48,cz]));
  colliders.push({ minX: -6.8, maxX: -5.2, minZ: 6.425, maxZ: 6.775, tag: 'tv-unit' });
  roundedProp(root, 'living-media-console', [1.6, 0.69, 0.35], 0.025, walnut, [-6, 0.52, 6.6]);
  // Sits on the TV console; the existing console collider already protects it.
  const boombox = new THREE.Group();
  boombox.name = 'chester-family-boombox';
  boombox.position.set(FAMILY_BOOMBOX.x, 0.946, FAMILY_BOOMBOX.z);
  boombox.add(box(0.31, 0.16, 0.14, metal));
  // Reuse the console's existing batch materials to keep the mobile mesh budget.
  for (const dx of [-0.105, 0.105]) {
    boombox.add(box(0.082, 0.097, 0.013, walnut, [dx, 0, -0.075]));
    for (const y of [-0.025, 0, 0.025]) boombox.add(box(0.061, 0.008, 0.008, metal, [dx, y, -0.084]));
  }
  boombox.add(box(0.058, 0.026, 0.008, walnut, [0, 0.03, -0.075]));
  boombox.add(box(0.152, 0.015, 0.024, metal, [0, 0.108, 0.012]),
    box(0.015, 0.035, 0.024, metal, [-0.069, 0.086, 0.012]),
    box(0.015, 0.035, 0.024, metal, [0.069, 0.086, 0.012]));
  root.add(boombox);
  for (const x of [-6.70, -5.30]) {
    for (const z of [6.47, 6.73]) root.add(box(0.055, 0.19, 0.055, metal, [x, 0.095, z]));
    roundedProp(root, 'living-media-door', [0.39, 0.58, 0.028], 0.008, walnut, [x < -6 ? -6.55 : -5.45, 0.52, 6.415]);
  }
  for (const y of [0.28, 0.57, 0.81]) root.add(box(0.65, 0.045, 0.056, metal, [-6, y, 6.41]));
  // Each speaker is supported on its own end of the console, clear of the TV frame.
  for (const x of [-6.74, -5.26]) {
    roundedProp(root, 'family-living-speaker', [0.12, 0.24, 0.18], 0.018, metal, [x, 0.985, 6.52]);
    for (const [y, r] of [[0.929, 0.032], [1.021, 0.020]]) {
      const driver = new THREE.Mesh(new THREE.CircleGeometry(r, 18), walnut);
      driver.rotation.y = Math.PI;
      driver.position.set(x, y+.013, 6.423);
      root.add(driver);
    }
  }

  root.add(box(1.3, 0.75, 0.06, material('#0d1014', { roughness: 0.4 }), [-6, 1.2, 6.4]));
  const tvScreen = box(1.2, 0.66, 0.01, new THREE.MeshBasicMaterial({ color: '#20323c' }), [-6, 1.2, 6.35]);
  tvScreen.name = 'family-television-screen'; // remains mutable during static batching
  root.add(tvScreen);
  // The former west-wall bookcase overlapped the chaise. Keep a compact,
  // front-facing case against the south wall between the TV and floor lamp;
  // its low shelf supports the actual world-radio receiver, not a duplicate.
  const bx=FAMILY_RADIO_SHELF.x,bz=6.76;
  colliders.push({minX:bx-.50,maxX:bx+.50,minZ:bz-.20,maxZ:bz+.20,tag:'bookshelf'});
  root.add(box(1.0,1.9,.04,walnut,[bx,.95,bz+.18]));
  for(const x of [bx-.475,bx+.475])root.add(box(.05,1.9,.40,walnut,[x,.95,bz]));
  for(const y of [.12,.54,1.06,1.43,1.875]){
    const shelf=box(.95,.07,.40,walnut,[bx,y,bz]);
    if(y===.54)shelf.name='family-living-radio-shelf';
    root.add(shelf);
  }
  for(const [i,mat] of [walnut,seat,metal,fabric,walnut,metal,seat].entries()){
    const top=.18+(i%3)*.04;
    // Deliberately keep the receiver bay clear of books and wiring.
    for(const y of [.155,1.095,1.465])root.add(box(.074+(i%2)*.023,top,.20+(i%2)*.08,mat,[bx-.34+i*.108,y+top/2,bz-.04]));
  }

  // Clear of the hall-to-kitchen doorway. At (2.4, 6.3) its capsule band reached
  // into the only walking line between the table and the wall.
  colliders.push({ minX: -3.85, maxX: -3.35, minZ: 6.05, maxZ: 6.55, tag: 'lamp-stand' });
  for (const [r1, r2, h, y, mat] of [
    [0.201, 0.224, 0.045, 0.0225, metal],
    [0.017, 0.023, 1.40, 0.72, metal],
    [0.124, 0.235, 0.31, 1.57, pbrMaterial('warmShade')],
  ]) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 20), mat);
    mesh.position.set(-3.6, y, 6.3);
    root.add(h===.31?markHomeCircuit(mesh,'chester-living'):mesh);
  }
  if (withLight) {
    const lamp = new THREE.PointLight('#ffc78f', 3.7, 6, 2);
    lamp.name = 'family-living-floor-lamp';
    lamp.position.set(-3.6, 1.43, 6.28);
    root.add(lamp);
  }
  rug(root, -6.38, 5.24, 4.77, 2.81, '#5b3a3a');
  const w = SOUTH_LIVING_WINDOW;
  windowPane(root, w, Math.PI).name = 'family-south-living-window';
  const plant = buildLivingPlant();
  const { x, z, potRadius: r, potHeight } = LIVING_PLANT;
  const colliderRadius = r + 0.012;
  colliders.push({ minX:x-colliderRadius, maxX:x+colliderRadius, minZ:z-colliderRadius,
    maxZ:z+colliderRadius, minY:0, maxY:potHeight, tag:'living-potted-plant' });
  root.add(plant);
  livingFan(root, withLight, detail);
}

// These static fronts must remain one identifiable draw each; merging an old
// opaque fridge into a room-wide material batch buries the stocked overlay.
function applianceAssembly(root, name, parts, metalness) {
  const buffers=parts.map(([w,h,d,x,y,z,rgb])=>{
    const g=new THREE.BoxGeometry(w,h,d).translate(x,y,z);
    const color=new THREE.Color(rgb),values=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<values.length;i+=3){values[i]=color.r;values[i+1]=color.g;values[i+2]=color.b;}
    g.setAttribute('color',new THREE.BufferAttribute(values,3));return g;
  });
  const geometry=mergeGeometries(buffers);
  buffers.forEach(buffer=>buffer.dispose());
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.60,metalness}));
  mesh.name=name;mesh.userData.keep=true;mesh.castShadow=true;mesh.receiveShadow=true;
  root.add(mesh);
  return mesh;
}

function kitchen(root, colliders, withLight, movableDiningChairs, detail) {
  // Separate cabinet panels and a recessed sink, with the original walk envelope.
  const cabinetMat = detail('plaster','walnut', { color: '#526357', roughness:.78 });
  const rail = detail('plaster','walnut', { color: '#728477', roughness:.78 });
  const stone = detail('quartz','plaster', { color: '#b9b4a8' });
  const steel = pbrMaterial('steel-dark', { color: '#b2b9bd', metalness: 0.8 });
  colliders.push({ minX: 5.9, maxX: 8.9, minZ: 6.175, maxZ: 6.825, tag: 'counter' });
  root.add(box(3, 0.08, 0.54, cabinetMat, [7.4, 0.04, 6.54]));
  // Paneled cabinet doors: a recessed center, proud stiles and a small
  // nickel pull. The oven has its own bay under the induction hob.
  for (const x of [6.2, 6.8, 8.0, 8.6]) {
    if(x===6.8){
      applianceAssembly(root,'tgg-kitchen-closed-cabinet',[
        [.59,.82,.61,x,.49,6.52,'#526357'],
        ...[.14,.84].map(y=>[.55,.07,.03,x,y,6.197,'#728477']),
        ...[-1,1].map(side=>[.055,.65,.03,x+side*.247,.49,6.197,'#728477']),
        [.19,.025,.052,x,.755,6.181,'#b2b9bd'],
      ],.18);
      continue;
    }
    roundedProp(root, 'kitchen-cabinet', [0.59, 0.82, 0.61], 0.015, cabinetMat, [x, 0.49, 6.52]);
    for (const y of [0.14, 0.84]) root.add(box(0.55, 0.07, 0.03, rail, [x, y, 6.197]));
    for (const side of [-1, 1]) root.add(box(0.055, 0.65, 0.03, rail, [x + side * 0.247, 0.49, 6.197]));
    root.add(box(0.19, 0.025, 0.052, steel, [x, 0.755, 6.181]));
  }
  // A lidded bin beside the counter, against the wall and outside the walk
  // between the dining table, front door and garage.
  const binX = 8.72, binZ = 5.88, binW = 0.42, binD = 0.43;
  roundedProp(root, 'family-kitchen-trashcan', [binW, 0.54, binD], 0.05,
    material('#414c47', { roughness: 0.66 }), [binX, 0.27, binZ]);
  roundedProp(root, 'family-kitchen-trashcan-lid', [0.44, 0.065, 0.45], 0.022,
    material('#252e2a', { roughness: 0.6 }), [binX, 0.5725, binZ]);
  colliders.push({
    minX: binX - 0.22, maxX: binX + 0.22, minZ: binZ - 0.225, maxZ: binZ + 0.225,
    tag: 'family-kitchen-trashcan',
  });
  // Four countertop sections leave a real aperture above the sink.
  for (const [w,d,x,z] of [[0.2,0.72,5.95,6.5],[2.2,0.72,7.85,6.5],[0.6,0.14,6.35,6.21],[0.6,0.14,6.35,6.79]]) {
    roundedProp(root, 'kitchen-countertop', [w,0.08,d], 0.01, stone, [x,0.94,z]);
  }
  roundedProp(root, 'kitchen-sink-basin', [0.58,0.035,0.43], 0.015, steel, [6.35,0.79,6.5]);
  for (const x of [6.065,6.635]) root.add(box(0.018,0.19,0.43,steel,[x,0.885,6.5]));
  for (const z of [6.285,6.715]) root.add(box(0.58,0.19,0.018,steel,[6.35,0.885,z]));
  // Cooktop sits entirely on supported counter space.
  const cooktop = material('#171a1e', { roughness: 0.24, metalness: 0.15 });
  roundedProp(root, 'kitchen-cooktop', [0.58,0.025,0.54], 0.01, cooktop, [7.3,0.9925,6.5]);
  for (const x of [7.16,7.44]) for (const z of [6.37,6.63]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105,0.008,6,20),steel);
    ring.rotation.x = -Math.PI/2; ring.position.set(x,1.009,z); root.add(ring);
  }
  // The range and countertop read as lived-in objects from the hall.
  // Cookware stays inside the existing hob and cabinet collision envelope.
  const copper = pbrMaterial('terracotta', { color: '#b87c52', roughness: 0.48, metalness: 0.39 });
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.096, 0.106, 22), copper);
  pan.position.set(7.44, 1.071, 6.63);
  pan.name = 'family-stove-copper-pot';
  root.add(pan);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.128, 0.026, 22), steel);
  lid.position.set(7.44, 1.135, 6.63);
  const lidKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.027, 0.026, 12), cooktop);
  lidKnob.position.set(7.44, 1.159, 6.63);
  root.add(lid, lidKnob);
  for (const x of [7.317, 7.563]) root.add(box(0.066, 0.023, 0.054, cooktop, [x, 1.105, 6.63]));
  for (const [x, height] of [[7.77, 0.16], [7.94, 0.21]]) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.071, height, 20), cabinetMat);
    jar.position.set(x, 0.98 + height/2, 6.70);
    const jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.027, 20), copper);
    jarLid.position.set(x, 0.986 + height, 6.70);
    root.add(jar, jarLid);
  }
  // Closed housing and both front leaves carry the old bounds exactly.
  // Geometry has individual panels; animation uses the operable appliance
  // assembly, so no opaque refrigerator remains in front of the shelves.
  colliders.push({minX:8.15,maxX:8.85,minZ:1.65,maxZ:2.35,tag:'fridge'});
  applianceAssembly(root,'tgg-kitchen-closed-fridge',[
    [.70,1.90,.70,8.5,.95,2,'#c9cfd4'],
    ...[[.65,1.26],[1.61,.52]].flatMap(([y,h])=>[
      [.035,h,.68,8.135,y,2,'#aeb8bc'],
      [.05,h*.55,.045,8.09,y,1.76,'#b5babd'],
    ]),
    [.011,.17,.12,8.112,1.55,2.16,'#efe0a9'],
    ...[0,1,2].map(i=>[.009,.007,.076,8.104,1.565-i*.024,2.16,'#202629']),
  ],.38);
  // Oven door, smoked glass, control panel, handle and status LEDs all
  // face the kitchen, flush within the established countertop envelope.
  const oven = material('#202629', { roughness: 0.34, metalness: 0.27 });
  const smoked = material('#354247', { metalness: 0.48, roughness: 0.24 });
  const display = new THREE.MeshBasicMaterial({ color: '#8ab0a5' });
  roundedProp(root, 'kitchen-wall-oven', [0.59, 0.78, 0.60], 0.016, oven, [7.4, 0.487, 6.52]);
  roundedProp(root, 'kitchen-oven-glass', [0.48, 0.43, 0.027], 0.022, smoked, [7.4, 0.45, 6.205]);
  root.add(box(0.46, 0.027, 0.07, steel, [7.4, 0.69, 6.185]));
  for (const x of [7.22, 7.58]) {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.029, 12), steel);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(x, 0.81, 6.201);
    root.add(dial);
  }
  root.add(box(0.10, 0.026, 0.012, display, [7.4, 0.81, 6.194]));
  const microwave = material('#dfe6e9', { roughness: 0.4, metalness: 0.05 });
  roundedProp(root, 'kitchen-microwave', [0.42, 0.26, 0.34], 0.01, microwave, [8.33, 1.11, 6.54]);
  root.add(box(0.28, 0.18, 0.021, smoked, [8.29, 1.11, 6.362]));
  root.add(box(0.026, 0.066, 0.022, display, [8.50, 1.165, 6.358]));

  // Table and chairs where breakfast happens.
  const diningWood = pbrMaterial('walnut', { color: '#76533a' });
  colliders.push({ ...FAMILY_TABLE, tag: 'table' });
  roundedProp(root, 'dining-table-top', [1.5, 0.07, 1], 0.025, diningWood, [6, 0.705, 4.7]);
  for (const x of [5.38, 6.62]) for (const z of [4.34, 5.06]) {
    root.add(box(0.075, 0.67, 0.075, diningWood, [x, 0.335, z]));
  }
  // Three chairs stay around the table, but the south one sits on the east side:
  // at (5.3, 5.4) its capsule band and the hall wall left a 0.59 m gap, which is
  // narrower than the player, so leaving the kitchen west was impossible.
  const instancedDiningChairs=[];
  let instancedDiningGeometry=null;
  HOME_DINING_SEATS.forEach(({id,x,z,heading,colliderTag}) => {
    colliders.push({ minX: x - 0.21, maxX: x + 0.21, minZ: z - 0.21, maxZ: z + 0.21, tag: colliderTag });
    const chair = new THREE.Group();
    chair.name = id;
    chair.position.set(x, 0, z);
    chair.rotation.y = heading;
    root.add(chair);
    roundedProp(chair, 'dining-chair-seat', [0.42, 0.075, 0.42], 0.025, diningWood, [0, 0.4125, 0]);
    for (const lx of [-0.16, 0.16]) for (const lz of [-0.16, 0.16]) {
      chair.add(box(0.045, 0.375, 0.045, diningWood, [lx, 0.1875, lz]));
    }
    for (const lx of [-0.17, 0.17]) chair.add(box(0.045, 0.48, 0.045, diningWood, [lx, 0.67, -0.18]));
    roundedProp(chair, 'dining-chair-back', [0.37, 0.20, 0.055], 0.02, diningWood, [0, 0.82, -0.18]);
    // The low-tier chairs share one instanced draw; the three named
    // markers still carry independent transforms for an actual pull-out.
    const parts=chair.children.map(part=>{
      part.updateMatrix();
      const geometry=part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone();
      return geometry.applyMatrix4(part.matrix);
    });
    const merged=mergeGeometries(parts);
    parts.forEach(part=>part.dispose());
    if(merged&&!movableDiningChairs){
      if(!instancedDiningGeometry)instancedDiningGeometry=merged;
      else merged.dispose();
      chair.clear();
      chair.userData.mealMovable=true;
      instancedDiningChairs.push(chair);
    }else if(merged){
      const model=new THREE.Mesh(merged,diningWood);
      model.name='dining-chair-model';
      model.castShadow=true;model.receiveShadow=true;
      model.userData.dynamic=true;
      chair.clear();chair.add(model);
      chair.userData.mealMovable=true;
    }

  });
  if(instancedDiningGeometry&&instancedDiningChairs.length){
    const chairs=new THREE.InstancedMesh(instancedDiningGeometry,diningWood,instancedDiningChairs.length);
    chairs.name='chester-dining-chair-instances';
    chairs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    chairs.userData.dynamic=true;
    chairs.receiveShadow=true;
    const apply=()=>{
      let dirty=false;
      for(let i=0;i<instancedDiningChairs.length;i++){
        const marker=instancedDiningChairs[i];
        marker.updateMatrix();
        const data=chairs.instanceMatrix.array;
        if(marker.matrix.elements.some((v,k)=>Math.abs(data[i*16+k]-v)>1e-6)){
          chairs.setMatrixAt(i,marker.matrix);dirty=true;
        }
      }
      if(dirty)chairs.instanceMatrix.needsUpdate=true;
    };
    apply();chairs.computeBoundingSphere();
    // The group is small and the actual authored positions move under .2m.
    chairs.boundingSphere.radius+=.25;
    chairs.onBeforeRender=apply;
    root.add(chairs);
  }
  const ceramic = material('#eee2c8', { roughness: 0.51, metalness: 0 });
  const espresso = material('#4b2920', { roughness: 0.55, metalness: 0 });
  const addDish = (shape, mat, x, y, z) => {
    const mesh = new THREE.Mesh(shape, mat);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };
  for (const x of BREAKFAST_PLATE_X) {
    addDish(new THREE.CylinderGeometry(0.13, 0.103, 0.022, 20), ceramic, x, 0.751, BREAKFAST_PLATE_Z);
    addDish(new THREE.CylinderGeometry(0.042, 0.035, 0.10, 16), ceramic, x + 0.18, 0.792, 4.66);
    addDish(new THREE.CircleGeometry(0.033, 16), espresso, x + 0.18, 0.843, 4.66).rotation.x = -Math.PI / 2;
    addDish(new THREE.TorusGeometry(0.029, 0.0075, 6, 14), ceramic, x + 0.229, 0.802, 4.66);
  }
  addDish(new THREE.CylinderGeometry(0.12, 0.075, 0.068, 24), ceramic, 5.96, 0.777, 4.86);
  for (const [x, z] of [[5.922, 4.83], [5.994, 4.86], [5.953, 4.914]]) {
    addDish(new THREE.SphereGeometry(0.045, 12, 8), rail, x, 0.82, z);
  }
  rug(root, 6.3, 3.0, 2.6, 2.4, '#4b4b52');
  windowPane(root, KITCHEN_WINDOW, Math.PI).name = 'family-kitchen-window';
  ceilingLamp(root, 6.0, 3.2, withLight, 'chester-kitchen');
}

function parentsBedroom(root, colliders, detail) {
  const walnut = detail('walnut','walnut', { color: '#49352a' });
  const linen = detail('upholstery','linen', { color: '#e5dfd1' });
  const duvet = pbrMaterial('fabric', { color: '#394958' });
  const shade = pbrMaterial('warmShade');
  // One broad, low set of visual layers; the whole bed shares a single box.
  colliders.push({ minX:5.76,maxX:8.00,minZ:-6.79,maxZ:-4.63,tag:'parents-bed' });
  const platform = box(2.24,0.46,2.12,walnut,[6.88,0.23,-5.73]);
  platform.name = 'parents-bedroom-bed';
  root.add(platform);
  root.add(box(2.21,0.65,0.13,walnut,[6.88,0.74,-6.725]));
  root.add(box(2.15,0.23,1.97,linen,[6.88,0.575,-5.72]));
  root.add(box(2.16,0.05,1.51,duvet,[6.88,0.715,-5.51]));
  for (const x of [6.33,7.43]) root.add(box(0.86,0.13,0.38,linen,[x,0.755,-6.4]));
  // Relocate only the left cabinet, out of the new ensuite approach.
  for (const [x,z] of [[5.04,-4.13],[8.45,-6.51]]) {
    colliders.push({ minX:x-0.23,maxX:x+0.23,minZ:z-0.23,maxZ:z+0.23,tag:'parents-nightstand' });
    root.add(box(0.46,0.52,0.46,walnut,[x,0.26,z]));
    root.add(box(0.04,0.25,0.04,walnut,[x,0.645,z]));
    root.add(box(0.23,0.19,0.23,shade,[x,0.865,z]));
  }
  colliders.push({ minX:7.93,maxX:8.84,minZ:-4.78,maxZ:-3.90,tag:'parents-dresser' });
  root.add(box(0.9,0.82,0.85,walnut,[8.385,0.41,-4.33]));
  for (const y of [0.17,0.40,0.63]) root.add(box(0.86,0.19,0.03,duvet,[8.385,y,-4.75]));
  rug(root, 5.8, -4.29, 2.2, 0.71, '#553c34');
  roofArt(root, 8.91, 1.7, -5.46, -1);
  windowPane(root, { x: 8.96, y: 1.91, z: -5.55, width: 1.6, height: 0.75 }, -Math.PI / 2, false);
  ceilingLamp(root, 6.15, -5.3, false);
}

// Separate addition rather than taking over a parent's room or utility space.
function sisterBedroom(root,colliders,wallMat,ceilingMat,withPracticals,detail){
  const r=FAMILY_SISTER_ROOM;
  const accent=detail('plaster','plaster',{color:'#82918b'});
  const oak=detail('walnut','oak-dark',{color:'#99765a'});
  // Separate actual fabric from the painted wardrobe doors and vanity top.
  // The three beds share one ivory woven finish and the existing static batch.
  const linen=detail('upholstery','linen',{color:'#e5dfd1'});
  const painted=pbrMaterial('linen',{color:'#e4dfd2'});
  const duvet=detail('upholstery','fabric',{color:'#627b77'});
  const trim=pbrMaterial('steel-dark',{color:'#4a4640'});
  const washed=detail('upholstery','fabric',{color:'#c49986'});
  const add=(w,h,d,x,y,z,m,name='',radius=.035)=>{
    const mesh=new THREE.Mesh(new RoundedBoxGeometry(w,h,d,1,Math.min(radius,w/3,h/3,d/3)),m);
    mesh.position.set(x,y,z);mesh.name=name;mesh.receiveShadow=true;root.add(mesh);return mesh;
  };
  const solid=(tag,x,z,w,d)=>colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,tag});
  // North wall uses genuine glazing, with the same solid capsule envelope as other bedrooms.
  const win={x:-2.15,y:1.77,z:r.minZ+.30,width:1.35,height:.95};
  glazedWall(root,colliders,r.minX,r.maxX,r.minZ,win,accent);
  windowPane(root,win);
  wall(root,colliders,r.minX,r.minZ,r.minX,r.maxZ,accent);
  wall(root,colliders,r.maxX,r.minZ,r.maxX,r.maxZ,wallMat);
  const lid=box(r.maxX-r.minX+.3,.16,r.maxZ-r.minZ+.3,ceilingMat,[(r.minX+r.maxX)/2,CEILING+.08,(r.minZ+r.maxZ)/2]);
  lid.name='family-sister-ceiling';root.add(lid);
  // Bed, stitched duvet, layered pillows, clear walkway on the right.
  solid('sister-bed',-3.70,-9.92,1.34,2.04);
  add(1.34,.33,2.04,-3.70,.205,-9.92,oak,'sister-bedroom-bed');
  add(1.32,.82,.13,-3.70,.64,-10.87,oak);
  add(1.27,.23,1.91,-3.70,.485,-9.92,linen);
  add(1.29,.075,1.36,-3.70,.63,-9.68,duvet);
  for(let i=0;i<2;i++)add(.53,.15,.39,-3.99+i*.58,.69,-10.56,linen);
  add(1.25,.038,.36,-3.70,.69,-9.18,washed);
  for(let i=0;i<4;i++)add(1.21,.008,.016,-3.7,.674,-10.05+i*.24,duvet);
  // Closed wardrobe and a dresser/vanity; no floorspace obstruction across the door.
  solid('sister-wardrobe',-4.15,-7.91,.58,1.08);
  add(.58,1.98,1.08,-4.15,1.02,-7.91,oak,'sister-bedroom-wardrobe');
  for(const z of [-8.17,-7.66])add(.025,1.85,.48,-3.85,1.02,z,painted);
  for(const z of [-8.09,-7.73])add(.045,.23,.035,-3.823,1.08,z,trim);
  solid('sister-dresser',-1.49,-10.19,.58,1.22);
  add(.58,.78,1.22,-1.49,.42,-10.19,oak,'sister-bedroom-dresser');
  add(.61,.045,1.25,-1.49,.832,-10.19,painted);
  for(let i=0;i<3;i++){add(.035,.205,1.12,-1.795,.19+i*.228,-10.19,oak);add(.035,.026,.26,-1.825,.19+i*.228,-10.19,trim);}
  // The TV takes the original dresser-wall position. The tall mirror moves
  // beside the doorway; a reflective-looking static surface, not a second TV.
  const tvFrame=box(.07,.65,1.10,trim,[-1.235,1.50,SISTER_TV.screenZ]);
  tvFrame.name='sister-bedroom-tv-frame';tvFrame.receiveShadow=true;root.add(tvFrame);
  const tv=new THREE.Mesh(new THREE.PlaneGeometry(1.04,.585),new THREE.MeshBasicMaterial({color:'#20323c'}));
  tv.rotation.y=-Math.PI/2;
  tv.position.set(-1.274,1.50,SISTER_TV.screenZ);tv.name=SISTER_TV.name;root.add(tv);
  solid('sister-vanity-stool',-2.19,-10.10,.44,.44);
  add(.44,.12,.44,-2.19,.44,-10.10,duvet);
  for(const x of [-2.35,-2.03])for(const z of [-10.26,-9.94])add(.043,.35,.043,x,.21,z,oak);
  // One mirror, deliberately tall and clearly distinct from the wide TV.
  // Reuses the room's original metal mirror surface (no expensive extra pass).
  // Keep the movable mirror as one draw: its frame and glass share vertex
  // colors in the existing nontransparent, static mirror material.
  const mirrorFrame=new THREE.Group();mirrorFrame.name='sister-bedroom-mirror-frame';
  mirrorFrame.position.set(-1.225,1.60,-8.53);root.add(mirrorFrame);
  const mirrorParts=[
    [new RoundedBoxGeometry(.065,.98,.64,1,.021),'#4a4640',.041],
    [new RoundedBoxGeometry(.016,.91,.57,1,.005),'#b8d0cc',0],
  ].map(([geometry,color,offset])=>{
    geometry.translate(offset,0,0);
    const c=new THREE.Color(color),values=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<geometry.attributes.position.count;i++)values.set([c.r,c.g,c.b],i*3);
    geometry.setAttribute('color',new THREE.BufferAttribute(values,3));return geometry;
  });
  const mirror=new THREE.Mesh(mergeGeometries(mirrorParts),new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,metalness:.7,roughness:.15}));
  mirrorParts.forEach(g=>g.dispose());
  mirror.name='sister-bedroom-mirror-glass';mirror.userData.dynamic=true;
  mirror.position.set(-1.266,1.60,-8.53);mirror.receiveShadow=true;root.add(mirror);
  rug(root,-2.13,-8.90,1.14,1.85,'#6c7a84');
  ceilingLamp(root,-2.64,-9.15,withPracticals);
  const door=buildPassageDoor({id:'chester-sister-bedroom',...FAMILY_SISTER_PASSAGE,open:0,hingeSide:-1});
  root.add(finishHomePassage(door,homeDoorMaterial()).group);
  return {...door,autoRadius:2.2};
}

// A roofed room; reuse already batched surfaces.
function parentsEnsuite(root, colliders, wallMat, ceilingMat) {
  const concrete = material('#797770', { roughness: 0.95 });
  const enamel = material('#d9ddd9', { roughness: 0.52 });
  const steel = material('#565e60', { roughness: 0.46, metalness: 0.36 });
  const timber = material('#6a5541', { roughness: 0.95 });
  wall(root,colliders,4.35,-10.15,8.25,-10.15,wallMat);
  wall(root,colliders,4.35,-10.15,4.35,-7.15,wallMat);
  wall(root,colliders,8.25,-10.15,8.25,-7.15,wallMat);
  root.add(box(3.9,0.05,3.0,concrete,[6.30,-0.025,-8.65]));
  root.add(box(1.34,0.02,WALL,concrete,[5.07,-0.01,-7.15]));
  root.add(box(4.2,0.16,3.3,ceilingMat,[6.30,CEILING+0.08,-8.65]));
  colliders.push({minX:5.72,maxX:6.68,minZ:-9.84,maxZ:-9.31,tag:'ensuite-vanity'});
  root.add(box(0.96,0.77,0.52,timber,[6.2,0.385,-9.58]));
  root.add(box(0.97,0.055,0.53,enamel,[6.2,0.7975,-9.58]));
  root.add(box(0.63,0.028,0.34,steel,[6.2,0.839,-9.55]));
  root.add(box(0.055,0.21,0.045,steel,[6.2,0.935,-9.77]));
  root.add(box(0.74,0.71,0.035,steel,[6.2,1.44,-9.99]));
  root.add(box(0.84,0.018,0.026,enamel,[6.2,1.82,-9.97]));

  colliders.push({minX:7.985,maxX:8.045,minZ:-9.96,maxZ:-8.83,minY:.085,maxY:1.975,tag:'ensuite-shower-screen'});
  root.add(box(1.01,0.085,1.19,enamel,[7.555,0.0425,-9.375]));
  root.add(box(0.06,1.89,1.14,enamel,[8.015,1.03,-9.39]));
  root.add(box(0.055,0.97,0.055,steel,[7.91,1.66,-9.57]));
  // One continuous low-profile head bridges the riser and spray centre.
  root.add(box(.48,.035,.22,steel,[7.68,2.15,-9.42]));
  const drain=new THREE.Mesh(new THREE.PlaneGeometry(.22,.22),steel);
  drain.rotation.x=-Math.PI/2;drain.position.set(7.53,.097,-9.37);
  colliders.push({minX:7.22,maxX:7.88,minZ:-8.28,maxZ:-7.39,tag:'ensuite-toilet'});
  root.add(box(0.42,0.35,0.48,enamel,[7.55,0.175,-7.96]));
  const {water}=addOpenToiletBowl(root,FAMILY_TOILETS[1],enamel,steel,{radiusX:.31,radiusZ:.31,baseY:.25});
  // Same existing steel batch: merge the unanimated drain and water surfaces
  // before scene batching to retain the exact authored mesh count.
  drain.updateMatrix();water.updateMatrix();
  const drainGeometry=drain.geometry.clone().applyMatrix4(drain.matrix);
  const waterGeometry=water.geometry.clone().applyMatrix4(water.matrix);
  const combined=mergeGeometries([drainGeometry,waterGeometry]);
  drainGeometry.dispose();waterGeometry.dispose();drain.geometry.dispose();water.geometry.dispose();
  water.geometry=combined;water.position.set(0,0,0);water.rotation.set(0,0,0);water.scale.set(1,1,1);
  root.add(box(0.58,0.40,0.22,enamel,[7.55,0.59,-7.52]));
  ceilingLamp(root,5.55,-8.62,false);
  const door = buildPassageDoor({
    id:'chester-parents-ensuite',x:5.74,z:-7.15,heading:Math.PI,width:1.34,open:0,hingeSide:1,
  });
  root.add(door.group);
  return door;
}

function utility(root, colliders) {
  const enamel = material('#d9ddd9', { roughness: 0.52 });
  const metal = material('#565e60', { roughness: 0.46, metalness: 0.36 });
  const dark = material('#273436', { roughness: 0.28 });
  const wood = material('#705745', { roughness: 0.84 });
  const linen = material('#c8b493', { roughness: 0.91 });
  // Appliance trim fits inside the existing movement footprint.
  const drums={};
  for (const [id, x] of [['washer', 4.2], ['dryer', 5.1]]) {
    const z = -2.96;
    colliders.push({ minX: x - 0.325, maxX: x + 0.325, minZ: z - 0.325, maxZ: z + 0.325, tag: id });
    root.add(box(0.65, 0.90, 0.61, enamel, [x, 0.45, z - 0.02]));
    root.add(box(0.57, 0.12, 0.025, metal, [x, 0.79, z + 0.293]));
    root.add(box(0.20, 0.041, 0.012, dark, [x - 0.12, 0.79, z + 0.311]));
    const drum = new THREE.Mesh(new THREE.CircleGeometry(0.194, 16), dark);
    drum.name = `laundry-${id}-window`;
    drum.position.set(x, 0.39, z + 0.311);
    root.add(drum);drums[id]=drum;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.201, 0.014, 4, 16), metal);
    rim.position.set(x, 0.39, z + 0.31);
    root.add(rim);
  }
  colliders.push({ minX: 7.95, maxX: 8.45, minZ: -2.82, maxZ: -0.82, tag: 'shelving' });
  for (const z of [-2.785, -0.855]) root.add(box(0.50, 1.8, 0.07, wood, [8.2, 0.90, z]));
  for (const y of [0.24, 0.76, 1.28, 1.765]) root.add(box(0.5, 0.07, 2, wood, [8.2, y, -1.82]));
  for (const z of [-2.41, -1.92, -1.39]) {
    for (const [n, mat] of [linen, enamel, linen].entries()) {
      root.add(box(0.32, 0.058, 0.30, mat, [8.16, 1.344 + n * 0.058, z]));
    }
  }
  const packed = solid(root, colliders, { x: 4.0, z: -0.8, w: 0.8, d: 0.6, h: 0.5, color: '#a8834f', tag: 'box' });
  packed.name = 'laundry-moving-carton';
  root.add(box(0.075, 0.008, 0.57, linen, [4.0, 0.504, -0.8]));
  for (const x of [5.97, 7.23]) root.add(box(0.07, 2.12, 0.34, enamel, [x, 1.06, 0]));
  root.add(box(1.34, 0.13, 0.34, enamel, [6.6, 2.185, 0]));
  root.add(box(1.18, 0.014, 0.31, metal, [6.6, 0.009, 0]));
  ceilingLamp(root, 6.25, -1.8, false);
  return createFamilyLaundry(drums);
}

// Kept clear for a vehicle-scale footprint. The carriage doors are walkable;
// this house scene does not implement a drivable garage or vehicle handoff.
export const HOME_GARAGE_BAY = Object.freeze({ minX:10.4, maxX:13.6, minZ:-0.90, maxZ:4.20 });

// Original texture generated locally, including in the Node scene tests.
// One small opaque map replaces a mesh per perforation.
function garagePegboardTexture() {
  const w = 128, h = 64;
  const pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = x % 8 - 4, dy = y % 8 - 4;
    const hole = dx * dx + dy * dy <= 2;
    const grain = Math.sin(x * 0.17 + y) * 4 + Math.cos(y * 0.53) * 3;
    const i = (y * w + x) * 4;
    pixels[i] = hole ? 47 : 171 + grain;
    pixels[i + 1] = hole ? 31 : 123 + grain;
    pixels[i + 2] = hole ? 23 : 79 + grain;
    pixels[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, w, h);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function garage(root, colliders, withPracticals) {
  const wallMat = garagePlaster();
  const ceilingMat = material('#b5b6ad', { roughness: 0.97 });
  const concrete = material('#797770', { roughness: 0.95 });
  const steel = material('#565e60', { roughness: 0.46, metalness: 0.36 });
  const timber = material('#6a5541', { roughness: 0.95 });
  const marker = material('#c9b089', { roughness: 0.9 });
  wall(root, colliders, 9.15, -2.6, 14.65, -2.6, wallMat);
  wall(root, colliders, 14.65, -2.6, 14.65, 5.6, wallMat);
  wall(root, colliders, 9.15, 5.6, 10.4, 5.6, wallMat);
  wall(root, colliders, 13.6, 5.6, 14.65, 5.6, wallMat);
  const opening = GARAGE_OVERHEAD;
  root.add(box(opening.maxX - opening.minX, CEILING - opening.height, WALL, wallMat,
    [(opening.minX + opening.maxX) / 2, (opening.height + CEILING) / 2, opening.sillZ]));
  root.add(box(5.55, 0.16, 8.5, ceilingMat, [11.925, CEILING + 0.08, 1.5]));
  const overhead = familyGarageDoor();
  const doorHardware=buildFamilyGarageBayDetail().root;
  doorHardware.traverse(mesh=>{ if(mesh.isMesh)mesh.material=steel; });
  root.add(overhead.group,doorHardware);
  const exteriorDoors = [overhead];
  const approach = buildFamilyPropertyApproach();
  root.add(approach.root);
  colliders.push(...approach.colliders);
  // Marks are flat and add no obstacle to the bay or door approach.
  const b = HOME_GARAGE_BAY;
  for (const x of [b.minX,b.maxX]) root.add(box(0.048,0.008,b.maxZ-b.minZ,marker,[x,0.006,(b.minZ+b.maxZ)/2]));
  root.add(box(b.maxX-b.minX,0.008,0.048,marker,[12,0.006,b.minZ]));
  root.add(box(b.maxX-b.minX,0.008,0.048,marker,[12,0.006,b.maxZ]));
  colliders.push({ minX:10.25,maxX:12.5,minZ:-2.40,maxZ:-1.66,tag:'garage-workbench' });
  root.add(box(2.25,0.085,0.74,garageWorkbenchTop(),[11.375,0.89,-2.03]));
  for (const x of [10.36,12.39]) for (const z of [-2.3,-1.76]) {
    root.add(box(0.08,0.85,0.08,steel,[x,0.425,z]));
  }
  const pegboard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.94,0.66),
    material('#ffffff', { map: garagePegboardTexture(), metalness: 0, roughness: 0.91 }),
  );
  pegboard.name = 'garage-perforated-pegboard';
  pegboard.position.set(11.375,1.43,-2.37);
  root.add(pegboard);
  // Tool silhouettes, all opaque and batched by material. The fixtures
  // stay over existing bench collision, clear of the driving rectangle.
  const pegTool = (w,h,x,y,angle=0,mat=steel) => {
    const part = box(w,h,0.038,mat,[x,y,-2.333]);
    part.rotation.z = angle;
    root.add(part);
  };
  pegTool(0.06,0.31,10.60,1.39,-0.13,timber); // hammer and head
  pegTool(0.23,0.075,10.58,1.54,-0.13);
  pegTool(0.035,0.25,10.84,1.39,0.14);
  pegTool(0.059,0.13,10.86,1.50,0.14,marker);
  for (const [x,h] of [[11.04,0.24],[11.22,0.29],[11.41,0.34]]) {
    pegTool(0.033,h,x,1.40,-0.22);
    pegTool(0.089,0.057,x-0.01,1.39+h/2,-0.22);
  }
  pegTool(0.032,0.26,11.66,1.38,-0.22); // pliers: jaws, pivot, spread handles
  pegTool(0.032,0.26,11.72,1.38,0.22);
  pegTool(0.11,0.062,11.69,1.43,0,marker);
  pegTool(0.32,0.099,12.00,1.27,0.49); // handsaw blade and handle
  pegTool(0.11,0.11,12.15,1.34,0.49,timber);

  root.add(box(1.97,0.055,0.52,timber,[11.375,0.18,-2.04]));
  for (const x of [10.78,11.36,11.94]) {
    root.add(box(0.48,0.26,0.46,steel,[x,0.3375,-2.04]));
    root.add(box(0.51,0.039,0.49,concrete,[x,0.472,-2.04]));
    root.add(box(0.13,0.05,0.009,marker,[x,0.36,-1.806]));
  }
  colliders.push({ minX:13.10,maxX:14.31,minZ:-2.40,maxZ:-1.73,tag:'garage-tool-chest' });
  const enamel = material('#9a4937',{ roughness:0.45,metalness:0.28 });
  root.add(box(1.21,0.93,0.66,enamel,[13.705,0.465,-2.07]));
  for (const y of [0.18,0.36,0.54,0.72]) {
    root.add(box(1.12,0.017,0.012,steel,[13.705,y,-1.735]));
    root.add(box(0.59,0.027,0.021,concrete,[13.705,y+0.07,-1.735]));
  }
  root.add(box(1.19,0.035,0.64,steel,[13.705,0.948,-2.069]));

  // Real housings with warm diffusers overhead and a
  // single strip over the bench; all share the same material. The fixtures read on Mobile Low
  // without adding any dynamic lights there.
  const warmDiffuser = new THREE.MeshBasicMaterial({ color:'#ffdbac' });
  const strip = (width,x,y,z,bench = false) => {
    root.add(box(width+0.13,0.054,bench?0.115:0.24,steel,[x,y,z]));
    for (const delta of bench?[0]:[-0.061,0.061]) {
      root.add(box(width,0.024,0.057,warmDiffuser,[x,y-0.036,z+delta]));
    }
    for (const sign of [-1,1]) root.add(box(0.083,0.049,bench?0.112:0.232,concrete,[x+sign*(width/2+0.026),y-0.005,z]));
  };
  strip(2.5,11.9,2.711,0.18);
  strip(2.5,11.9,2.711,3.62);
  strip(1.95,11.375,1.85,-2.27,true);
  if (withPracticals) {
    const task = new THREE.PointLight('#ffe0b3',1.8,3.1,2);
    task.name = 'garage-bench-task-light';
    task.position.set(11.375,1.77,-2.18);
    root.add(task);
  }
  return exteriorDoors;
}

function exterior(root,wing=FAMILY_LIVING_WING) {
  root.add(buildFamilyFrontage({ closedWindows: false }),buildStackhouseRoof({wing}),buildSisterAnnexRoof());
}

// Each independently solid bench uses its visible cushion surface. Keep
// the standing capsule outside the picnic set, and face the table when seated.
const PICNIC_BENCH = Object.freeze({ x:2.87, minX:2.12, maxX:3.62, centerY:0.55, thickness:0.075, depth:0.40 });
export const HOME_YARD_SEATS = Object.freeze([
  Object.freeze({ id:'home-patio-north', label:'picnic bench', x:PICNIC_BENCH.x, z:-10.43,
    y:PICNIC_BENCH.centerY + PICNIC_BENCH.thickness/2, heading:0,
    approachX:PICNIC_BENCH.x, approachZ:-11.29, colliderTag:'yard-picnic-bench-north' }),
  Object.freeze({ id:'home-patio-south', label:'picnic bench', x:PICNIC_BENCH.x, z:-9.27,
    y:PICNIC_BENCH.centerY + PICNIC_BENCH.thickness/2, heading:Math.PI,
    approachX:PICNIC_BENCH.x, approachZ:-8.42, colliderTag:'yard-picnic-bench-south' }),
]);

function garden(root, colliders) {
  const lawn = material('#424d36', { roughness: 1 });
  const timber = material('#6a5541', { roughness: 0.95 });
  const stone = material('#797770', { roughness: 0.95 });
  for (const [minX,maxX,minZ,maxZ] of FAMILY_BACKYARD_LAWN) {
    root.add(box(maxX-minX,0.04,maxZ-minZ,lawn,[(minX+maxX)/2,0,(minZ+maxZ)/2]));
  }
  root.add(box(2.2, 0.06, 0.85, stone, [0, 0.03, -7.56]));
  root.add(box(5.6, 0.12, 2.72, stone, [1.40, 0.06, -9.31]));
  const fenceFront=-7.14, rear=FAMILY_BACKYARD_REAR_Z, fenceMid=(fenceFront+rear)/2;
  for (const [x, z, w, d] of [[0,rear,18.45,0.12],[-9.16,fenceMid,0.12,fenceFront-rear],[9.16,fenceMid,0.12,fenceFront-rear]]) {
    root.add(box(w, 1.1, d, timber, [x, 0.57, z]));
    colliders.push({ minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,tag:'yard-fence' });
  }
  for (const x of [-9.16,-6,-3,0,3,6,9.16]) root.add(box(0.15, 1.24, 0.15, timber, [x, 0.64, FAMILY_BACKYARD_REAR_Z+.03]));
  // Independent bench solids let the interaction sweep into its own
  // cushion only. Gaps are 0.03 m; a walking capsule still cannot get through.
  colliders.push({ minX:PICNIC_BENCH.minX, maxX:PICNIC_BENCH.maxX, minZ:-10.20, maxZ:-9.50, tag:'yard-picnic-table' });
  root.add(box(1.5, 0.07, 0.70, timber, [2.87, 0.875, -9.85]));
  for (const seat of HOME_YARD_SEATS) {
    colliders.push({ minX:PICNIC_BENCH.minX, maxX:PICNIC_BENCH.maxX,
      minZ:seat.z-PICNIC_BENCH.depth/2, maxZ:seat.z+PICNIC_BENCH.depth/2, tag:seat.colliderTag });
    root.add(box(1.5, PICNIC_BENCH.thickness, PICNIC_BENCH.depth, timber, [seat.x, PICNIC_BENCH.centerY, seat.z]));
  }
  for (const x of [2.31,3.43]) {
    root.add(box(0.08, 0.73, 0.08, timber, [x, 0.485, -9.85]));
    for (const z of [-10.43,-9.27]) root.add(box(0.08, 0.393, 0.08, timber, [x, 0.3165, z]));
  }
  solid(root, colliders, {x:-7, z:-10.4, w:0.3, d:0.3, h:2.4, y:0.02, color:'#3d2c22', tag:'yard-tree'});
  const canopy = residentialCanopy({ tree: true, seed: 19 });
  canopy.position.set(-7.0, 2.9, -10.4);
  root.add(canopy);
}

/**
 * Interior finishings. Everything here is decoration: no colliders, so the
 * verified bedroom -> hall -> porch -> drive route cannot change.
 */
function finishings(root, withPracticals, walls, detail, wing=FAMILY_LIVING_WING) {
  const trimMat = material('#efe6d6', { roughness: 0.62 });
  const darkTrim = material('#6d5a46', { roughness: 0.7 });
  const fabric = material('#7d6b5c', { roughness: 1 });
  const steel = material('#b9c2c9', { metalness: 0.75, roughness: 0.28 });
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe3ea', metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.35 });
  const practical = (x, y, z, color = '#ffd9a2', intensity = 7, distance = 6) => {
    if (!withPracticals) return;
    // Layered with the existing ceiling lamps, full-strength fill lights blow
    // the plaster out to white. Keep them as warm accents.
    const light = new THREE.PointLight(color, intensity * 0.32, distance, 2);
    light.position.set(x, y, z);
    root.add(light);
  };
  const add = (w, h, d, mat, x, y, z, ry = 0) => {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.rotation.y = ry;
    root.add(mesh);
    return mesh;
  };

  // Trim follows actual wall segments, never the abstract room rectangles:
  // the latter cross openings and create floating rails across walkways.
  for (const wall of walls) {
    const horizontal = wall.maxX - wall.minX > wall.maxZ - wall.minZ;
    const x = (wall.minX + wall.maxX) / 2;
    const z = (wall.minZ + wall.maxZ) / 2;
    const w = wall.maxX - wall.minX;
    const d = wall.maxZ - wall.minZ;
    for (const side of [-1, 1]) {
      const tx = horizontal ? x : x + side * (w / 2 + 0.025);
      const tz = horizontal ? z + side * (d / 2 + 0.025) : z;
      const base=add(horizontal ? w : 0.05, 0.12, horizontal ? 0.05 : d, trimMat, tx, 0.06, tz);
      const crown=add(horizontal ? w : 0.06, 0.08, horizontal ? 0.06 : d, trimMat, tx, CEILING - 0.04, tz);
      if(wall.familyLivingOwner){
        base.userData.familyLivingOwner=wall.familyLivingOwner+'-trim-base-'+side;
        crown.userData.familyLivingOwner=wall.familyLivingOwner+'-trim-crown-'+side;
      }
    }
  }

  // Stained oak casing on both faces of each jamb; the deeper reveal lines
  // up with the wall and never reduces the tested passage by even a centimetre.
  const casing = pbrMaterial('walnut', { color: '#986c48' });
  for (const [x, z1, z2] of [[-3, -3.9, -2.1], [-3, 1.1, 2.7], [3, 1.0, 2.2], [3, -6.25, -4.55]]) {
    for (const z of [z1 - 0.064, z2 + 0.064]) {
      add(0.373, 2.127, 0.12, casing, x, 1.064, z);
      for (const side of [-1, 1]) {
        add(0.033, 2.175, 0.105, darkTrim, x + side * 0.198, 1.089, z);
        add(0.013, 2.175, 0.036, casing, x + side * 0.220, 1.089, z);
      }
    }
    const mid = (z1 + z2) / 2;
    add(0.387, 0.11, z2 - z1 + 0.248, casing, x, 2.143, mid);
    add(0.435, 0.038, z2 - z1 + 0.279, darkTrim, x, 2.213, mid);
  }
  add(2.0, 0.16, 0.42, trimMat, 0, 2.3, 7.15);
  add(0.12, 2.3, 0.42, trimMat, -0.9, 1.15, 7.15);
  add(0.12, 2.3, 0.42, trimMat, 0.9, 1.15, 7.15);

  // Curtains: two panels per window, hung just inside the room.
  const curtain = (x, z, height=1.72, centerY=1.53) => {
    const geometry = new THREE.PlaneGeometry(0.34, height, 20, 7);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const across = pos.getX(i) / 0.34 + 0.5;
      const fall = 0.5 - pos.getY(i) / height;
      const fold = Math.cos(across * Math.PI * 9) * (0.023 + 0.014 * fall);
      pos.setXYZ(i, pos.getX(i) * (0.86 + 0.14 * fall), pos.getY(i) + Math.sin(across * 14) * 0.016 * fall,
        fold * (z < 0 ? 1 : -1));
    }
    geometry.computeVertexNormals();
    const drape = new THREE.Mesh(geometry, pbrMaterial('linen',
      { color: '#c3ad8e', roughness: 1, side: THREE.DoubleSide }));
    drape.position.set(x, centerY, z);
    root.add(drape);
    add(0.43, 0.039, 0.044, darkTrim, x, 2.405, z);
  };
  curtain(-7.15, -6.76);
  curtain(-4.85, -6.76);
  for (const side of [-1, 1]) {
    curtain(SOUTH_LIVING_WINDOW.x + side * SOUTH_LIVING_WINDOW.curtainOffset, 6.76);
  }
  // Kitchen curtains stop at the sill, within the actual 1.4m opening.
  // No cloth should cross the sink/worktop or its upper cabinet's edge.
  curtain(4.33, 6.76, 1.32, 1.72);
  curtain(5.67, 6.76, 1.32, 1.72);

  // Painted wainscot and its beveled cap run behind the headboard. The
  // drywall window and walkable shell stay at the same coordinates.
  const sage = pbrMaterial('plaster', { color: '#4e6260', roughness: 0.87 });
  add(5.74, 0.82, 0.025, sage, -6.00, 0.49, -6.983);
  add(0.026, 0.82, 6.70, sage, -8.981, 0.49, -3.55);
  add(5.76, 0.042, 0.064, darkTrim, -6.00, 0.905, -6.966);
  add(0.064, 0.042, 6.73, darkTrim, -8.968, 0.905, -3.55);
  for (let i = 0; i < 9; i++) add(0.027, 0.75, 0.018, sage, -8.57 + i * 0.64, 0.47, -6.963);
  for (let i = 0; i < 10; i++) add(0.018, 0.75, 0.027, sage, -8.962, 0.47, -6.47 + i * 0.64);

  // --- Bedroom: recording corner, soft goods, personal objects -------------
  // Bedding is authored once in bedroom(); avoid duplicate blankets and floating panels.
  add(0.06, 1.0, 1.5, material('#2e3a40', { roughness: 0.9 }), -8.9, 1.65, -4.4);
  for (let i = 0; i < 6; i += 1) {
    add(0.06, 0.42, 0.42, material('#3b4a50', { roughness: 1 }), -8.82, 2.05 - Math.floor(i / 3) * 0.48, -4.9 + (i % 3) * 0.5);
  }
  // Microphone on a boom and two near-field monitors on the desk.
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.03, 16), steel).translateX(-3.2).translateY(0.80).translateZ(-5.7));
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 10), steel).translateX(-3.2).translateY(1.11).translateZ(-5.7));
  const mic = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 4, 12), material('#1d2126', { roughness: 0.4 }));
  mic.position.set(-3.2, 1.46, -5.7);
  root.add(mic);
  // One near-field speaker at the desk end, clear of both screens and mic.
  add(0.20, 0.30, 0.22, material('#23272c'), -3.14, 0.96, -6.07);
  const cone = pbrMaterial('steel-dark', { color: '#464d52', roughness: 0.67 });
  for (const [r, y] of [[0.053, 0.916], [0.033, 1.041]]) {
    const speaker = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r, 0.017, 20), cone);
    speaker.rotation.x = -Math.PI / 2;
    speaker.position.set(-3.14, y, -5.945);
    root.add(speaker);
  }
  wallPrint(root, -8.97, 1.61, -5.98, 0.61, 0.86, Math.PI / 2, 'studio');
  wallPrint(root, -3.19, 1.77, -4.67, 0.52, 0.67, -Math.PI / 2, 'bedroom');
  practical(-6, 2.25, -3.4, '#ffe0b5', 8, 7);
  practical(-3.3, 1.35, -5.8, '#9fe8ff', 3, 3);

  // --- Bathroom: mirror, vanity, fixtures, towels -------------------------
  add(1.02, 0.92, 0.05, darkTrim, -5.6, 1.72, 0.70);
  add(0.9, 0.8, 0.02, glass, -5.6, 1.72, 0.725);
  // Vanity cabinet and sink are authored once in bathroom().
  // One connected faucet and shower head are authored in bathroom().
  add(0.34, 0.5, 0.06, detail('upholstery','fabric', { color:'#d9e2e6' }), -4.4, 1.28, 2.9);
  add(0.34, 0.5, 0.06, detail('upholstery','fabric', { color:'#c9d6dc' }), -4.05, 1.28, 2.9);
  // Shower tray already supplies its floor surface; no floating insert.
  practical(-5.6, 2.1, 1.5, '#fff0d8', 5, 4);

  // --- Living room: frames, cushions, plant, clock, console -----------------
  // Mount frames to the solid west/south room shell, not the x=3 kitchen opening.
  [[1.72,5.67,.96,.71,'family'],[1.58,6.40,.40,.44,'hall'],
   [1.88,4.87,.40,.37,'family'],[1.41,4.93,.32,.30,'family']].forEach(([y,z,w,h,print],i)=>{
    const art=wallPrint(root,wing.minX+.03,y,z,w,h,Math.PI/2,print);
    let child=0;art.traverse(mesh=>{if(mesh.isMesh)mesh.userData.familyLivingOwner='wing-art-'+i+'-'+child++;});
  });
  const frame = SOUTH_FAMILY_FRAME;
  add(frame.width, frame.height, frame.depth, darkTrim, frame.x, frame.y, frame.z).name = 'family-dining-wall-frame';
  const picture = add(frame.width - 0.08, frame.height - 0.08, 0.014,
    darkTrim, frame.x, frame.y, frame.z - frame.depth / 2 - 0.005);
  picture.name = 'family-dining-wall-picture';
  dressResidentialMesh(root, picture, 'picture', 'family');
  // Cushion bottoms rest on the new seat instead of floating in the air.
  roundedProp(root, 'sofa-accent-pillow', [0.36, 0.32, 0.15], 0.06,
    pbrMaterial('fabric', { color: '#aeb7b9' }), [-6.85, 0.68, 4.49]);
  roundedProp(root, 'sofa-accent-pillow', [0.36, 0.32, 0.15], 0.06,
    pbrMaterial('fabric', { color: '#c1a06c' }), [-5.15, 0.68, 4.49]);
  // This clock hangs flat on the same wall, separate from the moved window.
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.038, 24), material('#efe9db'));
  clock.rotation.x = Math.PI/2;
  clock.position.set(1.31, 2.16, 6.976);
  root.add(clock);
  add(0.028, 0.135, 0.02, material('#2b2b2b'), 1.31, 2.21, 6.951);
  add(0.105, 0.023, 0.02, material('#2b2b2b'), 1.35, 2.16, 6.951);
  add(0.5, 0.06, 0.32, material('#1a1d21'), -6, 1.63, 6.3);
  practical(2.4, 1.95, 6.3, '#ffd7a0', 9, 7);

  // --- Kitchen: shaker upper cabinets, actual offset tile and a vent hood
  const cabinet = detail('plaster','walnut', { color: '#526357', roughness:.78 });
  const stile = detail('plaster','walnut', { color: '#728477', roughness:.78 });
  const bright = pbrMaterial('plaster', { color: '#eadfc9', roughness: 0.57 });
  const muted = pbrMaterial('plaster', { color: '#c8bcaa', roughness: 0.62 });
  add(3.10, 0.67, 0.036, darkTrim, 7.4, 1.302, 6.929);
  for (let row = 0; row < 4; row++) {
    const left = 5.85, right = 8.95;
    for (let col = -1; col <= 12; col++) {
      const x1 = Math.max(left, left + (col + (row % 2) * 0.5) * 0.275);
      const x2 = Math.min(right, left + (col + (row % 2) * 0.5 + 1) * 0.275);
      if (x2 - x1 <= 0.012) continue;
      add(x2 - x1 - 0.010, 0.153, 0.025, (col + 2 * row) % 5 === 0 ? muted : bright,
        (x1 + x2) / 2, 1.041 + row * 0.161, 6.899);
    }
  }
  for (const x of [6.2, 6.8, 8.0, 8.6]) {
    add(0.593, 0.68, 0.37, cabinet, x, 2.03, 6.776);
    for (const y of [1.704, 2.324]) add(0.56, 0.056, 0.028, stile, x, y, 6.58);
    for (const side of [-1, 1]) add(0.051, 0.58, 0.028, stile, x + side * 0.25, 2.014, 6.58);
    add(0.022, 0.131, 0.034, steel, x + 0.19, 1.82, 6.56);
    add(0.48, 0.016, 0.046, pbrMaterial('warmShade'), x, 1.684, 6.71);
  }
  add(0.68, 0.10, 0.50, steel, 7.4, 1.88, 6.61);
  add(0.38, 0.11, 0.32, steel, 7.4, 1.98, 6.774);
  add(0.22, 0.50, 0.23, steel, 7.4, 2.26, 6.83);
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 12), steel).translateX(6.35).translateY(1.11).translateZ(6.79));
  add(0.04,0.04,0.22,steel,6.35,1.24,6.68);
  add(0.16, 0.19, 0.16, darkTrim, 6.9, 1.08, 6.62);
  add(0.34, 0.018, 0.22, darkTrim, 7.83, 0.99, 6.39);
  practical(7.35, 1.66, 6.45, '#ffdca2', 8, 4.5);
  practical(6.0, 2.2, 3.2, '#ffe2bc', 8, 7);

  // --- Hall and laundry -----------------------------------------------------
  // Flush wall board replaces a table the player could walk through.
  add(0.065, 0.60, 0.96, darkTrim, -2.817, 1.67, -1.30);
  add(0.018, 0.45, 0.81, trimMat, -2.776, 1.67, -1.30);
  for (const z of [-1.53, -1.31, -1.08]) add(0.012, 0.25, 0.15, fabric, -2.761, 1.67, z);
  // Keep the bathroom opening clear: mount the mirror on the solid hallway wall.
  add(0.04, 0.9, 0.7, darkTrim, -2.83, 1.55, 0.35);
  add(0.02, 0.8, 0.6, glass, -2.80, 1.55, 0.35);
  practical(0, 2.2, 0.6, '#ffe2b8', 5, 5);

  // --- Porch and garden -----------------------------------------------------
  add(0.26, 0.26, 0.26, material('#ffdCA8', { roughness: 0.5 }), 0, 2.3, 8.0);
  practical(0, 2.15, 8.0, '#ffd39a', 10, 8);
  add(0.34, 0.22, 0.04, material('#2f3236'), 1.2, 1.65, 7.31);
  add(0.06, 0.32, 0.06, material('#2f3236'), -2.2, 0.16, 9.7);
  add(0.32, 0.22, 0.22, material('#35393e'), -2.2, 0.42, 9.7);
  root.add(residentialShrubBed([[-2.6,10.6], [2.6,10.6], [-3.9,7.9], [3.8,8.4]]));
}

export function buildFamilyHome({ settings = {}, includeThresholdView = true, livingPreset='wide' } = {}) {
  const plan=livingStructurePlan(livingPreset),wing=plan.wing,rooms=livingStructureRoom(HOME_ROOMS,livingPreset);
  const withPracticals = (settings.dynamicLights ?? 4) > 0;
  const root = new THREE.Group();
  root.name = 'scene-family-home';
  const colliders = [];

  // The shell has to be invisible from inside, so it is built as a floor plan
  // first: individual room floors, then walls with real doorways.
  const subfloor=floorSlab({id:'continuous-home',...FAMILY_LIVING_SLAB,floor:'#3f322c'},-.01);
  const wingSlab=new THREE.PlaneGeometry(wing.maxX-wing.minX,wing.maxZ-wing.minZ)
    .translate((wing.minX+wing.maxX)/2,-(wing.minZ+wing.maxZ)/2,0);
  const oldSlab=subfloor.geometry;
  subfloor.geometry=mergeGeometries([oldSlab,wingSlab]);
  oldSlab.dispose();wingSlab.dispose();
  subfloor.userData.familyLivingOwner='wing-subfloor';root.add(subfloor);
  const finishFloor = buildHomeFloorPalette();
  rooms.filter(room => room.id !== 'parents-ensuite').forEach((room) => root.add(floorSlab(familyVisualFloorExtent(room), roomFloorY(room.id), finishFloor)));

  const detail = buildHomeDetailPalette();
  const wallMat = detail('plaster','plaster', { color: '#c9bda8' });

  // Exterior walls, front and rear passages split around their hinges.
  glazedWall(root, colliders, -9.15, -3.0, -7.15, BEDROOM_WINDOW, wallMat);
  const sisterPassage=FAMILY_SISTER_PASSAGE;
  wall(root,colliders,-3,-7.15,sisterPassage.x,-7.15,wallMat);
  wall(root,colliders,sisterPassage.x+sisterPassage.width,-7.15,-.85,-7.15,wallMat);
  root.add(box(sisterPassage.width,CEILING-2.1,WALL,wallMat,[sisterPassage.x+sisterPassage.width/2,(CEILING+2.1)/2,-7.15]));
  root.add(box(sisterPassage.width,.04,WALL,wallMat,[sisterPassage.x+sisterPassage.width/2,.01,-7.15]));
  wall(root, colliders, 0.85, -7.15, 4.40, -7.15, wallMat);
  wall(root, colliders, 5.74, -7.15, 9.15, -7.15, wallMat);
  root.add(box(1.34, CEILING - 2.1, WALL, wallMat, [5.07, (2.1 + CEILING) / 2, -7.15]));
  root.add(box(1.7, CEILING - 2.1, WALL, wallMat, [0, (2.1 + CEILING) / 2, -7.15]));
  root.add(box(1.7, 0.02, WALL, wallMat, [0, 0, -7.15]));
  wall(root, colliders, -9.15, -7.15, -9.15, wing.minZ, wallMat);
  const wingWest=wing.minX-WALL/2;
  const ownedWall=(id,...args)=>{
    const mesh=wall(root,colliders,...args,wallMat);
    mesh.userData.familyLivingOwner=id;colliders.at(-1).familyLivingOwner=id;
  };
  ownedWall('wing-west-wall',wingWest,wing.minZ,wingWest,7.15);
  ownedWall('wing-return-wall',wingWest,wing.minZ,-9,wing.minZ);
  const { x: passageX, z: passageStart, width: passageSpan } = FAMILY_GARAGE_PASSAGE;
  wall(root, colliders, passageX, -7.15, passageX, passageStart, wallMat);
  wall(root, colliders, passageX, passageStart + passageSpan, passageX, 7.15, wallMat);
  root.add(box(WALL, CEILING - 2.1, passageSpan, wallMat, [passageX, (2.1 + CEILING) / 2, passageStart + passageSpan / 2]));
  glazedWall(root, colliders, wingWest, -0.85, 7.15, SOUTH_LIVING_WINDOW, wallMat,'wing-south-wall');
  glazedWall(root, colliders, 0.85, 9.15, 7.15, KITCHEN_WINDOW, wallMat);
  // Close the wall above the front leaf; the casing is not the roof.
  root.add(box(1.7, CEILING - 2.1, WALL, wallMat, [0, (2.1 + CEILING) / 2, 7.15]));

  // Interior partitions. Every gap below is a doorway you can walk through.
  wall(root, colliders, -3, -7, -3, -3.9, wallMat);   // bedroom | utility side
  wall(root, colliders, -3, -2.1, -3, 1.1, wallMat);  // bedroom door gap, then bathroom
  wall(root, colliders, -3, 2.7, -3, 3.5, wallMat);   // bathroom door gap, then living
  wall(root, colliders, -9, 0, -3, 0, wallMat);       // bedroom | bathroom
  wall(root, colliders, -9, 3.5, -2.6, 3.5, wallMat); // bathroom+hall | living, wide opening
  wall(root, colliders, -0.6, 3.5, 3, 3.5, wallMat);
  wall(root, colliders, 3, -7, 3, -6.25, wallMat);
  wall(root, colliders, 3, -4.55, 3, 1.0, wallMat);  // parent bedroom opening, then laundry | hall
  wall(root, colliders, 3, -3.6, 9, -3.6, wallMat);
  root.add(box(WALL, CEILING - 2.1, 1.7, wallMat, [3, (2.1 + CEILING) / 2, -5.4]));
  wall(root, colliders, 3, 2.2, 3, 4.6, wallMat);     // hall | kitchen doorway
  // 6.5, not 6.2: the south jamb and the table left a 0.59 m line that a normal
  // walking arc caught. The doorway is now 1.9 m wide at the kitchen side.
  wall(root, colliders, 3, 6.5, 3, 7, wallMat);
  wall(root, colliders, 3, 0, 6.0, 0, wallMat);       // utility | kitchen
  wall(root, colliders, 7.2, 0, 9, 0, wallMat);

  // Ceiling, one slab, so the rooms share a lid and the camera cannot see sky
  // from inside. Matte and mid-tone: a bright cream lid under a close point
  // light is what produced the white haze across the top of every room shot.
  const ceilingMat = material('#c4bbaa', { roughness: 0.98 });
  const ceiling = box(18.6, 0.16, 14.6, ceilingMat, [0, CEILING + 0.08, 0]);
  // One named ceiling draw; the wing closes the former exterior opening
  // without shifting the main lid, door headers, or editor hide/restore.
  const wingLid=new THREE.BoxGeometry(plan.lid.width,plan.lid.height,plan.lid.depth).translate(plan.lid.x,0,plan.lid.z);
  const oldLid=ceiling.geometry;
  ceiling.geometry=mergeGeometries([oldLid,wingLid]);
  wingLid.dispose();
  ceiling.name='family-build-ceiling';
  ceiling.userData.familyLivingOwner='wing-ceiling';
  root.add(ceiling);
  finishings(root, withPracticals, colliders.filter((entry) => entry.tag === 'wall'), detail,wing);
  const garageExteriorDoors = garage(root, colliders, withPracticals);
  // Tools, shelving, storage and the vehicle gate and drive.
  const garageFitout = buildGarageFitout({ root, colliders, withLight: withPracticals });
  const openingStudioGear = bedroom(root, colliders, withPracticals,detail);
  bathroom(root, colliders, detail);
  hall(root, colliders, withPracticals, detail);
  living(root, colliders, withPracticals, detail);
  kitchen(root, colliders, withPracticals, withPracticals&&!settings.mobile&&settings.detail!=='low'&&settings.quality!=='low',detail);
  parentsBedroom(root, colliders,detail);
  const sisterDoor = sisterBedroom(root,colliders,wallMat,ceilingMat,withPracticals,detail);
  const ensuiteDoor = parentsEnsuite(root, colliders, wallMat, ceilingMat);
  const familyLaundry=utility(root, colliders);
  const furnishingDetails=buildFamilyFurnishingDetails(root,colliders);
  exterior(root,wing);
  garden(root, colliders);
  // The bedroom leaf pivots on the room-facing side of the south jamb. It
  // folds beside the partition rather than standing across the bedroom view;
  // the small stand-off clears both the wall and its original framed print.
  const oakPassage = homeDoorMaterial();
  const roomDoors = [
    { id: 'chester-player-bedroom', x: -3.25, z: -2.12, width: 1.76, heading: -Math.PI / 2, hingeSide: -1, solidLeaf:true, swing:177.5 * Math.PI / 180 },
    { id: 'chester-family-bathroom', x: -3, z: 1.12, width: 1.56, hingeSide: 1 },
    { id: 'chester-family-kitchen', x: 3, z: 1.02, width: 1.16, hingeSide: -1 },
  ].map(({ id, x, z, width, heading = Math.PI / 2, hingeSide, solidLeaf = false, swing }) => {
    const door = buildPassageDoor({
      id, x, z, width, height: 2.06, thickness: 0.055, heading,
      open: 0, hingeSide, color: '#d8c9ad', solidLeaf, swing,
    });
    root.add(finishHomePassage(door, oakPassage).group);
    return { ...door, autoRadius: solidLeaf ? 2.55 : 2.2 };
  });
  const backDoor = buildPassageDoor({ id: 'chester-backyard', x: -0.85, z: -7.15, width: 1.7, open: 0, hingeSide: -1 });
  root.add(backDoor.group);
  const parentsDoor = buildPassageDoor({
    id: 'chester-parents-bedroom', x: 3, z: -6.25, heading: Math.PI / 2, width: 1.7, open: 0, hingeSide: -1,
  });
  root.add(finishHomePassage(parentsDoor, oakPassage).group);
  const garageDoor = buildPassageDoor({
    id: 'chester-family-garage', ...FAMILY_GARAGE_PASSAGE, heading: Math.PI / 2, open: 0, hingeSide: -1,
  });
  root.add(garageDoor.group);
  const frontDoor = buildPassageDoor({
    id: 'chester-front', x: 0.85, z: 7.15, heading: Math.PI, width: 1.7, hingeSide: -1,
  });
  root.add(frontDoor.group);

  for (const room of rooms) {
    const floor = root.getObjectByName('floor-' + room.id);
    if (floor) groundResidentialFloor(floor, familyVisualFloorExtent(room), colliders);
    if(floor&&room.id==='living')floor.userData.familyLivingOwner='wing-floor';
  }

  const npcs = [
    {
      id: 'denise-stackhouse',
      castId: 'nia-bellamy',
      position: { x: 5.2, z: 3.4 },
      heading: -0.4,
      label: 'Denise Stackhouse',
      name: 'Mom',
      role: 'Kitchen, coffee, opinions',
      lines: {
        idle: 'There is coffee. There is also a list on the fridge.',
        near: 'You packed the speakers? Then eat something before you drive.',
      },
    },
    {
      id: 'ray-stackhouse',
      castId: 'harlan-voss',
      position: { x: -3.2, z: 5.4 },
      heading: 1.2,
      label: 'Ray Stackhouse',
      name: 'Dad',
      role: 'Living room, television, no questions',
      lines: {
        idle: 'Your mother has been up since five. Go on, then.',
        near: 'Charlotte is two hours. Take the spare key and call when you get there.',
      },
    },
    {
      id: 'nia-stackhouse',
      castId: 'zara-kade',
      position: { x: 0.4, z: 0.2 },
      heading: 2.6,
      label: 'Nia Stackhouse',
      name: 'Nia',
      role: 'Younger sister, hallway, unimpressed',
      lines: {
        idle: 'You are really going.',
        near: 'Send the first one to me before anyone else hears it.',
      },
    },
  ];

  const daylight = buildFamilyWindowLight([
    {...BEDROOM_WINDOW,direction:1,depth:2.88,power:.10},
    {...SOUTH_LIVING_WINDOW,direction:-1,depth:2.42,power:.22},
    {...KITCHEN_WINDOW,direction:-1,depth:2.92,power:.19},
  ]);
  root.add(daylight.mesh);

  const wardrobe=buildSlidingHomeWardrobe(root,colliders,CHESTER_WARDROBE);
  const homePhysicalControls=buildHomePhysicalControls(root,CHESTER_SWITCHES,wardrobe,createHomeDeskComputer(root));

  // Merge the loose static decoration: a house of 405 single-box props costs
  // a draw call each, and most of them only exist to be looked at.
  // Fixed dining-chair panels and the picture atlas can share draws. Keep
  // doors, player furniture and all other names available as their real meshes.
  mapHomeDetailUVs(root);
  const batching = batchStaticScene(root, {
    mergeNamed: true,
    keepNames: [/^(?!(?:sister-bedroom-(?:bed|wardrobe|dresser|mirror-frame|tv-frame)|coffee-table-top|family-sister-ceiling|sister-annex-(?:shingle-roof|fascia)|sofa-(?:back-cushion|arm|accent-pillow)|kitchen-countertop|bed-(?:headboard|pillow|folded-throw)|dining-chair-(?:seat|back)|family-dining-wall-picture|family-hall-(?:bag|console|console-basket)|family-living-speaker|family-living-radio-shelf|sofa-chaise-(?:base|cushion)|living-media-(?:console|door)|studio-(?:monitor-frame|mix-console)|kitchen-(?:wall-oven|oven-glass)|family-porch-(?:landing|step)|family-garage-apron|chester-family-driveway|garage-track-(?:rails|mounts)-(?:rail|mount)|home-(?:bath|ensuite)-toilet-water|bed-leg)$)/],
  });
  // Dynamic hand-held remote is one merged vertex-colored mesh, attached only
  // after the fixed-house batch pass so the actual prop can move independently.
  root.add(buildFamilyTvRemote());

  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(mesh.material===wallMat)mesh.userData.buildSurface='wall';
    else if(/^floor-(?:bedroom|bathroom|hall|living|kitchen|parents-bedroom|sister-bedroom|utility)$/.test(mesh.name))mesh.userData.buildSurface='floor';
  });
  // The exterior preview has a separate budget and materials; never fold it
  // into the authored room batches or into the parked-car/furniture owners.
  const streetView=includeThresholdView?buildChesterThresholdView({settings,livingPreset}):null;
  if(streetView)root.add(streetView.root);

  return {
    root,
    roads: streetView?.roads||[],
    setStreetLife: daylight.setDaylight,
    frontDoor,
    openingStudioGear,
    homePhysicalControls,
    familyLaundry,
    colliders,
    batching,
    furnishingDetails,
    doors: [frontDoor, backDoor, parentsDoor, ensuiteDoor, garageDoor, ...garageExteriorDoors, ...roomDoors, sisterDoor],
    npcs,
    // Face east, at the doorway: W walks out of the bedroom, not into the bed.
    // Standing a little further from the west wall keeps the camera out of it.
    spawn: { x: -5.6, z: -3.0, heading: Math.PI / 2 },
    // The walkable bounds must include the porch and drive: stopping at z = 7
    // left the player wedged in the open front door, unable to step outside.
    bounds: { minX: wing.minX, maxX: 14.65, minZ: FAMILY_BACKYARD_REAR_Z-.03, maxZ: FAMILY_DRIVEWAY.homeZ+1.15 },
    // The facade view is static. The front door hands off to the actual,
    // playable neighborhood, leaving the Moving Day checkpoint unchanged.
    doorExit: defineDoorExit({
      from: 'scene-family-home',
      to: 'scene-neighborhood',
      axis: 'z',
      z: 7.2,
      minX: -0.95,
      maxX: 0.95,
      // The porch roof overhangs to z = 10.4. Standing beyond it puts the whole
      // chase boom in open air, so the exit establishes the street instead of
      // starting the lens inside the roof slab.
      spawn: familyToChester(FAMILY_PORCH_EXIT),
      event: 'home-leave',
      label: 'Moving Day · your car is in the driveway · drive toward Charlotte',
    }),
    // Camera-only solids: the foot camera resolves its boom against these as
    // well as the walls, so an overhang above head height cannot swallow the
    // lens. They are not walk colliders and do not change the floor plan.
    cameraBlockers: [
      { minX: -9.6, maxX: 9.6, minZ: 8.0, maxZ: 10.4, minY: 2.32, maxY: 2.48, top: 2.48, tag: 'porch-roof' },
    ],
    // Around Jordan's doorway keep the follow lens below the header on both
    // sides. A high boom can cross the gap visually at head height but end up
    // on the far side of the opaque casing as the player crosses.
    cameraRooms: [
      { minX:-5.6, maxX:-0.35, minZ:-4.18, maxZ:-1.78, ceiling:2.35, capFollow:true },
    ],
    homeAnchors: HOME_ANCHORS.map(anchor=>({...anchor})),
    // Per-scene authored sectional rows are editable; never mutate the shared
    // original seat constants or any other room's seating metadata.
    furnitureSeats: [...FAMILY_TOILETS,...HOME_FURNITURE_SEATS.map(seat=>({...seat})), ...HOME_DINING_SEATS, ...HOME_YARD_SEATS,
      {id:'home-sister-vanity',label:'vanity stool',kind:'sit',x:-2.19,z:-10.10,y:.50,heading:Math.PI/2,approachX:-2.30,approachZ:-9.05,colliderTag:'sister-vanity-stool'}],
    seatedFixtures: Object.freeze([
      Object.freeze({id:'family-breakfast',role:'dining',x:6,z:4.7,tag:'table'}),
      Object.freeze({id:'family-picnic-table',role:'dining',x:2.87,z:-9.85,tag:'yard-picnic-table'}),
      Object.freeze({id:'family-writing-desk',role:'desk',x:-4.12,z:-5.55,tag:'desk'}),
      {id:'family-coffee-table',role:'read-surface',x:FAMILY_COFFEE_TABLE.x,z:FAMILY_COFFEE_TABLE.z,tag:'coffee-table'},
    ]),
    rooms,livingStructure:plan,
    legacySectionalLayout:'wall',
    // The widest and reduced authored wing share this real .84m capsule
    // passage. Every saved furniture candidate must leave it reachable.
    familyLivingRequiredRoute:Object.freeze([[-1.6,4.2],[-3.9,4.4],[-3.9,5.6],[-4.86,5.64],[-7.14,5.64],[-9.8,5.64]].map(Object.freeze)),
    // The camera rig reads this so an interior boom is not left in the roof.
    ceiling: CEILING,
    indoor: true,
    weatherExclusions: [roofVolume('family-home', 0, 0, 18.6, 14.6, CEILING + 0.16), roofVolume('family-living-wing',plan.roof.x,plan.roof.z,plan.roof.width,plan.roof.depth,CEILING+.16), roofVolume('home-porch', 0, 8.6, 6, 2.6, 2.59), roofVolume('family-garage', 11.925, 1.5, 5.55, 8.5, CEILING + 0.16), roofVolume('sister-bedroom',-2.825,-9.125,3.85,4.25,CEILING+.16), roofVolume('parents-ensuite', 6.30, -8.65, 4.2, 3.3, CEILING + 0.16)],
    // `top` is what the foot solver reads. These used to publish only `y`, so
    // buildSurfaceIndex dropped every surface and the walker fell back to a flat
    // y = 0: the porch step and any floor boundary stopped existing at runtime.
    grounds: [
      { minX: -9, maxX: 9, minZ: -7.10, maxZ: 7.2, top: 0, y: 0, tag: 'continuous-home-floor' },
      {...wing,top:0,y:0,tag:'continuous-living-wing-floor'},
      ...FAMILY_SHOWER_TRAYS,
      ...FAMILY_BACKYARD_LAWN.map(([minX,maxX,minZ,maxZ]) =>
        ({minX,maxX,minZ,maxZ,top:0.02,y:0.02,tag:'backyard-lawn'})),
      { minX:4.4,maxX:5.74,minZ:-7.15,maxZ:-7.0,top:0,y:0,tag:'ensuite-threshold' },
      { minX:-1.1,maxX:1.1,minZ:-7.985,maxZ:-7.10,top:0.06,y:0.06,tag:'backyard-step' },
      { minX:-1.40,maxX:4.20,minZ:-10.67,maxZ:-7.95,top:0.12,y:0.12,tag:'backyard-patio' },
       {minX:sisterPassage.x,maxX:sisterPassage.x+sisterPassage.width,minZ:-7.15,maxZ:-7,top:FAMILY_FINISHED_FLOOR_Y,y:FAMILY_FINISHED_FLOOR_Y,tag:'sister-threshold'},
      ...rooms.map((room) => ({
        minX: room.minX, maxX: room.maxX, minZ: room.minZ, maxZ: room.maxZ, top: roomFloorY(room.id), y: roomFloorY(room.id), tag: room.id,
      })),
      garageConcreteGround(),
      // Concrete drive from the porch driveway to the garage gate.
      ...garageFitout.grounds,
      { minX:-9,maxX:14.65,minZ:9.4,maxZ:FAMILY_DRIVEWAY.homeZ+1.15,top:0,y:0,tag:'front-lawn' },
      ...(streetView?.propertyGrounds||[]),
      // Porch and drive: you can stand outside the front door before leaving.
      { minX: -3, maxX: 3, minZ: 7.2, maxZ: 9.4, top: 0.12, y: 0.12, tag: 'porch' },
      { minX: -8.3, maxX: -2.9, minZ: 6.6, maxZ: 12.6, top: 0.06, y: 0.06, tag: 'driveway' },
    ],
    driveway: FAMILY_FALLBACK_CAR,
    // Older saves keep the driveway fallback; fresh Moving Day uses the bay.
    vanSpawn: FAMILY_FALLBACK_CAR,
    garage: {
      bay: GARAGE_BAY,
      starterPark: FAMILY_GARAGE_START,
      gate: GARAGE_DRIVE.gate,
      entry: GARAGE_DRIVE.entry,
      lights: garageFitout.lights,
    },
    map: {
      roads: [],
      buildings: [{ x: 0, z: 0, w: 18.3, d: 14.3, label: 'Family home' },{...plan.map},{x:-2.825,z:-9.125,w:3.55,d:3.95,label:'Sister’s bedroom'}],
      zones: [...HOME_ANCHORS.map((anchor) => ({ x: anchor.x, z: anchor.z, r: anchor.radius, label: anchor.label })), {x:0,z:-8.9,r:1.1,label:'Backyard patio'},{x:4.32,z:-5.4,r:1.1,label:'Parents’ bedroom'},{x:5.35,z:-8.4,r:1,label:'Parents’ ensuite'},{x:-2.2,z:-8.5,r:.8,label:'Sister’s bedroom'},{x:11.9,z:2.0,r:1.2,label:'Family garage'},{x:11.9,z:7.5,r:1.2,label:'Garage apron'},{x:GARAGE_DRIVE.entry.x,z:8.6,r:1.4,label:'Garage gate'}],
    },
  };
}
