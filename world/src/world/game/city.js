import {buildCharlotteTownPlaza,TOWN_PLAZA_WALK} from './charlotte-town-plaza.js';
import { buildCharlotteMyersFire, MYERS_FIRE_WALK } from './charlotte-myers-fire.js';
import { buildCharlotteMcDowellPost, MCDOWELL_POST_WALK } from './charlotte-mcdowell-post.js';
import { buildCharlotteImaginOn, IMAGINON_WALK } from './charlotte-imaginon.js';
import { buildUncCharlotteCampus } from './unc-charlotte-campus.js';
import { districtCornerCrossing } from './street-right-of-way.js';
/**
 * Midtown Meridian geometry.
 *
 * Roads, sidewalks, storefronts, landmarks, street furniture and the district
 * skyline, all built from primitives and canvas textures. Every solid object
 * also contributes a collider, so what the player sees is what stops the van.
 */
import { createMogulSignLayer } from './mogul-signs.js';
import * as THREE from 'three';
import { buildMeridianDriveThru } from './roadside-food.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, material, objectiveRing, signBoard } from './meshes.js';
import { WEST_END_COURT, TGG_BOUTIQUE, buildStreetballCourt, buildStreetballBoutique } from './streetball-venues.js';
import { buildCrownExterior } from './crown-venue.js';
import { createRooftops } from './rooftop-kit.js';
import { buildStudioRow2026 } from './street-2026.js';
import {
  pbr as streetPbr,
  streetTree as kitStreetTree,
  parkedCar as kitParkedCar,
  bench as kitBench,
  cylinder,
  glass as kitGlass,
  glow as kitGlow,
  groundPool as kitGroundPool,
} from './street-kit.js';
import { buildStudioRowFrontage, STUDIO_ROW_FRONTAGE } from './studio-row.js';
import { chainForQuality } from './asset-loader.js';
import { createCrowd } from './crowd-figures.js';
import { planEventDressing } from './district-events.js';
import { streetLifeAt } from '../street-life.js';
import { attachRealPlace } from '../geo/district.js';
import { nightFactor } from '../lighting.js';
import { skyPalette } from './sky-presentation.js';
import { buildStreetLifeLayer } from './street-life-layer.js';
import { buildStreetDetail } from './world-detail.js';
import { buildStreetFurniture, subtractRectHoles } from './street-furniture.js';
import { applyReality, pbrMaterial } from '../reality/index.js';
import { mountNextgenSceneDressing, studioRowDressing } from './nextgen-scene-dressing.js';
import { UPTOWN_CLUBS } from '../uptown-club-catalog.js';
import { buildUptownPlaza } from './uptown-arena.js';
/**
 * Shared surface materials.
 *
 * Every prop used to call `material()` for itself, so a row of identical bins,
 * bollards or lamp arms produced one MeshStandardMaterial each. Three allocates
 * a shader program per material *variant*, and the renderer cannot batch across
 * them, which is most of how this district reached 1,199 meshes with 975 unique
 * materials and only 1.23 meshes per material.
 *
 * Keyed on every parameter that changes the compiled shader or the final pixel:
 * colour plus sorted options, with textures and colours identified by uuid. If a
 * value is not serialisable (a callback, an unknown object) the material is not
 * cached rather than guessed at, so nothing silently shares a texture it should
 * not.
 */
/**
 * Distance LOD for street-level detail.
 *
 * Measured fact behind this: after the material cache, this district is 1,199
 * meshes over 807 materials, but the buildings are already merged into nine
 * atlas meshes of twelve triangles each. A per-building LOD would therefore add
 * draw calls without removing a single triangle, so it is deliberately not
 * built. What *is* worth culling at range is the facade micro-detail added in
 * 8618aec -- plinths, downpipes and their siblings -- which is invisible past a
 * few dozen metres and costs draws everywhere.
 *
 * Three tiers, distance driven, with a hysteresis band so a camera hovering on
 * a threshold cannot strobe the scene. Nothing is disposed on a swap: the
 * geometry is shared and only `visible` changes, so a tier can never free a
 * buffer that is still referenced.
 */
export const DETAIL_LOD_DISTANCES = Object.freeze([0, 40, 85]);

/** Level for a distance, given the current level and a hysteresis band. */
export function detailLodLevelFor(distance, current = 0, { distances = DETAIL_LOD_DISTANCES, band = 6 } = {}) {
  const d = Math.max(0, Number(distance) || 0);
  let level = Math.max(0, Math.min(distances.length - 1, current | 0));
  // Outward: only when the distance clears the next threshold by the band.
  while (level + 1 < distances.length && d > distances[level + 1] + band) level += 1;
  // Inward: only when it is inside the current threshold by the band.
  while (level > 0 && d < distances[level] - band) level -= 1;
  return level;
}

/**
 * A detail LOD group. `tier` on a mesh decides how far it survives:
 * 'fine' (downpipes, plinth caps) goes at level 1, anything else tagged at
 * level 2. Untagged meshes are never touched.
 */
export function createDetailLod({ meshes = [], distances = DETAIL_LOD_DISTANCES, band = 6 } = {}) {
  const tagged = meshes.filter((mesh) => mesh && mesh.isMesh);
  const state = { level: 0, level2: 0, hidden: 0, distances, band, meshes: tagged };
  function apply(level) {
    state.level = level;
    state.level2 = level >= 2 ? 1 : 0;
    let hidden = 0;
    tagged.forEach((mesh) => {
      const tier = mesh.userData?.detailLod || 'coarse';
      const visible = level === 0 || (level === 1 && tier !== 'fine');
      mesh.visible = visible;
      if (!visible) hidden += 1;
    });
    state.hidden = hidden;
    return state;
  }
  apply(0);
  return {
    state,
    /** Advance by camera distance. Returns the state after the swap. */
    update(distance) {
      const next = detailLodLevelFor(distance, state.level, { distances, band });
      if (next !== state.level) apply(next);
      return state;
    },
    levelFor(distance) {
      return detailLodLevelFor(distance, state.level, { distances, band });
    },
  };
}

const cityMaterials = new Map();
function sharedMaterialKey(color, options) {
  const parts = [String(color)];
  const entries = Object.entries(options).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [key, value] of entries) {
    if (value === undefined) continue;
    if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
      parts.push(`${key}=${value}`);
    } else if (value?.isTexture || value?.isColor) {
      parts.push(`${key}=${value.uuid}`);
    } else {
      return null;
    }
  }
  return parts.join('|');
}
export function sharedMaterial(color, options = {}) {
  const key = sharedMaterialKey(color, options);
  if (!key) return material(color, options);
  const hit = cityMaterials.get(key);
  if (hit) return hit;
  const created = material(color, options);
  created.userData = { ...(created.userData || {}), shared: true };
  cityMaterials.set(key, created);
  return created;
}

/** Exposed so tests can assert the cache actually forms and stays bounded. */
export function sharedMaterialStats() {
  return { count: cityMaterials.size, keys: [...cityMaterials.keys()] };
}

import {
  buildFacadeBatches,
  buildShopfrontBatch,
  createLightPoolTexture,
  createSignStudio,
  WALL_STYLES,
} from './midtown-art.js';
import {
  DISTRICT_BOUNDS,
  DISTRICT_FREE_ROAM_SPAWN,
  DISTRICT_LANDMARKS,
  FORECOURT_LINKS,
  PAVEMENT_LINKS,
  DISTRICT_ROADS,
  DISTRICT_SPAWN,
  DISTRICT_TRIGGERS,
  ARCADE_BACK_X,
  ARCADE_BAY_TARGET,
  ARCADE_INNER_X,
  ARCADE_RUNS,
  DISTRICT_VAN_SPAWN,
  INTERSECTIONS,
  NEON_SIGNS,
  PARKED_CARS,
  PED_ROUTES,
  SIDEWALK_WIDTH,
  TRAFFIC_LANES,
  pointInCollider,
} from '../data/district.js';
import { MIDTOWN_DISTRICT, planDistrict } from '../data/district-config.js';

import { buildNavigationGraph, navStats } from './nav-graph.js';
import { venueFrontageRoutes } from './pedestrian-routes.js';

const hash = (n) => {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Skyline billboards on the landmarks the gateway can actually see. */
export const ROOF_BILLBOARDS = {
  'crown-heights': { title: 'CROWN HEIGHTS', sub: 'MIDTOWN NEVER SLEEPS', color: '#8fb6ff', width: 18, height: 4.6 },
  'the-current': { title: '91.7 THE CURRENT', sub: 'MERIDIAN RADIO · LIVE', color: '#7cf6c9', width: 14, height: 3.6 },
  'east-tower': { title: 'EAST END', sub: 'OFFICES · RETAIL · NIGHT', color: '#f0a35e', width: 13, height: 3.4 },
  harborline: { title: 'HARBORLINE', sub: 'PIER ROOMS · VENUE GROUP', color: '#d9a24a', width: 14, height: 3.6 },
};

/** The panel hangs this far beyond the north wall, and this high above the roof. */
const BILLBOARD_SETBACK = 0.7;
const BILLBOARD_LIFT = 4.2;

/**
 * World-space box a roof billboard occupies, frames and posts included.
 *
 * Exported so the rooftop layer's tests can prove roof plant never reaches it
 * with the same numbers the façade placement uses. The board is built outside the
 * footprint on the north face; roof plant is kept inside the footprint, so the
 * two can only meet if one of these constants is changed to put the board over
 * the roof.
 */
export function roofBillboardBox(building) {
  const board = building && ROOF_BILLBOARDS[building.id];
  if (!board) return null;
  const north = building.z - building.d / 2;
  return {
    min: {
      x: building.x - board.width / 2 - 0.3,
      y: building.height + BILLBOARD_LIFT - board.height / 2 - 1.5,
      z: north - BILLBOARD_SETBACK - 0.3,
    },
    max: {
      x: building.x + board.width / 2 + 0.3,
      y: building.height + BILLBOARD_LIFT + board.height / 2 + 0.4,
      z: north - BILLBOARD_SETBACK + 0.15,
    },
  };
}

let asphaltSurface = null;
function asphaltMap() {
  if (asphaltSurface) return asphaltSurface;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9aa0a7';
  ctx.fillRect(0, 0, 256, 256);
  // Aggregate speckle.
  for (let i = 0; i < 2600; i += 1) {
    const x = hash(i * 1.37) * 256;
    const y = hash(i * 7.71 + 2.1) * 256;
    const tone = hash(i * 3.11 + 5.7);
    ctx.fillStyle = tone > 0.55 ? 'rgba(235,238,242,0.1)' : 'rgba(18,20,24,0.14)';
    ctx.fillRect(x, y, 1 + tone * 2, 1 + tone * 2);
  }
  // Repaired patches.
  for (let i = 0; i < 7; i += 1) {
    ctx.fillStyle = 'rgba(30,33,38,0.18)';
    ctx.beginPath();
    ctx.ellipse(hash(i * 13.3) * 220, hash(i * 21.7 + 4) * 220, 18 + hash(i) * 26, 10 + hash(i + 2) * 16, hash(i + 9) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tar seams.
  ctx.strokeStyle = 'rgba(22,24,28,0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const x = hash(i * 31.1) * 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 32) ctx.lineTo(x + (hash(i * 7 + y) - 0.5) * 22, y);
    ctx.stroke();
  }
  asphaltSurface = new THREE.CanvasTexture(canvas);
  asphaltSurface.colorSpace = THREE.SRGBColorSpace;
  asphaltSurface.wrapS = THREE.RepeatWrapping;
  asphaltSurface.wrapT = THREE.RepeatWrapping;
  asphaltSurface.anisotropy = 4;
  return asphaltSurface;
}

/**
 * One material per tiling variant. The road is the largest surface on screen
 * from the driver's seat, so it gets the real CC0 asphalt set (base colour,
 * normal, roughness, AO) instead of the flat canvas speckle the district used
 * to paint over. `repeat` is in 8 m tiles: aggregate and tar seams read at
 * walking pace without turning into visible wallpaper from the van.
 */
/**
 * Ground layering — the only legal heights for a horizontal surface.
 *
 * Every one of these used to be 0.01 or 0.035: the 460 m base plane, all seven
 * carriageway rectangles (which overlap each other at every junction) and the
 * lane paint sat within 25 mm of one another. A 24-bit depth buffer resolves
 * about 6 mm at 100 m and 13 mm at 150 m, so the whole road network shimmered
 * as the camera moved and every intersection looked torn.
 *
 * The layers below are 40 mm apart, each one is a real surface (road below the
 * kerb, paint on the road), and nothing in this file may invent another one.
 */
const GROUND_Y = 0;
const ROAD_Y = 0.04;
const PAINT_Y = 0.055;
const FOOTWAY_Y = 0.22;
const PAD_Y = 0.25;
const KERB_TOP = 0.24;
const KERB_WIDTH = 0.32;
const FOOTWAY_WIDTH = 4.5;
const ROAD_TILE = 8;
const PAVING_TILE = 2.4;

const ROADS_X = DISTRICT_ROADS.filter((road) => road.axis === 'x');
const ROADS_Z = DISTRICT_ROADS.filter((road) => road.axis === 'z');
const NET_MIN_X = Math.min(...ROADS_X.map((road) => road.x - road.w / 2));
const NET_MAX_X = Math.max(...ROADS_X.map((road) => road.x + road.w / 2));

/**
 * One material for every carriageway, one for the base ground, one for every
 * slab of paving.
 *
 * Tiling is baked into the geometry in world space (`worldUv`) instead of being
 * stored on the texture, so the repeats always line up: the old per-plane
 * `repeat` rounding gave a 460 m plane 58 tiles of 7.93 m and its neighbours a
 * different tile size, which is what drew the hard seam at the plane joins.
 */
let carriagewaySurface = null;
function carriagewayMaterial() {
  if (carriagewaySurface) return carriagewaySurface;
  carriagewaySurface = streetPbr('asphalt', [1, 1], {
    color: '#616974',
    roughness: 0.74,
    metalness: 0.08,
    anisotropy: 8,
    normalScale: 0.65,
    aoIntensity: 0.55,
  });
  // A little environment response is what makes tarmac read as slightly damp
  // rather than as matte cardboard under the neon.
  carriagewaySurface.envMapIntensity = 0.65;
  carriagewaySurface.userData.roadSurface = true;
  return carriagewaySurface;
}

let groundSurface = null;
function groundMaterial() {
  if (groundSurface) return groundSurface;
  groundSurface = streetPbr('asphalt', [1, 1], {
    color: '#525a64',
    roughness: 0.8,
    metalness: 0.06,
    anisotropy: 8,
    normalScale: 0.65,
    aoIntensity: 0.55,
  });
  groundSurface.envMapIntensity = 0.5;
  groundSurface.userData.roadSurface = true;
  // Sits 40 mm under every carriageway. The offset states the order instead of
  // leaving it to whatever the depth buffer rounds to at the district's far end.
  groundSurface.polygonOffset = true;
  groundSurface.polygonOffsetFactor = 1;
  groundSurface.polygonOffsetUnits = 1;
  return groundSurface;
}

/**
 * 600 mm paving slabs, drawn once into a canvas.
 *
 * The footway used to sample a plain concrete pour, exactly like the building
 * aprons beside it, so from the walking and driving cameras the two merged into
 * one wide beige strip with no edge and no scale. A slab grid fixes both: the
 * joints give the eye a size reference at 1.6 m eye height, and the grid stops
 * the footway reading as the same surface as the apron.
 *
 * One 2.4 m tile holds 4 x 4 slabs, so a 600 mm joint pitch. Each slab gets a
 * small deterministic tone shift and a lighter top edge so the grid survives
 * the night lighting without a normal map.
 */
let pavingTexture = null;
function pavingSlabTexture() {
  if (pavingTexture) return pavingTexture;
  if (typeof document === 'undefined') return null;
  const size = 512;
  const cells = 4;
  const step = size / cells;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;
  // Night tone matters more than daylight tone.
  //
  // The first version of this map used #b9b4a7 slabs (168-194 per channel).
  // Multiplied by a white material and lifted by the environment probe, that
  // put the footway at roughly 0.72 sRGB against the asphalt's 0.32 -- about
  // 5.7x in linear light -- so at 19:30 the pavement rendered as the brightest
  // object on screen, brighter than lit windows. A stone footway is lighter
  // than asphalt, but nothing like that. The grid now carries the read through
  // joint *contrast* instead of brightness, which survives the night curve.
  context.fillStyle = '#5e6266';
  context.fillRect(0, 0, size, size);
  for (let row = 0; row < cells; row += 1) {
    for (let column = 0; column < cells; column += 1) {
      const tone = 88 + Math.round(hash(row * 7 + column * 13) * 16);
      const x = column * step;
      const y = row * step;
      // A slight blue-cool cast: night concrete under sodium light reads grey,
      // not beige, and the warm cast was half of why it looked like daylight.
      const shade = `rgb(${tone}, ${tone + 2}, ${tone + 6})`;
      context.fillStyle = shade;
      context.fillRect(x + 1, y + 1, step - 2, step - 2);
      // A 2 px lighter lip along the top-left of every slab: the bevel that the
      // eye reads as a chamfer when the sun is low. Kept subtle -- at 0.18 alpha
      // on a bright slab it was the single most blown-out pixel band on screen.
      context.fillStyle = 'rgba(226, 232, 238, 0.09)';
      context.fillRect(x + 1, y + 1, step - 2, 2);
      context.fillRect(x + 1, y + 1, 2, step - 2);
      // Aggregate speckle, so the surface still holds up close.
      context.fillStyle = 'rgba(28, 30, 34, 0.16)';
      for (let grain = 0; grain < 46; grain += 1) {
        const gx = x + 3 + hash(row * 31 + column * 17 + grain) * (step - 8);
        const gy = y + 3 + hash(row * 53 + column * 29 + grain * 3) * (step - 8);
        context.fillRect(gx, gy, 2, 2);
      }
    }
  }
  // Joints last, so nothing paints over them. The joint is the darkest thing
  // on the footway: that contrast is what makes a 600 mm grid readable at 1.6 m
  // without turning the slabs themselves into light sources.
  context.strokeStyle = '#34383c';
  context.lineWidth = 4;
  for (let i = 0; i <= cells; i += 1) {
    const at = i * step;
    context.beginPath();
    context.moveTo(at, 0);
    context.lineTo(at, size);
    context.moveTo(0, at);
    context.lineTo(size, at);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  pavingTexture = texture;
  return pavingTexture;
}

let pavingSurface = null;
function pavingMaterial() {
  if (pavingSurface) return pavingSurface;
  const map = pavingSlabTexture();
  pavingSurface = pbrMaterial('concrete', { color: 0xb4b8bc, roughness: 0.95, metalness: 0.02, map });
  pavingSurface.envMapIntensity = 0.3;
  if (map) pavingSurface.userData.pavingMap = true;
  // Pavement always wins against the ground slab it is embedded in.
  pavingSurface.polygonOffset = true;
  pavingSurface.polygonOffsetFactor = -1;
  pavingSurface.polygonOffsetUnits = -1;
  return pavingSurface;
}

/**
 * Building aprons: the same concrete as before, but deliberately *not* the
 * footway. A coarse pour with a warm cast and a 4.8 m tile, so a forecourt
 * reads as a different material from the sidewalk in front of it.
 */
let apronSurface = null;
function apronMaterial() {
  if (apronSurface) return apronSurface;
  apronSurface = streetPbr('concrete', [1, 1], {
    color: '#7b756a',
    roughness: 0.95,
    metalness: 0.02,
    anisotropy: 4,
  });
  apronSurface.polygonOffset = true;
  apronSurface.polygonOffsetFactor = -1;
  apronSurface.polygonOffsetUnits = -1;
  return apronSurface;
}

/**
 * Kerb stone.
 *
 * This was '#6a6e74' — five points of luminance from the asphalt beside it, so
 * the 24 cm edge was modelled and invisible. Granite kerbs are light: they are
 * the brightest line on a night street, which is exactly what makes the road
 * edge read from a car.
 */
let kerbSurface = null;
function kerbMaterial() {
  if (kerbSurface) return kerbSurface;
  kerbSurface = sharedMaterial('#b3ac9d', { roughness: 0.68, metalness: 0.05 });
  kerbSurface.userData.kerbStone = true;
  return kerbSurface;
}

/** The gutter channel: darker, wetter asphalt inside the kerb line. */
let gutterSurface = null;
function gutterMaterial() {
  if (gutterSurface) return gutterSurface;
  gutterSurface = sharedMaterial('#3c424a', { roughness: 0.5, metalness: 0.12 });
  gutterSurface.userData.roadSurface = true;
  return gutterSurface;
}

/** Tactile paving at a dropped kerb: the mustard blister pad. */
let tactileSurface = null;
function tactileMaterial() {
  if (tactileSurface) return tactileSurface;
  tactileSurface = sharedMaterial('#b8923f', { roughness: 0.82, metalness: 0.04 });
  tactileSurface.userData.tactile = true;
  return tactileSurface;
}

/** World-space UVs, so neighbouring geometry tiles continuously with no seam. */
function worldUv(geometry, tile) {
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, position.getX(i) / tile, position.getZ(i) / tile);
  }
  uv.needsUpdate = true;
  return geometry;
}

function slabGeometry(width, depth, x, z, y, tile = ROAD_TILE) {
  const geometry = new THREE.PlaneGeometry(width, depth);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x, y, z);
  return worldUv(geometry, tile);
}

