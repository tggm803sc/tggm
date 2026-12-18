/**
 * TGG World — street-level surface detail.
 *
 * The district already has the right macro surfaces: partitioned carriageways,
 * granite kerbs, gutters, tactile pads and paved footways. What it did not have
 * was the layer a person actually reads at eye height — manhole covers, tar
 * repairs, gum, kerb grime, footway cracks and standing water. Without them a
 * 280 m avenue is a clean plane, and the wet-road shader has nothing to reflect
 * into.
 *
 * Everything here is flat or near-flat, deterministic from a seed, and baked
 * into five merged meshes with shared materials. Nothing adds a light, a
 * collider, a texture fetch or a gameplay coordinate. Detail counts scale with
 * the render profile, so the mobile build gets the silhouette of a used street
 * without the close-up clutter.
 *
 * The builder takes the road/footway rectangles as arguments instead of
 * importing `city.js`, which keeps the dependency one-way and lets the tests
 * drive it with synthetic geometry.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Detail budget per render profile. `quality` is the session's profile id. */
export const STREET_DETAIL_PROFILES = Object.freeze({
  pc: { manholes: 14, repairs: 24, gum: 96, cracks: 20, puddles: 12 },
  balanced: { manholes: 10, repairs: 14, gum: 40, cracks: 8, puddles: 8 },
  mobile: { manholes: 5, repairs: 6, gum: 0, cracks: 0, puddles: 4 },
});

