import { mountSodiumLenses } from './street-sodium.js';
import { buildChesterCivicLandmarks,CHESTER_BURR_ROCK,markChesterCourthouse } from './chester-civic-landmarks.js';
import { buildOperaExteriorApproach } from './chester-opera-exterior-approach.js';
import { buildChesterHeritageVenues } from './chester-heritage-venues.js';
import { buildWalnutRailroad,WALNUT_CROSSING } from './chester-walnut-railroad.js';
import { buildChesterWalkInShop } from './chester-shop-interiors.js';
import { buildChesterShopFrontage } from './chester-shop-frontage.js';
import { CHESTER_FUEL_BAY } from '../life/chester-fuel-bay.js';
import { MAIN_CROSSING } from './street-right-of-way.js';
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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, material, readableSignMaterial } from './meshes.js';
import { buildPassageDoor } from './door-system.js';
import {livingStructurePlan} from '../life/family-living-structure.js';
import { CHESTER_HOUSE_SETBACK, FAMILY_FALLBACK_CAR, FAMILY_LIVING_SLAB, FAMILY_LIVING_WING, FAMILY_SISTER_ROOM, FAMILY_PORCH_EXIT, familyToChester } from '../life/chester-property-layout.js';
import { FAMILY_DRIVEWAY } from './family-driveway-link.js';
import { roofVolume } from './weather-exclusion.js';
import { buildRegionalSky } from './sky-presentation.js';
import { batchStaticScene } from './static-batch.js';
import { chesterMarketStock } from './chester-market-fixtures.js';
import { dressSecondSpinFacade } from './chester-second-spin-art.js';
import { CHESTER_COURT, buildStreetballCourt, streetballCourtPerimeter } from './streetball-venues.js';
import { createCoverArtLayer } from './act2-cover-art.js';
import { buildExit65Preview,exit65PreviewClearing } from './exit65-interchange.js';
import { buildChesterRuralApproach } from './chester-sc9-rural.js';
import { CHESTER_SC9_POINTS,SC9_WIDTH } from '../life/chester-sc9-route.js';
import { buildChesterOutboundApproach } from './chester-outbound-approach.js';
import { buildChesterStreetSigns } from './chester-street-signs.js';
import { buildChesterArchitectureDowntown } from './chester-architecture-downtown.js';
import { buildChesterResidentialArchitecture } from './chester-architecture-residential.js';
import { buildChesterArchitectureBypass } from './chester-architecture-bypass.js';
import { CHESTER_RECORDS_DOOR } from './chester-architecture-interiors.js';
import { buildChesterDowntownFinish } from './chester-downtown-finish.js';
import { buildChesterDowntownShoppers } from './chester-downtown-shoppers.js';
import { buildChesterSaludaParkLink,CHESTER_PARK_CLEARING } from './chester-saluda-park-link.js';
import { buildChesterBypass,CHESTER_BYPASS_CLEARING,CHESTER_WASH_CLEARING } from './chester-bypass.js';
import { makeChesterWashStation } from './chester-wash-station.js';
import { buildChesterTraffic } from './chester-traffic.js';
import { buildChesterStateParkTrail } from './chester-state-park-trail.js';
import { buildChesterSc72, SC72_LIMITS } from './chester-sc72-saluda.js';
import { buildLowrysApproach, LOWRYS_SCOPE } from './chester-us321-lowrys.js';
import { buildChesterConnectedStreets } from './chester-connected-streets.js';
import { buildChesterOuterWalk } from './chester-outer-walk-link.js';
import { buildChesterChurchEastWalk } from './chester-church-east-walk.js';
import { mountChesterChurchGadsdenCrossings } from './chester-church-gadsden-crossings.js';
import { planChesterHudsonSaluda,mountChesterHudsonSaluda } from './chester-hudson-saluda.js';
import { planChesterCourthouseWalk,mountChesterCourthouseWalk } from './chester-courthouse-walk.js';
import { buildEastChesterHeritage } from './chester-east-heritage.js';
import { buildChesterSidewalkLife } from './chester-sidewalk-life.js';
import { attachRealPlace } from '../geo/district.js';
import { buildChesterDowntown, CHESTER_DOWNTOWN_BOUNDS } from '../geo/chester-downtown.js';
import { buildChesterHistoricSet } from './chester-historic-set.js';
import { buildChesterDowntownInfill } from '../geo/chester-downtown-infill.js';
import { bindTravelRoadTextures, travelRoadMaterial, tileTravelRoad } from './travel-road-surface.js';
import { pbrMaterial } from '../reality/pbr-materials.js';
import { architecturalSurface } from '../reality/architectural-surface.js';
import { chesterPlantGeometry } from './chester-vegetation.js';
import { buildChesterFrontYards } from './chester-front-yards.js';
import { buildChesterResidentialBlock } from './chester-residential-block.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { buildFamilyFrontage, buildStackhouseRoof, buildSisterAnnexRoof } from './family-frontage.js';
import { buildFamilyGarageBayDetail } from './family-garage-bay-detail.js';
import { buildFamilyPropertyApproach, familyGarageDoor, garageConcreteGround } from './family-property-approach.js';
import { buildHomeGrounds } from './home-grounds.js';
import {
  NEIGHBORHOOD,
  CHESTER_BLOCK,
  chesterResidentialLot,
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
const BOTANICAL = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.96 });
const BUS_STOP_POLE = pbrMaterial('steel-dark', { roughness: 0.6, metalness: 0.7 });
const BUS_STOP_SIGN = pbrMaterial('steel', { roughness: 0.3, metalness: 0.72 });
// Exterior dressing shared by every house and the street. One material each, so
// seven houses and the kerbs stay inside a handful of programs.
const KERB_STONE = pbrMaterial('curb', { roughness: 0.94, metalness: 0.0 });
const ROAD_PAINT = new THREE.MeshBasicMaterial({ color: '#ded5bb', toneMapped: false });
const CENTRE_PAINT = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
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
function stackhouse(root, row, colliders,wing=FAMILY_LIVING_WING) {
  const group = new THREE.Group();
  group.name = 'chester-stackhouse-exterior';
  group.position.z=row.z;
  group.add(buildFamilyFrontage(), buildStackhouseRoof({wing}),buildSisterAnnexRoof({street:true}));
  const sister=FAMILY_SISTER_ROOM;
  colliders.push({minX:wing.minX-.30,maxX:wing.maxX,minZ:wing.minZ-.15+row.z,maxZ:wing.maxZ+.30+row.z,tag:"living-wing",maxY:4.35});
  colliders.push({minX:sister.minX-.15,maxX:sister.maxX+.15,minZ:sister.minZ-.15+row.z,maxZ:sister.maxZ+.15+row.z,tag:'sister-annex',maxY:3.3});
  const body = box(row.w + .28, 2.89, row.d + .28,
    pbrMaterial('plaster', { map:chesterFinish('clapboard'), color:0xac977d }),
    [0,1.445,0]);
  projectChesterUV(body.geometry,2.0,1.35);
  group.add(body);
  group.add(box(1.72,2.14,.18,HOUSE_DOOR,[0,1.07,7.20]));
  group.add(box(.058,.058,.07,BRASS_POLISHED,[.64,1.03,7.325]));
  const approach=buildFamilyPropertyApproach();
  const overhead=familyGarageDoor();
  const bayDetail=buildFamilyGarageBayDetail({town:true});
  group.add(approach.root,overhead.group,bayDetail.root);
  // Preserve the neighborhood route; the approach fence is solid only inside the property scene.
  const yard=new THREE.Group();
  yard.name='chester-stackhouse-yard';
  const propertyColliders=[];
  buildHomeGrounds({root:yard,colliders:propertyColliders,withLight:false});
  colliders.push(...[...propertyColliders,...approach.colliders,...bayDetail.colliders].map(c=>({...c,minZ:c.minZ+row.z,maxZ:c.maxZ+row.z})));
  batchStaticScene(yard);
  group.add(yard);
  root.add(group);
  return {...overhead,hingeZ:overhead.hingeZ+row.z};
}