/** Merge coplanar rectangles into one mesh: one draw call, no overlap, no fight. */
function mergedSlab(rects, y, tile, surface, name) {
  const geometries = rects.map((rect) => slabGeometry(rect.w, rect.d, rect.x, rect.z, y, tile));
  const merged = mergeGeometries(geometries, false);
  geometries.forEach((geometry) => geometry.dispose());
  const mesh = new THREE.Mesh(merged, surface);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * A paving slab with world-space UVs on every face.
 *
 * Box UVs are 0…1 per face, so the old slabs stretched one 2.4 m tile over a
 * 280 m footway. Here the top face samples `(x, z) / 2.4` and the sides sample
 * the two axes they actually span, which also means every slab can share one
 * material and merge into a single batch.
 */
function pavedSlab(width, depth, x, z, { top = FOOTWAY_Y, surface = null, tile = PAVING_TILE } = {}) {
  const height = top + 0.02;
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    const ax = Math.abs(normal.getX(i));
    const ay = Math.abs(normal.getY(i));
    const az = Math.abs(normal.getZ(i));
    const wx = position.getX(i) + x;
    const wy = position.getY(i) + top - 0.02 + height / 2;
    const wz = position.getZ(i) + z;
    if (ay >= ax && ay >= az) uv.setXY(i, wx / tile, wz / tile);
    else if (ax >= az) uv.setXY(i, wz / tile, wy / tile);
    else uv.setXY(i, wx / tile, wy / tile);
  }
  geometry.translate(x, top - 0.02 + height / 2, z);
  const slab = new THREE.Mesh(geometry, surface || pavingMaterial());
  slab.receiveShadow = true;
  return slab;
}

function sidewalk(width, depth, x, z, options = {}) {
  return pavedSlab(width, depth, x, z, options);
}

/** A footway run: paving at the standard walking height. */
function pavementRun(width, depth, x, z) {
  return pavedSlab(width, depth, x, z);
}

function roadDecal(width, length, x, z, { color = '#d8d2bf', opacity = 0.75, y = PAINT_Y } = {}) {
  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  mark.rotation.x = -Math.PI / 2;
  mark.position.set(x, y, z);
  return mark;
}

/**
 * The carriageway network, partitioned so no two asphalt rectangles overlap.
 *
 * The data describes intersections as overlapping rectangles, which is exactly
 * how the seven planes were drawn before: the avenue, four cross streets and
 * two side streets all in the same 40 mm of space. Cross streets own their full
 * width; the avenue and side streets are cut into the gaps between them. The
 * joint is therefore a butt seam on identical UVs — no double-drawn pixels.
 */
export function carriagewayRects() {
  const rects = ROADS_X.map((road) => ({ x: road.x, z: road.z, w: road.w, d: road.d }));
  const bands = ROADS_X
    .map((road) => [road.z - road.d / 2, road.z + road.d / 2])
    .sort((a, b) => a[0] - b[0]);
  ROADS_Z.forEach((road) => {
    let from = road.z - road.d / 2;
    const to = road.z + road.d / 2;
    bands.forEach(([bandStart, bandEnd]) => {
      const end = Math.min(bandStart, to);
      if (end - from > 0.01) rects.push({ x: road.x, z: (from + end) / 2, w: road.w, d: end - from });
      from = Math.max(from, bandEnd);
    });
    if (to - from > 0.01) rects.push({ x: road.x, z: (from + to) / 2, w: road.w, d: to - from });
  });
  return rects;
}

/**
 * Every footway slab in the district, generated from the road data.
 *
 * Cross streets own their full width and their corner squares; the avenue and
 * side-street footways are cut out of that footprint. No slab lies across a
 * carriageway (the old 280 m strips did, at every junction) and no two slabs
 * share a top face (the old corner squares were drawn twice).
 */
export function footwayRects() {
  const rects = [];
  const bands = ROADS_Z.map((road) => [road.x - road.w / 2, road.x + road.w / 2]).sort((a, b) => a[0] - b[0]);
  const crossSpans = [];
  let from = NET_MIN_X;
  bands.forEach(([bandStart, bandEnd]) => {
    if (bandStart > from) crossSpans.push([from, Math.min(bandStart, NET_MAX_X)]);
    from = Math.max(from, bandEnd);
  });
  if (NET_MAX_X > from) crossSpans.push([from, NET_MAX_X]);
  const kept = crossSpans.filter(([a, b]) => b - a > 0.01);
  ROADS_X.forEach((road) => {
    [-1, 1].forEach((side) => {
      const z = road.z + side * (road.d / 2 + FOOTWAY_WIDTH / 2);
      kept.forEach(([a, b]) => rects.push({ x: (a + b) / 2, z, w: b - a, d: FOOTWAY_WIDTH }));
    });
  });
  ROADS_Z.forEach((road) => {
    const blocks = ROADS_X.map((other) => [other.z - other.d / 2 - FOOTWAY_WIDTH, other.z + other.d / 2 + FOOTWAY_WIDTH]);
    const spans = cutSpans(road.z - road.d / 2, road.z + road.d / 2, blocks);
    [-1, 1].forEach((side) => {
      const x = road.x + side * (road.w / 2 + FOOTWAY_WIDTH / 2);
      spans.forEach(([a, b]) => rects.push({ x, z: (a + b) / 2, w: FOOTWAY_WIDTH, d: b - a }));
    });
  });
  return rects;
}

/** Kerb runs along every carriageway edge, cut at each junction mouth. */
export function kerbRects() {
  const rects = [];
  ROADS_Z.forEach((road) => {
    const gaps = ROADS_X.map((other) => [other.z - other.d / 2, other.z + other.d / 2]);
    const spans = cutSpans(road.z - road.d / 2, road.z + road.d / 2, gaps);
    [-1, 1].forEach((side) => {
      const x = road.x + side * (road.w / 2 + KERB_WIDTH / 2);
      spans.forEach(([a, b]) => rects.push({ x, z: (a + b) / 2, w: KERB_WIDTH, d: b - a }));
    });
  });
  ROADS_X.forEach((road) => {
    const gaps = ROADS_Z.map((other) => [other.x - other.w / 2, other.x + other.w / 2]);
    const spans = cutSpans(road.x - road.w / 2, road.x + road.w / 2, gaps);
    [-1, 1].forEach((side) => {
      const z = road.z + side * (road.d / 2 + KERB_WIDTH / 2);
      spans.forEach(([a, b]) => rects.push({ x: (a + b) / 2, z, w: b - a, d: KERB_WIDTH }));
    });
  });
  return rects;
}

/**
 * Gutter channels: a darker strip inside every kerb line.
 *
 * This is the missing line between tarmac and kerb stone. Without it the road
 * and the footway met with one tonal step and the whole edge disappeared; a wet
 * channel drawn 8 mm above the carriageway is what a real street has there, and
 * it survives the night lighting because it reflects the sky.
 */
export function gutterRects() {
  const rects = [];
  const WIDTH = 0.34;
  ROADS_Z.forEach((road) => {
    const gaps = ROADS_X.map((other) => [other.z - other.d / 2, other.z + other.d / 2]);
    const spans = cutSpans(road.z - road.d / 2, road.z + road.d / 2, gaps);
    [-1, 1].forEach((side) => {
      const x = road.x + side * (road.w / 2 - WIDTH / 2);
      spans.forEach(([a, b]) => rects.push({ x, z: (a + b) / 2, w: WIDTH, d: b - a }));
    });
  });
  ROADS_X.forEach((road) => {
    const gaps = ROADS_Z.map((other) => [other.x - other.w / 2, other.x + other.w / 2]);
    const spans = cutSpans(road.x - road.w / 2, road.x + road.w / 2, gaps);
    [-1, 1].forEach((side) => {
      const z = road.z + side * (road.d / 2 - WIDTH / 2);
      spans.forEach(([a, b]) => rects.push({ x: (a + b) / 2, z, w: b - a, d: WIDTH }));
    });
  });
  return rects;
}

/** Split [from, to] into the pieces left over after every gap is removed. */
function cutSpans(from, to, gaps) {
  const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
  const spans = [];
  let start = from;
  sorted.forEach(([gapStart, gapEnd]) => {
    if (gapStart > start) spans.push([start, Math.min(gapStart, to)]);
    start = Math.max(start, gapEnd);
  });
  if (to > start) spans.push([start, to]);
  return spans.filter(([a, b]) => b - a > 0.2);
}

/**
 * Batch coplanar road paint by colour/opacity. The lines keep their exact
 * transforms and material values; only the number of draw calls changes.
 * These are the most numerous objects in Midtown, so this is the cheap win
 * before touching buildings, NPCs or lights.
 */
export function mergeRoadPaint(meshes = []) {
  const batches = new Map();
  meshes.forEach((mesh) => {
    const color = mesh.material?.color?.getHexString?.() || 'ffffff';
    const key = `${color}:${mesh.material?.opacity ?? 1}`;
    if (!batches.has(key)) batches.set(key, { material: mesh.material, geometries: [] });
    mesh.updateMatrix();
    batches.get(key).geometries.push(mesh.geometry.clone().applyMatrix4(mesh.matrix));
    mesh.geometry.dispose();
  });
  return [...batches.values()].map(({ material: source, geometries }) => {
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((geometry) => geometry.dispose());
    return new THREE.Mesh(merged, source);
  });
}

const AWNING_SWATCHES = ['#b8563f', '#3f6b78', '#c9a24a', '#3f5f4a', '#5a3a55'];
const MERGEABLE_MATERIALS = new Set(['MeshStandardMaterial', 'MeshBasicMaterial', 'MeshLambertMaterial', 'MeshPhysicalMaterial']);

/**
 * Identity of a texture as the shader sees it. Two materials may only share a
 * merged mesh when every map is the *same* texture object with the same tiling:
 * the repeat lives on the texture, not on the geometry.
 */
function textureKey(texture) {
  if (!texture) return '';
  const repeat = texture.repeat || { x: 1, y: 1 };
  return `${texture.uuid}:${repeat.x}x${repeat.y}:${texture.channel ?? 0}`;
}

/**
 * Batch key for a material that can share one merged mesh.
 *
 * This is a value signature, not object identity: Phase 2 gave nearly every
 * surface its own textured PBR material, and refusing `mat.map` here made the
 * whole street unmergeable (822 meshes in one block). Equivalent materials —
 * same maps, same tiling, same response — are one draw call; the merged mesh
 * keeps the first material instance, so material-level animation still works.
 */
function staticBatchKey(mesh) {
  const mat = mesh.material;
  if (!mat || Array.isArray(mat) || mat.transparent) return null;
  if (!MERGEABLE_MATERIALS.has(mat.type) || mat.side !== THREE.FrontSide) return null;
  if (mat.alphaTest > 0) return null;
  return [
    mat.type,
    mat.color?.getHexString?.() || '',
    mat.roughness ?? '',
    mat.metalness ?? '',
    mat.emissive?.getHexString?.() ?? '',
    mat.emissiveIntensity ?? '',
    mat.envMapIntensity ?? '',
    mat.opacity ?? '',
    mat.normalScale ? `${mat.normalScale.x},${mat.normalScale.y}` : '',
    mat.aoMapIntensity ?? '',
    mat.clearcoat ?? '',
    mat.clearcoatRoughness ?? '',
    mat.toneMapped ? 1 : 0,
    mat.vertexColors ? 1 : 0,
    textureKey(mat.map),
    textureKey(mat.normalMap),
    textureKey(mat.roughnessMap),
    textureKey(mat.metalnessMap),
    textureKey(mat.aoMap),
    textureKey(mat.emissiveMap),
    mesh.castShadow ? 1 : 0,
    mesh.receiveShadow ? 1 : 0,
  ].join('|');
}

/**
 * Batch repeated static props by material signature and spatial chunk.
 *
 * Midtown is draw-call bound, and every trim, pole, wheel and rooftop unit was
 * its own draw call. Transforms are baked into cloned geometry, so placement is
 * unchanged. Batches are split by chunk so a merged mesh keeps a local bounding
 * box and still frustum-culls when its block is off screen. Anything with its
 * own texture (facades, storefronts, signs, sky), anything transparent, and
 * anything owned at runtime (roads for wetness, signal lenses, objective rings)
 * is left alone.
 */
export function mergeStaticProps(root, { skip = [], skipMaterials = new Set(), chunkSize = 260 } = {}) {
  const protectedNodes = new Set();
  skip.forEach((object) => object?.traverse?.((node) => protectedNodes.add(node)));

  const batches = new Map();
  root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isInstancedMesh || protectedNodes.has(mesh) || skipMaterials.has(mesh.material)) return;
    // Sign atlases are already batched per atlas and per producer; folding them
    // into the prop batch erases which call site drew each board.
    if (mesh.name?.startsWith('sign-batch')) return;
    const signature = staticBatchKey(mesh);
    if (!signature) return;
    mesh.updateWorldMatrix(true, false);
    const { elements } = mesh.matrixWorld;
    const key = `${signature}@${Math.floor(elements[12] / chunkSize)}:${Math.floor(elements[14] / chunkSize)}`;
    if (!batches.has(key)) batches.set(key, { material: mesh.material, meshes: [] });
    batches.get(key).meshes.push(mesh);
  });

  const merged = new THREE.Group();
  merged.name = 'static-props';
  batches.forEach(({ material: source, meshes }) => {
    if (meshes.length < 2) return;
    // Mixed indexed/non-indexed geometry would make mergeGeometries bail out
    // and leave every mesh unbatched, so normalise to non-indexed first: the
    // triangle count is unchanged and the batch actually forms.
    const geometries = meshes.map((mesh) => {
      mesh.updateWorldMatrix(true, false);
      const baked = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      if (!baked.index) return baked;
      const flat = baked.toNonIndexed();
      baked.dispose();
      return flat;
    });
    const geometry = mergeGeometries(geometries, false);
    if (!geometry) {
      geometries.forEach((entry) => entry.dispose());
      return;
    }
    geometries.forEach((entry) => entry.dispose());
    meshes.forEach((mesh) => mesh.removeFromParent());
    const batch = new THREE.Mesh(geometry, source);
    batch.name = 'static-batch';
    batch.castShadow = meshes[0].castShadow;
    batch.receiveShadow = meshes[0].receiveShadow;
    merged.add(batch);
  });
  root.add(merged);
}

function streetlight({ x, z, face = 0 }, withLight = false) {
  const group = new THREE.Group();
  const poleMat = sharedMaterial('#252b33', { metalness: 0.62, roughness: 0.38 });
  // Cast base, tapered 12-sided column, swan-neck arm and a real luminaire that
  // reads as hardware by day and as a lens at night.
  group.add(box(0.46, 0.16, 0.46, poleMat, [0, 0.08, 0]));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.17, 8.3, 12), poleMat);
  pole.position.y = 4.23;
  group.add(pole);
  group.add(box(0.34, 0.3, 0.34, poleMat, [0, 8.36, 0]));
  const arm = box(2.2, 0.1, 0.1, poleMat, [1.02, 8.44, 0]);
  arm.rotation.z = -0.06;
  group.add(arm);
  const housing = box(0.86, 0.16, 0.4, sharedMaterial('#1b2027', { metalness: 0.55, roughness: 0.42 }), [2.02, 8.3, 0]);
  group.add(housing);
  const lens = box(0.7, 0.05, 0.3, new THREE.MeshBasicMaterial({ color: '#ffe8c2', toneMapped: false }), [2.02, 8.21, 0]);
  group.add(lens);
  if (withLight) {
    const light = new THREE.PointLight('#ffd7a3', 130, 22, 2);
    light.position.set(2.0, 7.9, 0);
    group.add(light);
  }
  group.position.set(x, 0, z);
  group.rotation.y = face;
  return group;
}

function trafficSignal(x, z, rotation = 0, { axis = 'z', intersectionId = null } = {}) {
  const group = new THREE.Group();
  const poleMat = sharedMaterial('#1f242b', { metalness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.2, 8), poleMat);
  pole.position.y = 2.6;
  group.add(pole);
  const arm = box(4.6, 0.1, 0.1, poleMat, [2.3, 5.0, 0]);
  group.add(arm);
  const housing = box(0.32, 0.9, 0.3, sharedMaterial('#121417'), [4.2, 4.7, 0]);
  group.add(housing);
  // Lenses keep their own materials so the live phase can light the right one.
  const materials = {};
  [['red', '#ff5f4a', 0.3], ['amber', '#f0c94a', 0], ['green', '#7cf6c9', -0.3]].forEach(([key, color, offset]) => {
    const lensMaterial = new THREE.MeshBasicMaterial({ color });
    materials[key] = lensMaterial;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10), lensMaterial);
    lens.position.set(4.2, 4.7 + offset, 0.16);
    group.add(lens);
  });
  group.userData.trafficLight = { axis, intersectionId, materials };
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}

function bench(x, z, rotation = 0) {
  const group = new THREE.Group();
  const wood = sharedMaterial('#5c4433', { roughness: 0.9 });
  group.add(box(1.9, 0.1, 0.5, wood, [0, 0.48, 0]));
  group.add(box(1.9, 0.4, 0.08, wood, [0, 0.76, -0.22]));
  [-0.8, 0.8].forEach((bx) => group.add(box(0.08, 0.48, 0.46, sharedMaterial('#2a2d33', { metalness: 0.5 }), [bx, 0.24, 0])));
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}

