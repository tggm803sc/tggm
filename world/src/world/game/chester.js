/**
 * The Chester neighbourhood, in 3D.
 *
 * Built from `life/neighborhood.js`, so the shops the hub lists are the shops on
 * the street. Main Street runs east–west past the family home, the driveway
 * holds the player's actual car (the session spawns the selected vehicle there),
 * and the park, the bus stop and the three shops are all walkable.
 *
 * Main Street traffic is separate from Meridian’s grid traffic: lane-aware
 * sedans and the local 77X coach yield to the player and other traffic.
 */
import * as THREE from 'three';
import { box, readableSignMaterial } from './meshes.js';
import { buildPassageDoor } from './door-system.js';
import { FAMILY_DRIVEWAY } from './family-driveway-link.js';
import { roofVolume } from './weather-exclusion.js';
import { buildRegionalSky } from './sky-presentation.js';
import { batchStaticScene } from './static-batch.js';
import { chesterMarketStock } from './chester-market-fixtures.js';
import { CHESTER_COURT, buildStreetballCourt } from './streetball-venues.js';
import { createCoverArtLayer } from './act2-cover-art.js';
import { buildChesterTraffic } from './chester-traffic.js';
import { attachRealPlace } from '../geo/district.js';
import { bindTravelRoadTextures, travelRoadMaterial, tileTravelRoad } from './travel-road-surface.js';
import { pbrMaterial } from '../reality/pbr-materials.js';
import { architecturalSurface } from '../reality/architectural-surface.js';
import { createTree, createGrassClump } from './vegetation.js';
import { buildChesterResidentialBlock } from './chester-residential-block.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { buildFamilyFrontage, buildStackhouseRoof } from './family-frontage.js';
import {
  NEIGHBORHOOD,
  STREETS,
  HOUSES,
  STORES,
  PARK,
  BUS_STOP,
  NEIGHBOURS,
  NEIGHBORHOOD_ANCHORS,
  TOWN_EXIT,
} from '../life/neighborhood.js';

const HOUSE_DOOR = pbrMaterial('oak-dark', { roughness: 0.82, metalness: 0.0 });
const HOUSE_PORCH = pbrMaterial('concrete', { roughness: 0.9, metalness: 0.0 });
const HOUSE_COLUMN = pbrMaterial('oak-dark', { roughness: 0.8, metalness: 0.0 });
const STORE_WALL = pbrMaterial('brick-painted', { roughness: 0.88, metalness: 0.0 });
const STORE_TRIM = pbrMaterial('plaster-rough', { roughness: 0.95, metalness: 0.0 });
const STORE_GLASS = pbrMaterial('glass', { metalness: 0.5, roughness: 0.15 });
const STORE_DOOR = pbrMaterial('oak-dark', { roughness: 0.78, metalness: 0.0 });
const STORE_AWNING = pbrMaterial('fabric', { roughness: 0.85, metalness: 0.0 });
const STREET_SLAB = pbrMaterial('concrete', { map: chesterFinish('concrete'), roughness: 0.95, metalness: 0.02 });
// UVs are measured after instancing so concrete panels are not 60 m wide.
STREET_SLAB.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_MAP
      vec4 streetPosition = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        streetPosition = instanceMatrix * streetPosition;
      #endif
      vMapUv = (modelMatrix * streetPosition).xz / 2.4;
    #endif`);
};
const TREE_TRUNK = pbrMaterial('concrete-rough', { color: 0x3d2c22, roughness: 0.95, metalness: 0.0 });
const TREE_LEAF = pbrMaterial('grass', { roughness: 1.0, metalness: 0.0 });
const BUS_STOP_POLE = pbrMaterial('steel-dark', { roughness: 0.6, metalness: 0.7 });
const BUS_STOP_SIGN = pbrMaterial('steel', { roughness: 0.3, metalness: 0.72 });
// Exterior dressing shared by every house and the street. One material each, so
// seven houses and the kerbs stay inside a handful of programs.
const KERB_STONE = pbrMaterial('curb', { roughness: 0.94, metalness: 0.0 });
const ROAD_PAINT = new THREE.MeshBasicMaterial({ color: '#ded5bb', toneMapped: false });
const HEDGE_LEAF = pbrMaterial('grass', { color: 0x39522f, roughness: 1.0, metalness: 0.0 });
const HYDRANT_RED = pbrMaterial('brick-painted', { color: 0x9d2f28, roughness: 0.7, metalness: 0.1 });
const BIN_GREEN = pbrMaterial('steel-dark', { color: 0x2f4038, roughness: 0.75, metalness: 0.2 });
const LAMP_STEEL = pbrMaterial('steel-dark', { color: 0x4d5359, roughness: 0.55, metalness: 0.6 });
const LAMP_GLOW = new THREE.MeshStandardMaterial({ color: '#ffe7bd', emissive: '#ffcf8a', emissiveIntensity: 1.7, roughness: 0.5, metalness: 0.0 });
const BRASS_POLISHED = pbrMaterial('brass');
// One unit box, scaled per instance: siding bands, trim, balusters and pickets
// cost one draw call each instead of one mesh each.
const unitBox = new THREE.BoxGeometry(1, 1, 1);