function store(root, colliders, row) {
  const wallColor = pbrColor(row.color);
  const body = box(row.w, 3.2, row.d, STORE_WALL.clone(), [row.x, 1.6, row.z]);
  body.material.color.setHex(wallColor);
  root.add(body);
  root.add(box(row.w + 0.6, 0.5, row.d + 0.6, STORE_TRIM, [row.x, 3.35, row.z]));
  // Window band and door.
  const display=box(row.w - 1.4, 1.3, 0.08, STORE_GLASS, [row.x - 0.4, 1.65, row.z - row.d / 2 - 0.03]);
  root.add(display);
  root.add(box(1.1, 2.1, 0.1, STORE_DOOR, [row.x + row.w / 2 - 1.2, 1.05, row.z - row.d / 2 - 0.04]));
  // Awning.
  const awningColor = pbrColor('#b8543f');
  const awning = box(row.w - 0.6, 0.12, 1.5, pbrMaterial('fabric', { color: awningColor, roughness: 0.85 }), [row.x, 2.55, row.z - row.d / 2 - 0.8]);
  awning.material.color.setHex(awningColor);
  awning.rotation.x = -0.12;
  root.add(awning);
  // Mount this board to the canopy's leading fascia. A sign left on the
  // wall is hidden behind that canopy from a normal standing viewpoint.
  const fasciaZ = row.z - row.d/2 - 1.587;
  root.add(box(row.w - 2.2, 0.431, 0.16, STORE_TRIM, [row.x, 2.726, fasciaZ + 0.067]));
  plaque(root, row.id, row.label, { x: row.x, y: 2.726, z: fasciaZ - 0.019, w: row.w - 2.30, h: 0.364, rotation: Math.PI,
    bg: row.id === 'chester-counter' ? '#71412f' : '#202d36' });
  if(row.id==='second-spin')dressSecondSpinFacade(root,row,body,display);
  collider(colliders, { x: row.x, z: row.z, w: row.w, d: row.d, tag: row.kind });
}