function planter(x, z) {
  const group = new THREE.Group();
  group.add(box(1.5, 0.55, 1.5, sharedMaterial('#3b3f45', { roughness: 0.9 }), [0, 0.27, 0]));
  group.add(box(1.3, 0.12, 1.3, sharedMaterial('#241f1a'), [0, 0.56, 0]));
  const shrub = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 7), sharedMaterial('#2f4a34', { roughness: 0.95 }));
  shrub.position.y = 1.1;
  group.add(shrub);
  group.position.set(x, 0, z);
  return group;
}

function hydrant(x, z) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.72, 8), sharedMaterial('#a8392f', { roughness: 0.6 })));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), sharedMaterial('#c24a3c'));
  cap.position.y = 0.36;
  group.add(cap);
  group.position.set(x, 0.36, z);
  return group;
}

function busShelter(x, z, rotation = 0, signs = null) {
  const group = new THREE.Group();
  const frame = sharedMaterial('#2b3138', { metalness: 0.55, roughness: 0.4 });
  group.add(box(5.2, 0.14, 2.0, frame, [0, 2.6, 0]));
  group.add(box(0.12, 2.6, 0.12, frame, [-2.5, 1.3, 0.9]));
  group.add(box(0.12, 2.6, 0.12, frame, [2.5, 1.3, 0.9]));
  group.add(box(5.2, 2.4, 0.12, new THREE.MeshStandardMaterial({ color: '#7f9aa8', transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.5 }), [0, 1.3, -0.9]));
  group.add(box(4.6, 0.35, 0.4, sharedMaterial('#4b4038'), [0, 0.5, 0.4]));
  const panel = signs?.board('91.7 THE CURRENT', 'MERIDIAN TRANSIT · 8TH ST', { width: 3.6, height: 1.1, color: '#7cf6c9' });
  panel.position.set(0, 2.1, -0.82);
  group.add(panel);
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}

function landmarkDressing(landmark, signs) {
  const group = new THREE.Group();
  if (landmark.id === 'neon-room') {
    // The club frontage was a marquee floating over a black slab door. It is now
    // a glazed 30 m front: bulkhead, lit interior behind the glass, mullions,
    // fascia band, neon tubes, entrance vestibule and street furniture, so the
    // block reads as a venue from both approaches and at night.
    const stone = streetPbr('concrete', [8, 2], { color: '#6f6a63', roughness: 0.9, metalness: 0.05, anisotropy: 4 });
    const darkMetal = sharedMaterial('#20242a', { metalness: 0.72, roughness: 0.34 });
    const brass = sharedMaterial('#8a6a3c', { metalness: 0.85, roughness: 0.35, envMapIntensity: 1.2 });
    const neonPink = kitGlow('#ff5f8f');
    const neonWarm = kitGlow('#ffd0e2');

    // Bulkhead and glazing.
    group.add(box(30, 0.8, 0.55, stone, [0, 0.4, 0.28]));
    group.add(box(28.8, 3.1, 0.1, kitGlass({ color: '#8fb2c4', opacity: 0.14, envMapIntensity: 0.8 }), [0, 2.3, 0.34]));
    // Lit interior: a warm room with a bar, booths and standing silhouettes, so
    // the glass has something behind it instead of black.
    group.add(box(28.4, 2.9, 0.08, kitGlow('#4a1626'), [0, 2.3, 0.18]));
    group.add(box(24, 0.9, 0.08, kitGlow('#ffb27a'), [0, 1.05, 0.2]));
    for (let i = -5; i <= 5; i += 1) {
      group.add(box(0.5, 1.5, 0.1, sharedMaterial('#160d12', { roughness: 0.9 }), [i * 2.4, 1.7, 0.26]));
    }
    for (let i = -6; i <= 6; i += 1) {
      group.add(box(0.14, 3.3, 0.32, darkMetal, [i * 2.4, 2.1, 0.4]));
    }
    // Fascia band with a bulb run, then the marquee above it.
    group.add(box(30, 1.15, 0.62, darkMetal, [0, 5.6, 0.34]));
    for (let i = -14; i <= 14; i += 1) {
      group.add(box(0.16, 0.16, 0.1, neonWarm, [i * 1.0, 5.6, 0.66]));
    }
    const marquee = signs.board('THE NEON ROOM', 'LIVE · MIDNIGHT · 400 CAP', { width: 12, height: 3.4, color: '#ff8fb4', background: '#160d16', origin: 'landmark-marquee' });
    marquee.position.set(0, 7.6, 0.4);
    group.add(marquee);
    group.add(box(12.6, 0.18, 0.3, darkMetal, [0, 9.4, 0.42]));
    group.add(box(12.6, 0.18, 0.3, darkMetal, [0, 5.8, 0.42]));
    // Neon tubes along the marquee edge.
    [-1.8, 1.8].forEach((offset) => {
      const tube = box(12, 0.12, 0.12, neonPink, [0, 7.6 + offset, 0.48]);
      group.add(tube);
    });
    // Entrance canopy and its downlights.
    const canopy = box(9, 0.4, 3.2, sharedMaterial('#1b1219', { metalness: 0.45, roughness: 0.4 }), [0, 4.6, 1.4]);
    group.add(canopy);
    group.add(box(9, 0.12, 0.12, neonPink, [0, 4.4, 2.96]));
    for (let i = -2; i <= 2; i += 1) {
      group.add(box(0.12, 0.1, 3.0, neonWarm, [i * 1.9, 4.36, 1.4]));
    }
    // Glazed entrance with a lit vestibule behind it.
    group.add(box(3.8, 3.9, 0.22, darkMetal, [0, 1.95, 0.42]));
    group.add(box(3.3, 3.4, 0.06, kitGlow('#ffd9a8'), [0, 1.85, 0.36]));
    group.add(box(3.5, 3.5, 0.05, kitGlass({ color: '#c8d8de', opacity: 0.3 }), [0, 1.9, 0.56]));
    group.add(box(0.12, 3.5, 0.14, brass, [0, 1.9, 0.6]));
    [-0.95, 0.95].forEach((handle) => group.add(box(0.06, 0.9, 0.06, brass, [handle, 1.5, 0.62])));
    group.add(box(4.6, 0.18, 1.6, stone, [0, 0.09, 0.8]));
    // Bollards, benches and reed planters along the frontage.
    for (let i = -6; i <= 6; i += 1) {
      if (i === 0) continue;
      group.add(cylinder(0.1, 0.12, 1.0, darkMetal, i * 2.1, 0.5, 2.5, 10));
      group.add(box(0.14, 0.04, 0.14, neonWarm, [i * 2.1, 0.98, 2.5]));
    }
    [-11.5, 11.5].forEach((bx) => {
      group.add(kitBench(bx, 3.0, Math.PI));
      group.add(box(1.6, 0.6, 1.6, sharedMaterial('#2b3036', { roughness: 0.8 }), [bx - 3.4, 0.3, 3.0]));
      for (let i = 0; i < 5; i += 1) {
        group.add(cylinder(0.03, 0.05, 1.5, sharedMaterial('#3c4a33', { roughness: 0.9 }), bx - 3.4 + (i - 2) * 0.28, 1.3, 3.0, 5));
      }
    });
    // Kerb, drainage and drop-off markings along the frontage. The old edge was
    // pavement meeting road with nothing between them; a granite kerb, a
    // recessed channel with grated inlets and a faded drop-off line give the
    // venue a street instead of a plane.
    const granite = sharedMaterial('#7d7972', { roughness: 0.86, metalness: 0.06 });
    const grate = sharedMaterial('#22262b', { metalness: 0.55, roughness: 0.55 });
    const paint = sharedMaterial('#c9bd86', { roughness: 0.72 });
    // The south face sits at z = -84.2 and Studio Row's carriageway starts at
    // z = -88, so the kerb face lands exactly on the road edge (local 3.8) and
    // the gutter grating sits 0.25 m into the carriageway. The earlier 4.8 was
    // a metre inside the road.
    group.add(box(34, 0.28, 0.85, granite, [0, 0.14, 3.8]));
    group.add(box(34, 0.07, 0.5, grate, [0, 0.04, 4.05]));
    for (let i = -3; i <= 3; i += 1) {
      group.add(box(1.0, 0.09, 0.44, grate, [i * 4.7, 0.06, 4.05]));
      for (let bar = -3; bar <= 3; bar += 1) {
        group.add(box(0.05, 0.04, 0.4, sharedMaterial('#0e1116', { roughness: 0.6 }), [i * 4.7 + bar * 0.12, 0.1, 4.05]));
      }
    }
    [-0.09, 0.09].forEach((offset) => {
      group.add(box(33, 0.02, 0.1, paint, [0, 0.025, 4.7 + offset]));
    });
    // Light pools where the canopy and marquee spill. They are additive, so
    // they stay small and warm: an oversized pink wash bleached the whole
    // street in daylight.
    group.add(kitGroundPool({ x: 0, z: 2.6, size: 7, color: '#ffc9da', opacity: 0.26 }));
    [-9, 9].forEach((px) => group.add(kitGroundPool({ x: px, z: 2.2, size: 4, color: '#ffd9a8', opacity: 0.2 })));
  }
  if (landmark.id === 'the-current') {
    const sign = signs.board('91.7 THE CURRENT', 'MERIDIAN RADIO · LIVE', { width: 11, height: 2.6, color: '#7cf6c9', background: '#0a1517' });
    sign.position.set(0, 12.5, 0);
    group.add(sign);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 16, 6), sharedMaterial('#5c6670', { metalness: 0.7 }));
    mast.position.set(-10, 21, 8);
    group.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff5f4a' }));
    beacon.position.set(-10, 29, 8);
    group.add(beacon);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), sharedMaterial('#8c979f', { metalness: 0.6 }));
    dish.position.set(-6, 17, 6);
    dish.rotation.x = -0.6;
    group.add(dish);
  }
  if (landmark.id === 'vega-casting') {
    const sign = signs.board('VEGA CASTING', 'FILM · COMMERCIAL · OPEN CALL', { width: 11, height: 2.8, color: '#f0a35e', background: '#14100c' });
    sign.position.set(0, 9.4, 0);
    group.add(sign);
    const billboard = signs.board('OPEN CALL', 'TUESDAY · 09:00 · BRING HEADSHOTS', { width: 7, height: 3.4, color: '#f6e0c2', background: '#7a2a24' });
    billboard.position.set(6, 6.2, 0.4);
    billboard.rotation.y = -0.2;
    group.add(billboard);
  }
  if (landmark.id === 'the-vault') {
    // One standalone, shared CanvasTexture keeps the entry name sharp on
    // the profile that heavily downsamples the shared district sign atlas.
    const sign = signBoard('THE VAULT', 'MEMBERS CLUB', { width: 10, height: 2.6, color: '#eee8da', background: '#20282d' });
    sign.name='vault-entrance-marquee';
    sign.material.toneMapped=false;
    // Put the placard on the existing canopy fascia, in front of the batched
    // glass and column silhouettes instead of sunk behind their front plane.
    sign.position.set(0, 8.85, 3.13);
    group.add(sign);
    for (let i = -2; i <= 2; i += 1) {
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 7.2, 10), sharedMaterial('#5a5347', { roughness: 0.85 }));
      column.position.set(i * 2.4, 3.6, 1.6);
      group.add(column);
    }
    group.add(box(12, 0.5, 3.4, sharedMaterial('#2c2a26'), [0, 7.4, 1.4]));
  }
  if (landmark.id === 'meridian-diner') {
    const sign = signs.board('MERIDIAN DINER', 'OPEN LATE · COUNTER · PIE', { width: 11, height: 2.8, color: '#f0c94a', background: '#160f08' });
    sign.position.set(0, 7.2, 0);
    group.add(sign);
    // Striped awning over the counter windows.
    for (let i = -4; i <= 4; i += 1) {
      group.add(box(1.15, 0.16, 2.6, new THREE.MeshBasicMaterial({ color: i % 2 ? '#f0c94a' : '#b8563f' }), [i * 1.15, 4.2, 1.5]));
    }
    group.add(box(11, 0.4, 0.5, sharedMaterial('#2b241d', { metalness: 0.3 }), [0, 4.4, 0.2]));
    const glow = box(7.4, 2.2, 0.08, new THREE.MeshBasicMaterial({ color: '#ffd89a' }), [0, 1.8, 0.18]);
    group.add(glow);
    const openSign = signs.board('OPEN', 'ALL NIGHT', { width: 2.2, height: 0.9, color: '#ff8fb4', background: '#1a0d12' });
    openSign.position.set(4.4, 3.4, 0.28);
    group.add(openSign);
  }
  if (landmark.id === 'crown-records') {
    const sign = signs.board('CROWN RECORDS', 'LISTENING ROOM · BUY · SELL', { width: 11, height: 2.8, color: '#9fe8d8', background: '#0a1517' });
    sign.position.set(0, 8.2, 0);
    group.add(sign);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.12, 24), new THREE.MeshStandardMaterial({ color: '#101316', metalness: 0.6, roughness: 0.35 }));
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, 5.2, 0.35);
    group.add(disc);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 18), new THREE.MeshBasicMaterial({ color: '#d9a24a' }));
    label.rotation.x = Math.PI / 2;
    label.position.set(0, 5.2, 0.42);
    group.add(label);
    for (let i = -3; i <= 3; i += 1) {
      group.add(box(1.4, 1.4, 0.1, sharedMaterial(i % 2 ? '#2c3a38' : '#3a2c30'), [i * 1.6, 2.6, 0.22]));
    }
  }
  if (landmark.id === 'studio-808') {
    const sign = signs.board('STUDIO 808', 'CONTROL ROOM · LOAD-IN AT THE SIDE', { width: 10, height: 2.4, color: '#f0a35e', background: '#140f0b' });
    sign.position.set(0, 6.4, 0.1);
    group.add(sign);
    group.add(box(10, 0.35, 3.2, sharedMaterial('#2b2118', { metalness: 0.3 }), [0, 4.6, 1.4]));
    group.add(box(8.2, 2.4, 0.08, new THREE.MeshBasicMaterial({ color: '#ffd39a' }), [0, 2.1, 0.24]));
    [-4.6, 4.6].forEach((x) => group.add(box(0.3, 2.4, 0.3, sharedMaterial('#22272d', { metalness: 0.5 }), [x, 1.2, 1.6])));
    group.add(box(3.2, 0.24, 1.4, sharedMaterial('#3a3f45', { metalness: 0.4 }), [5.2, 1.8, 1.0]));
  }
  if (landmark.id === 'west-depot') {
    const sign = signs.board('WEST DEPOT', 'REHEARSAL · LOAD-IN · FREIGHT LIFT', { width: 11, height: 2.6, color: '#8fb6c9', background: '#10151a' });
    sign.position.set(0, 6.2, 0.1);
    group.add(sign);
    [-6.5, 0, 6.5].forEach((x) => {
      group.add(box(5.4, 3.6, 0.2, sharedMaterial('#2c3238', { metalness: 0.35 }), [x, 1.8, 0.2]));
      group.add(box(5.0, 0.1, 0.06, sharedMaterial('#1a1e22'), [x, 1.0, 0.33]));
      group.add(box(5.0, 0.1, 0.06, sharedMaterial('#1a1e22'), [x, 2.0, 0.33]));
      group.add(box(5.0, 0.1, 0.06, sharedMaterial('#1a1e22'), [x, 3.0, 0.33]));
    });
    group.add(box(11, 0.3, 1.6, sharedMaterial('#3a3f45', { metalness: 0.4 }), [0, 0.18, 0.9]));
    group.add(box(0.5, 0.5, 0.5, new THREE.MeshBasicMaterial({ color: '#f0c94a' }), [8.4, 3.6, 0.9]));
  }
  if (landmark.id === 'salt-flats') {
    const sign = signs.board('ROUTE 9', 'THE SALT · THE STRAIGHT · ONE MILE', { width: 12, height: 2.8, color: '#d8d3c4', background: '#14181c' });
    sign.position.set(0, 6.6, 0.1);
    group.add(sign);
    group.add(box(0.25, 4.2, 0.25, sharedMaterial('#3a4046', { metalness: 0.6 }), [-5.6, 2.1, 1.4]));
    group.add(box(0.25, 4.2, 0.25, sharedMaterial('#3a4046', { metalness: 0.6 }), [5.6, 2.1, 1.4]));
    const barrier = box(9.4, 0.22, 0.22, new THREE.MeshBasicMaterial({ color: '#e6e2d6' }), [0, 1.25, 1.6]);
    barrier.rotation.z = -0.16;
    group.add(barrier);
    group.add(box(1.0, 2.2, 0.5, sharedMaterial('#24292e', { metalness: 0.5 }), [-6.4, 1.1, 1.6]));
    group.add(box(0.9, 0.5, 0.06, new THREE.MeshBasicMaterial({ color: '#d8453a' }), [-6.4, 2.0, 1.86]));
  }
  if (landmark.id === 'voss-office') {
    const sign = signs.board('VOSS', 'CROWN HEIGHTS · ELEVENTH FLOOR', { width: 8, height: 2.2, color: '#8fb6ff', background: '#0b111a' });
    sign.position.set(0, 15.5, 0.15);
    group.add(sign);
    group.add(box(12, 0.5, 1.6, sharedMaterial('#2a323c', { metalness: 0.5 }), [0, 12.2, 0.8]));
    for (let i = -2; i <= 2; i += 1) {
      group.add(box(0.16, 5.0, 0.16, new THREE.MeshBasicMaterial({ color: '#8fb6ff' }), [i * 1.5, 9.4, 0.6]));
    }
  }
  if (landmark.id === 'harborline') {
    const sign = signs.board('HARBORLINE', 'PIER ROOMS · VENUE GROUP', { width: 11, height: 2.4, color: '#d9a24a', background: '#0f1317' });
    sign.position.set(0, 7.0, 0.1);
    group.add(sign);
    group.add(box(9, 0.3, 2.8, sharedMaterial('#262c32', { metalness: 0.5 }), [0, 4.9, 1.3]));
    group.add(box(9, 0.06, 0.06, new THREE.MeshBasicMaterial({ color: '#d9a24a' }), [0, 4.72, 2.6]));
    group.add(box(1.0, 2.4, 0.5, sharedMaterial('#2c3238', { metalness: 0.4 }), [-6.2, 1.2, 1.6]));
    group.add(box(1.8, 0.9, 0.9, sharedMaterial('#161a1e'), [6.4, 0.45, 1.8]));
  }
  if (landmark.id === 'nadine-salon') {
    const sign = signs.board('NADINE’S', 'SALON · ONE CHAIR · WALK IN', { width: 7.5, height: 1.9, color: '#e8c76a', background: '#16120c' });
    sign.position.set(0, 5.4, 0.1);
    group.add(sign);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 10), sharedMaterial('#e6e2d6', { roughness: 0.5 }));
    pole.position.set(-3.6, 2.0, 1.6);
    group.add(pole);
    for (let i = 0; i < 5; i += 1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 6, 12), new THREE.MeshBasicMaterial({ color: i % 2 ? '#b8563f' : '#8fb6ff' }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-3.6, 1.2 + i * 0.4, 1.6);
      group.add(ring);
    }
    for (let i = -2; i <= 2; i += 1) {
      group.add(box(1.2, 0.12, 1.3, i % 2 ? new THREE.MeshBasicMaterial({ color: '#e8c76a' }) : sharedMaterial('#3a2a1a'), [i * 1.2, 4.2, 1.2]));
    }
  }
  if (landmark.id === 'meridian-hall') {
    const sign = signs.board('MERIDIAN HALL', 'HEARINGS · REZONING · ALL WELCOME', { width: 10, height: 2.2, color: '#e8c76a', background: '#14110c' });
    sign.position.set(0, 6.4, 0.1);
    group.add(sign);
    for (let i = -3; i <= 3; i += 1) {
      group.add(box(1.4, 0.18, 0.9, sharedMaterial('#6a665c', { roughness: 0.9 }), [i * 1.4, 0.09, 1.6 + Math.abs(i) * 0.18]));
    }
    for (let i = -2; i <= 2; i += 1) {
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.0, 10), sharedMaterial('#7a7466', { roughness: 0.9 }));
      column.position.set(i * 1.8, 2.0, 1.8);
      group.add(column);
    }
    group.add(box(8.4, 0.4, 1.2, sharedMaterial('#5b574d', { roughness: 0.9 }), [0, 4.2, 1.8]));
  }
  if (landmark.id === 'meridian-block') {
    const sign = signs.board('THE BLOCK', 'OLD MERIDIAN · POST NO BILLS', { width: 9, height: 2.0, color: '#c9a2ff', background: '#121016' });
    sign.position.set(0, 5.6, 0.1);
    group.add(sign);
    group.add(box(14, 2.6, 0.16, sharedMaterial('#2a2d33', { metalness: 0.3 }), [0, 1.3, 0.18]));
    group.add(box(0.1, 2.6, 0.1, sharedMaterial('#3a3f45', { metalness: 0.5 }), [-6.8, 1.3, 0.4]));
    group.add(box(0.1, 2.6, 0.1, sharedMaterial('#3a3f45', { metalness: 0.5 }), [6.8, 1.3, 0.4]));
    for (let i = 0; i < 4; i += 1) {
      group.add(box(1.2, 1.5, 0.05, sharedMaterial(['#b8563f', '#3f6b78', '#c9a24a'][i % 3], { roughness: 0.9 }), [-4.5 + i * 3, 1.4, 0.28]));
    }
  }
  if (landmark.id === 'pier-12') {
    const sign = signs.board('PIER 12', 'END OF THE PIER · ONE LAMP', { width: 8, height: 1.9, color: '#8fb6ff', background: '#0d1218' });
    sign.position.set(0, 4.6, 0.1);
    group.add(sign);
    group.add(box(8.4, 0.26, 2.6, sharedMaterial('#2a3036', { metalness: 0.4 }), [0, 3.4, 1.2]));
    [-3.6, -1.2, 1.2, 3.6].forEach((x) => group.add(box(0.2, 0.9, 0.2, sharedMaterial('#1c2024', { metalness: 0.6 }), [x, 0.45, 2.6])));
    group.add(box(0.2, 4.0, 0.2, sharedMaterial('#2a3036', { metalness: 0.6 }), [4.2, 2.0, 1.4]));
    group.add(box(0.6, 0.2, 0.6, new THREE.MeshBasicMaterial({ color: '#ffd7a2' }), [4.2, 4.0, 1.4]));
  }
  return group;
}