/** A small deterministic generator; the same seed draws the same street. */
function seeded(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRect(rects, random) {
  return rects[Math.min(rects.length - 1, Math.floor(random() * rects.length))];
}

/**
 * A point inside a rectangle with a margin from every edge. Rect widths below
 * the margin collapse to the centre line instead of landing outside.
 */
function pointIn(rect, random, margin = 0.4) {
  const mx = Math.min(margin, rect.w * 0.35);
  const mz = Math.min(margin, rect.d * 0.35);
  return {
    x: rect.x + (random() - 0.5) * Math.max(0, rect.w - mx * 2),
    z: rect.z + (random() - 0.5) * Math.max(0, rect.d - mz * 2),
  };
}

function within(rect, point) {
  return Math.abs(point.x - rect.x) <= rect.w / 2 + 1e-6
    && Math.abs(point.z - rect.z) <= rect.d / 2 + 1e-6;
}

function flat(geometry, x, y, z, rotation = 0) {
  geometry.rotateX(-Math.PI / 2);
  if (rotation) geometry.rotateY(rotation);
  geometry.translate(x, y, z);
  return geometry;
}

function batch(name, geometries, material) {
  if (!geometries.length) return null;
  const merged = mergeGeometries(geometries, false);
  geometries.forEach((geometry) => geometry.dispose());
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  // Flat decals never cast; a 2 cm offset shadow would stripe the road.
  mesh.castShadow = false;
  return mesh;
}

/**
 * Build the detail layer.
 *
 * @param {object}   input
 * @param {Array}    input.carriageways  road rectangles `{ x, z, w, d }`
 * @param {Array}    input.footways      footway rectangles, same shape
 * @param {Array}    input.gutters       gutter rectangles, same shape
 * @param {number}   input.roadY         top of the asphalt in world units
 * @param {number}   input.footwayY      top of the paving in world units
 * @param {string}   input.quality       `pc` | `balanced` | `mobile`
 * @param {number}   input.wetness       0…1, from the weather system
 * @param {number}   input.seed          stable detail seed
 */
export function buildStreetDetail({
  carriageways = [],
  footways = [],
  gutters = [],
  roadY = 0.04,
  footwayY = 0.22,
  quality = 'pc',
  wetness = 0,
  seed = 808,
} = {}) {
  const profile = STREET_DETAIL_PROFILES[quality] || STREET_DETAIL_PROFILES.pc;
  const random = seeded(seed);
  const group = new THREE.Group();
  group.name = 'street-detail';
  const placements = [];
  const meshes = [];

  const iron = new THREE.MeshStandardMaterial({
    color: '#2a2d31',
    roughness: 0.72,
    metalness: 0.55,
    envMapIntensity: 0.6,
  });
  iron.name = 'street-iron';

  /*
   * Flat marks use a basic material on purpose: a 2 cm repair patch does not
   * need a lighting response, and basic keeps five decal layers off the lit
   * material budget. Polygon offset keeps them from z-fighting the asphalt.
   */
  const decal = (color, opacity) => new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const repairMaterial = decal('#0b0c0e', 0.34);
  repairMaterial.name = 'street-repair';
  const gumMaterial = decal('#151313', 0.5);
  gumMaterial.name = 'street-gum';
  const crackMaterial = decal('#101113', 0.4);
  crackMaterial.name = 'street-crack';
  const grimeMaterial = decal('#08090a', 0.22);
  grimeMaterial.name = 'street-grime';

  // Wet asphalt is not a mirror; it is a dark, glossy surface that shows the
  // sky. Low roughness and a little metalness are what make the puddles pick
  // up the night lighting the district already has.
  const puddleMaterial = new THREE.MeshStandardMaterial({
    color: '#0a1117',
    roughness: 0.12,
    metalness: 0.5,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    envMapIntensity: 1.15,
  });
  puddleMaterial.name = 'street-puddle';

  // --- manhole covers ------------------------------------------------------
  const manholeGeometries = [];
  for (let index = 0; index < profile.manholes && carriageways.length; index += 1) {
    const rect = pickRect(carriageways, random);
    const point = pointIn(rect, random, 0.8);
    const cover = new THREE.CylinderGeometry(0.34, 0.34, 0.016, 18);
    cover.translate(point.x, roadY + 0.008, point.z);
    manholeGeometries.push(cover);
    const rim = new THREE.RingGeometry(0.34, 0.42, 18);
    manholeGeometries.push(flat(rim, point.x, roadY + 0.018, point.z));
    placements.push({ kind: 'manhole', area: 'road', x: point.x, z: point.z });
  }

  // --- tar repairs ---------------------------------------------------------
  const repairGeometries = [];
  for (let index = 0; index < profile.repairs && carriageways.length; index += 1) {
    const rect = pickRect(carriageways, random);
    const point = pointIn(rect, random, 0.9);
    const w = 1.4 + random() * 3.6;
    const d = 0.7 + random() * 1.5;
    const plane = new THREE.PlaneGeometry(w, d);
    repairGeometries.push(flat(plane, point.x, roadY + 0.011, point.z, random() * Math.PI));
    placements.push({ kind: 'repair', area: 'road', x: point.x, z: point.z });
  }

  // --- footway cracks ------------------------------------------------------
  const crackGeometries = [];
  for (let index = 0; index < profile.cracks && footways.length; index += 1) {
    const rect = pickRect(footways, random);
    const point = pointIn(rect, random, 0.5);
    const length = 0.8 + random() * 2.2;
    const plane = new THREE.PlaneGeometry(length, 0.035 + random() * 0.02);
    crackGeometries.push(flat(plane, point.x, footwayY + 0.006, point.z, random() * Math.PI));
    placements.push({ kind: 'crack', area: 'footway', x: point.x, z: point.z });
  }

  // --- chewing gum ---------------------------------------------------------
  const gumGeometries = [];
  for (let index = 0; index < profile.gum && footways.length; index += 1) {
    const rect = pickRect(footways, random);
    const point = pointIn(rect, random, 0.4);
    const spot = new THREE.CircleGeometry(0.022 + random() * 0.026, 6);
    gumGeometries.push(flat(spot, point.x, footwayY + 0.007, point.z));
    placements.push({ kind: 'gum', area: 'footway', x: point.x, z: point.z });
  }

  // --- standing water ------------------------------------------------------
  const puddleGeometries = [];
  for (let index = 0; index < profile.puddles && carriageways.length; index += 1) {
    const rect = pickRect(carriageways, random);
    // Water collects at the gutter, not in the middle of the lane.
    const near = random() < 0.65 && gutters.length ? pickRect(gutters, random) : rect;
    let point = pointIn(near, random, 0.1);
    // A gutter strip can sit on a road the chosen carriageway does not own;
    // keep the puddle on asphalt rather than on a kerb.
    if (!carriageways.some((road) => within(road, point))) point = pointIn(rect, random, 0.3);
    const disc = new THREE.CircleGeometry(0.45 + random() * 0.55, 14);
    disc.scale(1 + random() * 1.1, 0.55 + random() * 0.55, 1);
    puddleGeometries.push(flat(disc, point.x, roadY + 0.013, point.z, random() * Math.PI));
    placements.push({ kind: 'puddle', area: 'road', x: point.x, z: point.z });
  }

  // --- grime band along the kerb ------------------------------------------
  const grimeGeometries = [];
  for (const rect of gutters) {
    const plane = new THREE.PlaneGeometry(rect.w * 0.62, rect.d * 0.62);
    // 10 mm above the asphalt and below the 55 mm paint layer, so the grime
    // never fights a lane marking for the same depth.
    grimeGeometries.push(flat(plane, rect.x, roadY + 0.01, rect.z));
  }

  const layers = [
    batch('street-manholes', manholeGeometries, iron),
    batch('street-repairs', repairGeometries, repairMaterial),
    batch('street-cracks', crackGeometries, crackMaterial),
    batch('street-gum', gumGeometries, gumMaterial),
    batch('street-puddles', puddleGeometries, puddleMaterial),
    batch('street-kerb-grime', grimeGeometries, grimeMaterial),
  ].filter(Boolean);
  layers.forEach((mesh) => {
    group.add(mesh);
    meshes.push(mesh);
  });

  let currentWetness = Math.max(0, Math.min(1, Number(wetness) || 0));

  /**
   * Match the water to the weather. Called at build time and from the weather
   * refresh; only two material values change, so this is free per frame.
   */
  function setWetness(next) {
    currentWetness = Math.max(0, Math.min(1, Number(next) || 0));
    puddleMaterial.opacity = 0.1 + currentWetness * 0.5;
    puddleMaterial.roughness = 0.12 - currentWetness * 0.07;
    puddleMaterial.needsUpdate = true;
    return { wetness: currentWetness, opacity: puddleMaterial.opacity, roughness: puddleMaterial.roughness };
  }
  setWetness(wetness);

  return {
    group,
    meshes,
    placements,
    profile: { ...profile },
    quality,
    seed,
    materials: { iron, repairMaterial, gumMaterial, crackMaterial, grimeMaterial, puddleMaterial },
    setWetness,
    get wetness() {
      return currentWetness;
    },
    stats: {
      quality,
      meshes: meshes.length,
      placements: placements.filter((entry) => entry.kind !== 'skipped').length,
      puddles: puddleGeometries.length,
      seed,
    },
  };
}