// This corner of the old market placeholder overlapped the Doyle property.
// Keep its published Main Street door, then fit a standalone, enterable
// building on the original west half instead of rendering the two together.
const MARKET = Object.freeze({
  minX: 11, maxX: 20.25, minZ: 18.72, maxZ: 26.5, doorX: 18,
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
  // The existing sidewalk now reaches the recessed facade. A short threshold
  // at its exact height carries pedestrians through the inward-swinging leaf.
  const entryFloor={minX:doorX-.90,maxX:doorX+.90,minZ:minZ-.04,maxZ:minZ+.29,top:.12,y:.12,tag:'chester-market-entry-apron'};
  slab(root, { x:doorX, z:minZ+.125, w:1.8, d:.33, y:.08, color:'#958d7a', name:'chester-market-entry-apron' });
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
  prop('door-header', 1.80, 0.85, 0.23, green, doorX, 2.675, minZ + 0.115);
  prop('awning', w + 0.12, 0.22, 1.65, STORE_AWNING, cx, 2.58, minZ - 0.64).rotation.x = -0.10;
  plaque(root, row.id, row.label.toUpperCase(), { x:cx, y:2.772, z:minZ - 1.534,
    w:w - 0.88, h:0.352, rotation:Math.PI, bg:'#234b36' });
  plaque(root, 'market-hours', 'OPEN 7 AM – 9 PM', { x:17.45, y:1.60, z:minZ + 0.005, w:0.61, h:0.17, rotation:Math.PI, bg:'#234b36' });
  const trim = [...mullions, { x:cx, y:2.772, z:minZ-1.428, w:w-.78, h:.422, d:.193 }];
  for (const [x, width] of [[(minX + left) / 2, left - minX - 0.46], [(right + maxX) / 2, maxX - right - 0.35]]) {
    for (const y of [0.76, 2.23]) trim.push({ x, y, z: minZ + 0.05, w: width, h: 0.075, d: 0.09 });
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
    door: buildPassageDoor({ id:'chester-market-entry', x:left, z:minZ + 0.11, width:1.8, hingeSide:1, color:'#48684e' }),
    floor:{minX,maxX,minZ,maxZ,top:.065,y:.065,tag:'chester-market-floor'},
    entryFloor,
    roof: roofVolume('chester-market', cx, cz, w, d, 3.29),
    footprint: { x:cx, z:cz, w, d, label:row.label },
  };
}

function playArea(root) {
  for (const offset of [-7, -4, 4, 7]) {
    root.add(box(1.8, 0.5, 0.6, HOUSE_PORCH, [PARK.x + offset, 0.25, PARK.z + 10.1]));
  }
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
  [FAMILY_FALLBACK_CAR.x-2.92,FAMILY_FALLBACK_CAR.x+2.92],
  [FAMILY_DRIVEWAY.x - FAMILY_DRIVEWAY.width / 2 - 0.35,
    FAMILY_DRIVEWAY.x + FAMILY_DRIVEWAY.width / 2 + 0.35],
];
const LOT_DRIVEWAYS = HOUSES.filter(row=>!row.player).map(chesterResidentialLot);
function mainDrivewayGaps(side) {
  return [
    ...(side < 0 ? FAMILY_APRON_GAPS : []),
    ...LOT_DRIVEWAYS.filter(lot => lot.facesNorth === (side > 0)).map(({drive})=>[
      drive.x-drive.width/2-.12,drive.x+drive.width/2+.12,
    ]),
  ];
}
const HOME_DRIVE_MARK = Object.freeze(familyToChester(FAMILY_FALLBACK_CAR));

// Main Street furniture: kerbs, paint, lamps, hydrants, bins, a shelter and the
// junction crossing. All visual: no new colliders, so the walk gate and the
// vehicle solver see exactly the street they saw before.
function streetDressing(root,colliders=null) {
  const main = STREETS[0];
  const halfWidth = main.width / 2;
  const northEdge = main.from.z - halfWidth;
  const southEdge = main.from.z + halfWidth;
  const kerbs = [];
  const edges = [];
  for (const [side, edge] of [[-1, northEdge], [1, southEdge]]) {
    const extra = [...mainDrivewayGaps(side),...(side<0?[[-164.4,-155.6]]:[]),[-170,-165.8]];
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
    stripes.push({ x: MAIN_CROSSING.x + i * 0.73, y: 0.091, z: main.from.z, w: 0.42, h: 0.02, d: main.width - 0.85 });
  }
  root.add(instancedBoxes(ROAD_PAINT, stripes, 'chester-crosswalk'));

  // Street lamps: five posts on the north kerb, two on the south, each arm over
  // the road with an emissive head. Two instanced meshes, six heads.
  const posts = [];
  const heads = [];
  const lamps = [
    ...[-154,-117,-97,-71,-34,-20,17,39,69,97,118,157].map(x=>[x,northEdge-.80,1]),
    // The School Road pickup sweeps through (94, 17) on its west turn;
    // leave that corner free even though the pole sat outside straight lanes.
    ...[-150,-119,-94,-72,22,49,72,91.2,120,151].map(x=>[x,southEdge+.80,-1]),
    // Keep the existing posts, but move them to the two real breaks in the
    // business frontage so the actual walk never clips the narrow sidewalk.
    [-34.8,19.1,-1],[-27.5,19.15,-1],
  ];
  for (const [x, z, dir] of lamps) {
    posts.push({ x, y: 2.35, z, w: 0.14, h: 4.7, d: 0.14 });
    colliders?.push({minX:x-.07,maxX:x+.07,minZ:z-.07,maxZ:z+.07,minY:0,maxY:4.7,tag:'chester-streetlight-post'});
    posts.push({ x, y: 4.62, z: z + dir * 0.78, w: 0.12, h: 0.12, d: 1.6 });
    heads.push({ x, y: 4.5, z: z + dir * 1.46, w: 0.48, h: 0.16, d: 0.66 });
  }
  root.add(instancedBoxes(LAMP_STEEL, posts, 'chester-street-lamps'));
  root.add(instancedBoxes(LAMP_GLOW, heads, 'chester-street-lamp-heads'));
  root.userData.chesterLampPositions=heads.map(({x,y,z})=>({x,y,z}));

  // Hydrants and bins.
  const hydrants = [];
  const bins = [];
  // Same furniture pass in the home reveal and live town. Keep the red
  // hydrant out of the gate and side walkway, on the east curbside verge.
  const eastVerge = FAMILY_DRIVEWAY.x + FAMILY_DRIVEWAY.width / 2 + 1.85;
  for (const [x, z] of [[eastVerge, northEdge - 0.45], [-30.5,18.95]]) {
    hydrants.push({ x, y: 0.34, z, w: 0.26, h: 0.62, d: 0.26 });
    hydrants.push({ x, y: 0.68, z, w: 0.34, h: 0.1, d: 0.34 });
    hydrants.push({ x: x + 0.2, y: 0.48, z, w: 0.14, h: 0.16, d: 0.16 });
  }
  for (const [x, z] of [[21.7, 24.7], [-44.5, southEdge + 0.95]]) {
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

function plantPlacements() {
  const trees=[[-12.4,4.4,6.8],[17.3,4.3,7.5],[-22.5,4.5,5.5],[32.1,32.1,5.8],
    [-37.8,-21.1,6.2],[39.6,-19.4,7.0],[-60.8,-26.3,7.5],[31.2,-20.8,6.4],[-20.8,-9.8,6.0],[20.8,-12.4,6.8],[-38.3,5.0,6.5],[-19.8,30.2,9.1],[15.9,38.4,8.5],[38.3,35.4,8.7],
    [PARK.x-8,PARK.z+7,7.3],[PARK.x+8,PARK.z+7,8.4],
    [-121,3.6,8.2],[-105,4.8,7.1],[-94,3.2,9.2],[-76,1.4,7.9],[-44,-1.4,9.1],[-65,-3.2,7.9],
    [46,-2.4,7.7],[67,2.1,9.1],[87,5.1,8.7],[115,3.1,9.5],[130,-4.8,7.5],[154,-3.7,9.1],
    [-137,25,9.1],[-110,26,7.8],[-81,27,7.6],[-69,47,8.1],[-31,40,7.7],
    [61,54,8.9],[78,58,7.6],[117,34,6.1],[147,43,10.2]];
  // Back-of-lot green belt also uses native silhouettes, not generic proxy
  // trees from the wider district scene.
  for (const z of [-60,-45,-30,-15,0,30]) for (const side of [-1,1]) {
    trees.push([side*58,z,4.5]);
  }
  for (let i=0;i<6;i++) trees.push([-30+i*12,-40,4.2+(i%3)*0.42]);
  return trees.filter(([x,z])=>!HOUSES.some(row=>
    Math.abs(x-row.x)<row.w/2+2 && Math.abs(z-row.z)<row.d/2+2)).map(([x,z,h],i)=>({x,z,h,i,distant:Math.abs(x)>65||z< -24||z>44,isPine:i%4===1||i%4===3}));
}
const CHESTER_PLANTS=plantPlacements();
const plantInstance=(x,z,h,i)=>({x,y:-.022,z,w:h*(.84+(i%3)*.086),h,d:h*(.79+(i%4)*.087),ry:i*1.77});

const COURT_NO_GROWTH=streetballCourtPerimeter(CHESTER_COURT.id);
const WALNUT_NO_GROWTH={
  minX:WALNUT_CROSSING.west,maxX:WALNUT_CROSSING.east,
  minZ:WALNUT_CROSSING.z-2.7,maxZ:WALNUT_CROSSING.z+2.7,
};
const recordShop=STORES.find(row=>row.id==='second-spin');
const SHOP_NO_GROWTH={minX:recordShop.x-recordShop.w*.5-.55,maxX:recordShop.x+recordShop.w*.5+.55,
  minZ:recordShop.z-recordShop.d*.5-1.7,maxZ:recordShop.z+recordShop.d*.5+.45};
function clearCourtVegetation(instances, geometry){
  // Reject the whole rotated plant/canopy, not just its trunk center.
  // In particular a tree a metre outside the margin can overhang it.
  geometry.computeBoundingBox();
  const bounds=new THREE.Box3(), axis=new THREE.Vector3(0,1,0);
  const position=new THREE.Vector3(), scale=new THREE.Vector3(), quaternion=new THREE.Quaternion(), matrix=new THREE.Matrix4();
  return instances.filter(({x,y,z,w,h,d,ry=0})=>{
    position.set(x,y,z);scale.set(w,h,d);quaternion.setFromAxisAngle(axis,ry);
    bounds.copy(geometry.boundingBox).applyMatrix4(matrix.compose(position,quaternion,scale));
    return [COURT_NO_GROWTH,SHOP_NO_GROWTH,WALNUT_NO_GROWTH].every(zone=>bounds.max.x<zone.minX||bounds.min.x>zone.maxX||
      bounds.max.z<zone.minZ||bounds.min.z>zone.maxZ);
  });
}
function courtSafeTreeBatch(instances,name,species,{distant=false}={}){
  const geometry=chesterPlantGeometry(species,{distant});
  return instancedBoxes(BOTANICAL,clearCourtVegetation(instances,geometry),name,geometry);
}

function buildGroundcover(shrubs,grass) {
  // Two prototypes, one opaque draw. Their small total triangle count is
  // cheaper to merge than spending another entire vegetation material pass.
  const parts=[];
  for(const [species,instances] of [['shrub',shrubs],['grass',grass]]) {
    const geom=chesterPlantGeometry(species);
    for(const p of clearCourtVegetation(instances,geom)) parts.push(geom.clone().scale(p.w,p.h,p.d).rotateY(p.ry).translate(p.x,p.y,p.z));
    geom.dispose();
  }
  const object=new THREE.Mesh(mergeGeometries(parts),BOTANICAL);
  parts.forEach(part=>part.dispose());
  object.name='chester-lot-groundcover';
  object.receiveShadow=true;
  return object;
}

// Placements in town and the family-house threshold share the exact same
// geometry and coordinates. Species remain separate instancing batches.
function buildChesterPlantings(root) {
  const trunks=[], crossbars=[], landscape=[];
  const oaks=[], pines=[], shrubs=[], grass=[];
  CHESTER_PLANTS.forEach(({x,z,h,i,distant,isPine})=>{
    if(distant) return;
    (isPine?pines:oaks).push(plantInstance(x,z,h,i));
    if (!distant) for(let k=0;k<4;k++){
      const a=i+k*2.3999;
      grass.push({x:x+Math.cos(a)*(.42+k*.15),y:-.023,z:z+Math.sin(a)*(.42+k*.15),
        w:.62+.08*k,h:.92+.10*k,d:.67+.06*k,ry:a});
    }
  });
  function bed(x,z,size,seed) {
    landscape.push({x,y:.006,z,w:size*1.39,h:.052,d:size*.84,color:0x6d4f37});
    for(let n=-1;n<=1;n++){
      const w=size*(.47+.065*Math.sin(n+seed));
      shrubs.push({x:x+n*size*.395,y:.027,z:z+Math.sin(n)*.117,w,h:size*(.63+.06*n),d:size*.54,ry:seed+n*1.4});
    }
  }
  for(const row of HOUSES){
    if(row.player){
      bed(-8.94,7.25+row.z,1.06,4);
      bed(6.45,7.87+row.z,1.45,18);
      for(const x of [-2.66,2.66]){
        landscape.push({x,y:.24,z:9.45+row.z,w:.46,h:.53,d:.46,color:0xa96e52});
        shrubs.push({x,y:.505,z:9.45+row.z,w:.68,h:.58,d:.65,ry:x});
      }
      continue;
    }
    const direction=row.z>12 ? -1 : 1;
    const z=row.z+direction*(row.d*.5+.48);
    bed(row.x - row.w*.32,z,1.6,4);
    bed(row.x + row.w*.31,z,1.75,8);
  }
  // Grass reads as actual blades stepping out of the lots, not a sheet over
  // pavement. Stay behind the north sidewalk and keep driveways clear.
  for (let i=0;i<57;i++){
    const x=-70+i*2.53+Math.sin(i*15.3)*.36;
    if ((x>=-10&&x<=16)||[...HOUSES.filter(row=>row.driveway&&!row.player)].some(row=>{
      const {drive}=chesterResidentialLot(row);
      return drive.minZ<4.16&&Math.abs(drive.x-x)<3.3;
    })) continue;
    const scale=.51+(Math.sin(i*8.71)+1)*.14;
    grass.push({x,y:-.023,z:3.77+Math.sin(i*7.87)*.43,w:scale,h:scale*.88,d:scale,ry:i*2.56});
  }

  // Original visible pole and cable coordinates remain intact.
  const poles=[-162,-122,-82,-47,-24,1.95,20.4,46,71,115,154];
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
  root.add(courtSafeTreeBatch(oaks,'chester-lot-canopies','oak'),
    courtSafeTreeBatch(pines,'chester-lot-pines','pine'),
    buildGroundcover(shrubs,grass));
  const c=new THREE.Color();
  const wood=instancedBoxes(pbrMaterial('oak-dark',{color:0xe6ded1}),trunks,'chester-lot-utility-poles',
    new THREE.CylinderGeometry(.40,.53,1,8));
  trunks.forEach((q,i)=>wood.setColorAt(i,c.setHex(q.color)));
  wood.instanceColor.needsUpdate=true;
  const pots=instancedBoxes(pbrMaterial('terracotta',{color:0xecccb3}),landscape,
    'chester-porch-planters-and-mulch',new THREE.CylinderGeometry(.5,.34,1,12));
  landscape.forEach((q,i)=>pots.setColorAt(i,c.setHex(q.color)));
  pots.instanceColor.needsUpdate=true;
  root.add(wood,pots,instancedBoxes(BUS_STOP_POLE,crossbars,'chester-utility-lines'));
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
      street.id === 'main' ? [[4.3, 9.7],[-165,-155]] : []);
    if (street.id === 'main') {
      for(const [from,to] of markingSpans) for(const side of [-1,1]){
        centreMarks.push({x:(from+to)*.5,y:.071,z:axis+side*.145,w:to-from,h:.012,d:.105,yellow:true});
      }
    }
    const lineCount = !horizontal && street.lanes === 2 ? Math.max(2,Math.floor(length / 8)) : 0;
    for (let i = 0; i < lineCount; i += 1) {
      const t = (i + 0.5) / lineCount;
      const x = street.from.x + (street.to.x - street.from.x) * t;
      const z = street.from.z + (street.to.z - street.from.z) * t;
      const along = horizontal ? x : z;
      if (!markingSpans.some(([a, b]) => along - 1.25 >= a && along + 1.25 <= b)) continue;
      centreMarks.push({ x, y: 0.075, z, w: horizontal ? 2.4 : 0.14, h: 0.02, d: horizontal ? 0.14 : 2.4 });
    }
    for (const side of [-1, 1]) {
      // Leave a planted strip between curb and walk, except at the actual
      // curb cuts. Existing Main entrances still meet the sidewalk edge.
      const verge = street.id === 'main' ? .72 : .46;
      const across = axis + side * (street.width / 2 + verge + 1.2);
      const spans = streetSpans(street, across - 1.2, across + 1.2, 0.35,
        street.id === 'main' ? [...mainDrivewayGaps(side),...(side<0?[[-164.4,-155.6]]:[]),[-170,-165.8]] : []);
      for (const [from, to] of spans) {
        // Recess the approved Market facade; do not paint through its interior.
        // The original planted verge and road stay exactly where they were.
        const marketSide=street.id==='main'&&side>0;
        const cuts=[from,...(marketSide?[MARKET.minX,MARKET.maxX].filter(x=>x>from&&x<to):[]),to];
        for(let i=1;i<cuts.length;i++){
          const a=cuts[i-1],b=cuts[i],along=(a+b)/2;
          const marketSpan=marketSide&&along>=MARKET.minX&&along<=MARKET.maxX;
          const inner=across-1.2;
          const depth=marketSpan?MARKET.minZ-inner:2.4;
          const center=marketSpan?inner+depth/2:across;
          sidewalkPieces.push({x:horizontal?along:across,y:.06,z:horizontal?center:along,
            w:horizontal?b-a:2.4,h:.12,d:horizontal?depth:b-a});
        }
      }
    }
  }
  root.add(instancedBoxes(STREET_SLAB, sidewalkPieces, 'chester-cut-sidewalks'));
  const centre = instancedBoxes(CENTRE_PAINT, centreMarks, 'chester-centre-lines');
  const line = new THREE.Color();
  centreMarks.forEach((mark,i)=>centre.setColorAt(i,line.set(mark.yellow ? '#deb456' : '#ded5bb')));
  centre.instanceColor.needsUpdate=true;
  root.add(centre);
  // Real paved heights for the connected world's foot solver. Instanced
  // sidewalk blocks share this very same authored cutout list.
  return [
    ...STREETS.map(({id,from,to,width})=>{
      const horizontal=from.z===to.z,top=horizontal?.06:.058;
      return {minX:Math.min(from.x,to.x)-(horizontal?0:width/2),maxX:Math.max(from.x,to.x)+(horizontal?0:width/2),
        minZ:Math.min(from.z,to.z)-(horizontal?width/2:0),maxZ:Math.max(from.z,to.z)+(horizontal?width/2:0),
        top,y:top,tag:'street-pavement-'+id};
    }),
    ...sidewalkPieces.map(({x,y,z,w,h,d})=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,
      top:y+h/2,y:y+h/2,tag:'street-sidewalk'})),
  ];
}