function storefrontBand(building, palette, side, { signs, units = [], axis = 'z' } = {}) {
  const group = new THREE.Group();
  const across = axis === 'x' ? building.d : building.w;
  const width = across * 0.94;
  const depth = 0.5;
  if (axis === 'x') {
    group.position.set(side * (building.w / 2), 0, 0);
    group.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  } else {
    group.position.set(0, 0, side * (building.d / 2));
    if (side < 0) group.rotation.y = Math.PI;
  }
  const frame = sharedMaterial(palette.trim, { metalness: 0.3, roughness: 0.5 });
  const dark = sharedMaterial('#0f141a', { metalness: 0.55, roughness: 0.35 });

  // Piers, lintel and plinth hold the glowing interior.
  [-1, 1].forEach((edge) => group.add(box(0.6, 4.2, depth, frame, [edge * (width / 2 - 0.3), 2.1, depth / 2])));
  group.add(box(width, 0.5, depth, frame, [0, 4.15, depth / 2]));
  group.add(box(width, 0.34, 0.4, frame, [0, 0.17, 0.2]));

  const bays = Math.max(3, Math.round(across / 5));
  for (let i = 1; i < bays; i += 1) {
    group.add(box(0.09, 3.6, 0.12, dark, [-width / 2 + (width / bays) * i, 2.2, 0.46]));
  }
  const vault = building.id === 'the-vault';
  const doorX = -width / 2 + (width / bays) * (Math.floor(bays / 2) + 0.5);
  group.add(box(1.5, 2.8, 0.14, dark, [doorX, 1.5, 0.42]));
  const doorGlow=box(1.22, 2.35, 0.08,
    new THREE.MeshBasicMaterial(vault ? { color: '#a6b7b7', toneMapped:false } : { color: '#ffd39a' }), [doorX, 1.5, 0.48]);
  if(vault) doorGlow.name='vault-neutral-street-portal';
  group.add(doorGlow);
  group.add(box(0.07, 0.6, 0.1, sharedMaterial(vault ? '#ddd6bd' : '#cbb27b', { metalness: 0.8, roughness: 0.2 }), [doorX + 0.5, 1.55, 0.5]));

  // Entry stoop: concrete landing at door threshold with a step down to grade.
  const stoopMat = sharedMaterial('#9a9284', { roughness: 0.86, metalness: 0.03 });
  const stoopW = 2.4;
  const stoopD = 1.2;
  group.add(box(stoopW, 0.14, stoopD, stoopMat, [doorX, 0.07, 1.4 + stoopD / 2]));
  group.add(box(stoopW, 0.07, 0.6, stoopMat, [doorX, 0.035, 1.4 + stoopD + 0.3]));

  // Each unit gets its own fascia and striped awning, so the ground floor
  // reads as a row of businesses instead of one anonymous lit band.
  const paletteUnits = units.length
    ? units
    : [{ name: building.name, tagline: 'MIDTOWN · MERIDIAN', color: palette.lit, awning: palette.trim }];
  const count = Math.max(1, paletteUnits.length);
  const unitWidth = width / count;
  paletteUnits.forEach((unit, index) => {
    const cx = -width / 2 + unitWidth * (index + 0.5);
    const slats = 5;
    for (let slat = 0; slat < slats; slat += 1) {
      const slatWidth = (unitWidth / slats) * 0.98;
      const slatX = cx - unitWidth / 2 + (unitWidth / slats) * (slat + 0.5);
      const awning = box(
        slatWidth,
        0.13,
        1.45,
        sharedMaterial(slat % 2 ? AWNING_SWATCHES[(index + slat) % AWNING_SWATCHES.length] : '#242a31', { roughness: 0.82 }),
        [slatX, 4.55, 0.8],
      );
      awning.rotation.x = -0.22;
      group.add(awning);
    }
    group.add(box(unitWidth * 0.9, 0.05, 0.06, new THREE.MeshBasicMaterial({ color: '#ffd39a' }), [cx, 4.36, 1.32]));
    if (signs) {
      // The retail band is built on local +z, but a venue whose street front is
      // its south face (the Neon Room) was only getting the back of that board
      // — the reversed fascia row at y 4.92 that survived three sign-material
      // fixes. Both faces now carry a correctly oriented board.
      const fasciaStyle = {
        width: unitWidth * 0.84,
        height: 0.86,
        color: vault ? '#eee8da' : unit.color,
        background: vault ? '#20282d' : '#0a0d12',
      };
      const tagline = vault ? 'MEMBERS ENTRY' : (unit.tagline || 'MIDTOWN · MERIDIAN');
      // Defect D-1 (fixed in `board()`): this band is built on local +z and the
      // south frontage turns the whole group by π, so Studio Row was reading the
      // board's rear plane. Rotating the board never helped because the rear
      // plane's own UVs were mirrored a second time on top of its π turn; the
      // rear now shares the front's tile, so both frontages read.
      const fascia = signs.board(unit.name, tagline, { ...fasciaStyle, origin: 'retail-fascia' });
      fascia.position.set(cx, 4.92, 0.62);
      group.add(fascia);
    }
    // Door mat and a small exterior lamp bracket at each unit.
    group.add(box(unitWidth * 0.26, 0.03, 0.8, sharedMaterial('#191b1f', { roughness: 0.95 }), [cx, 0.02, 1.0]));
    group.add(box(0.1, 0.18, 0.1, sharedMaterial('#1f242b', { metalness: 0.5 }), [cx, 3.9, 0.5]));
  });

  // A projecting blade sign advertises the corner unit.
  if (signs) {
    const unit = paletteUnits[0];
    const blade = signs.board(unit.name, '', { width: 2.3, height: 0.72, color: unit.color, background: '#0a0d12', origin: 'retail-blade' });
    blade.position.set(width / 2 - 1.5, 6.05, 1.25);
    blade.rotation.y = Math.PI / 2;
    group.add(blade);
    group.add(box(0.06, 0.06, 1.15, sharedMaterial('#2a2e34', { metalness: 0.6 }), [width / 2 - 1.5, 6.46, 0.72]));
    group.add(box(0.08, 2.1, 0.08, new THREE.MeshBasicMaterial({ color: vault ? '#e3dfd3' : '#ff8fb4' }), [width / 2 - 1.5, 7.55, 0.95]));
  }
  return group;
}

/** Direction from the building to the nearest carriageway, snapped to an axis. */
function streetNormal(building) {
  let best = null;
  DISTRICT_ROADS.forEach((road) => {
    const rx = Math.min(Math.max(building.x, road.x - road.w / 2), road.x + road.w / 2);
    const rz = Math.min(Math.max(building.z, road.z - road.d / 2), road.z + road.d / 2);
    const dx = rx - building.x;
    const dz = rz - building.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-4) return;
    if (!best || distance < best.distance) best = { dx, dz, distance };
  });
  if (!best) return null;
  if (Math.abs(best.dx) >= Math.abs(best.dz)) return { x: Math.sign(best.dx), z: 0 };
  return { x: 0, z: Math.sign(best.dz) };
}

/**
 * Point every tagged storefront board's readable (+z) face at the street.
 * `lookAt` aims the local −z at the target, so the target is the normal
 * negated — aiming −z at the street is what left the retail fascia showing its
 * back and lettering reversed.
 */
function orientStorefrontSigns(group, building) {
  const normal = streetNormal(building);
  if (!normal) return;
  group.updateMatrixWorld(true);
  const world = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-normal.x, 0, -normal.z),
      new THREE.Vector3(0, 1, 0),
    ),
  );
  const parentWorld = new THREE.Quaternion();
  group.traverse((node) => {
    if (!node.userData?.outwardSign || !node.parent) return;
    node.parent.getWorldQuaternion(parentWorld);
    node.quaternion.copy(parentWorld.invert().multiply(world));
  });
  group.updateMatrixWorld(true);
}

function buildingMesh(building, { withPracticals = true, signs = null, units = [], signage = true } = {}) {
  const group = new THREE.Group();
  const palette = WALL_STYLES[building.style] || WALL_STYLES.brick;

  // Parapet, cornice and a stepped cap give every roof a profile.
  group.add(box(building.w + 0.5, 0.5, building.d + 0.5, pbrMaterial('concrete-polished', { roughness: 0.85 }), [0, building.height + 0.2, 0]));
  group.add(box(building.w + 0.3, 0.28, building.d + 0.3, pbrMaterial('concrete-polished', { metalness: 0.3 }), [0, building.height - 0.9, 0]));
  group.add(box(building.w * 0.42, 0.7, 1.1, pbrMaterial('concrete-polished', { roughness: 0.8 }), [0, building.height + 0.55, building.d * 0.18]));

  // Pitched gable roof for residential-scale brick stock.
  if (building.style === 'brick' && building.height <= 16) {
    const roofMat = pbrMaterial('concrete-polished', { roughness: 0.82 });
    const pitch = 0.5;
    const rise = 2.4;
    const roofY = building.height + 1.0;
    const overhang = 0.6;
    const rw = building.w + overhang * 2;
    const rd = building.d + overhang * 2;
    const halfW = rw / 2;
    const slopeLen = Math.sqrt(halfW * halfW + rise * rise);
    const slopeGeo = new THREE.BoxGeometry(slopeLen, 0.18, rd);
    const leftSlope = new THREE.Mesh(slopeGeo, roofMat);
    leftSlope.position.set(-halfW / 2, roofY + rise / 2, 0);
    leftSlope.rotation.z = pitch;
    group.add(leftSlope);
    const rightSlope = new THREE.Mesh(slopeGeo.clone(), roofMat);
    rightSlope.position.set(halfW / 2, roofY + rise / 2, 0);
    rightSlope.rotation.z = -pitch;
    group.add(rightSlope);
    slopeGeo.dispose();
    const gableMat = pbrMaterial('plaster', { roughness: 0.72, metalness: 0.2 });
    [-1, 1].forEach((side) => {
      group.add(box(0.3, rise * 0.9, rd * 0.85, gableMat, [side * (halfW - 0.15), roofY + rise * 0.45, 0]));
    });
  }

  // Pilasters, slab ledges and corner quoins break the box silhouette.
  const trim = pbrMaterial('plaster', { roughness: 0.72, metalness: 0.2 });
  const pilasters = Math.max(2, Math.min(5, Math.round(building.w / 8)));
  for (let i = 0; i < pilasters; i += 1) {
    const x = -building.w / 2 + 1.4 + ((building.w - 2.8) * i) / Math.max(1, pilasters - 1);
    [-1, 1].forEach((side) => {
      group.add(box(0.62, building.height - 1.6, 0.34, trim, [x, (building.height - 1.6) / 2 + 0.5, side * (building.d / 2 + 0.05)]));
    });
  }
  for (let y = 4.2; y < building.height - 1.2; y += 4.2) {
    [-1, 1].forEach((side) => {
      group.add(box(building.w + 0.16, 0.14, 0.24, trim, [0, y, side * (building.d / 2 + 0.08)]));
    });
  }
  for (let y = 1.6; y < building.height - 1.2; y += 3.4) {
    [-1, 1].forEach((side) => group.add(box(0.34, 0.5, 0.34, trim, [side * (building.w / 2 + 0.02), y, building.d / 2 + 0.06])));
  }
  // Downpipes and a service conduit.
  [-1, 1].forEach((side) => {
    group.add(box(0.12, building.height - 1, 0.12, pbrMaterial('iron-cast', { metalness: 0.5 }), [side * (building.w / 2 - 0.4), (building.height - 1) / 2, building.d / 2 + 0.12]));
  });

  // Fire escapes on the older brick and warehouse stock.
  if ((building.style === 'brick' || building.style === 'warehouse') && building.height > 12) {
    const escapeMat = pbrMaterial('iron-cast', { metalness: 0.55, roughness: 0.5 });
    const levels = Math.min(3, Math.floor(building.height / 5));
    for (let level = 0; level < levels; level += 1) {
      const y = 5.2 + level * 3.4;
      const side = level % 2 ? -1 : 1;
      const x = side * (building.w / 2 + 0.9);
      group.add(box(2.6, 0.1, 1.3, escapeMat, [side * (building.w / 2 - 1.1), y, building.d / 2 + 0.7]));
      group.add(box(2.6, 0.05, 0.05, escapeMat, [side * (building.w / 2 - 1.1), y + 1.0, building.d / 2 + 1.25]));
      for (let bar = 0; bar <= 6; bar += 1) {
        group.add(box(0.04, 1.0, 0.04, escapeMat, [side * (building.w / 2 - 1.1) - 1.2 + bar * 0.4, y + 0.5, building.d / 2 + 1.25]));
      }
      group.add(box(0.08, 3.2, 0.08, escapeMat, [x, y + 1.6, building.d / 2 + 0.9]));
    }
  }

  // Balconies on the deco and stone fronts along the avenue.
  if ((building.style === 'deco' || building.style === 'bank') && building.height > 14) {
    const rail = pbrMaterial('steel-dark', { metalness: 0.5, roughness: 0.5 });
    for (let i = -1; i <= 1; i += 1) {
      const x = i * (building.w / 3.1);
      group.add(box(3.4, 0.18, 1.3, trim, [x, 8.4, building.d / 2 + 0.65]));
      group.add(box(3.4, 0.07, 0.07, rail, [x, 9.35, building.d / 2 + 1.25]));
      for (let bar = 0; bar <= 8; bar += 1) group.add(box(0.04, 0.9, 0.04, rail, [x - 1.6 + bar * 0.4, 8.9, building.d / 2 + 1.25]));
    }
  }

  // Storefronts project from both long faces: piers, glazing, fascia signs,
  // awnings and doors. The interior is a shared atlas batch added by the caller.
  if (building.storefront) {
    group.add(storefrontBand(building, palette, 1, { signs, units }));
    group.add(storefrontBand(building, palette, -1, { signs, units }));
    group.add(storefrontBand(building, palette, 1, { signs, units, axis: 'x' }));
    group.add(storefrontBand(building, palette, -1, { signs, units, axis: 'x' }));
    if (withPracticals && ['neon-room', 'the-current', 'salt-flats'].includes(building.id)) {
      const spill = new THREE.PointLight(palette.lit, 100, 18, 2);
      spill.position.set(0, 3.2, building.d / 2 + 2.6);
      group.add(spill);
    }
  } else {
    group.add(box(building.w + 0.24, 1.1, building.d + 0.24, pbrMaterial('concrete-polished', { roughness: 0.88 }), [0, 0.55, 0]));
    // A building with no retail band still needs a ground floor the player can
    // read: a recessed lobby with glazing, a door with a handle and threshold,
    // a canopy and a fascia board. Without it the block met the pavement with
    // a bare plinth, which is what made the back-lot stock look unfinished.
    const stone = sharedMaterial('#8f887c', { roughness: 0.86, metalness: 0.03 });
    const reveal = sharedMaterial('#10161c', { metalness: 0.4, roughness: 0.45 });
    const lobbyGlass = new THREE.MeshBasicMaterial({ color: palette.window || '#c9dbe6', toneMapped: false });
    const brass = sharedMaterial('#cbb27b', { metalness: 0.8, roughness: 0.2 });
    const width = building.w * 0.62;
    [-1, 1].forEach((side) => {
      const face = side * (building.d / 2 + 0.02);
      group.add(box(width, 3.1, 0.22, reveal, [0, 1.65, face]));
      group.add(box(width * 0.92, 2.5, 0.08, lobbyGlass, [0, 1.6, face + side * 0.1]));
      for (let i = -2; i <= 2; i += 1) {
        group.add(box(0.1, 2.6, 0.12, reveal, [i * (width * 0.18), 1.6, face + side * 0.13]));
      }
      const doorX = width * 0.24;
      group.add(box(1.5, 2.6, 0.16, reveal, [doorX, 1.35, face + side * 0.16]));
      group.add(box(1.22, 2.34, 0.06, lobbyGlass, [doorX, 1.32, face + side * 0.22]));
      group.add(box(0.07, 0.7, 0.12, brass, [doorX - 0.44, 1.15, face + side * 0.26]));
      // Threshold and its step down to the kerb line.
      group.add(box(2.1, 0.09, 0.8, stone, [doorX, 0.045, face + side * 0.5]));
      group.add(box(2.5, 0.06, 0.5, stone, [doorX, 0.03, face + side * 1.1]));
      // Canopy with a downlight, and the fascia board above it.
      group.add(box(4.2, 0.18, 1.4, stone, [doorX, 3.25, face + side * 0.72]));
      group.add(box(0.36, 0.06, 0.3, new THREE.MeshBasicMaterial({ color: '#ffd8a6', toneMapped: false }), [doorX, 3.14, face + side * 0.95]));
      if (signs) {
        const board = signs.board(building.name, 'LOBBY · MERIDIAN', {
          width: Math.min(7, width * 0.9),
          height: 0.78,
          color: palette.lit,
          background: '#0c0f13',
          origin: 'lobby-fascia',
        });
        board.position.set(0, 3.75, face + side * 0.3);
        if (side < 0) board.rotation.y = Math.PI;
        group.add(board);
        group.add(box(Math.min(7, width * 0.9) + 0.2, 0.1, 0.22, reveal, [0, 4.2, face + side * 0.3]));
      }
    });
  }

  // The name sign faces the gateway (south). Retail fascia carry the identity
  // on both faces, so the street still reads from Studio Row.
  if (signs) {
    const sign = signs.board(building.name, building.landmarkId ? 'MIDTOWN · MERIDIAN' : 'MERIDIAN', {
      width: Math.min(9, building.w * 0.72),
      height: 1.35,
      color: palette.lit,
      background: '#0c0f13',
    });
    sign.position.set(0, building.storefront ? (building.height > 16 ? 8.2 : 7.2) : (building.height > 16 ? 6.4 : 5.4), -building.d / 2 - 0.12);
    sign.rotation.y = Math.PI;
    group.add(sign);
  }

  // Roof plant is not built here: `rooftop-kit.js` plans the whole district's
  // condensers, vents, ducts, bulkheads, tanks and masts once per profile, from
  // these same footprints, so the budget is visible and testable in one place.

  // Rooftop billboard on the skyline landmarks, readable from the gateway (the
  // north approach the free-roam spawn faces). One face only, with a metal back:
  // a two-sided plane turned 180° shows its rear lettering mirrored, and a roof
  // sign's back is sheet metal, not a second advertisement.
  const board = signage ? ROOF_BILLBOARDS[building.id] : null;
  if (signs && board) {
    const frameMat = sharedMaterial('#20262d', { metalness: 0.5, roughness: 0.5 });
    const y = building.height + BILLBOARD_LIFT;
    const wall = -building.d / 2;
    const lit = signs.board(board.title, board.sub, { width: board.width, height: board.height, color: board.color, background: board.background || '#0a0d12', origin: 'roof-billboard', back: false });
    lit.position.set(0, y, wall - BILLBOARD_SETBACK);
    lit.rotation.y = Math.PI;
    group.add(box(board.width, board.height, 0.12, frameMat, [0, y, wall - BILLBOARD_SETBACK + 0.07]));
    group.add(lit);
    group.add(box(board.width + 0.5, 0.2, 0.25, frameMat, [0, y + board.height / 2 + 0.2, wall - BILLBOARD_SETBACK - 0.15]));
    group.add(box(board.width + 0.5, 0.2, 0.25, frameMat, [0, y - board.height / 2 - 0.2, wall - BILLBOARD_SETBACK - 0.15]));
    [-board.width / 2, board.width / 2].forEach((x) => group.add(box(0.16, 1.4, 0.16, frameMat, [x, y - board.height / 2 - 0.8, wall - BILLBOARD_SETBACK + 0.1])));
  }

  group.position.set(building.x, 0, building.z);
  const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === building.landmarkId);
  if (landmark) {
    const south = landmarkDressing(landmark, signs);
    south.position.set(0, 0, -building.d / 2 - 0.2);
    south.rotation.y = Math.PI;
    group.add(south);
    const north = landmarkDressing(landmark, signs);
    north.position.set(0, 0, building.d / 2 + 0.2);
    group.add(north);
  }
  return group;
}