function instancedBoxes(mat, items, name, geometry = unitBox) {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, mat, items.length);
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const matrix = new THREE.Matrix4();
  items.forEach((item, index) => {
    position.set(item.x, item.y, item.z);
    scale.set(item.w, item.h, item.d);
    euler.set(item.rx || 0, item.ry || 0, item.rz || 0);
    quaternion.setFromEuler(euler);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(index, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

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

// The external counterpart of the same Stackhouse facade. Its collider and
// front-door anchor are unchanged; no interior furnishings mount in Chester.
function stackhouse(root, row) {
  const group = new THREE.Group();
  group.name = 'chester-stackhouse-exterior';
  group.add(buildFamilyFrontage(), buildStackhouseRoof());
  const body = box(row.w + .28, 2.89, row.d + .28,
    pbrMaterial('plaster', { map:chesterFinish('clapboard'), color:0xac977d }),
    [row.x,1.445,row.z]);
  projectChesterUV(body.geometry,2.0,1.35);
  group.add(body);
  group.add(box(1.72,2.14,.18,HOUSE_DOOR,[0,1.07,7.20]));
  group.add(box(.058,.058,.07,BRASS_POLISHED,[.64,1.03,7.325]));
  const concrete = pbrMaterial('concrete', { map:chesterFinish('concrete'), color:0xbdb5a5 });
  for (const [w,h,d,coords] of [[6,.12,2.4,[0,.06,8.2]],[6,.12,.5,[0,-.02,9.6]]]) {
    const paving=box(w,h,d,concrete,coords);
    projectChesterUV(paving.geometry,2.4);
    group.add(paving);
  }
  const garage=box(5.55,2.9,8.25,pbrMaterial('plaster',{ map:chesterFinish('clapboard'),color:0xbeb099 }),
    [11.925,1.45,1.475]);
  projectChesterUV(garage.geometry,2.0,1.35);
  group.add(garage);
  const door=pbrMaterial('oak-dark',{color:0x644c39,map:chesterFinish('wornPaint')});
  for(let i=0;i<5;i++){
    const panel=box(3.64,.37,.08,door,[FAMILY_DRIVEWAY.x,.31 + i*.385,5.64]);
    projectChesterUV(panel.geometry,1.35,.94);
    group.add(panel);
  }
  // This is the apparent apron above Main Street, not a physics height change.
  const driveway=box(5.4,.06,6,pbrMaterial('concrete',{ color:0xa29b8d,map:chesterFinish('concrete') }),[-5.6,.039,9.6]);
  projectChesterUV(driveway.geometry,2.4);
  driveway.name='chester-family-driveway';
  group.add(driveway);
  root.add(group);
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

// This corner of the old market placeholder overlapped the Doyle property.
// Keep its published Main Street door, then fit a standalone, enterable
// building on the original west half instead of rendering the two together.
const MARKET = Object.freeze({
  minX: 11, maxX: 20.25, minZ: 17.5, maxZ: 26.5, doorX: 18,
  checkout: { id: 'market', label: 'Chester Market checkout', prompt: 'Shop at the checkout', x: 18, z: 21.15, radius: 1.15 },
  clerk: { id: 'chester-market-clerk', castId: 'nia-bellamy', position: { x: 18.2, z: 23.55 }, heading: Math.PI,
    label: 'Renee Carter', name: 'Renee Carter', role: 'Grocery clerk',
    lines: { idle: 'Welcome to Chester Market.', near: 'Look around, then bring your basket to the register.' } },
  parking: { x: 15.3, z: 31.9, w: 10.4, d: 9.6, label: 'Market parking' },
  access: { from: { x: 0, z: 33.4 }, to: { x: 15.3, z: 33.4 }, width: 4.0, label: 'Market parking access' },
});
function buildMarket(root, colliders, row, settings, { facadeOnly = false } = {}) {
  const { minX, maxX, minZ, maxZ, doorX } = MARKET;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const w = maxX - minX, d = maxZ - minZ;
  const green = pbrMaterial('brick-painted', { color: 0x516b54, roughness: 0.88 });
  const warm = pbrMaterial('plaster-rough', { color: 0xe0d4be, roughness: 0.93 });
  const oak = pbrMaterial('oak-light', { roughness: 0.82 });
  const darkSteel = pbrMaterial('steel-dark', { color: 0x34434a, roughness: 0.64, metalness: 0.28 });
  const windowGlass = pbrMaterial('glass', { transparent: true, opacity: 0.36, roughness: 0.12 });
  function prop(id, width, h, depth, mat, x, y, z) {
    const mesh = box(width, h, depth, mat, [x, y, z]);
    mesh.name = 'chester-market-' + id;
    root.add(mesh);
    return mesh;
  }
  function solidMarket(id, width, h, depth, mat, x, z) {
    prop(id, width, h, depth, mat, x, h / 2, z);
    colliders.push({ minX:x-width/2, maxX:x+width/2, minZ:z-depth/2, maxZ:z+depth/2, tag:'chester-market-' + id, maxY:h });
  }
  if (!facadeOnly) {
    const floor = box(w, 0.08, d, architecturalSurface('market-terrazzo', {
      width:w, depth:d, low: settings.mobile || settings.detail === 'low',
    }), [cx,0.025,cz]);
    floor.name = 'chester-market-floor';
    root.add(floor);
  }
  slab(root, { x:doorX, z:17.12, w:2.2, d:0.88, y:0.065, color:'#958d7a', name:'chester-market-entry-apron' });
  prop('roof', w + 0.30, 0.18, d + 0.34, STORE_TRIM, cx, 3.20, cz);
  if (!facadeOnly) prop('ceiling', w - 0.24, 0.10, d - 0.24, warm, cx, 3.04, cz);
  solidMarket('wall-west', 0.23, 3.11, d, green, minX + 0.115, cz);
  solidMarket('wall-east', 0.23, 3.11, d, green, maxX - 0.115, cz);
  solidMarket('wall-back', w - 0.46, 3.11, 0.23, green, cx, maxZ - 0.115);
  const left = doorX - 0.90, right = doorX + 0.90;
  for (const [id, a, b] of [['left', minX + 0.23, left], ['right', right, maxX - 0.23]]) {
    const x = (a + b) / 2, width = b - a;
    prop('front-base-' + id, width, 0.72, 0.23, green, x, 0.36, minZ + 0.115);
    prop('front-glass-' + id, width - 0.04, 1.48, 0.075, windowGlass, x, 1.46, minZ + 0.11);
    prop('front-header-' + id, width, 0.90, 0.23, green, x, 2.65, minZ + 0.115);
    colliders.push({ minX:a, maxX:b, minZ, maxZ:minZ + 0.23, tag:'chester-market-front-glazing', maxY:3.11 });
  }
  const mullions = [11.22, 12.85, 14.39, 15.86, left - 0.03, right + 0.03, 20.02]
    .map(x => ({ x, y: 1.48, z: minZ + 0.09, w: 0.074, h: 1.65, d: 0.12 }));
  root.add(instancedBoxes(darkSteel, mullions, 'chester-market-window-frames'));
  prop('door-header', 1.80, 0.85, 0.23, green, doorX, 2.675, minZ + 0.115);
  prop('awning', w + 0.12, 0.22, 1.65, STORE_AWNING, cx, 2.58, minZ - 0.64).rotation.x = -0.10;
  plaque(root, row.id, row.label.toUpperCase(), { x:cx, y:2.91, z:minZ - 0.08, w:w - 0.56, h:0.47, rotation:Math.PI, bg:'#234b36' });
  plaque(root, 'market-hours', 'OPEN 7 AM – 9 PM', { x:17.45, y:1.60, z:minZ - 0.02, w:0.61, h:0.17, rotation:Math.PI, bg:'#234b36' });
  const trim = [];
  for (const [x, width] of [[(minX + left) / 2, left - minX - 0.46], [(right + maxX) / 2, maxX - right - 0.35]]) {
    for (const y of [0.76, 2.23]) trim.push({ x, y, z: minZ - 0.02, w: width, h: 0.075, d: 0.09 });
  }
  trim.push({ x: cx, y: 3.095, z: minZ - 0.065, w: w + 0.14, h: 0.06, d: 0.15 });
  root.add(instancedBoxes(darkSteel, trim, 'chester-market-storefront-trim'));

  if (facadeOnly) {
    // Opaque, recessed warm backing only for the across-street preview.
    // It preserves the glazing/reflection silhouette without opening an
    // unplayable interior, or leaving lurid panes showing empty sky.
    prop('threshold-backing', w - 0.5, 2.7, 0.10, oak, cx, 1.36, minZ + 0.85);
    prop('threshold-door', 1.76, 2.20, 0.10, STORE_DOOR, doorX, 1.10, minZ + 0.13);
    return;
  }
  const merchandiseLight = new THREE.MeshStandardMaterial({
    color: '#eee4cc', roughness: 0.58, emissive: '#bfa16b', emissiveIntensity: 0.31,
  });
  const fixtures = [20.05, 23.7].flatMap(z => [13.7, 17.45].map(x =>
    ({ x, y: 2.955, z, w: 2.65, h: 0.054, d: 0.30 })));
  root.add(instancedBoxes(merchandiseLight, fixtures, 'chester-market-ceiling-diffusers'));
  if (Number(settings.dynamicLights) >= 2 && settings.detail !== 'low') {
    const lamp = new THREE.PointLight('#ffeac7', 21, 8.0, 2);
    lamp.position.set(16.2, 2.72, 21.7);
    lamp.name = 'chester-market-interior-fill';
    root.add(lamp);
  }
  // Keep the tested shell collision but leave shelves open so the stock
  // reads as boxes, cans and bottles rather than being hidden in a solid mesh.
  const shelfBoards = [];
  const rackPosts = [];
  const labelRails = [];
  for (const [i, x] of [[0, 12.63], [1, 14.85]]) {
    colliders.push({ minX:x-0.30, maxX:x+0.30, minZ:20.175, maxZ:24.025,
      tag:'chester-market-shelf-body-' + i, maxY:1.38 });
    for (const z of [20.24, 23.96]) {
      for (const sx of [x-0.25, x+0.25]) rackPosts.push({ x:sx, y:0.70, z, w:0.055, h:1.40, d:0.055 });
    }
    for (const y of [0.11, 0.45, 0.85, 1.27]) {
      shelfBoards.push({ x, y, z:22.10, w:0.60, h:0.065, d:3.85 });
      for (const side of [-1, 1]) labelRails.push({ x:x + side * 0.286, y:y + 0.008, z:22.10,
        w:0.024, h:0.058, d:3.75 });
    }
  }
  root.add(instancedBoxes(oak, shelfBoards, 'chester-market-shelf-boards'));
  root.add(instancedBoxes(darkSteel, rackPosts, 'chester-market-shelf-posts'));
  root.add(instancedBoxes(merchandiseLight, labelRails, 'chester-market-shelf-price-rails'));
  root.add(chesterMarketStock());
  solidMarket('checkout-counter', 2.08, 0.96, 0.70, oak, 18.15, 22.32);
  prop('checkout-belt', 1.03, 0.04, 0.65, darkSteel, 17.91, 0.98, 22.32);
  prop('register-stand', 0.15, 0.20, 0.15, darkSteel, 18.84, 1.06, 22.46);
  prop('register-screen', 0.39, 0.24, 0.055, darkSteel, 18.84, 1.25, 22.46);
  prop('register-glass', 0.33, 0.18, 0.013, merchandiseLight, 18.84, 1.25, 22.428);
  prop('register-scanner', 0.37, 0.024, 0.26, darkSteel, 18.46, 0.985, 22.15);
  prop('register-divider', 0.38, 0.033, 0.055, merchandiseLight, 17.71, 1.02, 22.22);
  prop('checkout-counter-plinth', 2.00, 0.088, 0.69, darkSteel, 18.15, 0.048, 22.32);
  plaque(root, 'market-checkout', 'CHECKOUT', { x:18.05, y:2.41, z:22.39, w:1.55, h:0.32, rotation:Math.PI, bg:'#234b36' });
  return {
    door: buildPassageDoor({ id:'chester-market-entry', x:left, z:minZ + 0.11, width:1.8, hingeSide:-1, color:'#48684e' }),
    roof: roofVolume('chester-market', cx, cz, w, d, 3.29),
    footprint: { x:cx, z:cz, w, d, label:row.label },
  };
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
  for (const offset of [-7, -4, 4, 7]) {
    root.add(box(1.8, 0.5, 0.6, HOUSE_PORCH, [PARK.x + offset, 0.25, PARK.z + 6]));
  }
  tree(root, PARK.x - 8, PARK.z + 5, 1.2);
  tree(root, PARK.x + 8, PARK.z + 5, 1.1);
}

// The asphalt is the source of truth: a crossing street cuts only the
// side it reaches, leaving the opposite sidewalk intact at a T-junction.
function streetAxis(street) {
  const horizontal = Math.abs(street.from.z - street.to.z) < 0.01;
  const along = horizontal ? 'x' : 'z';
  const across = horizontal ? 'z' : 'x';
  return { horizontal, along, across,
    min: Math.min(street.from[along], street.to[along]),
    max: Math.max(street.from[along], street.to[along]),
    axis: street.from[across] };
}

function streetSpans(street, acrossLo, acrossHi, clearance = 0.35, extra = []) {
  const axis = streetAxis(street);
  const gaps = [...extra];
  for (const crossing of STREETS) {
    const other = streetAxis(crossing);
    if (street.id === crossing.id || other.horizontal === axis.horizontal ||
      other.max <= acrossLo || other.min >= acrossHi) continue;
    gaps.push([crossing.from[axis.along] - crossing.width / 2 - clearance,
      crossing.from[axis.along] + crossing.width / 2 + clearance]);
  }
  const spans = [];
  let lo = axis.min;
  for (const [start, end] of gaps.sort((a, b) => a[0] - b[0])) {
    if (end <= lo || start >= axis.max) continue;
    if (start > lo) spans.push([lo, start]);
    lo = Math.max(lo, end);
    if (lo >= axis.max) return spans;
  }
  if (lo < axis.max) spans.push([lo, axis.max]);
  return spans;
}

// Neither the old family driveway nor the garage mouth has raised kerbs.
const FAMILY_APRON_GAPS = [
  [-10, 10],
  [FAMILY_DRIVEWAY.x - FAMILY_DRIVEWAY.width / 2 - 0.35,
    FAMILY_DRIVEWAY.x + FAMILY_DRIVEWAY.width / 2 + 0.35],
];
const HOME_DRIVE_MARK = Object.freeze({ x: -5.6, z: 9.6, heading: Math.PI / 2 });

// Main Street furniture: kerbs, paint, lamps, hydrants, bins, a shelter and the
// junction crossing. All visual: no new colliders, so the walk gate and the
// vehicle solver see exactly the street they saw before.
function streetDressing(root) {
  const main = STREETS[0];
  const halfWidth = main.width / 2;
  const northEdge = main.from.z - halfWidth;
  const southEdge = main.from.z + halfWidth;
  const kerbs = [];
  const edges = [];
  for (const [side, edge] of [[-1, northEdge], [1, southEdge]]) {
    const extra = side < 0 ? FAMILY_APRON_GAPS : [];
    const spans = streetSpans(main, Math.min(edge, edge + side * 0.36),
      Math.max(edge, edge + side * 0.36), 0.35, extra);
    for (const [from, to] of spans) {
      kerbs.push({ x: (from + to) / 2, y: 0.1, z: edge + side * 0.17, w: to - from, h: 0.2, d: 0.34 });
      edges.push({ x: (from + to) / 2, y: 0.075, z: edge - side * 0.42, w: to - from, h: 0.02, d: 0.12 });
    }
  }
  root.add(instancedBoxes(KERB_STONE, kerbs, 'chester-main-kerbs'));
  root.add(instancedBoxes(ROAD_PAINT, edges, 'chester-main-edge-lines'));

  // Cross Main beside the through-junction, not down the middle of East 7th.
  const stripes = [];
  for (let i = -3; i <= 3; i += 1) {
    stripes.push({ x: 7 + i * 0.73, y: 0.091, z: main.from.z, w: 0.42, h: 0.02, d: main.width - 0.85 });
  }
  root.add(instancedBoxes(ROAD_PAINT, stripes, 'chester-crosswalk'));

  // Street lamps: five posts on the north kerb, two on the south, each arm over
  // the road with an emissive head. Two instanced meshes, six heads.
  const posts = [];
  const heads = [];
  const lamps = [[-36, northEdge, 1], [-20, northEdge, 1], [14, northEdge, 1], [36, northEdge, 1], [-18, southEdge, -1], [22, southEdge, -1]];
  for (const [x, z, dir] of lamps) {
    posts.push({ x, y: 2.35, z, w: 0.14, h: 4.7, d: 0.14 });
    posts.push({ x, y: 4.62, z: z + dir * 0.78, w: 0.12, h: 0.12, d: 1.6 });
    heads.push({ x, y: 4.5, z: z + dir * 1.46, w: 0.48, h: 0.16, d: 0.66 });
  }
  root.add(instancedBoxes(LAMP_STEEL, posts, 'chester-street-lamps'));
  root.add(instancedBoxes(LAMP_GLOW, heads, 'chester-street-lamp-heads'));

  // Hydrants and bins.
  const hydrants = [];
  const bins = [];
  // Same furniture pass in the home reveal and live town. Keep the red
  // hydrant out of the gate and side walkway, on the east curbside verge.
  const eastVerge = FAMILY_DRIVEWAY.x + FAMILY_DRIVEWAY.width / 2 + 1.85;
  for (const [x, z] of [[eastVerge, northEdge - 0.45], [-22, southEdge + 0.8]]) {
    hydrants.push({ x, y: 0.34, z, w: 0.26, h: 0.62, d: 0.26 });
    hydrants.push({ x, y: 0.68, z, w: 0.34, h: 0.1, d: 0.34 });
    hydrants.push({ x: x + 0.2, y: 0.48, z, w: 0.14, h: 0.16, d: 0.16 });
  }
  for (const [x, z] of [[15.2, southEdge + 0.95], [-44.5, southEdge + 0.95]]) {
    bins.push({ x, y: 0.46, z, w: 0.62, h: 0.92, d: 0.62 });
    bins.push({ x, y: 0.95, z, w: 0.7, h: 0.08, d: 0.7 });
  }
  root.add(instancedBoxes(HYDRANT_RED, hydrants, 'chester-hydrants'));
  root.add(instancedBoxes(BIN_GREEN, bins, 'chester-bins'));

  // Bus shelter at the 77X stop: roof, back panel, two posts, a bench.
  const shelterX = BUS_STOP.x + 2.9;
  const shelterZ = BUS_STOP.z + 0.5;
  root.add(box(3.6, 0.12, 1.8, pbrMaterial('steel-dark', { color: 0x3f464c, metalness: 0.5, roughness: 0.6 }), [shelterX, 2.42, shelterZ]));
  root.add(box(3.4, 2.1, 0.08, STORE_GLASS, [shelterX, 1.2, shelterZ + 1.0]));
  for (const side of [-1, 1]) {
    root.add(box(0.1, 2.4, 0.1, BUS_STOP_POLE, [shelterX + side * 1.7, 1.2, shelterZ + 0.95]));
    root.add(box(0.1, 2.4, 0.1, BUS_STOP_POLE, [shelterX + side * 1.7, 1.2, shelterZ - 0.85]));
  }
  root.add(box(2.6, 0.1, 0.5, HOUSE_PORCH, [shelterX, 0.5, shelterZ + 0.75]));
  for (const side of [-1, 1]) {
    root.add(box(0.1, 0.5, 0.42, BUS_STOP_POLE, [shelterX + side * 1.1, 0.25, shelterZ + 0.75]));
  }

  // Kerb inlet and grate at the junction.
  root.add(box(0.96, 0.04, 0.58, STREET_SLAB, [1.4, 0.065, southEdge - 0.6]));
  root.add(box(0.8, 0.03, 0.44, pbrMaterial('steel-dark', { color: 0x2a2f33, metalness: 0.4, roughness: 0.7 }), [1.4, 0.085, southEdge - 0.6]));

  buildChesterPlantings(root);
}

// A single borough planting kit, not anonymous hedge boxes. Canopies use
// tinted overlapping lobes; foliage and poles stay outside through traffic.
function buildChesterPlantings(root) {
  const trunks=[], crowns=[], crossbars=[], landscape=[];
  const leafGeometry = new THREE.SphereGeometry(.5,10,7);
  const barkGeometry = new THREE.CylinderGeometry(.40,.53,1,8);
  const colors=[0x627647,0x81915a,0x567347,0x687d40,0x80904b];
  const leafMaterial=new THREE.MeshStandardMaterial({color:0xf2f0df,roughness:.98});
  function leaves(x,y,z,w,h,d,k) { crowns.push({x,y,z,w,h,d,k,ry:k*1.91}); }
  const trees=[[-12.4,4.4,6.8],[17.3,4.3,7.5],[-22.5,4.5,5.5],[31.9,17.7,5.8],
    [-38.3,5.0,6.5],[-19.8,30.2,9.1],[15.9,28.4,8.5],[38.3,29.4,8.7]];
  trees.forEach(([x,z,h],i)=>{
    trunks.push({x,y:h*.28,z,w:.49,h:h*.56,d:.47});
    for(let k=0;k<11;k++){
      const theta=k*2.399963+i;
      const push=Math.min(k*.17,1.26)* h*.21;
      const w=h*(.32+(k%4)*.039);
      leaves(x+Math.cos(theta)*push,h*(.62+(k%5)*.075),z+Math.sin(theta)*push,w,w*(.7+(k%3)*.12),w*.99,i+k);
    }
    for(const k of [-1,1]) trunks.push({x:x+k*.50,y:h*.42,z:z+.12,w:.23,h:h*.40,d:.26,rz:-k*.41,rx:.13*k});
  });
  function bed(x,z,size,seed) {
    landscape.push({x,y:.006,z,w:size*1.8,h:.045,d:size*.74, color:0x6d4f37});
    for(let n=-3;n<=3;n++){
      leaves(x+n*size*.195,.26+Math.abs(Math.sin(n*14.5+seed))*.19,
        z+Math.sin(n)*.15,size*.44,size*.53,size*.49,n+seed+9);
    }
  }
  for(const row of HOUSES){
    if(row.player){
      bed(-7.06,7.80,1.3,4);
      bed(6.45,7.87,1.45,18);
      for(const x of [-2.66,2.66]){
        landscape.push({x,y:.24,z:9.45,w:.46,h:.53,d:.46,color:0xa96e52});
        leaves(x,.58,9.45,.64,.52,.62,3);
      }
      continue;
    }
    const direction=row.z>12 ? -1 : 1;
    const z=row.z+direction*(row.d*.5+.48);
    bed(row.x - row.w*.32,z,1.6,4);
    bed(row.x + row.w*.31,z,1.75,8);
  }
  // Sawn posts, capped insulators and sagging cable. Pole positions never
  // overlap the front step or either family driveway's swept area.
  const poles=[-47,-24,1.95,20.4,46];
  poles.forEach((x,i)=>{
    const z=5.34-(i%2)*.25;
    trunks.push({x,y:3.4,z,w:.39,h:6.8,d:.39,color:0xa58e70});
    crossbars.push({x,y:6.13,z,w:1.14,h:.14,d:.18});
    for(const side of [-1,1]) crossbars.push({x:x+side*.41,y:6.27,z,w:.17,h:.19,d:.16});
    if(!i) return;
    const prevX=poles[i-1];
    const prevZ=5.34-((i-1)%2)*.25;
    for(const sign of [-1,1]) for(let j=0;j<12;j++){
      const pt=t=>new THREE.Vector3(THREE.MathUtils.lerp(prevX,x,t)+sign*.41,6.32-1.11*Math.sin(Math.PI*t),
        THREE.MathUtils.lerp(prevZ,z,t));
      const a=pt(j/12),b=pt((j+1)/12);
      crossbars.push({x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,z:(a.z+b.z)*.5,
        w:a.distanceTo(b)+.031,h:.028,d:.027,ry:-Math.atan2(b.z-a.z,b.x-a.x),rz:Math.atan2(b.y-a.y,b.x-a.x)});
    }
  });
  const canopy=instancedBoxes(leafMaterial,crowns,'chester-lot-canopies',leafGeometry);
  const c=new THREE.Color();
  crowns.forEach((q,i)=>canopy.setColorAt(i,c.setHex(colors[q.k%colors.length])));
  canopy.instanceColor.needsUpdate=true;
  root.add(canopy);
  const wood=instancedBoxes(pbrMaterial('oak-dark',{color:0xe6ded1}),trunks,'chester-lot-trunks-and-utility-poles',barkGeometry);
  trunks.forEach((q,i)=>wood.setColorAt(i,c.setHex(q.color ?? 0x655141)));
  wood.instanceColor.needsUpdate=true;
  const pots=instancedBoxes(leafMaterial,landscape,'chester-porch-planters-and-mulch',new THREE.CylinderGeometry(.5,.34,1,12));
  landscape.forEach((q,i)=>pots.setColorAt(i,c.setHex(q.color)));
  pots.instanceColor.needsUpdate=true;
  root.add(wood,pots,instancedBoxes(BUS_STOP_POLE,crossbars,'chester-utility-lines'));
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

// Kept in the same world coordinates in both scenes. The house shows the
// next street before the simulation hands off, not a floating image or portal.
function chesterRoadMaterial(settings) {
  const mat=travelRoadMaterial(settings);
  if (!mat.map) {
    mat.map=chesterFinish('aggregate');
    mat.color.setHex(0xffffff);
  }
  return bindTravelRoadTextures(mat);
}

function buildStreetSurfaces(root, roadMat) {
  const sidewalkPieces = [];
  const centreMarks = [];
  for (const street of STREETS) {
    const { horizontal, axis } = streetAxis(street);
    const length = Math.hypot(street.to.x - street.from.x, street.to.z - street.from.z);
    const pavement = box(horizontal ? length : street.width, 0.06,
      horizontal ? street.width : length, roadMat,
      [(street.from.x + street.to.x) / 2, horizontal ? 0.03 : 0.028, (street.from.z + street.to.z) / 2]);
    pavement.name = `chester-pavement-${street.id}`;
    root.add(pavement);
    // Keep centre paint out of the perpendicular road and the zebra.
    const markingSpans = streetSpans(street, axis - 0.08, axis + 0.08, 1,
      street.id === 'main' ? [[4.3, 9.7]] : []);
    const lineCount = Math.max(2, Math.floor(length / 8));
    for (let i = 0; i < lineCount; i += 1) {
      const t = (i + 0.5) / lineCount;
      const x = street.from.x + (street.to.x - street.from.x) * t;
      const z = street.from.z + (street.to.z - street.from.z) * t;
      const along = horizontal ? x : z;
      if (!markingSpans.some(([a, b]) => along - 1.25 >= a && along + 1.25 <= b)) continue;
      centreMarks.push({ x, y: 0.075, z, w: horizontal ? 2.4 : 0.14, h: 0.02, d: horizontal ? 0.14 : 2.4 });
    }
    for (const side of [-1, 1]) {
      const across = axis + side * (street.width / 2 + 1.2);
      const spans = streetSpans(street, across - 1.2, across + 1.2, 0.35,
        street.id === 'main' && side < 0 ? FAMILY_APRON_GAPS : []);
      for (const [from, to] of spans) {
        const along = (from + to) / 2;
        sidewalkPieces.push({ x: horizontal ? along : across, y: 0.06, z: horizontal ? across : along,
          w: horizontal ? to - from : 2.4, h: 0.12, d: horizontal ? 2.4 : to - from });
      }
    }
  }
  root.add(instancedBoxes(STREET_SLAB, sidewalkPieces, 'chester-cut-sidewalks'));
  root.add(instancedBoxes(ROAD_PAINT, centreMarks, 'chester-centre-lines'));
}

function buildStreetGround(root) {
  // Keep lawn under Stackhouse room planes and its continuous doorway subfloor.
  const ground = box(360, 0.1, 360, pbrMaterial('grass', { map: chesterFinish('grass'), color: 0xdfedcf, roughness: 1, metalness: 0.0 }), [9, -0.075, 14]);
  projectChesterUV(ground.geometry, 5.8);
  ground.name = 'chester-continuous-ground';
  root.add(ground);
  // Staggered mixed pine and oak belt behind the lots. No alpha foliage or
  // lights, and three draws regardless of tree count. The closest line is
  // visible even on Mobile Low; the rest recedes into the existing scene fog.
  const trunks = [], canopies = [], firs = [];
  function horizonTree(x, z, seed) {
    const h = 4.6 + (1 + Math.sin(seed * 6.17)) * 2.3;
    trunks.push({ x, y: h * 0.33, z, w: h * 0.055, h: h * 0.66, d: h * 0.055 });
    if (seed % 3 === 0) {
      canopies.push({ x, y: h * 0.72, z, w: h * 0.56, h: h * 0.57, d: h * 0.48, ry: seed * 0.7 });
      canopies.push({ x: x - 0.95, y: h * 0.59, z: z + 0.7, w: h * 0.44, h: h * 0.44, d: h * 0.43, ry: seed });
    } else {
      for (let tier = 0; tier < 3; tier += 1) {
        const width = h * (0.57 - tier * 0.1);
        firs.push({ x, y: h * (0.47 + tier * 0.14), z, w: width, h: h * 0.47, d: width, ry: seed * 0.4 });
      }
    }
  }
  for (let row = 0; row < 2; row += 1) {
    for (let i = 0; i < 21; i += 1) {
      horizonTree(-69 + i * 7.6 + row * 3.8 + Math.sin(i * 3.42) * 1.6,
        44 + row * 15 + Math.cos(i * 2.19) * 3.4 + Math.sin(i * 0.47) * 2.2, i + row * 8);
    }
  }
  // The player's first foot camera faces down Main, not necessarily across
  // it. Bracket both sightlines while leaving the two SC-9 road shoulders open.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i += 1) {
      const z = -32 + i * 7.4;
      if (z > 2 && z < 25) continue;
      horizonTree(side * (66 + Math.sin(i * 3.4) * 4 + (i % 3) * 2.7), z, i + 23 * side);
    }
  }
  root.add(instancedBoxes(TREE_TRUNK, trunks, 'chester-horizon-trunks'));
  root.add(instancedBoxes(HEDGE_LEAF, canopies, 'chester-horizon-oaks', new THREE.IcosahedronGeometry(0.6, 1)));
  root.add(instancedBoxes(TREE_LEAF, firs, 'chester-horizon-pines', new THREE.ConeGeometry(0.57, 1, 7)));
}

/** View from the Stackhouse porches and garage. No second traffic system,
 * interiors, street physics, or district state are mounted in the house. */
export function buildChesterThresholdView({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'chester-threshold-preview';
  const roadMat = chesterRoadMaterial(settings);
  buildStreetGround(root);
  buildStreetSurfaces(root, roadMat);
  buildFamilyStreetMouth(root);
  streetDressing(root);
  // Opposite landmarks use the actual facade/world coordinates; no off-map
  // proxy blocking the view. Stock, checkout staff and hinges mount in town.
  for (const row of STORES) {
    if (row.id === 'chester-market') buildMarket(root, [], row, settings, { facadeOnly: true });
    else if (row.id === 'chester-counter') store(root, [], row);
  }
  root.add(buildChesterResidentialBlock());
  root.traverse(node => { if (node.isMesh && node.material === roadMat) tileTravelRoad(node); });
  // Batch shared setbacks and hardware separately from named match points.
  batchStaticScene(root, { protectMaterials: [roadMat] });
  root.add(buildRegionalSky());
  return { root, roads: [roadMat] };
}

function buildFamilyStreetMouth(root) {
  function apron(w,d,x,y,z,name) {
    const mesh=box(w,.08,d,STREET_SLAB,[x,y,z]);
    projectChesterUV(mesh.geometry,2.4);
    mesh.name=name;
    root.add(mesh);
  }
  apron(5.2,1.35,-3,.048,8.1,'chester-home-to-drive');
  const garageMouth = FAMILY_DRIVEWAY;
  apron(garageMouth.width,3.9,garageMouth.x,.025,10.7,'chester-garage-driveway-mouth');
  plaque(root, 'stackhouse-garage', 'FAMILY GARAGE', {
    x: garageMouth.x + 1.9, y:1.12, z:9.0, w:1.68, h:0.38, bg:'#29483c',
  });
  root.add(box(0.12,1.0,0.12, HOUSE_COLUMN, [garageMouth.x+1.9,0.5,9.02]));
}

export function buildNeighbourhood({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-neighborhood';
  const colliders = [];
  const roadMat = chesterRoadMaterial(settings);

  buildStreetGround(root);
  buildStreetSurfaces(root, roadMat);
  root.add(buildRegionalSky());
  buildFamilyStreetMouth(root);

  highwaySign(root, 35, ['SC-9 EAST / I-77 NORTH', 'CHARLOTTE  ↑']);
  highwaySign(root, 57, ['I-77 NORTH', 'CONTINUE STRAIGHT  ↑']);

  root.add(buildChesterResidentialBlock());
  stackhouse(root, HOUSES.find(row=>row.player));
  // Preserve the existing neighborhood wayfinding as porch nameplates.
  HOUSES.forEach(row => {
    const side = row.z > 12 ? -1 : 1;
    plaque(root, row.id, row.label, {
      x: row.player ? 1.52 : row.x, y: row.player ? 1.52 : 2.43,
      z: row.z + side * (row.d / 2 + (row.player ? .26 : .20)),
      w: row.player ? .84 : 1.22, h: .22, rotation: side < 0 ? Math.PI : 0, bg: '#403225',
    });
  });
  for (const row of HOUSES) collider(colliders, { x:row.x,z:row.z,w:row.w,d:row.d,tag:'house' });
  const marketRow = STORES.find((row) => row.id === 'chester-market');
  const market = buildMarket(root, colliders, marketRow, settings);
  root.add(market.door.group);
  STORES.filter((row) => row !== marketRow).forEach((row) => store(root, colliders, row));
  const anchors = NEIGHBORHOOD_ANCHORS.map((anchor) => anchor.id === 'market' ? MARKET.checkout : anchor);
  const streetballCourt = buildStreetballCourt(root, CHESTER_COURT);
  colliders.push(...streetballCourt.colliders);
  playArea(root);
  streetDressing(root);

  // --- SC-9: the road out of town -----------------------------------------
  // Main Street's east end becomes SC-9 and meets the I-77 on-ramp. Without this
  // the block simply stopped at an invisible wall, which is why the player could
  // drive to the last house and find nothing beyond it.
  const exitRoad = box(
    TOWN_EXIT.to.x - TOWN_EXIT.from.x,
    0.06,
    TOWN_EXIT.width,
    roadMat,
    [(TOWN_EXIT.from.x + TOWN_EXIT.to.x) / 2, 0.03, TOWN_EXIT.from.z],
  );
  exitRoad.name = 'sc9-exit-road';
  root.add(exitRoad);
  for (let x = TOWN_EXIT.from.x + 4; x < TOWN_EXIT.to.x; x += 8) {
    root.add(box(2.4, 0.02, 0.14, ROAD_PAINT, [x, 0.077, TOWN_EXIT.from.z]));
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

  // The old lot was painted UNDER shops and the Doyle house. Connect real
  // striped bays on their south side straight to East 7th, clear of NPC/traffic.
  const lot = MARKET.parking;
  slab(root, { ...lot, color:'#3a3d41', name:'chester-market-parking' });
  const { from, to, width } = MARKET.access;
  slab(root, { x:(from.x + to.x)/2, z:from.z, w:to.x - from.x, d:width, color:'#3a3d41', name:'chester-market-parking-access' });
  for (let i = 0; i <= 4; i += 1) {
    root.add(box(0.12, 0.018, 4.2, ROAD_PAINT, [10.48 + i * 2.44, 0.075, 29.48]));
  }
  plaque(root, 'market-parking', 'MARKET PARKING', { x:1.45, y:1.75, z:31.32, w:2.3, h:0.38, bg:'#234b36' });

  // Bus stop: pole, sign, bench.
  root.add(box(0.1, 2.6, 0.1, BUS_STOP_POLE, [BUS_STOP.x, 1.3, BUS_STOP.z]));
  const busSign = box(1.65, 0.66, 0.06, readableSignMaterial('BUS STOP\n77X CHARLOTTE', { bg: '#243e58' }), [BUS_STOP.x, 2.3, BUS_STOP.z]);
  busSign.name = 'chester-sign-bus-stop';
  busSign.userData.tggSignText = 'BUS STOP\n77X CHARLOTTE';
  root.add(busSign);
  // The shelter and lamps live in streetDressing(); the pole, sign and odd tree
  // stay here so the bus stop's own prompt still has a visual landmark.
  for (const [x, z] of [[-12, 7.4], [12, 7.4], [-30, 17.4], [30, 17.4], [60, 18]]) tree(root, x, z, 0.9);

  const localTraffic = buildChesterTraffic(root);
  const chartSupport = BUS_STOP_POLE;
  root.add(box(5.06,1.96,.13,chartSupport,[7,4.15,19.38]));
  root.add(box(.18,1.85,.18,chartSupport,[7,2.24,19.42]));
  const coverPanels = [
    { parent: root, name:'chester-chart-cover-billboard', at:[7,4.15,19.3], yaw:Math.PI, width:4.8, height:1.8 },
    ...[-1,1].map(side => ({
      parent:localTraffic.bus, name:`chester-77x-chart-cover-${side}`,
      at:[side*1.187,1.30,-.80], yaw:side*Math.PI/2, width:3.25, height:.76,
    })),
  ];
  const setChartCover = createCoverArtLayer(coverPanels);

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

  npcs.push(MARKET.clerk);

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
      // Grade intersecting geo triangles below the painted playable roads.
      flattenWorld: [{ minX: -66, maxX: 88, minZ: -14, maxZ: 43 }],
      flatten: [{ x: 10, z: 84, r: 190 }],
      clearings: [{ minX: -90, maxX: 110, minZ: -35, maxZ: 65 }],
    },
  });

  const grounds = [
    { minX: -70, maxX: 70, minZ: -16, maxZ: 44, top: 0, y: 0, tag: 'ground' },
    { minX: 62, maxX: 88, minZ: 6, maxZ: 18, top: 0.06, y: 0.06, tag: 'sc9-exit' },
    { minX: -8.3, maxX: -2.9, minZ: 6.6, maxZ: 12.6, top: 0.075, y: 0.075, tag: 'driveway' },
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
    homeAnchors: anchors,
    streetballVenues: [CHESTER_COURT],
    doors: [market.door],
    weatherExclusions: [market.roof],
    cameraRooms: [{ minX:MARKET.minX, maxX:MARKET.maxX, minZ:MARKET.minZ, maxZ:MARKET.maxZ, ceiling:3.04 }],
    grounds: [...grounds, ...streetballCourt.grounds],
    vanSpawn: { ...HOME_DRIVE_MARK },
    driveway: { ...HOME_DRIVE_MARK },
    neighbourhood: NEIGHBORHOOD,
    localTraffic,
    setChartCover,
    map: {
      roads: [
        ...STREETS.map((row) => ({ from: row.from, to: row.to, width: row.width, label: row.name })),
        MARKET.access,
        { from: TOWN_EXIT.from, to: TOWN_EXIT.to, width: TOWN_EXIT.width, label: 'SC-9 East' },
      ],
      buildings: [
        ...HOUSES.map((row) => ({ x: row.x, z: row.z, w: row.w, d: row.d, label: row.label })),
        ...STORES.filter((row) => row !== marketRow).map((row) => ({ x: row.x, z: row.z, w: row.w, d: row.d, label: row.label })),
        market.footprint,
        { x: PARK.x, z: PARK.z, w: PARK.w, d: PARK.d, label: PARK.label },
      ],
      zones: [
        ...anchors.map((row) => ({ x:row.x, z:row.z, r:row.radius, label:row.label })),
        { x: CHESTER_COURT.x, z: CHESTER_COURT.z, r: CHESTER_COURT.radius, label: CHESTER_COURT.label },
        { x:lot.x, z:lot.z, r:3, label:lot.label },
      ],
    },
  };
}