export function buildFamilyStreetGroundGeometry(wing=FAMILY_LIVING_WING) {
  // Leave an actual hole under the living slab. Merely stacking another
  // plane over the grass still lets shallow camera angles fight at depth.
  // These four nonoverlapping strips share world-space UVs and one draw call.
  const {minX,maxX,minZ,maxZ}=FAMILY_LIVING_SLAB;
  const back=minZ-CHESTER_HOUSE_SETBACK, front=maxZ-CHESTER_HOUSE_SETBACK;
  const split=wing.minZ-CHESTER_HOUSE_SETBACK;
  const tiles=[[-233,247,-128,back],[-233,247,front,202],[-233,minX,back,split],[-233,wing.minX,split,front],[maxX,247,back,front]]
    .map(([x0,x1,z0,z1])=>new THREE.PlaneGeometry(x1-x0,z1-z0)
      .rotateX(-Math.PI/2).translate((x0+x1)/2,-.025,(z0+z1)/2));
  const geometry=mergeGeometries(tiles);
  for(const tile of tiles) tile.dispose();
  projectChesterUV(geometry,5.8);
  return geometry;
}
function buildStreetGround(root,wing=FAMILY_LIVING_WING) {
  const geometry=buildFamilyStreetGroundGeometry(wing);
  const ground = new THREE.Mesh(geometry,pbrMaterial('grass', { map: chesterFinish('grass'), color: 0xdfedcf, roughness: 1, metalness: 0.0 }));
  ground.receiveShadow=true;
  ground.name = 'chester-continuous-ground';
  ground.userData.familyLivingOwner='wing-street-ground';
  root.add(ground);
  // Continuous native silhouettes at the skyline. The reduced prototypes
  // omit close leaf geometry, keeping the horizon in two instanced draws.
  const oaks=[], pines=[];
  function horizonTree(x,z,seed) {
    const h=4.6+(1+Math.sin(seed*6.17))*2.3;
    (seed%3===0?oaks:pines).push({x,y:-.025,z,w:h*.94,h,d:h,ry:seed*.77});
  }
  for(let row=0;row<2;row++) for(let i=0;i<30;i++){
    horizonTree(-181+i*12.3+row*3.8+Math.sin(i*3.42)*1.6,
      105+row*15+Math.cos(i*2.19)*3.4+Math.sin(i*.47)*2.2,i+row*8);
  }
  for(const side of [-1,1]) for(let i=0;i<10;i++){
    const z=-32+i*7.4;
    if(z>2&&z<25) continue;
    horizonTree(side*(171+Math.sin(i*3.4)*4+(i%3)*2.7),z,i+23*side);
  }
  for(const {x,z,h,i,distant,isPine} of CHESTER_PLANTS) {
    if(distant) (isPine?pines:oaks).push(plantInstance(x,z,h,i));
  }
  root.add(courtSafeTreeBatch(oaks,'chester-horizon-oaks','oak',{distant:true}));
  root.add(courtSafeTreeBatch(pines,'chester-horizon-pines','pine',{distant:true}));
}