/**
 * The sky, painted onto the inside of a dome that follows the camera.
 *
 * The previous dome was a 16-pixel vertical gradient 360 m across, which is
 * wider than the camera's far plane even on Ultra — so it was clipped and the
 * eyes only ever saw the flat `scene.background` colour. This one is 150 m and
 * the engine keeps it on the camera, which puts it inside every profile's far
 * plane. Its canvas is repainted when the city clock changes the lighting
 * preset: a horizon gradient, a haze band, a moon or sun disc and, at night, a
 * star field. It is still one draw call and one texture.
 */
function paintSky(canvas, { mode = 'night', sky = '#0b131f', fog = '#101a27', sun = '#c3d1f2', cloudCover = 0 } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const width = canvas.width;
  const height = canvas.height;
  const night = mode === 'night';
  const day = mode === 'day';
  const palette = skyPalette({ mode, sky, fog, sun, cloudCover });
  const { zenith, horizon, ground } = palette;

  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, zenith);
  gradient.addColorStop(0.46, palette.middle);
  gradient.addColorStop(0.62, horizon);
  gradient.addColorStop(0.68, fog);
  gradient.addColorStop(0.74, ground);
  gradient.addColorStop(1, ground);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // Horizon haze: a soft band that ties the sky to the fog colour and keeps
  // the city's silhouette from ending in a hard line.
  const haze = ctx.createLinearGradient(0, height * 0.48, 0, height * 0.72);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(0.55, night ? 'rgba(120,150,190,0.16)' : 'rgba(255,236,208,0.30)');
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, height * 0.48, width, height * 0.24);

  // Sun or moon, with enough of a halo to be visible through the bloom pass.
  const discX = width * (night ? 0.68 : 0.32);
  const discY = height * (night ? 0.2 : 0.16);
  const discR = night ? width * 0.012 : width * 0.02;
  const halo = ctx.createRadialGradient(discX, discY, discR * 0.4, discX, discY, discR * 9);
  halo.addColorStop(0, day ? 'rgba(255,248,225,0.95)' : night ? 'rgba(214,226,255,0.95)' : 'rgba(255,190,140,0.95)');
  halo.addColorStop(0.18, day ? 'rgba(255,240,205,0.45)' : night ? 'rgba(170,195,240,0.30)' : 'rgba(255,150,110,0.42)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = palette.celestialVisibility;
  ctx.fillStyle = halo;
  ctx.fillRect(discX - discR * 9, discY - discR * 9, discR * 18, discR * 18);
  ctx.fillStyle = palette.disc;
  ctx.beginPath();
  ctx.arc(discX, discY, discR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  // Stars only where the sky is dark enough to show them.
  if (!day) {
    const density = night ? 320 : 90;
    for (let i = 0; i < density; i += 1) {
      const sx = hash(i * 12.9898) * width;
      const sy = hash(i * 78.233 + 4.7) * height * 0.52;
      const brightness = 0.25 + hash(i * 3.7 + 1.3) * 0.75;
      const size = brightness > 0.86 ? 1.7 : 1;
      ctx.globalAlpha = brightness * (night ? 0.95 : 0.5) * palette.celestialVisibility;
      ctx.fillStyle = shadowTint(i);
      ctx.fillRect(sx, sy, size, size);
    }
    ctx.globalAlpha = 1;
  }
}

function shadowTint(index) {
  return ['#dfe8ff', '#ffffff', '#cfe0ff', '#ffe9d2'][index % 4];
}

function skyDome() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  paintSky(canvas, { mode: 'night' });
  texture.needsUpdate = true;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(150, 32, 20),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }),
  );
  dome.name = 'sky-dome';
  dome.renderOrder = -1000;
  dome.frustumCulled = false;
  let paintedKey = null;
  dome.userData.paint = (options) => {
    const key = [options.mode, options.sky, options.fog, options.sun, options.cloudCover || 0].join('|');
    if (key === paintedKey) return;
    paintSky(canvas, options);
    texture.needsUpdate = true;
    paintedKey = key;
  };
  return dome;
}

function skyline({townPlaza=false}={}) {
  const group = new THREE.Group();
  group.name = 'district-skyline';
  // A ring of towers on the horizon. Real skylines are not a row of equal
  // boxes: they step back as they rise, carry a crown, and only the tallest
  // grow a spire. The heights here are authored to read from the avenue.
  const ring = [
    [-138, 168, 26, 44, 0], [-104, 186, 22, 56, 2], [-58, 190, 30, 38, 1],
    [16, 192, 26, 74, 2], [62, 188, 24, 48, 0], [110, townPlaza ? 225 : 182, 30, 40, 1],
    [townPlaza ? 174 : 140, 160, 24, 62, 2], [-146, 128, 22, 34, 0], [146, 118, 22, 46, 1],
    [-148, 40, 20, 30, 0], [148, 52, 26, 58, 2], [-140, -40, 24, 36, 1],
    [146, -34, 22, 44, 0],
  ];
  const shell = [
    sharedMaterial('#1a2330', { roughness: 0.95 }),
    sharedMaterial('#141b25', { roughness: 0.95 }),
    sharedMaterial('#202a36', { roughness: 0.9, metalness: 0.12 }),
  ];
  const crownDark = sharedMaterial('#0f151d', { roughness: 0.8, metalness: 0.2 });
  const bandWarm = new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false });
  const bandCool = new THREE.MeshBasicMaterial({ color: '#9fd8e8', toneMapped: false });
  // One dark mullion and two pane families for every tower. Each is cached, so
  // the whole ring merges into three batches: the skyline stays a silhouette
  // with readable floors instead of a row of flat boxes, at almost no cost.
  const mullion = sharedMaterial('#080c11', { roughness: 0.85 });
  const paneLit = new THREE.MeshBasicMaterial({ color: '#cbb48a', toneMapped: false });
  const paneDark = sharedMaterial('#22303f', { metalness: 0.45, roughness: 0.28 });
  ring.forEach(([x, z, w, h, silhouette], index) => {
    const body = shell[silhouette % shell.length];
    const stages = h > 50 ? 3 : 2;
    const weights = stages === 3 ? [0.6, 0.24, 0.14] : [0.7, 0.28];
    // The faces that point back at the district: the skyline is seen from
    // inside the grid, so windows belong on the inward elevations only.
    const inwardZ = z > 0 ? -1 : 1;
    const inwardX = x > 0 ? -1 : 1;
    const alongZ = Math.abs(z) >= Math.abs(x);
    let top = 0;
    weights.forEach((weight, stage) => {
      const stageWidth = w * (1 - stage * (stages === 3 ? 0.2 : 0.26));
      const stageHeight = h * weight;
      const stageDepth = stageWidth * 0.8;
      const floorGap = Math.max(3.2, stageHeight / Math.max(2, Math.round(stageHeight / 4.2)));
      const floors = Math.max(2, Math.round(stageHeight / floorGap));
      const columns = Math.max(3, Math.min(7, Math.round(stageWidth / 3.8)));
      group.add(box(stageWidth, stageHeight, stageDepth, body, [x, top + stageHeight / 2, z]));
      // Storeys: a mullion band under each floor line and a column of panes
      // between them. Lit panes use the same hash the district facades use, so
      // the windows look occupied rather than randomly scattered.
      for (let row = 0; row < floors; row += 1) {
        const yBase = top + row * floorGap;
        const bandY = yBase + floorGap * 0.86;
        const paneH = Math.min(2.1, floorGap * 0.52);
        const paneY = yBase + floorGap * 0.44;
        const colWidth = stageWidth / columns;
        for (let col = 0; col < columns; col += 1) {
          const offset = -stageWidth / 2 + colWidth * (col + 0.5);
          const seed = hash(x * 3.1 + z * 1.7 + row * 12.7 + col * 5.3);
          const pane = seed > 0.42 ? paneLit : paneDark;
          if (alongZ) {
            group.add(box(colWidth * 0.58, paneH, 0.1, pane, [x + offset, paneY, z + inwardZ * (stageDepth / 2 + 0.02)]));
            if (col === 0) group.add(box(0.9, paneH, 0.1, pane, [x + inwardX * (stageWidth / 2 + 0.02), paneY, z + offset * 0.8]));
          } else {
            group.add(box(0.1, paneH, colWidth * 0.58, pane, [x + inwardX * (stageWidth / 2 + 0.02), paneY, z + offset]));
            if (col === 0) group.add(box(0.1, paneH, 0.9, pane, [x + offset * 0.8, paneY, z + inwardZ * (stageDepth / 2 + 0.02)]));
          }
        }
        if (alongZ) {
          group.add(box(stageWidth + 0.12, 0.16, 0.14, mullion, [x, bandY, z + inwardZ * (stageDepth / 2 + 0.08)]));
        } else {
          group.add(box(0.14, 0.16, stageDepth + 0.12, mullion, [x + inwardX * (stageWidth / 2 + 0.08), bandY, z]));
        }
      }
      // Corner pilasters break the vertical edges of each setback block.
      const corners = [
        [x - stageWidth / 2 + 0.4, z - stageDepth / 2 + 0.4],
        [x + stageWidth / 2 - 0.4, z - stageDepth / 2 + 0.4],
        [x - stageWidth / 2 + 0.4, z + stageDepth / 2 - 0.4],
        [x + stageWidth / 2 - 0.4, z + stageDepth / 2 - 0.4],
      ];
      corners.forEach(([cx, cz]) => group.add(box(0.8, stageHeight, 0.8, mullion, [cx, top + stageHeight / 2, cz])));
      // Parapet coping at the top of every stage: the setback reads as a roof
      // rather than a smaller box on a bigger one.
      group.add(box(stageWidth + 0.4, 0.22, stageDepth + 0.4, mullion, [x, top + stageHeight, z]));
      // A lit floor band on the face the district sees, so the horizon glows.
      if (stage === 0) {
        group.add(box(stageWidth * 0.84, 0.34, 0.16, index % 2 ? bandWarm : bandCool, [x, top + stageHeight * 0.74, z + stageWidth * 0.4 + 0.09]));
      }
      top += stageHeight;
    });
    // Crown: a dark mechanical band and a narrower cap. The tallest towers get
    // a spire; the rest stop at the cap.
    group.add(box(w * 0.46, 1.8, w * 0.38, crownDark, [x, top + 0.9, z]));
    const crownHeight = stages === 3 ? 3.4 : 1.8;
    group.add(box(w * 0.24, crownHeight, w * 0.2, body, [x, top + 1.8 + crownHeight / 2, z]));
    if (h > 60) {
      group.add(box(0.2, h * 0.18, 0.2, body, [x, top + 1.8 + crownHeight + h * 0.09, z]));
    }
    // Roof plant on every crown so the skyline top is not a clean cut: a pair
    // of mechanical boxes, a vent stack and a mast with an aircraft light.
    const plantY = top + 1.8;
    group.add(box(w * 0.2, 1.1, w * 0.16, crownDark, [x - w * 0.14, plantY + 0.55, z + w * 0.1]));
    group.add(box(w * 0.13, 0.8, w * 0.13, mullion, [x + w * 0.15, plantY + 0.4, z - w * 0.12]));
    group.add(box(0.5, 2.2, 0.5, mullion, [x + w * 0.06, plantY + 1.1, z + w * 0.02]));
    group.add(box(0.16, 3.4, 0.16, mullion, [x - w * 0.04, plantY + 1.7, z - w * 0.06]));
    group.add(box(0.3, 0.3, 0.3, new THREE.MeshBasicMaterial({ color: '#ff5a4a', toneMapped: false }), [x - w * 0.04, plantY + 3.5, z - w * 0.06]));
  });
  return group;
}

const ARCADE_BAYS = [
  { name: 'NOODLES', color: '#f0c94a' },
  { name: 'DELI', color: '#b8563f' },
  { name: 'VINYL', color: '#7cf6c9' },
  { name: 'FLOWERS', color: '#ff8fb4' },
  { name: 'TATTOO', color: '#c9a2ff' },
  { name: 'RECORDS', color: '#9fe8d8' },
  { name: 'COFFEE', color: '#d9a24a' },
  { name: 'BOOKS', color: '#8fb6c2' },
];

/**
 * A continuous lit arcade along the kerb. The blocks are set back 23 m from
 * the centre line, which leaves a very wide avenue; this brings shopfronts,
 * awnings and signs to the pavement so the street reads as a street from the
 * gateway instead of a road with distant walls.
 */
function streetArcade(side, startZ, endZ, signs, seed = 0) {
  const group = new THREE.Group();
  const length = endZ - startZ;
  const midZ = (startZ + endZ) / 2;
  const inner = side * ARCADE_INNER_X;
  const back = side * ARCADE_BACK_X;
  const frame = sharedMaterial('#2a3037', { metalness: 0.4, roughness: 0.55 });
  const wall = sharedMaterial('#1a1f25', { roughness: 0.9 });
  const warm = new THREE.MeshBasicMaterial({ color: '#ffd39a', toneMapped: false });

  group.add(box(4.2, 0.32, length, sharedMaterial('#3a3f45', { roughness: 0.9 }), [side * 21, 0.16, midZ]));
  group.add(box(0.34, 4.4, length, wall, [back, 2.2, midZ]));
  group.add(box(4.4, 0.18, length, frame, [side * 20.9, 4.55, midZ]));
  group.add(box(0.24, 0.62, length, frame, [inner, 4.18, midZ]));
  group.add(box(0.9, 0.12, length, warm, [inner - side * 0.3, 4.02, midZ]));

  const bays = Math.max(1, Math.floor(length / ARCADE_BAY_TARGET));
  const bayLength = length / bays;
  for (let i = 0; i <= bays; i += 1) {
    const z = startZ + i * bayLength;
    group.add(box(0.22, 4.3, 0.22, frame, [inner, 2.15, z]));
    group.add(box(3.0, 0.18, 0.18, frame, [side * 20.8, 4.2, z]));
  }
  for (let i = 0; i < bays; i += 1) {
    const z = startZ + bayLength * (i + 0.5);
    const entry = ARCADE_BAYS[(i + seed) % ARCADE_BAYS.length];
    // Lit bay behind dark mullions, then a striped awning projecting to the kerb.
    group.add(box(0.08, 2.9, bayLength * 0.78, warm, [back - side * 0.22, 1.75, z]));
    group.add(box(0.12, 3.15, 0.12, frame, [back - side * 0.18, 1.7, z - bayLength * 0.39]));
    group.add(box(0.12, 3.15, 0.12, frame, [back - side * 0.18, 1.7, z + bayLength * 0.39]));
    group.add(box(0.12, 0.12, bayLength * 0.8, frame, [back - side * 0.18, 3.2, z]));
    for (let slat = 0; slat < 5; slat += 1) {
      const slatZ = z - bayLength * 0.4 + (bayLength * 0.8 / 5) * (slat + 0.5);
      const awning = box(
        1.6,
        0.09,
        (bayLength * 0.8 / 5) * 0.96,
        sharedMaterial(slat % 2 ? entry.color : '#242a31', { roughness: 0.82 }),
        [side * 20.1, 3.72, slatZ],
      );
      awning.rotation.z = side * 0.18;
      group.add(awning);
    }
    const sign = signs.board(entry.name, '', {
      width: bayLength * 0.7,
      height: 0.54,
      color: entry.color,
      background: '#0a0d12',
      origin: 'arcade',
    });
    sign.position.set(inner - side * 0.16, 4.18, z);
    sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(sign);
    group.add(box(0.1, 0.16, bayLength * 0.5, new THREE.MeshBasicMaterial({ color: entry.color }), [inner - side * 0.22, 4.48, z]));
  }
  return group;
}

/** A lit night-market stall at the kerb, facing the road. */
function marketStall(stall, signs) {
  const group = new THREE.Group();
  const wood = sharedMaterial('#4a3527', { roughness: 0.9 });
  const metal = sharedMaterial('#2b3036', { metalness: 0.55, roughness: 0.45 });
  group.add(box(3.2, 1.0, 1.6, wood, [0, 0.5, 0]));
  group.add(box(3.5, 0.12, 1.95, sharedMaterial('#2a2119', { roughness: 0.85 }), [0, 1.06, 0]));
  [-1.35, 1.35].forEach((x) => {
    [-0.92, 0.92].forEach((z) => group.add(box(0.08, 2.5, 0.08, metal, [x, 1.25, z])));
  });
  for (let i = 0; i < 6; i += 1) {
    const slat = box(0.56, 0.1, 2.5, sharedMaterial(i % 2 ? stall.color : '#d8d2c4', { roughness: 0.82 }), [-1.5 + i * 0.6, 2.62, 0.1]);
    slat.rotation.x = -0.16;
    group.add(slat);
  }
  group.add(box(3.4, 0.08, 0.08, new THREE.MeshBasicMaterial({ color: '#ffd39a' }), [0, 2.42, 1.28]));
  const sign = signs.board(stall.name, stall.sub, {
    width: 3.0,
    height: 0.66,
    color: stall.color,
    background: '#0a0d12',
  });
  sign.position.set(0, 2.05, 0.95);
  group.add(sign);
  group.add(box(2.7, 0.9, 0.06, new THREE.MeshBasicMaterial({ color: '#ffd39a' }), [0, 0.72, 0.83]));
  // Produce crates and a coffee machine on the counter.
  for (let i = 0; i < 3; i += 1) {
    group.add(box(0.55, 0.34, 0.4, sharedMaterial(['#8a6a45', '#b8563f', '#3f6b78'][i], { roughness: 0.9 }), [-0.9 + i * 0.8, 1.25, -0.2]));
  }
  group.add(box(0.5, 0.45, 0.4, sharedMaterial('#c9c3ae', { metalness: 0.5 }), [1.1, 1.35, -0.3]));
  // A short string of bulbs along the front edge.
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd7a2', toneMapped: false });
  for (let i = 0; i < 4; i += 1) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 5, 4), bulbMat);
    bulb.position.set(-1.2 + i * 0.8, 2.3, 1.3);
    group.add(bulb);
  }
  group.position.set(stall.x, 0, stall.z);
  group.rotation.y = stall.facing;
  return group;
}

/** A small parklet with tables, stools and an umbrella. */
function parklet(x, z, rotation = 0) {
  const group = new THREE.Group();
  const wood = sharedMaterial('#4a3a2b', { roughness: 0.9 });
  const metal = sharedMaterial('#23282e', { metalness: 0.5, roughness: 0.5 });
  group.add(box(4.6, 0.16, 3.2, wood, [0, 0.12, 0]));
  [-1.3, 1.3].forEach((tx) => {
    group.add(box(1.1, 0.08, 0.9, wood, [tx, 0.82, 0]));
    group.add(box(0.1, 0.7, 0.1, metal, [tx, 0.45, 0]));
    [-0.7, 0.7].forEach((ox) => {
      group.add(box(0.36, 0.06, 0.36, wood, [tx + ox, 0.5, 0]));
      group.add(box(0.06, 0.45, 0.06, metal, [tx + ox, 0.25, 0]));
    });
  });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), metal);
  pole.position.set(0, 1.2, 0);
  group.add(pole);
  const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.55, 8), sharedMaterial('#b8563f', { roughness: 0.8 }));
  umbrella.position.set(0, 2.45, 0);
  group.add(umbrella);
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}

/** Lit wayfinding totem at the gateway. */
function wayfindingTotem(x, z, signs) {
  const group = new THREE.Group();
  group.add(box(1.0, 0.3, 0.7, sharedMaterial('#242a31', { metalness: 0.5 }), [0, 0.15, 0]));
  group.add(box(0.9, 2.9, 0.5, sharedMaterial('#1c2229', { metalness: 0.55, roughness: 0.4 }), [0, 1.65, 0]));
  const panel = signs.board('MIDTOWN', 'NEON ROOM →  8TH ST   THE CURRENT ←', {
    width: 1.5,
    height: 2.1,
    color: '#7cf6c9',
    background: '#071015',
  });
  panel.position.set(0, 1.7, 0.27);
  panel.rotation.y = Math.PI;
  group.add(panel);
  const strip = box(0.08, 2.6, 0.08, new THREE.MeshBasicMaterial({ color: '#7cf6c9' }), [0.5, 1.6, 0.26]);
  group.add(strip);
  group.position.set(x, 0, z);
  return group;
}

/**
 * Street-name blade on a signal pole.
 *
 * The signals say who goes first, but nothing at a junction named the street.
 * A driver reaching the gateway had "Meridian" and "8th" only from mid-block
 * advertising. One enamel blade per approach fixes that: an atlas board on a
 * galvanised bracket, hung at 3.6 m so it clears a car roof and reads from the
 * kerb. It adds no collider and no texture load.
 */
function streetNameBlade(signs, x, z, { name, sub = 'MIDTOWN · MERIDIAN', rotation = 0 } = {}) {
  const group = new THREE.Group();
  const frame = sharedMaterial('#262c34', { metalness: 0.55, roughness: 0.42 });
  // Bracket back to the pole, then the blade body, then the printed face.
  group.add(box(0.5, 0.06, 0.06, frame, [0.25, 0, -0.09]));
  group.add(box(1.62, 0.38, 0.05, frame, [1.05, 0, 0]));
  const plate = signs.board(name, sub, {
    width: 1.4,
    height: 0.34,
    color: '#ece7d6',
    background: '#1d232a',
  });
  plate.position.set(1.05, 0, 0.031);
  group.add(plate);
  group.position.set(x, 3.62, z);
  group.rotation.y = rotation;
  return group;
}

/**
 * Batch the additive lamp cones. They share one material signature but are
 * transparent, so the normal static batcher leaves them alone; left unmerged
 * every streetlight cone is its own draw call.
 */
function mergeAdditiveGlow(root) {
  const batches = new Map();
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const mat = mesh.material;
    if (!mat || mat.map || !mat.transparent || mat.blending !== THREE.AdditiveBlending || mat.depthWrite !== false) return;
    const key = `${mat.type}|${mat.color?.getHexString?.() || ''}|${mat.opacity}|${mat.side}`;
    if (!batches.has(key)) batches.set(key, { material: mat, meshes: [] });
    batches.get(key).meshes.push(mesh);
  });
  batches.forEach(({ material: source, meshes }) => {
    if (meshes.length < 2) return;
    // Mixed indexed/non-indexed geometry would make mergeGeometries bail out
    // and leave every mesh unbatched, so normalise to non-indexed first: the
    // triangle count is unchanged and the batch actually forms.
    const geometries = meshes.map((mesh) => {
      mesh.updateWorldMatrix(true, false);
      const baked = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      if (!baked.index) return baked;
      const flat = baked.toNonIndexed();
      baked.dispose();
      return flat;
    });
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((geometry) => geometry.dispose());
    meshes.forEach((mesh) => mesh.removeFromParent());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, source);
    mesh.name = 'additive-batch';
    root.add(mesh);
  });
}

/** Catenary strings of warm bulbs over the avenue. One mesh for all bulbs. */
function festoonLights(strings) {
  const bulbGeometries = [];
  const cableGeometries = [];
  const up = new THREE.Vector3(0, 1, 0);
  strings.forEach(({ x1, x2, z, y, count = 11 }) => {
    const points = [];
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      points.push({ x: x1 + (x2 - x1) * t, y: y - Math.sin(t * Math.PI) * 0.55, z });
    }
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const direction = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
      const quaternion = new THREE.Quaternion().setFromUnitVectors(up, direction);
      const midpoint = new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      const cable = new THREE.CylinderGeometry(0.018, 0.018, length, 4);
      cable.applyMatrix4(new THREE.Matrix4().compose(midpoint, quaternion, new THREE.Vector3(1, 1, 1)));
      cableGeometries.push(cable);
    }
    for (let i = 1; i < points.length - 1; i += 1) {
      const point = points[i];
      const bulb = new THREE.SphereGeometry(0.085, 5, 4);
      bulb.translate(point.x, point.y - 0.11, point.z);
      bulbGeometries.push(bulb);
    }
  });
  const cableMaterial = sharedMaterial('#1c2026', { metalness: 0.5, roughness: 0.65 });
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: '#ffd7a2', toneMapped: false });
  const cableMesh = cableGeometries.length ? new THREE.Mesh(mergeGeometries(cableGeometries, false), cableMaterial) : null;
  const bulbMesh = bulbGeometries.length ? new THREE.Mesh(mergeGeometries(bulbGeometries, false), bulbMaterial) : null;
  cableGeometries.forEach((geometry) => geometry.dispose());
  bulbGeometries.forEach((geometry) => geometry.dispose());
  if (cableMesh) cableMesh.name = 'festoon-cable';
  if (bulbMesh) bulbMesh.name = 'festoon-bulbs';
  return { cableMesh, bulbMesh, bulbMaterial };
}

/** Radiant pools on the wet asphalt, merged with per-vertex colours. */
function lightPools(entries) {
  const texture = createLightPoolTexture();
  const geometries = entries.map(({ x, z, size = 8, color }) => {
    const geometry = new THREE.PlaneGeometry(size, size * 0.72);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(x, PAINT_Y + 0.007, z);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < geometry.attributes.position.count; i += 1) {
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  });
  if (!geometries.length) return null;
  const merged = mergeGeometries(geometries, false);
  geometries.forEach((geometry) => geometry.dispose());
  if (!merged) return null;
  return new THREE.Mesh(
    merged,
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.4,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
}

/** Three soft steam plumes rising from the road; the only per-frame props. */
function steamPlumes(points) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(220,230,240,0.5)');
  gradient.addColorStop(0.5, 'rgba(190,205,220,0.16)');
  gradient.addColorStop(1, 'rgba(180,195,210,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return points.map(({ x, z, phase = 0 }) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    sprite.position.set(x, 0.5, z);
    sprite.userData.steam = { phase, x, z };
    return sprite;
  });
}