/** View from the Stackhouse porches and garage. No second traffic system,
 * interiors, street physics, or district state are mounted in the house. */
export function buildChesterThresholdView({ settings = {},livingPreset='wide' } = {}) {
  const root = new THREE.Group();
  root.name = 'chester-threshold-preview';
  const roadMat = chesterRoadMaterial(settings);
  buildStreetGround(root,livingStructurePlan(livingPreset).wing);
  buildStreetSurfaces(root, roadMat);
  buildFamilyStreetMouth(root,{detail:false});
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
  root.position.z=CHESTER_HOUSE_SETBACK;
  return {root,roads:[roadMat],propertyGrounds:[...FAMILY_FRONT_PAVING,FRONT_SIDE_PATH].map(({x,w,start,end,top,tag})=>({
    minX:x-w/2,maxX:x+w/2,minZ:start+CHESTER_HOUSE_SETBACK,maxZ:end+CHESTER_HOUSE_SETBACK,top,y:top,tag,
  }))};
}

const northCurb=STREETS[0].from.z-STREETS[0].width/2;
const northWalkInside=northCurb-.72-2.4;
const FRONT_SIDE_PATH = {x:-2,w:3.6,start:10.12-CHESTER_HOUSE_SETBACK,
  end:11.47-CHESTER_HOUSE_SETBACK,top:.065,tag:'chester-family-private-path'};
const FAMILY_FRONT_PAVING = Object.freeze([
  {x:0,w:1.55,start:9.72-CHESTER_HOUSE_SETBACK,end:northWalkInside+.055,y:.025,top:.065,tag:'chester-family-front-walk'},
  {x:FAMILY_FALLBACK_CAR.x,w:5.4,start:12.57-CHESTER_HOUSE_SETBACK,end:northCurb,y:.025,top:.065,tag:'chester-family-drive-extension'},
  {x:FAMILY_DRIVEWAY.x,w:FAMILY_DRIVEWAY.width,start:9.55-CHESTER_HOUSE_SETBACK,end:northCurb,y:.025,top:.065,tag:'chester-garage-driveway-mouth'},
]);
function buildFamilyStreetMouth(root,{detail=true}={}) {
  function apron(w,d,x,y,z,name) {
    const mesh=box(w,.08,d,STREET_SLAB,[x,y,z]);
    projectChesterUV(mesh.geometry,2.4);
    mesh.name=name;
    root.add(mesh);
    return mesh;
  }
  // Cut the walk only at the two drives. The private footpath joins the
  // sidewalk at its inside edge, and neither drive covers the asphalt.
  for(const p of FAMILY_FRONT_PAVING) {
    const mesh=apron(p.w,p.end-p.start,p.x,p.y,(p.start+p.end)/2,p.tag);
    if(p.x===0) {
      const c=FRONT_SIDE_PATH, original=mesh.geometry;
      const joint=new THREE.BoxGeometry(c.w,.079,c.end-c.start);
      projectChesterUV(joint,2.4);
      joint.translate(c.x,0,(c.start+c.end)/2-mesh.position.z);
      mesh.geometry=mergeGeometries([original,joint]);
      original.dispose();joint.dispose();
    }
  }
  // Subtle poured-concrete control joints, drawn only over the private
  // pavement. They are paint-thin and leave the real driving surface alone.
  const joints=[];
  for(const p of (detail?FAMILY_FRONT_PAVING.filter(row=>row.x!==0):[])) {
    for(let xz=p.start+2.25;xz<northWalkInside-.28;xz+=2.95) {
      joints.push(new THREE.PlaneGeometry(p.w-.17,.037).rotateX(-Math.PI/2).translate(p.x,p.top+.002,xz));
    }
  }
  if(joints.length){
    const mesh=new THREE.Mesh(mergeGeometries(joints),new THREE.MeshStandardMaterial({color:'#8c8679',roughness:.96}));
    mesh.name='chester-family-concrete-joints';root.add(mesh);
    for(const g of joints)g.dispose();
  }
  const garageMouth = FAMILY_DRIVEWAY;
  plaque(root, 'stackhouse-garage', 'FAMILY GARAGE', {
    x: garageMouth.x + 1.9, y:1.12, z:northWalkInside-.55, w:1.68, h:0.38, bg:'#29483c',
  });
  root.add(box(0.12,1.0,0.12, HOUSE_COLUMN, [garageMouth.x+1.9,0.5,northWalkInside-.53]));
}

function buildChesterFuelBay(root,colliders){
  const bay=CHESTER_FUEL_BAY;
  slab(root,{x:-83,z:25.35,w:11.0,d:11.7,y:.035,color:'#51555a',name:'chester-outdoor-fuel-forecourt'});
  slab(root,{x:-83,z:19.15,w:5.8,d:5.35,y:.019,color:'#555a5e',name:'chester-outdoor-fuel-approach'});
  const paint=new THREE.MeshBasicMaterial({color:'#f7cf68',toneMapped:false});
  for(const x of [bay.minX,bay.maxX])
    root.add(box(.095,.013,bay.maxZ-bay.minZ,paint,[x,.083,bay.z]));
  root.add(box(bay.maxX-bay.minX,.013,.095,paint,[bay.x,.083,bay.maxZ]));
  const metal=material('#28444d',{roughness:.65});
  const cream=material('#d8ba76',{roughness:.66});
  root.add(box(.8,1.32,.60,metal,[-87.05,.72,24.3]));
  root.add(box(.82,.19,.62,cream,[-87.05,1.36,24.3]));
  root.add(box(.13,2.12,.14,metal,[-87.4,1.06,28.6]));
  plaque(root,'garage-outdoor-fuel','MAIN STREET GARAGE\nOUTDOOR FUEL', {
    x:-87.4,y:2.18,z:28.50,w:3.25,h:.87,rotation:Math.PI,bg:'#24353f',
  });
  collider(colliders,{x:-87.05,z:24.3,w:.8,d:.60,tag:'chester-fuel-pump'});
  collider(colliders,{x:-87.4,z:28.6,w:.13,d:.14,tag:'chester-fuel-sign'});
  return bay;
}