export function buildDistrict({
  settings = { propDensity: 1 },
  events = [],
  mogul = null,
  hour = 22,
  day = 1,
  weather = null,
  quality = 'pc',
  district = MIDTOWN_DISTRICT,
} = {}) {
  const root = new THREE.Group();
  root.name = 'scene-district';
  // One builder for every district: the config decides the building mix,
  // storefronts, furniture and lighting. Midtown's preset is the authored bank.
  const plan = planDistrict(district);
  const buildings = plan.buildings;
  const landmarks = plan.landmarks;
  const npcs = plan.npcs;
  const poolTint = plan.lighting.poolTint;
  // Spawns and mission anchors are the authored ones where they still make
  // sense; a district built from another preset gets safe substitutes rather
  // than Midtown coordinates that now sit inside a different footprint.
  const safeSpawn = (preferred) => (pointInCollider(preferred, plan.colliders) ? DISTRICT_FREE_ROAM_SPAWN : preferred);
  const spawn = safeSpawn(DISTRICT_SPAWN);
  const freeRoamSpawn = safeSpawn(DISTRICT_FREE_ROAM_SPAWN);
  const vanSpawn = safeSpawn(DISTRICT_VAN_SPAWN);
  const firstLandmark = landmarks.find((landmark) => landmark.entrance) || null;
  const authoredTriggerLandmark = landmarks.find(
    (landmark) => landmark.entrance
      && Math.hypot(landmark.entrance.x - DISTRICT_TRIGGERS.venue.x, landmark.entrance.z - DISTRICT_TRIGGERS.venue.z) < 8,
  );
  const triggers = authoredTriggerLandmark || !firstLandmark
    ? DISTRICT_TRIGGERS
    : {
      venue: { x: firstLandmark.entrance.x, z: firstLandmark.entrance.z, radius: 9 },
      booth: { x: firstLandmark.entrance.x + 2.4, z: firstLandmark.entrance.z + 2.4, radius: 2.6 },
      soundcheck: { x: firstLandmark.entrance.x + 2.4, z: firstLandmark.entrance.z + 2.4, radius: 3.2 },
    };
  const density = settings.propDensity ?? 1;
  const withPracticals = (settings.dynamicLights ?? 0) > 0;
  // Every practical light is a per-fragment cost on every lit material, so the
  // district budgets them once and lets emissive signs, cones and wet-road
  // pools carry the rest of the glow. Mobile profiles pass 0-2.
  const lightBudget = Math.min(plan.lighting.practicals, settings.dynamicLights ?? 4);
  const signs = createSignStudio({ atlases: 2, cols: 8, rows: 16, tileW: 256, tileH: 64 });

  const sky = skyDome();
  root.add(sky);

  // Ground: one 460 m slab at GROUND_Y. The carriageways are a separate, higher
  // layer made of a partitioned network — no two asphalt rectangles overlap, so
  // the junctions stop fighting for depth. Both materials are kept so the
  // weather layer can darken and gloss the roads when it rains.
  const groundSurfaceInstance = groundMaterial();
  const carriagewaySurfaceInstance = carriagewayMaterial();
  const groundPlane = new THREE.Mesh(slabGeometry(460, 460, 0, 20, GROUND_Y), groundSurfaceInstance);
  groundPlane.name = 'ground-plane';
  groundPlane.receiveShadow = true;
  root.add(groundPlane);
  const carriageways = mergedSlab(carriagewayRects(), ROAD_Y, ROAD_TILE, carriagewaySurfaceInstance, 'carriageways');
  root.add(carriageways);
  const roads = [groundSurfaceInstance, carriagewaySurfaceInstance];

  // Building aprons sit 30 mm above the public footway (a real step up to a
  // forecourt) instead of exactly on top of it, which was another surface pair
  // in the same 22 cm plane fighting for depth around every block.
  buildings.filter((b) => b.style !== 'lot').forEach((building) => {
    root.add(sidewalk(building.w + SIDEWALK_WIDTH * 2, building.d + SIDEWALK_WIDTH * 2, building.x, building.z, {
      top: PAD_Y,
      surface: apronMaterial(),
      tile: 4.8,
    }));
  });

  // Footways are generated from the road data rather than hand-placed. Cross
  // streets own their full width and their corner squares; the avenue and side
  // street footways are cut out of that footprint, so no slab ever lies across a
  // carriageway (the old 280 m strips did, at every junction) and no two slabs
  // share a top face.
  footwayRects().forEach((rect) => root.add(pavementRun(rect.w, rect.d, rect.x, rect.z)));

  // Dropped kerbs and bike parking. Built before the kerb so each crossing can
  // cut its own gap in the stone, and added before the static merge. Racks sit
  // on the pavement centreline, away from junction mouths and tree pits.
  const streetFurniture = buildStreetFurniture({
    intersections: INTERSECTIONS,
    roadsX: ROADS_X,
    roadsZ: ROADS_Z,
    footways: footwayRects(),
    carriageways: carriagewayRects(),
    trees: plan.furniture.trees,
    quality,
    density,
    roadY: ROAD_Y,
    footwayY: FOOTWAY_Y,
  });

  // Kerbs: a real 24 cm edge along every carriageway, stopping at each junction
  // mouth and at every dropped kerb. The old pair of 356 m boxes ran straight
  // across all four cross streets — a 30 cm wall through every intersection.
  const curb = kerbMaterial();
  const kerbGeometries = kerbRects()
    .flatMap((rect) => subtractRectHoles(rect, streetFurniture.kerbCutouts))
    .map((rect) => new THREE.BoxGeometry(rect.w, KERB_TOP + 0.02, rect.d)
      .translate(rect.x, KERB_TOP - 0.13, rect.z));
  if (kerbGeometries.length) {
    const merged = mergeGeometries(kerbGeometries, false);
    kerbGeometries.forEach((geometry) => geometry.dispose());
    const kerbMesh = new THREE.Mesh(merged, curb);
    kerbMesh.name = 'kerb-stones';
    kerbMesh.receiveShadow = true;
    root.add(kerbMesh);
  }

  // The gutter channel sits between the kerb face and the lane, so the road edge
  // reads as asphalt → wet channel → granite → paving, in that order.
  root.add(mergedSlab(gutterRects(), ROAD_Y + 0.008, ROAD_TILE, gutterMaterial(), 'gutter-channels'));

  // Street-level detail: covers, tar repairs, gum, cracks, standing water and a
  // grime band under the kerb. Five merged decal layers instead of one mesh per
  // mark, no colliders and no lights. The water is built from the same weather
  // the sky reads, so a rainy load starts with puddles that match.
  const streetDetail = buildStreetDetail({
    carriageways: carriagewayRects(),
    footways: footwayRects(),
    gutters: gutterRects(),
    roadY: ROAD_Y,
    footwayY: FOOTWAY_Y,
    quality,
    wetness: weather?.wetness ?? 0,
    seed: 808,
  });
  root.add(streetDetail.group);
  let detailWetness = Number(weather?.wetness ?? 0);

  // Tactile pads on all four corners of every junction, where the dropped kerb
  // and the crosswalk meet. Mustard is deliberate: it is the one saturated
  // colour on the footway, which is how a crossing announces itself.
  const tactileGeometries = [];
  INTERSECTIONS.forEach((intersection) => {
    const xRoad = ROADS_X.find((road) => Math.abs(intersection.z - road.z) <= road.d / 2 && Math.abs(intersection.x - road.x) <= road.w / 2);
    const zRoad = ROADS_Z.find((road) => Math.abs(intersection.x - road.x) <= road.w / 2 && Math.abs(intersection.z - road.z) <= road.d / 2);
    if (!xRoad || !zRoad) return;
    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        const x = intersection.x + sx * (zRoad.w / 2 + 0.62);
        const z = intersection.z + sz * (xRoad.d / 2 + 0.72);
        // A thin box, not a plane: its edges bury into the slab, so no hairline
        // gap opens under the pad when the camera is low.
        tactileGeometries.push(new THREE.BoxGeometry(1.5, 0.012, 1.05)
          .translate(x, FOOTWAY_Y + 0.004, z));
      });
    });
  });
  if (tactileGeometries.length) {
    const merged = mergeGeometries(tactileGeometries, false);
    tactileGeometries.forEach((geometry) => geometry.dispose());
    const tactile = new THREE.Mesh(merged, tactileMaterial());
    tactile.name = 'tactile-paving';
    tactile.receiveShadow = true;
    root.add(tactile);
  }

  // The tactile pads above mark where a crossing meets the footway. The ramps
  // themselves were cut into the kerb above; adding their group here keeps the
  // street-furniture draw calls together with the rest of the pavement layer.
  root.add(streetFurniture.group);

  // Cast-iron gully grates along the avenue gutters, flush in the channel. One
  // merged mesh for all of them; they are the detail that tells the eye the
  // road has drainage rather than a painted edge.
  const grateSurface = sharedMaterial('#2b2f35', { roughness: 0.55, metalness: 0.45 });
  const grateGeometries = [];
  ROADS_Z.forEach((road) => {
    const gaps = ROADS_X.map((other) => [other.z - other.d / 2 - 2, other.z + other.d / 2 + 2]);
    [-1, 1].forEach((side) => {
      const x = road.x + side * (road.w / 2 - 0.17);
      for (let z = road.z - road.d / 2 + 14; z < road.z + road.d / 2; z += 26) {
        if (gaps.some(([a, b]) => z > a && z < b)) continue;
        grateGeometries.push(new THREE.BoxGeometry(0.42, 0.012, 0.62)
          .translate(x, ROAD_Y + 0.012, z));
      }
    });
  });
  if (grateGeometries.length) {
    const merged = mergeGeometries(grateGeometries, false);
    grateGeometries.forEach((geometry) => geometry.dispose());
    const grates = new THREE.Mesh(merged, grateSurface);
    grates.name = 'gully-grates';
    root.add(grates);
  }

  // Street-level facade depth: a stone plinth the buildings stand on and
  // downpipes at their corners. Both are merged into single meshes, because the
  // district has enough draw calls already. At eye height this is what stops a
  // facade meeting the pavement with a raw intersection.
  const detailMeshes = [];
  const plinthSurface = pbrMaterial('concrete-polished', { roughness: 0.88, metalness: 0.04 });
  const pipeSurface = pbrMaterial('iron-cast', { roughness: 0.7, metalness: 0.15 });
  const plinthGeometries = [];
  const pipeGeometries = [];
  buildings.filter((b) => b.style !== 'lot').forEach((building) => {
    plinthGeometries.push(new THREE.BoxGeometry(building.w + 0.18, 0.42, building.d + 0.18)
      .translate(building.x, PAD_Y + 0.21, building.z));
    const pipeHeight = Math.min(4.6, Math.max(3, (building.h ?? building.height ?? 12) - 1));
    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        const x = building.x + sx * (building.w / 2 - 0.08);
        const z = building.z + sz * (building.d / 2 - 0.08);
        pipeGeometries.push(new THREE.CylinderGeometry(0.055, 0.055, pipeHeight, 8)
          .translate(x, PAD_Y + pipeHeight / 2, z));
      });
    });
  });
  if (plinthGeometries.length) {
    const merged = mergeGeometries(plinthGeometries, false);
    plinthGeometries.forEach((geometry) => geometry.dispose());
    const plinths = new THREE.Mesh(merged, plinthSurface);
    plinths.name = 'facade-plinths';
    plinths.receiveShadow = true;
    plinths.castShadow = true;
    // The plinth reads only within a few metres of a facade; see createDetailLod.
    plinths.userData.detailLod = 'fine';
    root.add(plinths);
    detailMeshes.push(plinths);
  }
  if (pipeGeometries.length) {
    const merged = mergeGeometries(pipeGeometries, false);
    pipeGeometries.forEach((geometry) => geometry.dispose());
    const pipes = new THREE.Mesh(merged, pipeSurface);
    pipes.name = 'downpipes';
    pipes.userData.detailLod = 'fine';
    root.add(pipes);
    detailMeshes.push(pipes);
  }

  // Expansion joints on the avenue footways.
  const joint = sharedMaterial('#3f444b', { roughness: 0.92 });
  ROADS_Z.forEach((road) => {
    [-1, 1].forEach((side) => {
      const x = road.x + side * (road.w / 2 + FOOTWAY_WIDTH / 2);
      for (let z = road.z - road.d / 2 + 6; z < road.z + road.d / 2; z += 6) {
        root.add(box(FOOTWAY_WIDTH - 0.1, 0.02, 0.12, joint, [x, FOOTWAY_Y + 0.004, z]));
      }
    });
  });

  // Lane paint. The dashes stop short of every junction box instead of running
  // through it, and each junction gets a clean unmarked pad, crosswalk stripes
  // on both approaches and a stop line for the approach half.
  const lanePaint = [];
  const pedestrianCrossings = [];
  const junctionGapsZ = ROADS_X.map((road) => [road.z - road.d / 2 - 1.5, road.z + road.d / 2 + 1.5]);
  const junctionGapsX = ROADS_Z.map((road) => [road.x - road.w / 2 - 1.5, road.x + road.w / 2 + 1.5]);
  const inGap = (from, to, gaps) => gaps.some(([a, b]) => to > a && from < b);
  for (let z = -148; z <= 202; z += 14) {
    if (inGap(z - 3, z + 3, junctionGapsZ)) continue;
    lanePaint.push(roadDecal(0.34, 6, 0, z, { color: '#d8c98a', opacity: 0.62 }));
    lanePaint.push(roadDecal(0.16, 6, 6.2, z + 3, { color: '#cfd6dd', opacity: 0.28 }));
    lanePaint.push(roadDecal(0.16, 6, -6.2, z + 3, { color: '#cfd6dd', opacity: 0.28 }));
  }
  ROADS_X.forEach((road) => {
    for (let x = -136; x <= 136; x += 14) {
      if (inGap(x - 3, x + 3, junctionGapsX)) continue;
      lanePaint.push(roadDecal(6, 0.3, x, road.z, { color: '#d8c98a', opacity: 0.55 }));
    }
  });
  INTERSECTIONS.forEach((intersection) => {
    const xRoad = ROADS_X.find((road) => Math.abs(intersection.z - road.z) <= road.d / 2 && Math.abs(intersection.x - road.x) <= road.w / 2);
    const zRoad = ROADS_Z.find((road) => Math.abs(intersection.x - road.x) <= road.w / 2 && Math.abs(intersection.z - road.z) <= road.d / 2);
    if (!xRoad || !zRoad) return;
    [-1, 1].forEach((side) => {
      // Crossing over the avenue, just outside the junction box, then the stop
      // line for the approach half behind it.
      const overZ = intersection.z + side * (xRoad.d / 2);
      const stripesZ = zRoad.w / 2 - 1.1;
      for (let offset = -stripesZ + 0.55; offset <= stripesZ; offset += 1.3) {
        lanePaint.push(roadDecal(0.55, 3.2, zRoad.x + offset, overZ + side * 3.2, { color: '#e6e2d6', opacity: 0.8 }));
      }
      lanePaint.push(roadDecal(zRoad.w / 2 - 1.2, 0.36, zRoad.x + side * (zRoad.w / 4), overZ + side * 1.15, { color: '#e6e2d6', opacity: 0.72 }));
      // Crossing over the cross street, on the same junction edge.
      const overX = intersection.x + side * (zRoad.w / 2);
      const crossing=districtCornerCrossing(intersection,xRoad,zRoad,side);
      // One visible signalized walker per sampled district, including Mobile Low.
      if(intersection.id==='eighth-meridian'&&side===1)pedestrianCrossings.push(crossing);
      const stripesX = xRoad.d / 2 - 1.1;
      for (let offset = -stripesX + 0.55; offset <= stripesX; offset += 1.3) {
        lanePaint.push(roadDecal(3.2, 0.55, crossing.x, xRoad.z + offset, { color: '#e6e2d6', opacity: 0.8 }));
      }
      lanePaint.push(roadDecal(0.36, xRoad.d / 2 - 1.2, overX + side * 1.15, xRoad.z + side * (xRoad.d / 4), { color: '#e6e2d6', opacity: 0.72 }));
    });
  });
  mergeRoadPaint(lanePaint).forEach((batch) => root.add(batch));

  // Building shells and lit shop interiors are atlas batches: one material for
  // all facades and one for every storefront, rather than one draw call each.
  const facades = buildFacadeBatches(buildings);
  facades.meshes.forEach((mesh) => root.add(mesh));
  const shopfronts = buildShopfrontBatch(buildings);
  if (shopfronts.mesh) root.add(shopfronts.mesh);

  // Rooftop/HVAC layer: planned from the real footprints and budgeted per
  // profile. Added before the static merge, which folds its 397 source meshes
  // into a handful of per-material batches (no rooftop material survives in the
  // scene's top material buckets).
  const rooftops = createRooftops({ buildings, profile: quality });
  root.add(rooftops.group);

  const streetballVenues = plan.id === MIDTOWN_DISTRICT.id ? [WEST_END_COURT, TGG_BOUTIQUE] : [];
  const streetballCourt = streetballVenues.length ? buildStreetballCourt(root, WEST_END_COURT) : null;
  if (streetballCourt) buildStreetballBoutique(root);

  // Buildings, colliders and landmark dressing.
  buildings.forEach((building) => {
    if (building.custom === 'crown') return;
    if (building.style === 'lot') {
      // Park-and-ride: marked bays and low kerbs, no building.
      const lot = new THREE.Mesh(
        new THREE.PlaneGeometry(building.w, building.d),
        new THREE.MeshStandardMaterial({ color: '#20242b', roughness: 0.6, metalness: 0.2 }),
      );
      lot.rotation.x = -Math.PI / 2;
      lot.position.set(building.x, ROAD_Y, building.z);
      root.add(lot);
      for (let i = 0; i < 5; i += 1) {
        const bay = roadDecal(0.16, 5, building.x - building.w / 2 + 4 + i * 6.4, building.z, { color: '#c9c3ae', opacity: 0.35 });
        bay.position.y = PAINT_Y;
        root.add(bay);
      }
      const pay = box(2.4, 2.6, 1.6, sharedMaterial('#2c323a', { metalness: 0.4 }), [building.x - 10, 1.3, building.z + 4]);
      root.add(pay);
      const paySign = signs.board('PARK & RIDE', '$6 ALL NIGHT', { width: 2.2, height: 1.0, color: '#f0a35e' });
      paySign.position.set(building.x - 10, 3.1, building.z + 4.5);
      root.add(paySign);
      return;
    }
    root.add(buildingMesh(building, { withPracticals, signs, units: plan.retail[building.id] || [], signage: plan.features.signage }));
  });

  const driveThru = landmarks.some(row=>row.id==='meridian-diner') ? buildMeridianDriveThru(root) : null;

  // Street furniture and lighting.
  plan.lighting.streetlights.forEach((lamp, index) => {
    root.add(streetlight(lamp, withPracticals && index < Math.min(2, lightBudget)));
  });

  // Blade signs along the avenue: authored Midtown place names. A district
  // whose config switches signage off must not inherit them at fixed points.
  if (plan.features.signage) NEON_SIGNS.forEach((entry, index) => {
    const board = signs.board(entry.title, entry.subtitle, { width: entry.width, height: entry.height, color: entry.color, background: '#080b10' });
    board.position.set(entry.x, 6.8, entry.z);
    board.rotation.y = entry.rotation;
    root.add(board);
    const bar = box(0.12, entry.height + 0.4, 0.12, new THREE.MeshBasicMaterial({ color: entry.color }), [entry.x, 6.3, entry.z]);
    root.add(bar);
    if (withPracticals && index < 1) {
      const glow = new THREE.PointLight(entry.color, 70, 13, 2);
      glow.position.set(entry.x + Math.sin(entry.rotation) * -1.2, 5.6, entry.z + Math.cos(entry.rotation) * -1.2);
      root.add(glow);
    }
  });
  const signalHeads = [];
  INTERSECTIONS.forEach((intersection) => {
    const primary = trafficSignal(intersection.x + 12, intersection.z - 9, 0, {
      axis: 'z',
      intersectionId: intersection.id,
    });
    root.add(primary);
    signalHeads.push(primary);
    const cross = trafficSignal(intersection.x - 12, intersection.z + 9, Math.PI, {
      axis: 'x',
      intersectionId: intersection.id,
    });
    root.add(cross);
    signalHeads.push(cross);
    // Name both streets on the poles themselves. The blade hangs perpendicular
    // to its approach: the northbound driver reads the cross street, the
    // southbound driver reads the avenue. No new post stands on the footway, so
    // no walking route or collider changes.
    const [crossName, avenueName] = intersection.name.split('/').map((part) => part.trim());
    root.add(streetNameBlade(signs, intersection.x + 12, intersection.z - 9, {
      name: crossName,
      rotation: Math.PI,
    }));
    root.add(streetNameBlade(signs, intersection.x - 12, intersection.z + 9, {
      name: avenueName || 'Meridian',
      rotation: 0,
    }));
  });
  if (plan.id === MIDTOWN_DISTRICT.id) {
    const pole=box(.16,3.2,.16,sharedMaterial('#56605e',{roughness:.65}),[-136,1.60,55.1]);
    const panel=signs.board('I-277 WEST','I-77 NORTH',{width:3.65,height:1.18,background:'#1b5437',color:'#fff5db'});
    panel.name='i277-ninth-street-direction-sign';
    panel.position.set(-136,3.14,55.1);panel.rotation.y=Math.PI/2;root.add(pole,panel);
  }
  const propDetail = settings.detail || 'high';
  PARKED_CARS.forEach((car) => root.add(kitParkedCar({ ...car, detail: propDetail, name: 'midtown-parked-car' })));
  if (density >= 0.5) {
    plan.furniture.benches.forEach(({ x, z, rotation }) => root.add(bench(x, z, rotation)));
    plan.furniture.planters.forEach(({ x, z }) => root.add(planter(x, z)));
    plan.furniture.hydrants.forEach(({ x, z }) => root.add(hydrant(x, z)));
    if (signs) root.add(busShelter(-19, -26, Math.PI / 2, signs));
    // Bins.
    plan.furniture.bins.forEach(({ x, z }) => {
      root.add(box(0.7, 1.1, 0.7, sharedMaterial('#2f4a3c', { metalness: 0.3 }), [x, 0.55, z]));
    });
  }
  // Keep the two backdrop towers behind the new street-level lot.
  root.add(skyline({townPlaza:plan.id === MIDTOWN_DISTRICT.id}));

  // Stage door on the alley side of The Neon Room: line check and live set.
  root.add(box(0.22, 3.2, 2.6, sharedMaterial('#0b0c10', { metalness: 0.4 }), [22.86, 1.6, -52]));
  root.add(box(0.5, 0.14, 0.4, new THREE.MeshBasicMaterial({ color: '#9fe8d8' }), [22.6, 4.3, -52]));
  const stageSign = signs.board('STAGE DOOR', 'LINE CHECK · CREW ONLY', { width: 2.6, height: 0.9, color: '#7cf6c9' });
  stageSign.position.set(22.62, 3.66, -52);
  stageSign.rotation.y = -Math.PI / 2;
  root.add(stageSign);

  // Gateway into Midtown: a lit truss over the avenue, with pylons, banners and
  // a sign facing the free-roam spawn. This is the visual promise of the
  // district rather than a bare beam.
  const gateway = new THREE.Group();
  const gateMat = sharedMaterial('#232a31', { metalness: 0.65, roughness: 0.35 });
  const gateTube = new THREE.MeshBasicMaterial({ color: '#ff6f9f' });
  [-16, 16].forEach((x) => {
    gateway.add(box(2.4, 1.0, 2.4, gateMat, [x, 0.5, 0]));
    gateway.add(box(0.9, 7.4, 0.9, gateMat, [x, 4.2, 0]));
    gateway.add(box(0.1, 6.6, 0.1, gateTube, [x + 0.52, 4.2, 0.5]));
    gateway.add(box(0.1, 6.6, 0.1, gateTube, [x - 0.52, 4.2, 0.5]));
    gateway.add(box(1.4, 0.25, 1.4, gateMat, [x, 8.05, 0]));
    gateway.add(box(0.5, 0.5, 0.5, gateTube, [x, 8.4, 0]));
    const banner = signs.board('MERIDIAN', 'ROUTE 9 · MIDTOWN', {
      width: 1.7,
      height: 5.0,
      color: '#ff8fb4',
      background: '#120a10',
    });
    banner.position.set(x, 4.4, -0.72);
    banner.rotation.y = Math.PI;
    gateway.add(banner);
  });
  gateway.add(box(33.6, 0.55, 0.55, gateMat, [0, 7.5, 0]));
  for (let x = -14; x <= 14; x += 3.5) gateway.add(box(0.14, 1.2, 0.14, gateMat, [x, 6.9, 0]));
  gateway.add(box(33.6, 0.1, 0.1, gateTube, [0, 7.84, 0.2]));
  gateway.add(box(33.6, 0.08, 0.08, gateTube, [0, 7.16, 0.22]));
  const gatewaySign = signs.board('MIDTOWN', 'THE NEON ROOM · 8TH STREET · MERIDIAN', {
    width: 13,
    height: 2.3,
    color: '#ff8fb4',
    background: '#120a10',
  });
  gatewaySign.position.set(0, 6.25, -0.45);
  gatewaySign.rotation.y = Math.PI;
  gateway.add(gatewaySign);
  const gatewayBack = signs.board('MIDTOWN', 'MERIDIAN · 8TH STREET', {
    width: 11,
    height: 2.1,
    color: '#ff8fb4',
    background: '#120a10',
  });
  gatewayBack.position.set(0, 6.25, 0.45);
  gateway.add(gatewayBack);
  gateway.position.set(0, 0, -82);
  root.add(gateway);

  // Landmark objective anchors.
  const venueRing = objectiveRing(5.5);
  venueRing.position.set(triggers.venue.x, 0, triggers.venue.z);
  root.add(venueRing);
  const boothRing = objectiveRing(1.6);
  boothRing.position.set(triggers.booth.x, 0, triggers.booth.z);
  root.add(boothRing);

  // A few parked extras in the lot for scale.
  [[30, -132, 0], [46, -132, 0]].forEach(([x, z, heading]) => root.add(kitParkedCar({ x, z, heading, color: '#3a3f47', detail: propDetail, name: 'midtown-parked-car' })));

  // Street lighting beyond the practical budget: festoons over the avenue,
  // coloured pools on the asphalt and steam from the road.
  const festoons = festoonLights([
    { x1: -15.5, x2: 15.5, z: -83, y: 5.7, count: 12 },
    { x1: -15.5, x2: 15.5, z: -66, y: 6.4, count: 12 },
    { x1: -15.5, x2: 15.5, z: -30, y: 6.6, count: 12 },
    { x1: -15.5, x2: 15.5, z: 10, y: 6.6, count: 12 },
    { x1: -15.5, x2: 15.5, z: 50, y: 6.6, count: 12 },
    { x1: -15.5, x2: 15.5, z: 92, y: 6.6, count: 12 },
    { x1: -15.5, x2: 15.5, z: 134, y: 6.6, count: 12 },
  ]);
  if (festoons.cableMesh) root.add(festoons.cableMesh);
  if (festoons.bulbMesh) root.add(festoons.bulbMesh);

  const poolEntries = [];
  buildings.forEach((building) => {
    if (!building.storefront || building.style === 'lot' || building.custom) return;
    const palette = WALL_STYLES[building.style] || WALL_STYLES.brick;
    poolEntries.push({ x: building.x - building.w * 0.2, z: building.z + building.d / 2 + 2.4, size: 9, color: poolTint || palette.lit });
    poolEntries.push({ x: building.x + building.w * 0.2, z: building.z - building.d / 2 - 2.4, size: 9, color: poolTint || palette.lit });
  });
  poolEntries.push({ x: 0, z: -82, size: 20, color: poolTint || '#ff8fb4' });
  poolEntries.push({ x: 0, z: -92, size: 14, color: poolTint || '#ffd7a2' });
  // The district can only spend one or two practical lights on the whole avenue,
  // so most lamp heads were a bright lens over a black pavement. Every
  // luminaire now casts an additive pool where its arm actually reaches: the
  // lamp is drawn at local x = 2.02 and rotated by `face`, so the pool sits
  // under the luminaire rather than under the pole.
  plan.lighting.streetlights.forEach((lamp) => {
    const face = lamp.face || 0;
    poolEntries.push({
      x: lamp.x + 2.02 * Math.cos(face),
      z: lamp.z - 2.02 * Math.sin(face),
      size: 7,
      color: poolTint || '#ffd7a3',
    });
  });
  const pools = lightPools(poolEntries);
  if (pools) {
    pools.name = 'light-pools';
    root.add(pools);
  }

  const steam = steamPlumes([
    { x: 12.5, z: -88, phase: 0 },
    { x: -13.5, z: -58, phase: 0.37 },
    { x: 15.5, z: 14, phase: 0.71 },
  ]);
  steam.forEach((sprite) => root.add(sprite));

  // Kerb life: a lit arcade, market pitches, street trees, parklets and
  // wayfinding. The arcade is what closes the gap between the road and the
  // set-back building line.
  if (plan.furniture.arcades) {
    ARCADE_RUNS.forEach((run) => root.add(streetArcade(run.side, run.startZ, run.endZ, signs, run.seed)));
  }
  plan.furniture.stalls.forEach((stall) => root.add(marketStall(stall, signs)));
  const treeDetail = settings.detail || 'high';
  if (density >= 0.35) {
    plan.furniture.trees.forEach((tree, index) => {
      root.add(kitStreetTree(tree.x, tree.z, index * 2.1, { detail: treeDetail }));
    });
  }
  if (density >= 0.5) {
    if (plan.furniture.parklets) {
      root.add(parklet(-19.5, 40, Math.PI / 2));
      root.add(parklet(19.5, 34, -Math.PI / 2));
    }
    root.add(wayfindingTotem(-13.4, -90, signs));
    root.add(wayfindingTotem(13.4, -90, signs));
  }

  // Signs, once every board has been placed, become one mesh per atlas.
  signs.finish(root);

  // Static props account for most of Midtown's draw calls; batch them after
  // everything is placed. Roads, signal lenses and the objective rings stay
  // separate because the runtime mutates them. A signal's pole, arm and housing
  // are static even though its lenses are repainted every phase.
  const signalLenses = signalHeads.flatMap((head) =>
    head.children.filter((child) => child.geometry?.type === 'CircleGeometry'),
  );
  mergeStaticProps(root, {
    chunkSize: settings.mobile ? 80 : 260,
    skip: [venueRing, boothRing, ...signalLenses],
    skipMaterials: new Set(roads),
  });
  mergeAdditiveGlow(root);

  // TGG Reality Engine. Added after the static merge on purpose: an
  // InstancedMesh is still `isMesh`, so batching it would fold the instances
  // away. The layer is additive — it never edits a district mesh, a collider or
  // a gameplay coordinate, and it costs a fixed number of draw calls.
  const reality = applyReality({
    root,
    buildings,
    roads,
    carriageways: carriagewayRects(),
    quality,
    settings,
    hour,
    weather,
    footwayY: FOOTWAY_Y,
    roadY: ROAD_Y,
  });

  // Studio Row 2026 and Studio 808's frontage are authored Midtown streets,
  // not district furniture: another preset can switch them off rather than
  // carry a copied block of Midtown into its layout.
  let studioStreet = null;
  let studioRow = null;
  if (plan.features.studioRow) {
    // Studio Row 2026: the visual acceptance street. Added after the static
    // batch so its glass, interiors, practicals and animated shop tubes stay
    // authored objects instead of being folded into one merged mesh.
    studioStreet = buildStudioRow2026({
      settings: {
        propDensity: density,
        dynamicLights: settings.dynamicLights ?? 0,
        anisotropy: settings.anisotropy ?? 4,
        detail: settings.detail || 'high',
      },
    });
    // Batch the street's static dressing (railings, frames, furniture) by
    // material before it joins the district. Textured roads, glass, signs and
    // additive pools stay separate, as do the two practicals.
    // Parked cars keep their own group (the street exposes them as `cars`), so
    // the street batch steps around them; each car batches its own parts.
    mergeStaticProps(studioStreet.group, { chunkSize: 160, skip: studioStreet.cars || [] });
    root.add(studioStreet.group);

    // Studio 808's own frontage: the door the Act 1 crate is carried to, the
    // label office beside it and the two late shops that finish the row. Its
    // glass, emissive signage and bulbs are animated by material, not by node, so
    // the static merge can fold the rest into per-material batches.
    // One profile mapping for the whole runtime: the same chain the loader picks.
    const studioRowQuality = chainForQuality(quality) === 'android' ? 'android' : 'pc';
    studioRow = buildStudioRowFrontage({
      quality: studioRowQuality,
      settings: {
        propDensity: density,
        dynamicLights: settings.dynamicLights ?? 0,
        anisotropy: settings.anisotropy ?? 4,
        detail: settings.detail || (studioRowQuality === 'android' ? 'medium' : 'high'),
      },
    });
    mergeStaticProps(studioRow.group, { chunkSize: 160, skip: studioRow.cars || [] });
    root.add(studioRow.group);
  }

  // THE CROWN is authored after the static merge: its crown fins, marquee bulbs
  // and sweeping searchlights are animated every frame, so they must stay
  // separate meshes rather than disappear into a batch.
  const crownBuilding = buildings.find((building) => building.custom === 'crown');
  const crown = crownBuilding ? buildCrownExterior(crownBuilding, { withPracticals }) : null;
  if (crown) root.add(crown.group);

  const festoonBase = new THREE.Color('#ffd7a2');
  let litHour = null;
  let nightLevel = 1;
  function animate(time, { reducedMotion = false, hour = 22 } = {}) {
    if (crown) crown.animate(time, { reducedMotion });
    // The clock drives the shop lights, window emissive and lamp pools. Two
    // decimal places is finer than the eye can follow and keeps this free.
    const hourKey = Math.round(hour * 100) / 100;
    if (hourKey !== litHour) {
      litHour = hourKey;
      nightLevel = nightFactor(hour);
      studioStreet?.setLighting?.(hour);
      studioRow?.setLighting?.(hour);
    }
    uptownPlaza?.update(time,{reducedMotion,hour});
    if (!reducedMotion) studioStreet?.animate(1 / 60);
    if (!reducedMotion) studioRow?.animate(1 / 60);
    const breathe = reducedMotion ? 1 : 0.94 + Math.sin(time * 1.5) * 0.06;
    if (shopfronts.material) shopfronts.material.emissiveIntensity = 0.5 * breathe;
    // Lit windows are emissive at night and near-black by day, so the district
    // stops reading as a wall of painted rectangles after dark.
    const glow = 0.12 + nightLevel * 0.95;
    facades.materials.forEach((mat) => {
      mat.emissiveIntensity = glow * breathe;
    });
    // Planting, rain and the wet-road response follow the same clock and the
    // same wetness the footway puddles use.
    reality.update(time, { hour, wetness: detailWetness });
    signs.materials.forEach((mat) => mat.color.setScalar(reducedMotion ? 1 : 0.98 + Math.sin(time * 0.9) * 0.02));
    if (festoons.bulbMaterial) {
      const warmth = reducedMotion ? 1 : 0.94 + Math.sin(time * 2.1) * 0.06;
      festoons.bulbMaterial.color.copy(festoonBase).multiplyScalar(warmth);
    }
    if (!reducedMotion) {
      steam.forEach((sprite, index) => {
        const phase = ((time * 0.055 + sprite.userData.steam.phase + index * 0.11) % 1);
        sprite.position.y = 0.5 + phase * 3.2;
        sprite.material.opacity = Math.sin(phase * Math.PI) * 0.2;
        sprite.scale.setScalar(1.2 + phase * 2.4);
      });
    } else {
      steam.forEach((sprite) => {
        sprite.material.opacity = 0.06;
        sprite.scale.setScalar(2);
      });
    }
  }


  // Tonight's bookings reach the street: a marquee over the door, a queue on
  // the pavement and one practical pulling the eye down the block. The layer is
  // live — `setEvents` is called again when a booking is accepted, played or
  // rolled over, and it only rebuilds when the night actually changes.
  const eventLayer = new THREE.Group();
  eventLayer.name = 'district-bookings';
  root.add(eventLayer);
  let eventKey = null;

  function disposeEventChild(child) {
    child.traverse?.((node) => {
      if (!node.isMesh) return;
      node.geometry?.dispose?.();
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => material?.dispose?.());
    });
  }

  function setEvents(nextEvents = []) {
    if (!plan.features.events) return;
    const eventPlan = planEventDressing(nextEvents);
    const key = eventPlan.map((entry) => `${entry.venueId}|${entry.label}`).join(';');
    if (key === eventKey) return;
    eventKey = key;
    eventLayer.children.slice().forEach((child) => {
      eventLayer.remove(child);
      disposeEventChild(child);
    });
    eventPlan.forEach((entry, index) => {
      const board = signs.board(entry.venueName, entry.label, {
        width: 8.6,
        height: 1.9,
        color: '#ffd9a8',
        background: '#0b0c10',
      });
      board.position.set(entry.sign.x, entry.sign.y, entry.sign.z);
      board.rotation.y = entry.sign.rotationY;
      eventLayer.add(board);

      const queue = createCrowd({
        count: entry.queue.length,
        seed: 11 + index,
        coats: ['#2a2338', '#3d2a2f', '#222c33', '#40332a'],
      });
      entry.queue.forEach((person, personIndex) => {
        queue.place(personIndex, { x: person.x, z: person.z, heading: person.heading });
      });
      queue.setVisible(entry.queue.length);
      queue.flush();
      queue.addTo(eventLayer);

      if (withPracticals && index < 1) {
        const light = new THREE.PointLight('#ffb27a', 90, 18, 2);
        light.position.set(entry.light.x, entry.light.y, entry.light.z);
        eventLayer.add(light);
      }
    });
  }
  setEvents(events);

  const chartBuilding = buildings.find((building) => building.id === 'the-current');
  const musicShop = buildings.find((building) => building.landmarkId === 'crown-records');
  const roofFace = chartBuilding && ROOF_BILLBOARDS[chartBuilding.id];
  const setMogulSigns = plan.features.signage ? createMogulSignLayer({
    root,
    roof: roofFace && { x: chartBuilding.x, y: chartBuilding.height + BILLBOARD_LIFT,
      z: chartBuilding.z - chartBuilding.d / 2 - BILLBOARD_SETBACK - 0.04, width: roofFace.width, height: roofFace.height },
    storefront: musicShop && { x: musicShop.x + 3.2, y: 2.2,
      z: musicShop.z - musicShop.d / 2 - 0.28, width: 2.6, height: 1.25 },
  }) : null;
  setMogulSigns?.(mogul);

  // Street life: who is on the pavement at this hour, in this weather, at this
  // profile's budget. Rebuilt only when the hour, weather or profile changes.
  const streetLife = plan.features.streetLife
    ? buildStreetLifeLayer({
      parent: root,
      plan: streetLifeAt({ hour, day, weather, quality }),
      withPracticals,
    })
    : null;
  function setStreetLife({
    hour: nextHour = hour,
    day: nextDay = day,
    weather: nextWeather = weather,
    quality: nextQuality = quality,
  } = {}) {
    hour = nextHour;
    day = nextDay;
    weather = nextWeather;
    quality = nextQuality;
    // Standing water follows the forecast without rebuilding anything. The
    // guard keeps a 2 Hz clock tick from touching material uniforms.
    const nextWetness = Number(weather?.wetness ?? 0);
    if (Math.abs(nextWetness - detailWetness) > 0.01) {
      detailWetness = nextWetness;
      streetDetail.setWetness(nextWetness);
    }
    // Rebuilt only when the signature changes, so a 2 Hz clock tick is cheap.
    if (!streetLife) return [];
    return streetLife.setPlan(streetLifeAt({ hour, day, weather, quality }));
  }

  // One navigation graph for the district, built from the same data the systems
  // already walk and drive on: pedestrian beats, traffic lanes and venue doors.
  // Pedestrians, venue beats and traffic still read their own loops for now; the
  // graph is what can answer reachability questions about all three at once.
  const navGraph = buildNavigationGraph({
    sidewalks: PED_ROUTES,
    // The frontages the district cast already walks, so a venue's pavement is in
    // the graph even where no pedestrian beat covers it.
    footpaths: [
      ...venueFrontageRoutes({ landmarks, buildings }),
      ...PAVEMENT_LINKS,
      ...FORECOURT_LINKS,
      ...(plan.id === MIDTOWN_DISTRICT.id ? [IMAGINON_WALK, MCDOWELL_POST_WALK, MYERS_FIRE_WALK, TOWN_PLAZA_WALK] : []),
    ],
    lanes: TRAFFIC_LANES,
    venues: landmarks.filter((landmark) => landmark.entrance),
  });

  // Detail LOD. The tier is advanced by the session's frame loop against the
  // camera it has just placed (`sceneInfo.detailLod.update(...)`), not by a
  // phantom mesh's onBeforeRender: that version added a draw call for a
  // triangle nobody can see and hid the swap from the code that owns the
  // camera.
  const detailLod = createDetailLod({ meshes: detailMeshes });
  const uptownPlaza=plan.id===MIDTOWN_DISTRICT.id ? buildUptownPlaza({settings,hour}) : null;
  const university = plan.id === MIDTOWN_DISTRICT.id
    ? buildUncCharlotteCampus({low:settings.mobile||settings.detail==='low'}) : null;
  const imaginOn = plan.id === MIDTOWN_DISTRICT.id
    ? buildCharlotteImaginOn({mobile:settings.mobile || settings.detail === 'low'}) : null;
  const mcDowellPost = plan.id === MIDTOWN_DISTRICT.id
    ? buildCharlotteMcDowellPost({mobile:settings.mobile || settings.detail === 'low'}) : null;
  const myersFire = plan.id === MIDTOWN_DISTRICT.id
    ? buildCharlotteMyersFire({mobile:settings.mobile || settings.detail === 'low'}) : null;
  const townPlaza = plan.id === MIDTOWN_DISTRICT.id
    ? buildCharlotteTownPlaza({mobile:settings.mobile || settings.detail === 'low'}) : null;
  if(townPlaza)root.add(townPlaza.root);
  if(myersFire)root.add(myersFire.root);
  if(mcDowellPost)root.add(mcDowellPost.root);
  if(university)root.add(university.root);
  if(imaginOn)root.add(imaginOn.root);
  if(uptownPlaza)root.add(uptownPlaza.group);

  // Walkable surfaces for the on-foot solver. Built from the same rectangles the
  // slabs are cut from, so a surface can never disagree with the mesh it stands
  // for: pavement top FOOTWAY_Y, forecourt apron PAD_Y, carriageway ROAD_Y, and
  // the ground plane closes every gap between them. Before this the district had
  // no height data at all and the walker was pinned to y = 0, 22 cm inside the
  // pavement.
  // The rect builders carry `{x, z, w, d}` (they feed `pavementRun`), while a
  // walkable surface is a footprint, so the edges are derived here once.
  const footprint = (rect, top, kind) => ({
    minX: rect.x - rect.w / 2,
    maxX: rect.x + rect.w / 2,
    minZ: rect.z - rect.d / 2,
    maxZ: rect.z + rect.d / 2,
    top,
    kind,
  });
  const grounds = [
    ...footwayRects().map((rect) => footprint(rect, FOOTWAY_Y, 'footway')),
    ...carriagewayRects().map((rect) => footprint(rect, ROAD_Y, 'road')),
    ...buildings.filter((building) => building.style !== 'lot').map((building) => ({
      minX: building.x - building.w / 2 - SIDEWALK_WIDTH,
      maxX: building.x + building.w / 2 + SIDEWALK_WIDTH,
      minZ: building.z - building.d / 2 - SIDEWALK_WIDTH,
      maxZ: building.z + building.d / 2 + SIDEWALK_WIDTH,
      top: PAD_Y,
      kind: 'apron',
    })),
    { minX: -230, maxX: 230, minZ: -210, maxZ: 250, top: GROUND_Y, kind: 'ground' },
  ];

  // Downtown Charlotte from the real extract, surrounding the authored Meridian
  // district. The clearing rectangle is the district footprint, so the real
  // fabric can never grow through a building the story uses.
  const geo = attachRealPlace(root, 'charlotte', {
    quality: settings?.detail === 'low' ? 'low' : settings?.detail === 'high' ? 'high' : 'balanced',
    radius: settings.detail === 'low' ? 720 : 1250,
    transform: { x: 0, z: 0 },
    // The authored Meridian streets, skyline and colliders never stream out.
    // Imported decorative Charlotte buildings beyond them are a mobile budget.
    buildingResidency: settings.mobile ? { maxTiles: 4 } : null,
    layers: {
      flatten: [{ x: 0, z: 0, r: 170 }],
      clearings: [{ minX: -290, maxX: 290, minZ: -270, maxZ: 310 }],
      exaggerate: 1.2,
    },
  });

  // Both clubs and 808 already sit on this street. Only Midtown receives the
  // optional lamps and wet-asphalt receiver; no other district gets copied props.
  const nextgenDressing = plan.features.studioRow && plan.id === MIDTOWN_DISTRICT.id
    ? mountNextgenSceneDressing(root, studioRowDressing({
      studio:STUDIO_ROW_FRONTAGE.studio, clubs:UPTOWN_CLUBS, roadY:ROAD_Y+.021,
    }), [carriageways]) : null;
  return {
    root,
    nextgenDressing,
    nextgenReflectors:nextgenDressing?.getReflectors,
    detailLod,
    uptownPlaza,
    grounds: [...grounds, ...(streetballCourt?.grounds ?? []), ...(driveThru?.grounds ?? []), ...(university?.grounds ?? []), ...(imaginOn?.grounds ?? []), ...(mcDowellPost?.grounds ?? []), ...(myersFire?.grounds ?? []), ...(townPlaza?.grounds ?? [])],
    cameraRooms: [...(university?.rooms ?? []), ...(imaginOn?.rooms ?? []), ...(mcDowellPost?.rooms ?? []), ...(townPlaza ? [townPlaza.room] : [])],
    civicPlaces: [...(imaginOn?.places ?? []), ...(mcDowellPost?.places ?? []), ...(myersFire?.places ?? [])],
    roadsideFood: [...(driveThru?.points ?? []), ...(townPlaza?.menu ?? [])],
    chesterFuelBay: townPlaza?.bay,
    streetballVenues,
    colliders: [...plan.colliders, ...(driveThru?.colliders ?? []), ...(streetballCourt?.colliders ?? []), ...(studioStreet?.colliders || []), ...(studioRow?.colliders || []), ...(uptownPlaza?.colliders || []), ...(university?.colliders ?? []), ...(imaginOn?.colliders ?? []), ...(mcDowellPost?.colliders ?? []), ...(myersFire?.colliders ?? []), ...(townPlaza?.colliders ?? [])],
    street2026: studioStreet,
    studioRow,
    sky,
    roads,
    // Surface detail is exposed so weather refreshes can update the water
    // without rebuilding the district.
    streetDetail,
    // The reality layer: facade detail, planting and rain-on-the-ground. `stats`
    // carries its counts and draw calls so QA can read them without a walk.
    reality,
    geo,
    geoPlaces: [geo],
    streetFurniture: streetFurniture.stats,
    npcs,
    landmarks,
    rings: { venue: venueRing, booth: boothRing },
    spawn,
    freeRoamSpawn,
    vanSpawn,
    triggers,
    bounds: DISTRICT_BOUNDS,
    nav: navStats(navGraph),
    navGraph,
    traffic: {
      lanes: TRAFFIC_LANES,
      routes: PED_ROUTES,
      signals: signalHeads,
      intersections: INTERSECTIONS,
      pedestrianCrossings,
      density: Math.max(0.4, Math.min(1, density)),
    },
    map: university ? {...plan.map,buildings:[...plan.map.buildings,...university.buildings,...imaginOn.buildings,...mcDowellPost.buildings,...myersFire.buildings,...(townPlaza ? [townPlaza.building] : [])],zones:[...plan.map.zones,...university.zones,...imaginOn.zones,...mcDowellPost.zones,...myersFire.zones,...(townPlaza ? [townPlaza.zone] : [])]} : plan.map,
    // What the config built, so QA can read the mix without walking the scene.
    district: { id: plan.id, name: plan.name, ...plan.stats },
    // QA reads the plan, not the merged meshes: the static batch owns geometry.
    rooftops: rooftops.stats,
    setEvents,
    setMogulSigns,
    setStreetLife,
    streetLife,
    animate,
  };
}