export function buildNeighbourhood({ settings = {}, includeStackhouse = true,livingPreset='wide' } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-neighborhood';
  const colliders = [];
  const roadMat = chesterRoadMaterial(settings);

  buildStreetGround(root,livingStructurePlan(livingPreset).wing);
  const streetGrounds=buildStreetSurfaces(root,roadMat);
  const eastChester=buildEastChesterHeritage(settings);
  root.add(eastChester.root);
  root.add(buildRegionalSky());
  buildFamilyStreetMouth(root);
  const downtown = buildChesterDowntown(roadMat);
  root.add(downtown.root);
  const historic=buildChesterHistoricSet({
    courthouse:{x:-208,z:-171,heading:1.78},
    row:{x:-86,z:-161,heading:0},
  });
  markChesterCourthouse(historic.group);
  root.add(historic.group);
  colliders.push(...historic.colliders);
  const civic=buildChesterCivicLandmarks({settings});
  const heritage=buildChesterHeritageVenues({settings});
  const infill=buildChesterDowntownInfill({roads:downtown.roads,settings,
    keepClear:[...historic.colliders,...civic.colliders,...heritage.colliders]});
  root.add(infill.root);colliders.push(...infill.colliders);
  const downtownFinish=buildChesterDowntownFinish({roads:downtown.roads,colliders});
  root.add(downtownFinish.root);colliders.push(...downtownFinish.colliders);
  const architectureDowntown=buildChesterArchitectureDowntown({roads:downtown.roads,colliders,
    mobile:!!settings.mobile||settings.detail==='low'});
  root.add(architectureDowntown.root);
  colliders.push(...architectureDowntown.colliders);
  const annex=architectureDowntown.studioDoor;
  const annexPaving=annex?[{minX:annex.x-.74,maxX:annex.x+.74,minZ:annex.z-.74,maxZ:annex.z+.74,
    y:.06,top:.06,tag:'chester-studio-door-paving'}]:[];
  root.add(civic.root,heritage.root);
  colliders.push(...civic.colliders,...heritage.colliders);
  const downtownShoppers=buildChesterDowntownShoppers({settings});
  root.add(downtownShoppers.root);
  const stateParkLink=buildChesterSaludaParkLink(roadMat);
  root.add(stateParkLink.root);
  colliders.push(...stateParkLink.colliders);
  // This plaza marker identifies the historic district in-game; its position
  // is a scenic composition, not a surveyed location for an existing sign.
  plaque(root,'historic-hill','THE HILL · HISTORIC CHESTER',{
    x:-198.1,y:1.40,z:-174.8,w:3.35,h:.46,rotation:1.78,bg:'#353b35',
  });
  const plaza = new THREE.MeshStandardMaterial({map:chesterFinish('brick'),color:'#b5a092',roughness:.94});
  for(const [x,z,w,length,heading] of [[-199,-172,4.0,13,1.78],[-86,-150.7,27,3.2,0]]){
    const connection=box(w,.025,length,plaza,[x,.021,z]);
    projectChesterUV(connection.geometry,2.1);
    connection.rotation.y=heading;
    root.add(connection);
  }

  const statePark=buildChesterStateParkTrail();
  root.add(statePark.root);
  colliders.push(...statePark.colliders);

  const frontYards=buildChesterFrontYards();
  root.add(buildChesterResidentialBlock(),frontYards.root);
  colliders.push(...frontYards.colliders);
  const overhead=includeStackhouse?stackhouse(root,HOUSES.find(row=>row.player),colliders,livingStructurePlan(livingPreset).wing):null;
  // Preserve the existing neighborhood wayfinding as porch nameplates.
  const houses=includeStackhouse?HOUSES:HOUSES.filter(row=>!row.player);
  houses.forEach(row => {
    const side = row.z > 12 ? -1 : 1;
    plaque(root, row.id, row.label, {
      x: row.player ? 1.52 : row.x, y: row.player ? 1.52 : 2.43,
      z: row.z + side * (row.d / 2 + (row.player ? .26 : .20)),
      w: row.player ? .84 : 1.22, h: .22, rotation: side < 0 ? Math.PI : 0, bg: '#403225',
    });
  });
  for (const row of houses) collider(colliders,{x:row.x,z:row.z,w:row.w,d:row.d,tag:'house'});
  const marketRow = STORES.find((row) => row.id === 'chester-market');
  const market = buildMarket(root, colliders, marketRow, settings);
  root.add(market.door.group);
  const walkIns=[];
  STORES.filter(row=>row!==marketRow).forEach(row=>{
    // Second Spin now uses the canonical downtown room and its actual counter;
    // the street facade must not advertise a competing same-scene door.
    const shop=row.id==='second-spin'?null:buildChesterWalkInShop(root,colliders,row,{settings,plaque});
    if(shop){root.add(shop.door.group);walkIns.push(shop);}
    else store(root,colliders,row);
  });
  const shopFrontage=buildChesterShopFrontage(root);
  // A shop's physical door and counter own the action now. The Market keeps its
  // existing checkout across both connected Chester frames.
  const anchors=NEIGHBORHOOD_ANCHORS.filter(anchor=>!['records','diner','hardware'].includes(anchor.id))
    .map(anchor=>anchor.id==='market'?MARKET.checkout:anchor);
  const chesterFuelBay=buildChesterFuelBay(root,colliders);
  const streetballCourt = buildStreetballCourt(root, CHESTER_COURT);
  colliders.push(...streetballCourt.colliders);
  playArea(root);
  streetDressing(root,colliders);
  const architectureResidential=buildChesterResidentialArchitecture({
    roads:[...STREETS,...downtown.roads,...stateParkLink.roads],keepClear:colliders,settings,
  });
  root.add(architectureResidential.root);
  colliders.push(...architectureResidential.colliders);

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
  const outbound=buildChesterOutboundApproach({town:true,roadMat});
  root.add(outbound.root);colliders.push(...outbound.colliders);
  const exitPaint = new THREE.MeshBasicMaterial({ color:'#deb456', toneMapped:false });
  for(const side of [-1,1]) {
    root.add(box(TOWN_EXIT.to.x - TOWN_EXIT.from.x,.012,.105,exitPaint,
      [(TOWN_EXIT.from.x + TOWN_EXIT.to.x) / 2,.071,TOWN_EXIT.from.z + side*.145]));
  }
  const bypassClearings=[CHESTER_BYPASS_CLEARING,CHESTER_WASH_CLEARING,SC72_LIMITS];
  const rural=buildChesterRuralApproach(roadMat,{clearings:[...bypassClearings,...eastChester.clearings]});
  const bypass=buildChesterBypass(roadMat,{mobile:!!settings.mobile||settings.detail==='low'});
  root.add(bypass.root);
  colliders.push(...bypass.colliders);
  const washEntrance=bypass.landmarks.find(spot=>spot.id==='palmetto-wash')?.entrance;
  const carWash=makeChesterWashStation(bypass.root,washEntrance,{mobile:!!settings.mobile||settings.detail==='low'});
  const bypassMotors=bypass.landmarks.find(spot=>spot.id==='chester-motors-yard')?.entrance;
  const bypassKicks=bypass.landmarks.find(spot=>spot.id==='chester-kicks')?.entrance;
  root.add(rural.root);
  const hudsonSaluda=planChesterHudsonSaluda();
  const streetLinks=buildChesterConnectedStreets({roadMat,roads:[...STREETS,...downtown.roads,...stateParkLink.roads,...bypass.roads],colliders,hudsonReturnCut:hudsonSaluda.returnCut});
  root.add(streetLinks.root);
  const outerWalk=buildChesterOuterWalk();
  root.add(outerWalk.root);
  const churchEastWalk=buildChesterChurchEastWalk();
  root.add(churchEastWalk.root);
  mountChesterChurchGadsdenCrossings({churchEastRoot:churchEastWalk.root,downtownRoot:downtownFinish.root,southExtension:hudsonSaluda.southExtension});
  mountChesterHudsonSaluda({churchEastRoot:churchEastWalk.root,downtownRoot:downtownFinish.root,plan:hudsonSaluda});
   const courthouseWalk=planChesterCourthouseWalk({roads:downtown.roads,hudson:hudsonSaluda,sites:downtownFinish.sites});
   mountChesterCourthouseWalk({churchEastRoot:churchEastWalk.root,downtownRoot:downtownFinish.root,plan:courthouseWalk});
  const sc72=buildChesterSc72(roadMat,{mobile:!!settings.mobile||settings.detail==='low'});
  root.add(sc72.root);colliders.push(...sc72.colliders);
  const lowrys=buildLowrysApproach(roadMat,{mobile:!!settings.mobile||settings.detail==='low'});
  root.add(lowrys.root);colliders.push(...lowrys.colliders);
  const walnut=buildWalnutRailroad({mobile:!!settings.mobile||settings.detail==='low'});
  root.add(walnut.root);
  colliders.push(...walnut.colliders);
  const architectureBypass=buildChesterArchitectureBypass(roadMat,{
    mobile:!!settings.mobile||settings.detail==='low',colliders:[...colliders,...rural.colliders],
    grounds:[...bypass.grounds,...rural.grounds,...outbound.grounds,...sc72.grounds,...streetLinks.grounds],
  });
  root.add(architectureBypass.root);
  colliders.push(...architectureBypass.colliders);
  const exit65=buildExit65Preview(roadMat,{mobile:settings.mobile});
  root.add(exit65.root);
  colliders.push(...rural.colliders);
  // Prevent the background city layer from putting enlarged urban blocks or
  // raised terrain through the separately authored rural approach.
  const ruralClearings=CHESTER_SC9_POINTS.slice(1).map((b,i)=>{
    const a=CHESTER_SC9_POINTS[i];
    return {minX:Math.max(238,a.x-8),maxX:b.x+8,minZ:Math.min(a.z,b.z)-76,maxZ:Math.max(a.z,b.z)+76};
  }).filter(row=>row.minX<row.maxX);
  // Town gets a local roadside blade. The interstate gantry belongs at Exit 65.
  const exitLabel = 'SC-9 EAST\nLANCASTER HWY ↑';
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(2.9,1.06),
    readableSignMaterial(exitLabel,{width:512,height:192}));
  exitSign.position.set(TOWN_EXIT.signX,2.47,TOWN_EXIT.from.z+8.4);
  exitSign.rotation.y=-Math.PI/2;
  exitSign.name='sign-sc9-east';exitSign.userData.tggSignText=exitLabel;
  root.add(exitSign,box(.13,2.02,.13,BUS_STOP_POLE,[TOWN_EXIT.signX+.05,1.01,TOWN_EXIT.from.z+8.4]));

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

  const streetSigns=buildChesterStreetSigns();
  root.add(streetSigns.root);

  const localTraffic = buildChesterTraffic(root);
  const sidewalkLife = buildChesterSidewalkLife({settings});
  root.add(sidewalkLife.root);
  for(const posed of sidewalkLife.parkedCars){
    const {x,z,heading,halfWidth,halfLength}=posed;
    const w=Math.abs(Math.cos(heading))*halfWidth+Math.abs(Math.sin(heading))*halfLength;
    const d=Math.abs(Math.sin(heading))*halfWidth+Math.abs(Math.cos(heading))*halfLength;
    if(Number.isFinite(w)&&Number.isFinite(d))
      colliders.push({minX:x-w,maxX:x+w,minZ:z-d,maxZ:z+d,minY:0,maxY:1.94,tag:posed.id});
  }
  colliders.push(...eastChester.colliders);
  const operaApproach=buildOperaExteriorApproach({roads:[...STREETS,...downtown.roads,...stateParkLink.roads,...bypass.roads,...streetLinks.roads,...eastChester.roads,...lowrys.roads,...sc72.roads],colliders});
  root.add(operaApproach.root);
  const coverPanels = [
    streetSigns.chartCover,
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
      clearStreetBounds: true,
      censusRail: true, // Official centerlines are context only, outside protected gameplay clearings.
      flattenWorld: [exit65PreviewClearing(),...ruralClearings,...bypassClearings,...architectureBypass.clearings,...streetLinks.clearings,...lowrys.clearings,...walnut.clearings,...eastChester.clearings,CHESTER_PARK_CLEARING,CHESTER_DOWNTOWN_BOUNDS, { minX:-167,maxX:-153,minZ:-63,maxZ:13 }, { minX: CHESTER_BLOCK.west-4, maxX: TOWN_EXIT.to.x+4, minZ: CHESTER_BLOCK.north-2, maxZ: CHESTER_BLOCK.south+2 }],
      flatten: [{ x: 10, z: 84, r: 190 }],
      clearings: [exit65PreviewClearing(),...ruralClearings,...bypassClearings,...architectureBypass.clearings,...streetLinks.clearings,...lowrys.clearings,...walnut.clearings,...eastChester.clearings,CHESTER_PARK_CLEARING,CHESTER_DOWNTOWN_BOUNDS, { minX:-167,maxX:-153,minZ:-63,maxZ:13 }, { minX: CHESTER_BLOCK.west-16, maxX: TOWN_EXIT.to.x+22, minZ: CHESTER_BLOCK.north-18, maxZ: CHESTER_BLOCK.south+10 }],
    },
  });

  const sodium=mountSodiumLenses(root,['chester-street-lamp-heads','chester-loop-lamp-lenses','chester-downtown-architecture-lamp'],{
    practicals:[...(root.userData.chesterLampPositions||[]),
      ...architectureDowntown.plan.lamps.map(p=>({x:p.x,z:p.z,y:3.18}))],
    light:!settings.mobile&&settings.detail!=='low'&&settings.dynamicLights>1,
  });
  const grounds = [
    ...(includeStackhouse?[garageConcreteGround(-CHESTER_HOUSE_SETBACK)]:streetGrounds),
    { minX: CHESTER_BLOCK.west-6, maxX: CHESTER_BLOCK.east+2, minZ: CHESTER_BLOCK.north-4, maxZ: CHESTER_BLOCK.south+2, top: 0, y: 0, tag: 'ground' },
    { minX: TOWN_EXIT.from.x, maxX: TOWN_EXIT.to.x, minZ: 6, maxZ: 18, top: 0.06, y: 0.06, tag: 'sc9-exit' },
    ...(includeStackhouse?[
      {minX:-8.3,maxX:-2.9,minZ:6.6-CHESTER_HOUSE_SETBACK,maxZ:12.6-CHESTER_HOUSE_SETBACK,top:.075,y:.075,tag:'driveway'},
      {minX:-9.2,maxX:9.2,minZ:6.6-CHESTER_HOUSE_SETBACK,maxZ:8.6-CHESTER_HOUSE_SETBACK,top:.08,y:.08,tag:'porch'},
    ]:[]),
    ...[...FAMILY_FRONT_PAVING,FRONT_SIDE_PATH].map(p=>({minX:p.x-p.w/2,maxX:p.x+p.w/2,minZ:p.start,maxZ:p.end,top:p.top,y:p.top,tag:p.tag})),
  ];

  root.traverse(node => { if (node.isMesh && node.material === roadMat) tileTravelRoad(node); });

  return {
    root,
    roads: [roadMat],
    colliders,
    npcs,
    geo,
    spawn: familyToChester({...FAMILY_PORCH_EXIT,heading:Math.PI}),
    freeRoamSpawn: familyToChester({...FAMILY_PORCH_EXIT,heading:Math.PI}),
    familyPlotOffsetZ:-CHESTER_HOUSE_SETBACK,
    // The east bound reaches past the SC-9 crossing point, so the car and the
    // walker can leave the block instead of meeting a wall at the last house.
    bounds: { minX: CHESTER_DOWNTOWN_BOUNDS.minX, maxX: TOWN_EXIT.triggerX+18, minZ: LOWRYS_SCOPE.minZ, maxZ: 210 },
    exitRoute: TOWN_EXIT,
    milestones:rural.milestones,
    eastChesterPlaces:eastChester.places,chesterKumlerDoor:eastChester.kumlerDoor,
    roadsideFood:[...(rural.roadsideFood||[]),...bypass.roadsideFood],
    chesterBypass:bypass,downtownShoppers,carWash,parkGate:stateParkLink.gate,
    walnutRailroad:walnut,
    chesterHeritage:{places:[{
      id:'aaron-burr-rock',...CHESTER_BURR_ROCK.approach,radius:CHESTER_BURR_ROCK.radius,
      action:'Read the Aaron Burr Rock marker',
      text:'Aaron Burr Rock · Local tradition says Burr stood on this stone while passing through Chester under guard. Chester marked the site in 1938.',
    },...heritage.places,...operaApproach.places]},
    chesterArchitecture:{residential:{lots:architectureResidential.lots.length,trees:architectureResidential.trees?.length},recordsDoor:CHESTER_RECORDS_DOOR,studioDoor:architectureDowntown.studioDoor,
      downtown:{storefronts:architectureDowntown.plan.rows.length,streetlamps:architectureDowntown.plan.lamps.length,parked:architectureDowntown.plan.parked.length},bypass:architectureBypass.stats},
    motorsYard:bypassMotors,chesterBarber:bypass.landmarks.find(spot=>spot.id==='chester-barbershop')?.entrance,
    stateParkTrail:statePark.trail,
    homeAnchors: anchors,
    chesterFuelBay,
    palmettoFuelBays:rural.palmettoFuelBays,
    streetballVenues: [CHESTER_COURT,...(bypassKicks?[{...bypassKicks,id:'chester-808-kicks',kind:'boutique',label:'808 Kicks'}]:[])],
    streetballCourtLife: streetballCourt.life,
    doors: [...(overhead?[market.door,overhead]:[market.door]),...walkIns.map(shop=>shop.door)],
    chesterShops: walkIns.map(shop=>shop.site),
    weatherExclusions: [market.roof,...walkIns.map(shop=>shop.roof),...eastChester.rooms],
    cameraRooms: [{ minX:MARKET.minX, maxX:MARKET.maxX, minZ:MARKET.minZ, maxZ:MARKET.maxZ, ceiling:3.04 },...walkIns.map(shop=>shop.room),...eastChester.rooms],
    grounds: [...eastChester.grounds,...grounds,market.floor,market.entryFloor,...walkIns.map(shop=>shop.floor), ...shopFrontage, ...statePark.grounds, ...outbound.grounds, ...rural.grounds, ...downtown.grounds, ...civic.grounds, ...heritage.grounds, ...streetballCourt.grounds, ...stateParkLink.grounds, ...bypass.grounds, ...annexPaving, ...streetLinks.grounds, ...outerWalk.grounds, ...churchEastWalk.grounds, ...sc72.grounds, ...lowrys.grounds, ...architectureBypass.grounds, ...architectureResidential.grounds],
    vanSpawn: { ...HOME_DRIVE_MARK },
    driveway: { ...HOME_DRIVE_MARK },
    neighbourhood: NEIGHBORHOOD,
    localTraffic,
    update(delta,context={}) {
      sodium.update(context.hour,context.vehicle||context.player);
      exit65.update(delta,context);
      bypass.update(delta,context);
      downtownShoppers.update(delta,context);
      carWash?.step(delta,{vehicle:context.vehicle,mesh:context.vehicleMesh});
    },
    sidewalkLife,
    setChartCover,
    map: {
      roads: [
        ...STREETS.map((row) => ({ from: row.from, to: row.to, width: row.width, label: row.name })),
        ...downtown.roads,
        MARKET.access,
        ...stateParkLink.roads,...bypass.roads,...streetLinks.roads,...eastChester.roads,...lowrys.roads,...sc72.roads,
        { from:STREETS[0].from, via:[STREETS[0].to,...CHESTER_SC9_POINTS.slice(0,-1)],
          to:CHESTER_SC9_POINTS.at(-1),width:SC9_WIDTH,label:'Main Street → SC‑9 East / Lancaster Highway' },
      ],
      buildings: [...sc72.buildings,
        ...houses.map((row) => ({ x: row.x, z: row.z, w: row.w, d: row.d, label: row.label })),
        ...STORES.filter((row) => row !== marketRow).map((row) => ({ x: row.x, z: row.z, w: row.w, d: row.d, label: row.label })),
        market.footprint,...eastChester.buildings,...lowrys.buildings,
        ...rural.buildings,...bypass.buildings,...civic.buildings,...heritage.buildings,...(architectureDowntown.buildings||[]),...architectureBypass.buildings,...architectureResidential.buildings,
        { x: PARK.x, z: PARK.z, w: PARK.w, d: PARK.d, label: PARK.label },
      ],
      zones: [
        ...anchors.map((row) => ({ x:row.x, z:row.z, r:row.radius, label:row.label })),
        ...walkIns.map(({site})=>({x:site.door.x,z:site.door.z,r:site.door.radius,label:site.title})),
        { x: CHESTER_COURT.x, z: CHESTER_COURT.z, r: CHESTER_COURT.radius, label: CHESTER_COURT.label },
        { x:lot.x, z:lot.z, r:3, label:lot.label },
        ...statePark.trail.filter(row=>row.id==='park-trailhead'||row.id==='park-lookout')
          .map(row=>({x:row.x,z:row.z,r:row.radius,label:row.label})),
        {x:chesterFuelBay.x,z:chesterFuelBay.z,r:3,label:chesterFuelBay.label},
        ...eastChester.zones,...stateParkLink.zones,...civic.zones,...heritage.zones,...operaApproach.zones,
        {x:WALNUT_CROSSING.x,z:WALNUT_CROSSING.z,r:3,label:'Walnut Street Railroad Crossing'},
        ...(architectureDowntown.studioDoor?[{...architectureDowntown.studioDoor,r:1.25,label:'Studio 808 · Chester Annex'}]:[]),
        ...bypass.landmarks.map(spot=>({...spot.entrance,r:spot.entrance.radius,label:spot.name})),
      ],
    },
  };
}
