/**
 * Studio Row 2026 — the visual acceptance street.
 *
 * One midtown block rebuilt with authored geometry and six CC0 PBR sets:
 * asphalt with AO, concrete paving, concrete wall, red brick, painted metal and
 * timber. The north frontage now runs the whole road segment — City Kicks,
 * Signal & Tape, Analog & Co., Late Plate and the Print Shop — with real
 * openings, interiors, glazing, awnings and lit signage. The road, kerbs,
 * gutters, drains, patches, markings, trees, benches, bollards, bike racks and
 * two parked cars complete the street.
 *
 * The existing procedural block and its gameplay colliders are untouched; this
 * layer dresses the empty frontage between West Depot and The Current.
 *
 * Assets: Poly Haven asphalt_02, concrete_floor_02, concrete_wall_004,
 * red_brick_03, metal_plate and wood_planks (all CC0-1.0), loaded as textures
 * with base colour, normal, roughness and AO maps.
 */
import * as THREE from 'three';
import { STREET_TEXTURES, bench, board, box, cylinder, glass, glow, groundPool, pbr, parkedCar, plane, streetTree } from './street-kit.js';
import { nightFactor } from '../lighting.js';
import { DISTRICT_ROADS } from '../data/district.js';

export const STUDIO_ROW_2026 = {
  id: 'studio-row-2026',
  name: 'Studio Row',
  // The road segment dressed by this module.
  road: { minX: -112, maxX: -52, minZ: -104, maxZ: -88 },
  // The new frontage fills the empty lot between West Depot and The Current.
  row: { minX: -113, maxX: -52, frontZ: -84, backZ: -62, height: 15.4 },
  kerb: { y: 0.22 },
  colliders: [{ minX: -113.4, maxX: -51.6, minZ: -84.4, maxZ: -61.6 }],
  bays: [
    { id: 'city-kicks', name: 'CITY KICKS', sub: 'SNEAKERS · BUY · SELL · TRADE', x: -108.5, width: 8, accent: '#ff6f8f', interior: 'shoe' },
    { id: 'signal-and-tape', name: 'SIGNAL & TAPE', sub: 'RECORDS · TAPES · LATE', x: -97, width: 13, accent: '#f0a35e', interior: 'records' },
    { id: 'analog-and-co', name: 'ANALOG & CO.', sub: 'SYNTH REPAIR · MODULAR', x: -81, width: 12, accent: '#7cf6c9', interior: 'synths' },
    { id: 'late-plate', name: 'LATE PLATE', sub: 'NOODLES TILL 3', x: -66.5, width: 12, accent: '#ff8f5e', interior: 'noodles' },
    { id: 'print-shop', name: 'PRINT SHOP', sub: 'SLEEVES · FLYERS · 808', x: -55.5, width: 7.5, accent: '#d8d3c4', interior: 'print' },
  ],
  // Curbside bays, so the parked cars sit where the paint says they should.
  parking: [
    { x: -108, z: -102.2, heading: Math.PI / 2, color: '#2f4a5a' },
    { x: -70, z: -102.2, heading: -Math.PI / 2, color: '#4a3038' },
    // North kerb bay, in view from the baseline camera.
    { x: -63, z: -90.9, heading: -Math.PI / 2, color: '#2c3442' },
  ],
};

// Re-site the original five-bay block along the east side of West End.
// The same transform places every facade, pavement prop and solid AABB.
const WEST_END = DISTRICT_ROADS.find(({ id }) => id === 'west-end');
const JUNCTION = { minX: WEST_END.x - WEST_END.w / 2 - 0.5,
  maxX: WEST_END.x + WEST_END.w / 2 + 0.5 };
const FRONTAGE = { x: -78, z: -57, fromX: -82.5, fromZ: -84, lengthScale: 0.88, depthScale: 0.89 };
const placeFrontage = (x, z) => ({
  x: FRONTAGE.x + (z - FRONTAGE.fromZ) * FRONTAGE.depthScale,
  z: FRONTAGE.z - (x - FRONTAGE.fromX) * FRONTAGE.lengthScale,
});
function frontageCollider(entry) {
  const a = placeFrontage(entry.minX, entry.minZ), b = placeFrontage(entry.maxX, entry.maxZ);
  return { ...entry, minX: a.x, maxX: b.x, minZ: b.z, maxZ: a.z };
}

const ASSET_LICENSES = [
  { id: 'asphalt_02', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — asphalt_02', source: 'https://polyhaven.com/a/asphalt_02' },
  { id: 'concrete_floor_02', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — concrete_floor_02', source: 'https://polyhaven.com/a/concrete_floor_02' },
  { id: 'concrete_wall_004', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — concrete_wall_004', source: 'https://polyhaven.com/a/concrete_wall_004' },
  { id: 'red_brick_03', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — red_brick_03', source: 'https://polyhaven.com/a/red_brick_03' },
  { id: 'metal_plate', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — metal_plate', source: 'https://polyhaven.com/a/metal_plate' },
  { id: 'wood_planks', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — wood_planks', source: 'https://polyhaven.com/a/wood_planks' },
];

export function street2026Assets() {
  return ASSET_LICENSES.map((entry) => ({ ...entry }));
}

// ------------------------------------------------------------------ street --

function buildRoad(root, settings) {
  const road = STUDIO_ROW_2026.road;
  const width = road.maxX - road.minX;
  const depth = road.maxZ - road.minZ;
  const anisotropy = settings.anisotropy || 4;
  // One metre of asphalt is roughly a sixth of the 1k tile, so the aggregate
  // and the tar seams read at walking pace instead of being stretched.
  const surface = pbr('asphalt', [width / 6, depth / 6], {
    roughness: 0.9,
    metalness: 0.05,
    color: '#5b6167',
    anisotropy,
    aoIntensity: 0.7,
  });
  const mesh = plane(width, depth, surface, (road.minX + road.maxX) / 2, 0.028, (road.minZ + road.maxZ) / 2);
  mesh.name = 'studio-row-2026-road';
  root.add(mesh);

  // Repaired patches and tar seams: geometry with its own material response,
  // not a screenshot of a road.
  const patch = pbr('asphalt', [2.4, 1.8], { roughness: 0.98, metalness: 0.02, color: '#4b5158', anisotropy, ao: false });
  [
    [-104, -94.5, 4.4, 2.2, 0.22], [-92, -99.6, 5.2, 3.0, -0.12], [-77, -91.8, 4.0, 2.4, 0.4],
    [-63, -98.2, 5.6, 2.8, 0.08], [-56, -93.4, 3.2, 2.0, -0.3],
  ].forEach(([x, z, sx, sz, rotation]) => {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), patch);
    quad.rotation.x = -Math.PI / 2;
    quad.rotation.z = rotation;
    quad.position.set(x, 0.036, z);
    root.add(quad);
  });
  const seam = new THREE.MeshStandardMaterial({ color: '#22262b', roughness: 0.96 });
  for (let i = 0; i < 7; i += 1) {
    const strip = plane(0.09, 5.5 + (i % 3) * 2.2, seam, -108 + i * 8.4, 0.042, -96 + (i % 5) * 1.6);
    strip.rotation.z = 0.28;
    root.add(strip);
  }

  // Wet patches: dark, smooth geometry over the asphalt, reading the sky and
  // the neon through the scene environment. Cheaper profiles keep two.
  const puddleCount = settings.detail === 'low' ? 2 : 4;
  const wet = new THREE.MeshPhysicalMaterial({
    color: '#0a0e13',
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.3,
    envMapIntensity: 0.8,
    // A transparent puddle that writes depth fights every marking under it.
    depthWrite: false,
  });
  [
    [-100, -97, 3.1, 1.5], [-86, -93.5, 2.4, 1.1], [-72, -99.4, 3.8, 1.6], [-60, -95, 2.1, 0.9],
  ].slice(0, puddleCount).forEach(([x, z, sx, sz]) => {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 26), wet);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(sx, sz, 1);
    puddle.position.set(x, 0.058, z);
    root.add(puddle);
  });

  // Granite kerbs, gutter channel and casting iron. The kerb is a real 16 cm
  // step, so the pavement edge is legible from the road.
  const granite = pbr('concreteWall', [width / 2.2, 0.5], { roughness: 0.76, metalness: 0.08, color: '#8f918f', anisotropy, normalScale: 0.5 });
  const graniteCap = pbr('concreteWall', [width / 2.2, 0.2], { roughness: 0.68, metalness: 0.1, color: '#a3a5a1', anisotropy, normalScale: 0.4 });
  // The kerb is the visible edge of the footway: one solid stone from the
  // asphalt at y 0 to the slab top at 0.265. The old kerb began 10 cm above the
  // road, which is exactly the floating edge that reads as broken geometry from
  // a car camera, and the drain grates hovered another 15 cm above that.
  const KERB_TOP = 0.265;
  const KERB_Z = -88.13;
  const KERB_D = 0.34;
  const dropKerb = { from: -59.4, to: -53.4 };
  // Do not lay a raised curb across the perpendicular carriageway.
  const curbParts = [[road.minX, JUNCTION.minX], [JUNCTION.maxX, dropKerb.from], [dropKerb.to, road.maxX]];
  curbParts.forEach(([from, to]) => {
    if (to - from <= 0.05) return;
    const mid = (from + to) / 2;
    root.add(box(to - from, KERB_TOP, KERB_D, granite, mid, KERB_TOP / 2, KERB_Z));
    // Worn cap stone, 2 mm proud and 2 cm wider so its faces never sit
    // coplanar with the kerb below it (that is a depth-buffer fight, not trim).
    // It used to stand 15 mm above the pavement slab, which read as a ridge
    // along the whole kerb line at walking height.
    root.add(box(to - from, 0.02, KERB_D + 0.02, graniteCap, mid, KERB_TOP + 0.002 - 0.01, KERB_Z));
  });
  // Dropped kerb at the crossing: a 70 mm stone a chair or a trolley can cross,
  // with a granite ramp out of the slab instead of a 265 mm step. The crossing
  // paint and the tactile strip already lead to this spot.
  const dropW = dropKerb.to - dropKerb.from;
  const dropMid = (dropKerb.from + dropKerb.to) / 2;
  root.add(box(dropW, 0.07, KERB_D, granite, dropMid, 0.035, KERB_Z));
  const ramp = box(dropW, 0.06, 0.64, granite, 0, 0, 0);
  ramp.rotation.x = -Math.atan2(0.19, 0.6);
  ramp.position.set(dropMid, 0.132, -88.4);
  root.add(ramp);
  // North edge stone, solid to the road so it cannot float either.
  [[road.minX, JUNCTION.minX], [JUNCTION.maxX, road.maxX]].forEach(([from, to]) => {
    root.add(box(to - from, 0.26, 0.26, granite, (from + to) / 2, 0.13, -103.78));
  });
  const channel = new THREE.MeshStandardMaterial({ color: '#4a4e53', roughness: 0.92 });
  root.add(plane(width - 2, 0.34, channel, (road.minX + road.maxX) / 2, 0.034, -88.66));
  const grate = pbr('metal', [1, 1], { roughness: 0.52, metalness: 0.85, color: '#2a3037', anisotropy, ao: false });
  for (let x = -108; x < -54; x += 12) {
    // Flush in the gutter channel instead of hovering over it: the grate top
    // now sits 1.5 mm above the channel plane, not 31 mm above it.
    root.add(box(0.9, 0.03, 0.34, grate, x, 0.0355 - 0.015, -88.64));
  }
  // A manhole is flush with the asphalt. The old puck was centred at 0.046 and
  // stood 38 mm proud of the road, so every wheel kicked over a raised disc.
  const cover = cylinder(0.55, 0.55, 0.04, pbr('metal', [1, 1], { roughness: 0.6, metalness: 0.7, color: '#33383e', anisotropy, ao: false }), -78, 0.010, -95, 20);
  cover.name = 'studio-row-2026-manhole';
  root.add(cover);

  // Paint: double centre line, lane edge, crossing, stop bar, bay brackets and
  // a loading bay. Slightly worn, with a matte roughness of its own.
  // Road paint is matte and deliberately below clipping: at 0.9 roughness and a
  // mid yellow it stays paint instead of blooming into a white-hot stripe.
  const paintMat = new THREE.MeshStandardMaterial({ color: '#a8924a', roughness: 0.88, metalness: 0.02 });
  const white = new THREE.MeshStandardMaterial({ color: '#bcbab2', roughness: 0.84, metalness: 0.02 });
  [-0.22, 0.22].forEach((offset) => {
    root.add(plane(width - 6, 0.14, paintMat, (road.minX + road.maxX) / 2, 0.048, -96 + offset));
  });
  [-87.0, -101.4].forEach((z) => root.add(plane(width - 4, 0.1, white, (road.minX + road.maxX) / 2, 0.048, z)));
  for (let x = -110; x < -54; x += 9) {
    root.add(plane(4.2, 0.12, white, x, 0.048, -92.2));
  }
  for (let i = 0; i < 7; i += 1) {
    root.add(plane(0.62, 3.2, white, -56.4 + i * 1.35, 0.048, -96));
  }
  // Paint is a plane on the asphalt, like every other marking. This bay line was
  // a 12 mm box, a raised bar across the carriageway.
  root.add(plane(7.2, 0.16, white, -66, 0.048, -101.8));
  // Kerbside bay brackets around the two parked cars.
  STUDIO_ROW_2026.parking.forEach((bay) => {
    [-2.6, 2.6].forEach((offset) => root.add(plane(0.12, 2.3, white, bay.x + offset, 0.048, bay.z)));
    root.add(plane(5.3, 0.1, white, bay.x, 0.048, bay.z - 1.05));
  });
  if (settings.propDensity !== 0.5) {
    // Tyre polish along the running line.
    const polish = new THREE.MeshBasicMaterial({ color: '#0d1117', transparent: true, opacity: 0.18, depthWrite: false });
    [-2.8, 2.8].forEach((offset) => root.add(plane(width - 10, 0.55, polish, (road.minX + road.maxX) / 2, 0.053, -96 + offset)));
  }
}

function buildPavement(root, settings) {
  const anisotropy = settings.anisotropy || 4;
  const width = 66;
  const center = -82.5;
  // 1.2 m paving slabs: the old single stretched tile washed the whole footway
  // into one grey sheet.
  const pavement = pbr('concrete', [width / 2.4, 4.8 / 2.4], { roughness: 0.94, metalness: 0.02, color: '#6f6c64', anisotropy });
  // A 265 mm slab, not a 60 mm sheet: its front face stops exactly where the
  // kerb begins (z -87.96) so the two share an edge instead of overlapping the
  // same top plane, and it goes down to the ground so no void shows at its ends.
  const slab = box(width, 0.265, 4.46, pavement, center, 0.1325, -85.73);
  slab.name = 'studio-row-2026-pavement';
  root.add(slab);
  // Paving joints and the kerb line, cut into the surface.
  const joint = new THREE.MeshStandardMaterial({ color: '#4a4843', roughness: 1 });
  // Joints are 0.5 mm proud of the slab top (0.265), not 7 mm: the old height
  // made every joint a raised kerb across the footway and z-fought the tactile
  // strip that sits 1 mm away from it at the crossing.
  for (let x = -112; x <= -52; x += 2.4) {
    root.add(box(0.05, 0.008, 4.36, joint, x, 0.2615, -85.73));
  }
  // Cross joints split the footway into the same 2.4 m slabs in both axes.
  [-87.1, -84.7].forEach((z) => root.add(box(width, 0.008, 0.05, joint, center, 0.2615, z)));
  root.add(box(width - 6, 0.008, 0.03, joint, center, 0.2615, -85.73));
  // Tactile warning strip at the crossing, plus a drainage channel.
  const tactile = new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: 0.72, metalness: 0.05 });
  root.add(box(5.6, 0.012, 0.5, tactile, -56.4, 0.267, -87.4));
  for (let i = 0; i < 12; i += 1) {
    root.add(cylinder(0.035, 0.035, 0.012, tactile, -58.8 + (i % 7) * 0.8, 0.269, -87.2 + Math.floor(i / 7) * 0.24, 8));
  }
  const drain = pbr('metal', [3, 0.4], { roughness: 0.6, metalness: 0.7, color: '#2c3238', anisotropy, ao: false });
  // The grating is inlaid in the slab, not laid on it: top at 0.2655.
  root.add(box(9, 0.02, 0.22, drain, -82, 0.2655 - 0.01, -87.6));
  return { width, slab };
}

// --------------------------------------------------------------- frontage --

function interiorMaterials(accent, base) {
  return {
    wall: new THREE.MeshStandardMaterial({ color: base, roughness: 0.86 }),
    // Dark albedo: the directional light is not occluded by the room, so the
    // only way an interior reads as an interior is to keep the surfaces dark
    // and let the practicals and emissive strips supply the light.
    floor: pbr('wood', [4, 3], { roughness: 0.62, metalness: 0.05, color: '#5a4030', anisotropy: 4 }),
    ceiling: new THREE.MeshStandardMaterial({ color: '#121114', roughness: 0.9 }),
    counter: pbr('wood', [2, 1], { roughness: 0.58, metalness: 0.04, color: '#7a5a3c' }),
    metal: pbr('metal', [2, 2], { roughness: 0.42, metalness: 0.6, color: '#5a636b', ao: false }),
    accent: new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5, metalness: 0.2, emissive: accent, emissiveIntensity: 0.25 }),
    glow: glow('#ffe3b5'),
  };
}

/**
 * A shop you can see into: 8 m of floor behind the glass, with a counter,
 * shelving, stock, a back door and pendant practicals. Built from geometry so
 * it still exists when the camera moves.
 */
function buildInterior(bay, materials) {
  const group = new THREE.Group();
  const w = bay.width - 0.8;
  const depth = 7.4;
  const frontZ = STUDIO_ROW_2026.row.frontZ;
  const centerZ = frontZ + depth / 2;
  const floorY = 0.26;
  const height = 3.25;
  group.add(box(w, 0.06, depth, materials.floor, bay.x, floorY, centerZ));
  group.add(box(w, 0.06, depth, materials.ceiling, bay.x, floorY + height, centerZ));
  group.add(box(w, height, 0.12, materials.wall, bay.x, floorY + height / 2, frontZ + depth));
  [-1, 1].forEach((side) => {
    group.add(box(0.12, height, depth, materials.wall, bay.x + side * (w / 2), floorY + height / 2, centerZ));
  });

  // Counter and back bar.
  group.add(box(w * 0.72, 0.95, 0.62, materials.counter, bay.x, floorY + 0.48, frontZ + 4.2));
  group.add(box(w * 0.74, 0.08, 0.72, materials.metal, bay.x, floorY + 0.98, frontZ + 4.2));
  group.add(box(w * 0.8, 0.08, 0.5, materials.metal, bay.x, floorY + 2.55, frontZ + 6.7));
  group.add(box(w * 0.82, 2.0, 0.14, new THREE.MeshStandardMaterial({ color: '#241a13', roughness: 0.8 }), bay.x, floorY + 1.2, frontZ + 7.0));

  // Pendant lamps: geometry plus emissive shades. Bloom does the rest.
  [-0.28, 0, 0.28].forEach((offset) => {
    const px = bay.x + offset * w;
    group.add(box(0.02, 0.55, 0.02, materials.metal, px, floorY + 2.72, frontZ + 3.2));
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 16, 1, true), materials.metal);
    shade.rotation.x = Math.PI;
    shade.position.set(px, floorY + 2.42, frontZ + 3.2);
    group.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), materials.glow);
    bulb.position.set(px, floorY + 2.35, frontZ + 3.2);
    group.add(bulb);
  });

  if (bay.interior === 'records') {
    // Bins of vinyl: rows of thin coloured sleeves you can read from the kerb.
    const sleeveColors = ['#b8563f', '#c9a24a', '#3f6b78', '#6a3f5a', '#d9d3c2', '#2f4a44'];
    const sleeveMats = sleeveColors.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    for (let row = 0; row < 3; row += 1) {
      const z = frontZ + 1.5 + row * 1.15;
      group.add(box(w * 0.62, 0.72, 0.9, materials.counter, bay.x, floorY + 0.36, z));
      for (let i = 0; i < 20; i += 1) {
        const sleeve = new THREE.Mesh(
          new THREE.BoxGeometry(0.03, 0.31, 0.31),
          sleeveMats[(i + row) % sleeveMats.length],
        );
        sleeve.position.set(bay.x - w * 0.28 + i * 0.028 * w, floorY + 0.82, z + 0.05);
        sleeve.rotation.z = 0.04;
        group.add(sleeve);
      }
    }
    group.add(box(0.65, 1.6, 0.08, materials.accent, bay.x + w * 0.26, floorY + 1.5, frontZ + 6.9));
  } else if (bay.interior === 'synths') {
    // Workbench, modular racks and a scope with a live-looking trace.
    group.add(box(w * 0.58, 0.08, 1.25, materials.counter, bay.x, floorY + 0.95, frontZ + 3.2));
    for (let i = 0; i < 5; i += 1) {
      const rack = box(w * 0.09, 0.46, 0.5, materials.metal, bay.x - w * 0.22 + i * w * 0.11, floorY + 1.28, frontZ + 3.35);
      group.add(rack);
      group.add(box(w * 0.075, 0.34, 0.02, new THREE.MeshStandardMaterial({ color: i % 2 ? '#1b2329' : '#262d33', roughness: 0.5 }), bay.x - w * 0.22 + i * w * 0.11, floorY + 1.3, frontZ + 3.1));
      for (let k = 0; k < 4; k += 1) {
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.035, 10), materials.accent);
        knob.rotation.x = Math.PI / 2;
        knob.position.set(bay.x - w * 0.25 + i * w * 0.11 + k * 0.05, floorY + 1.4, frontZ + 3.08);
        group.add(knob);
      }
    }
    const keybed = box(w * 0.6, 0.07, 0.42, new THREE.MeshStandardMaterial({ color: '#d9d4c6', roughness: 0.4 }), bay.x, floorY + 1.08, frontZ + 2.9);
    group.add(keybed);
    const keyMat = new THREE.MeshStandardMaterial({ color: '#111417', roughness: 0.5 });
    for (let i = 0; i < 18; i += 1) {
      group.add(box(w * 0.022, 0.02, 0.36, keyMat, bay.x - w * 0.26 + i * w * 0.029, floorY + 1.12, frontZ + 2.86));
    }
    const shelfMatA = new THREE.MeshStandardMaterial({ color: '#20262c', roughness: 0.55, metalness: 0.25 });
    const shelfMatB = new THREE.MeshStandardMaterial({ color: '#2c343a', roughness: 0.55, metalness: 0.25 });
    for (let row = 0; row < 2; row += 1) {
      group.add(box(w * 0.7, 0.04, 0.3, materials.metal, bay.x, floorY + 1.85 + row * 0.55, frontZ + 6.5));
      for (let i = 0; i < 5; i += 1) {
        group.add(box(0.34, 0.26, 0.24, i % 2 ? shelfMatA : shelfMatB, bay.x - w * 0.26 + i * w * 0.13, floorY + 2.0 + row * 0.55, frontZ + 6.5));
      }
    }
    group.add(box(1.15, 0.55, 0.45, materials.metal, bay.x + w * 0.22, floorY + 1.4, frontZ + 5.9));
    const trace = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.34), glow('#7cf6c9'));
    trace.position.set(bay.x + w * 0.22, floorY + 1.4, frontZ + 5.67);
    group.add(trace);
    for (let i = 0; i < 6; i += 1) {
      group.add(box(0.34, 0.28, 0.34, materials.metal, bay.x - w * 0.34, floorY + 0.4 + i * 0.3, frontZ + 6.4));
    }
  } else if (bay.interior === 'shoe') {
    // Sneaker wall: lit shelves of boxed pairs, a fitting bench and a mirror.
    const boxColors = ['#d9d3c2', '#b8563f', '#3f6b78', '#c9a24a', '#2f4a44', '#6a3f5a'];
    const boxMats = boxColors.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.72 }));
    for (let row = 0; row < 3; row += 1) {
      const y = floorY + 1.1 + row * 0.62;
      group.add(box(w * 0.84, 0.05, 0.36, materials.metal, bay.x, y, frontZ + 6.6));
      for (let i = 0; i < 7; i += 1) {
        const shelfX = bay.x - w * 0.36 + i * (w * 0.12);
        group.add(box(0.34, 0.26, 0.3, boxMats[(i + row) % boxMats.length], shelfX, y + 0.16, frontZ + 6.6));
        // A single shoe on top of each box, so the shelves read as product.
        group.add(box(0.26, 0.1, 0.11, boxMats[(i + row + 2) % boxMats.length], shelfX, y + 0.34, frontZ + 6.6));
      }
    }
    group.add(box(w * 0.5, 0.42, 0.6, materials.counter, bay.x, floorY + 0.31, frontZ + 2.6));
    group.add(box(w * 0.5, 0.06, 0.6, new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.9 }), bay.x, floorY + 0.55, frontZ + 2.6));
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.8), new THREE.MeshStandardMaterial({ color: '#c4d6dc', roughness: 0.05, metalness: 0.9 }));
    mirror.position.set(bay.x + w * 0.34, floorY + 1.3, frontZ + 5.4);
    mirror.rotation.y = -0.5;
    group.add(mirror);
  } else if (bay.interior === 'print') {
    // Press, paper stacks, drying rack and a wall of prints.
    const press = box(w * 0.5, 1.0, 1.2, materials.metal, bay.x - w * 0.08, floorY + 0.5, frontZ + 4.6);
    group.add(press);
    group.add(box(w * 0.46, 0.16, 0.9, new THREE.MeshStandardMaterial({ color: '#1b2329', roughness: 0.5, metalness: 0.4 }), bay.x - w * 0.08, floorY + 1.08, frontZ + 4.5));
    group.add(box(0.34, 0.5, 0.34, materials.accent, bay.x + w * 0.26, floorY + 0.25, frontZ + 3.2));
    for (let i = 0; i < 4; i += 1) {
      group.add(box(w * 0.2, 0.16, 0.34, new THREE.MeshStandardMaterial({ color: '#d9d3c2', roughness: 0.92 }), bay.x - w * 0.3 + i * w * 0.08, floorY + 0.08 + i * 0.17, frontZ + 2.2));
    }
    // Prints on a line across the back wall.
    for (let i = 0; i < 5; i += 1) {
      const print = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46), new THREE.MeshStandardMaterial({ color: ['#e8e2d2', '#ff8f5e', '#7cf6c9', '#f0a35e', '#c9a2ff'][i], roughness: 0.85 }));
      print.position.set(bay.x - w * 0.3 + i * w * 0.15, floorY + 2.15, frontZ + 6.8);
      group.add(print);
    }
  } else {
    // Noodle bar: counter, stools, menu, steam tray, stacked bowls.
    for (let i = 0; i < 6; i += 1) {
      const stool = cylinder(0.17, 0.15, 0.06, materials.counter, bay.x - w * 0.24 + i * 0.34, floorY + 0.62, frontZ + 3.6, 12);
      group.add(stool);
      group.add(cylinder(0.03, 0.05, 0.6, materials.metal, bay.x - w * 0.24 + i * 0.34, floorY + 0.31, frontZ + 3.6, 8));
    }
    const menu = board('MENU', 'BROTH · NOODLE · CHILI OIL', { accent: '#ffd7a2', background: '#1a0e0a', width: 2.2, height: 1.1 });
    menu.position.set(bay.x, floorY + 2.25, frontZ + 6.85);
    menu.rotation.y = Math.PI;
    group.add(menu);
    const steam = new THREE.Mesh(
      new THREE.ConeGeometry(0.4, 1.2, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: '#e8ddd0', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    );
    steam.position.set(bay.x - w * 0.2, floorY + 1.35, frontZ + 4.2);
    group.add(steam);
  }

  // A lit back door and two real practicals per bay are enough to sell depth.
  const backDoor = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.1), new THREE.MeshBasicMaterial({ color: '#3a2a1e' }));
  backDoor.position.set(bay.x - w * 0.3, floorY + 1.05, frontZ + 6.93);
  group.add(backDoor);
  return group;
}

function buildBays(root, settings, state) {
  const row = STUDIO_ROW_2026.row;
  const anisotropy = settings.anisotropy || 4;
  const detail = settings.detail || 'high';
  const width = row.maxX - row.minX;
  const centerX = (row.minX + row.maxX) / 2;
  const groundH = 3.7;
  const upperH = row.height - groundH;

  // Brick at a real course scale: about 2.4 m of wall per 1k tile, with the AO
  // map carrying the mortar depth. The old 7×5 repeat stretched each brick to
  // the size of a paving slab.
  const brick = pbr('brick', [width / 2.4, upperH / 2.4], {
    roughness: 0.9,
    metalness: 0.02,
    color: '#c4b1a5',
    anisotropy,
    normalScale: 1.0,
  });
  const brickGround = pbr('brick', [width / 2.4, groundH / 2.4], {
    roughness: 0.92,
    metalness: 0.02,
    color: '#a8948a',
    anisotropy,
    normalScale: 1.0,
  });
  const stone = pbr('concreteWall', [width / 3, 0.6], { roughness: 0.72, metalness: 0.05, color: '#b6ac9c', anisotropy, normalScale: 0.6 });
  const darkMetal = pbr('metal', [2, 2], { roughness: 0.42, metalness: 0.7, color: '#3a424a', anisotropy, ao: false });
  const frameMat = pbr('metal', [1, 3], { roughness: 0.38, metalness: 0.65, color: '#697077', anisotropy, ao: false });
  const storefrontGlass = glass({ color: '#a9c4cf', opacity: 0.1, roughness: 0.14, metalness: 0.15, envMapIntensity: 0.35 });
  const awningWood = pbr('wood', [6, 1], { roughness: 0.8, metalness: 0.02, color: '#8d6a4c', anisotropy, normalScale: 0.7 });
  const awningPaint = pbr('metal', [4, 1], { roughness: 0.55, metalness: 0.25, color: '#3c5a55', anisotropy, ao: false });

  // Mass: solid brick above the shopfronts, structural piers between the
  // ground-floor openings. The openings are real holes, not dark decals.
  root.add(box(width, upperH, 22, brick, centerX, groundH + upperH / 2, row.frontZ + 11));
  let cursor = row.minX;
  const piers = [];
  STUDIO_ROW_2026.bays.forEach((bay) => {
    const edge = bay.x - (bay.width - 1.0) / 2 - 0.45;
    piers.push([cursor, edge]);
    cursor = bay.x + (bay.width - 1.0) / 2 + 0.45;
  });
  piers.push([cursor, row.maxX]);
  piers.forEach(([from, to]) => {
    if (to - from <= 0.05) return;
    root.add(box(to - from, groundH, 22, brickGround, (from + to) / 2, groundH / 2, row.frontZ + 11));
  });
  // A rear wall closes the block behind the interiors.
  root.add(box(width, groundH, 0.4, brickGround, centerX, groundH / 2, row.backZ - 0.2));
  // String courses, plinth, cornice and parapet.
  root.add(box(width + 0.5, 0.5, 0.5, stone, centerX, 0.3, row.frontZ - 0.35));
  [groundH, groundH + upperH * 0.5, row.height].forEach((y) => {
    root.add(box(width + 0.5, 0.22, 0.6, stone, centerX, y, row.frontZ - 0.32));
  });
  root.add(box(width + 0.7, 0.5, 0.9, stone, centerX, row.height + 0.18, row.frontZ - 0.3));
  for (let x = row.minX + 1; x < row.maxX; x += 1.4) {
    root.add(box(0.22, 0.45, 0.3, stone, x, row.height + 0.55, row.frontZ - 0.5));
  }

  // Bays: glass, mullions, recessed doors and a lit fascia.
  STUDIO_ROW_2026.bays.forEach((bay) => {
    const bayWidth = bay.width - 1.0;
    const interior = buildInterior({ ...bay, width: bayWidth }, interiorMaterials(bay.accent, bay.interior === 'synths' ? '#152022' : bay.interior === 'shoe' ? '#241d22' : '#241a14'));
    root.add(interior);
    // The glazing sits 340 mm behind the facade line on a stone stallriser,
    // with stone returns top and sides and a threshold at the door. Flush glass
    // is a decal: at 1080p the shopfront had no thickness and the interior had
    // nowhere to go, which is the single biggest cardboard tell on this row.
    const reveal = 0.34;
    const glassZ = row.frontZ + reveal;
    const doorX = bay.x + bayWidth / 2 - 1.15;
    const paneW = bayWidth - 2.2;
    const plinthH = 0.4;
    root.add(box(paneW + 0.3, plinthH, reveal + 0.02, stone, bay.x, 0.07 + plinthH / 2, row.frontZ + reveal / 2));
    root.add(box(paneW + 0.3, 0.18, reveal + 0.02, stone, bay.x, 3.34, row.frontZ + reveal / 2));
    [-1, 1].forEach((side) => {
      // Side return: closes the pocket between the structural opening and the
      // recessed window, so no gap opens beside the glass at a shallow angle.
      root.add(box((bayWidth - paneW) / 2, 3.2, 0.12, stone, bay.x + side * (paneW / 2 + (bayWidth - paneW) / 4), 1.84, glassZ - 0.02));
      root.add(box(0.18, 3.0, reveal + 0.02, stone, bay.x + side * (paneW / 2 + 0.09), 1.94, row.frontZ + reveal / 2));
    });
    // Door reveal: stone returns either side, a head, and a 40 mm threshold.
    [-1, 1].forEach((side) => {
      root.add(box(0.16, 2.95, reveal + 0.02, stone, doorX + side * 0.56, 1.55, row.frontZ + reveal / 2));
    });
    root.add(box(1.28, 0.18, reveal + 0.02, stone, doorX, 2.93, row.frontZ + reveal / 2));
    root.add(box(1.16, 0.05, 0.56, stone, doorX, 0.29, row.frontZ + 0.1));

    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(paneW, 2.75), storefrontGlass);
    glassPane.position.set(bay.x, 1.85, glassZ);
    root.add(glassPane);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.55), storefrontGlass);
    door.position.set(doorX, 1.56, glassZ + 0.01);
    root.add(door);
    // Frame: head, sill, centre mullion and door stile, at the recessed line.
    root.add(box(paneW, 0.09, 0.1, frameMat, bay.x, 3.22, glassZ - 0.03));
    root.add(box(paneW, 0.09, 0.1, frameMat, bay.x, 0.47, glassZ - 0.03));
    [-0.5, 0.5].forEach((offset) => {
      root.add(box(0.09, 2.8, 0.12, frameMat, bay.x + offset * paneW, 1.85, glassZ - 0.04));
    });
    root.add(box(0.06, 2.6, 0.1, frameMat, doorX + 0.48, 1.55, glassZ - 0.04));
    // Fascia sign with a gooseneck lamp over it.
    root.add(box(bayWidth + 0.4, 1.15, 0.36, pbr('metal', [3, 1], { roughness: 0.5, metalness: 0.4, color: '#2a2f35', anisotropy, ao: false }), bay.x, 4.35, row.frontZ - 0.24));
    const sign = board(bay.name, bay.sub, { accent: bay.accent, background: '#0a0c11', width: bayWidth - 0.4, height: 0.88 });
    sign.position.set(bay.x, 4.35, row.frontZ - 0.44);
    sign.rotation.y = Math.PI;
    root.add(sign);
    state.signs.push(sign.material);
    // A projecting blade, readable looking down the row rather than only head-on.
    const blade = board(bay.name.split(' ')[0], '', { accent: bay.accent, background: '#080b10', width: 2.3, height: 0.62, doubleSided: true });
    // Named so QA can pick the blade and prove which of its faces a capture sees.
    blade.name = 'studio-row-2026-bay-blade';
    blade.position.set(bay.x - bayWidth / 2 - 0.9, 5.15, row.frontZ - 1.15);
    blade.rotation.y = Math.PI / 2;
    root.add(blade);
    state.signs.push(blade.material);
    // One arm from the wall to the blade. The old 0.9 m post stood 55 cm to the
    // side of the blade and 20 cm off the wall, so both pieces floated.
    root.add(box(0.1, 0.07, 1.0, darkMetal, bay.x - bayWidth / 2 - 0.85, 5.45, row.frontZ - 0.5));
    [-1, 1].forEach((side) => {
      const arm = cylinder(0.03, 0.03, 0.5, darkMetal, bay.x + side * (bayWidth / 2 - 0.2), 5.15, row.frontZ - 0.35, 6);
      arm.rotation.x = Math.PI / 2.6;
      root.add(arm);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 12, 1, true), darkMetal);
      shade.rotation.x = Math.PI;
      shade.position.set(bay.x + side * (bayWidth / 2 - 0.2), 4.98, row.frontZ - 0.62);
      root.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow('#ffe0b0'));
      bulb.position.set(bay.x + side * (bayWidth / 2 - 0.2), 4.92, row.frontZ - 0.62);
      root.add(bulb);
    });
    // Awning: sloped timber deck on a painted steel frame, real thickness.
    const awning = new THREE.Group();
    const top = box(bayWidth - 1.4, 0.07, 1.7, awningWood, 0, 0, 0);
    top.rotation.x = -0.28;
    awning.add(top);
    awning.add(box(bayWidth - 1.4, 0.3, 0.06, awningPaint, 0, -0.03, 0.84));
    for (let i = 0; i < 4; i += 1) {
      awning.add(box(0.04, 0.3, 0.05, frameMat, -(bayWidth - 1.4) / 2 + 0.1 + i * (bayWidth - 1.6) / 3, -0.03, 0.86));
    }
    awning.position.set(bay.x, 3.0, row.frontZ - 0.95);
    root.add(awning);
    // Address plate and a small open sign.
    const open = board('OPEN', '', { accent: bay.accent, background: '#080b0e', width: 0.9, height: 0.3 });
    // In the door light, behind the glass at 0.34: the old position floated
    // 18 cm in front of the wall with no bracket at all.
    open.position.set(bay.x + bayWidth / 2 - 1.15, 2.7, row.frontZ + 0.30);
    open.rotation.y = Math.PI;
    root.add(open);
    // Practical inside the bay: two on desktop, one on mobile, none on low.
    const interiorLights = detail === 'low' ? 0 : detail === 'medium' ? 1 : 2;
    if (interiorLights) {
      const lamp = new THREE.PointLight(bay.accent, 9, 8.5, 2);
      lamp.position.set(bay.x, 2.3, row.frontZ + 3.2);
      lamp.visible = false;
      root.add(lamp);
      state.interiorLamps.push(lamp);
    }
    // Shop spill on the pavement, additive and cheap.
    const pool = groundPool({ x: bay.x, z: -86.7, size: 9.5, color: bay.accent, opacity: 0.34 });
    if (pool) {
      root.add(pool);
      state.pools.push(pool);
    }
  });

  // Upper floors: recessed windows with real frames, sills and lintels.
  const windowLit = new THREE.MeshPhysicalMaterial({
    color: '#2a221a',
    roughness: 0.08,
    metalness: 0.2,
    envMapIntensity: 1.5,
    emissive: new THREE.Color('#ffd9a0'),
    emissiveIntensity: 1.1,
  });
  const windowDark = new THREE.MeshPhysicalMaterial({
    color: '#0b1016',
    roughness: 0.06,
    metalness: 0.35,
    envMapIntensity: 1.6,
  });
  state.windowLit = windowLit;
  state.windowDark = windowDark;
  const floorCount = 3;
  const columns = detail === 'low' ? 6 : 11;
  for (let floor = 0; floor < floorCount; floor += 1) {
    const y = groundH + 1.55 + floor * 3.45;
    for (let col = 0; col < columns; col += 1) {
      const x = row.minX + 3.4 + col * ((width - 6.8) / (columns - 1));
      const lit = (floor * 7 + col * 3) % 5 !== 0;
      // Recess: a dark reveal behind the glass, then the glass, then the frame.
      root.add(box(1.66, 2.26, 0.3, new THREE.MeshStandardMaterial({ color: '#1b1a19', roughness: 0.9 }), x, y, row.frontZ - 0.05));
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 2.14), lit ? windowLit : windowDark);
      win.position.set(x, y, row.frontZ - 0.22);
      win.rotation.y = Math.PI;
      root.add(win);
      // Mullions split the pane into two lights; the frame reads at street level.
      root.add(box(0.06, 2.14, 0.08, frameMat, x, y, row.frontZ - 0.24));
      root.add(box(1.62, 0.05, 0.08, frameMat, x, y + 0.1, row.frontZ - 0.24));
      root.add(box(1.7, 0.14, 0.24, darkMetal, x, y + 1.1, row.frontZ - 0.06));
      root.add(box(1.9, 0.12, 0.34, stone, x, y - 1.16, row.frontZ - 0.26));
      root.add(box(1.85, 0.1, 0.22, stone, x, y + 1.2, row.frontZ - 0.2));
      if ((col + floor) % 4 === 0) {
        // The condenser boxes hang on the wall: their back face is inside the
    // facade line, like the window reveals above them, not 15 cm in the air.
        root.add(box(0.9, 0.5, 0.42, darkMetal, x + 0.35, y - 1.5, row.frontZ - 0.22));
        root.add(cylinder(0.24, 0.24, 0.03, darkMetal, x + 0.35, y - 1.5, row.frontZ - 0.44, 12));
      }
    }
    // Fire escape on the left third: platform, rails, ladder.
    if (floor < 2 && detail !== 'low') {
      const ex = row.minX + 8.2;
      root.add(box(9.6, 0.1, 1.05, darkMetal, ex, y - 1.45, row.frontZ - 0.78));
      for (let i = 0; i < 14; i += 1) {
        root.add(box(0.035, 0.9, 0.035, darkMetal, ex - 4.7 + i * 0.72, y - 1.0, row.frontZ - 1.28));
      }
      root.add(box(9.6, 0.04, 0.04, darkMetal, ex, y - 0.52, row.frontZ - 1.28));
      root.add(box(0.04, 0.9, 1.0, darkMetal, ex - 4.8, y - 1.0, row.frontZ - 0.78));
      root.add(box(0.04, 0.9, 1.0, darkMetal, ex + 4.8, y - 1.0, row.frontZ - 0.78));
      const ladder = box(0.6, 2.2, 0.06, darkMetal, ex + 3.9, y - 2.6, row.frontZ - 1.2);
      ladder.rotation.x = 0.28;
      root.add(ladder);
    }
  }
  // Downpipes run against the wall. At 0.42 m out they were free-standing poles
  // 33 cm clear of the facade, with nothing holding them up.
  [row.minX + 1.2, row.maxX - 1.2].forEach((x) => {
    root.add(cylinder(0.09, 0.09, row.height, darkMetal, x, row.height / 2, row.frontZ - 0.1, 8));
  });
  // Roof tank and antenna, visible above the parapet. The tank used to hover
  // 40 cm over the roof; it now stands on it, 1 cm clear to avoid a coplanar base.
  root.add(cylinder(1.5, 1.5, 2.4, new THREE.MeshStandardMaterial({ color: '#5b4a38', roughness: 0.9 }), centerX + 7, row.height + 1.21, row.frontZ + 8, 16));
  root.add(cylinder(0.05, 0.05, 5.5, darkMetal, centerX - 9, row.height + 2.6, row.frontZ + 9, 6));

  return { brick, storefrontGlass };
}

// ------------------------------------------------------------------ props ---

function bin(x, z, materials) {
  const group = new THREE.Group();
  const metal = pbr('metal', [2, 1], { roughness: 0.46, metalness: 0.55, color: '#3f5a4c', anisotropy: 4, ao: false });
  group.add(cylinder(0.28, 0.24, 0.82, metal, x, 0.65, z, 14));
  group.add(cylinder(0.31, 0.31, 0.06, materials.dark, x, 1.08, z, 14));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.02, 6, 16), materials.dark);
  ring.position.set(x, 0.94, z);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  return group;
}

function bollard(x, z, materials) {
  const group = new THREE.Group();
  group.add(cylinder(0.09, 0.11, 0.95, materials.iron, x, 0.69, z, 10));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), materials.iron);
  cap.position.set(x, 1.18, z);
  group.add(cap);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 6, 12), materials.brass);
  band.position.set(x, 1.02, z);
  band.rotation.x = Math.PI / 2;
  group.add(band);
  return group;
}

function bikeRack(x, z, materials) {
  const group = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 20, Math.PI), materials.steel);
    hoop.position.set(x + i * 0.9, 0.68, z);
    hoop.rotation.y = Math.PI / 2;
    group.add(hoop);
    group.add(box(0.06, 0.36, 0.06, materials.steel, x + i * 0.9 - 0.33, 0.42, z));
    group.add(box(0.06, 0.36, 0.06, materials.steel, x + i * 0.9 + 0.33, 0.42, z));
  }
  return group;
}

function streetlight(x, z, face, practical, materials, state) {
  const group = new THREE.Group();
  // The column stands on the footway; the arm reaches back over the kerb so the
  // head still lights the carriageway. The old column stood in the roadway on
  // nothing, which is one of the things that read as floating geometry.
  const headZ = z - 1.45;
  group.add(cylinder(0.16, 0.22, 0.4, materials.iron, x, 0.42, z, 10));
  group.add(cylinder(0.1, 0.14, 7.2, materials.iron, x, 4.0, z, 10));
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 7.5, z),
    new THREE.Vector3(x + face * 0.7, 7.95, z - 0.75),
    new THREE.Vector3(x + face * 1.8, 7.86, headZ),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.075, 8, false), materials.iron);
  group.add(arm);
  group.add(box(0.9, 0.16, 0.34, materials.iron, x + face * 1.95, 7.78, headZ));
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.26), materials.lamp);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(x + face * 1.95, 7.69, headZ);
  group.add(lens);
  // The pool of light is the part that makes a streetlight read at night.
  const pool = groundPool({ x: x + face * 1.95, z: headZ, size: 15, color: '#ffd9a8', opacity: 0.34 });
  if (pool) {
    group.add(pool);
    state.pools.push(pool);
  }
  if (practical) {
    const light = new THREE.PointLight('#ffd2a0', 42, 20, 2);
    light.position.set(x + face * 1.95, 7.1, headZ);
    light.visible = false;
    group.add(light);
    state.streetLamps.push(light);
  }
  return group;
}

function mailbox(x, z, materials) {
  const group = new THREE.Group();
  const red = pbr('metal', [1, 1], { roughness: 0.52, metalness: 0.28, color: '#8f2f26', anisotropy: 4, ao: false });
  // Pillar box: body, domed cap, a slot with a rain hood and a collection plate.
  // The body base is inside the slab, not on it: at 0.84 its bottom cap sat
  // exactly on the 0.265 pavement plane and z-fought the paving.
  group.add(cylinder(0.3, 0.32, 1.15, red, x, 0.835, z, 14));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), red);
  cap.position.set(x, 1.41, z);
  group.add(cap);
  group.add(box(0.42, 0.05, 0.1, materials.iron, x, 1.22, z - 0.3));
  group.add(box(0.46, 0.03, 0.14, materials.iron, x, 1.27, z - 0.31));
  const plate = board('POST', '', { width: 0.44, height: 0.2, accent: '#f2e6d0', background: '#7a231b', canvasWidth: 192, canvasHeight: 96 });
  plate.position.set(x, 0.98, z - 0.31);
  plate.rotation.y = Math.PI;
  group.add(plate);
  return group;
}

function planter(x, z, materials) {
  const group = new THREE.Group();
  // Shared materials, so both beds merge into the same batches downstream.
  group.add(box(1.15, 0.62, 0.62, materials.planterStone, x, 0.57, z));
  group.add(box(1.0, 0.03, 0.5, materials.soil, x, 0.885, z));
  for (let i = 0; i < 3; i += 1) {
    const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), i % 2 ? materials.leafB : materials.leafA);
    shrub.position.set(x - 0.34 + i * 0.34, 1.0 + (i % 2) * 0.05, z + (i === 1 ? 0.08 : -0.06));
    shrub.scale.set(1, 0.85, 1);
    shrub.castShadow = true;
    group.add(shrub);
  }
  return group;
}

function poleSign(x, z, title, sub, accent, materials) {
  const group = new THREE.Group();
  group.add(cylinder(0.055, 0.07, 2.5, materials.iron, x, 1.52, z, 8));
  const face = board(title, sub, { width: 1.25, height: 0.42, accent, background: '#10161c', canvasWidth: 320, canvasHeight: 108 });
  face.position.set(x, 2.5, z - 0.05);
  face.rotation.y = Math.PI;
  group.add(face);
  return group;
}

function busFlag(x, z, materials) {
  const group = new THREE.Group();
  group.add(cylinder(0.055, 0.07, 3.0, materials.iron, x, 1.77, z, 8));
  const flag = board('STUDIO ROW', 'NIGHT BUS · N8 · N22', { width: 1.1, height: 0.46, accent: '#d9e6f2', background: '#10161c', canvasWidth: 288, canvasHeight: 120 });
  flag.position.set(x, 3.02, z - 0.06);
  flag.rotation.y = Math.PI;
  group.add(flag);
  // Timetable case, lit from inside so the stop reads at night.
  group.add(box(0.44, 0.66, 0.16, materials.iron, x, 2.16, z));
  const timetable = board('N8', 'TILL 4AM', { width: 0.34, height: 0.54, accent: '#9fd6ff', background: '#0b1218', canvasWidth: 128, canvasHeight: 200 });
  timetable.position.set(x, 2.16, z - 0.09);
  timetable.rotation.y = Math.PI;
  group.add(timetable);
  return group;
}

function overheadCables(a, b, materials) {
  const group = new THREE.Group();
  // Two catenary runs between the lamp posts, with a real sag. Cheap, and it
  // ties the two ends of the block together in silhouette against the sky.
  [0, 1].forEach((index) => {
    const y = 7.5 - index * 0.38;
    const sag = 0.75 + index * 0.25;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(a.x, y, a.z),
      new THREE.Vector3((a.x + b.x) / 2, y - sag, (a.z + b.z) / 2),
      new THREE.Vector3(b.x, y, b.z),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.022, 5, false), materials.iron));
  });
  return group;
}

function hydrant(x, z, materials) {
  const group = new THREE.Group();
  const red = pbr('metal', [1, 1], { roughness: 0.5, metalness: 0.35, color: '#a83a2c', anisotropy: 4, ao: false });
  group.add(cylinder(0.16, 0.19, 0.62, red, x, 0.53, z, 12));
  group.add(cylinder(0.1, 0.1, 0.16, red, x, 0.9, z, 10));
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), red);
  top.position.set(x, 0.99, z);
  group.add(top);
  [-0.22, 0.22].forEach((side) => {
    const cap = cylinder(0.07, 0.07, 0.12, red, x + side, 0.65, z, 8);
    cap.rotation.z = Math.PI / 2;
    group.add(cap);
  });
  return group;
}

// ------------------------------------------------------------------ entry ---

/**
 * Build the street layer. Returns the group plus the collider for the new
 * frontage and a handle for animated shop light.
 */
export function buildStudioRow2026({ settings = { propDensity: 1, dynamicLights: 0, anisotropy: 4, detail: 'high' } } = {}) {
  const group = new THREE.Group();
  group.name = 'studio-row-2026';
  const density = settings.propDensity ?? 1;
  const detail = settings.detail || 'high';
  const lightBudget = Math.min(detail === 'low' ? 0 : detail === 'medium' ? 1 : 2, settings.dynamicLights ?? 0);
  const state = { pools: [], signs: [], streetLamps: [], interiorLamps: [], windowLit: null, windowDark: null };
  const anisotropy = settings.anisotropy || 4;
  const materials = {
    iron: pbr('metal', [1, 4], { roughness: 0.4, metalness: 0.72, color: '#3d444b', anisotropy, ao: false }),
    steel: new THREE.MeshStandardMaterial({ color: '#8f979f', roughness: 0.3, metalness: 0.85 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.85, roughness: 0.28 }),
    lamp: glow('#ffe6bc'),
    dark: new THREE.MeshStandardMaterial({ color: '#161a1d', roughness: 0.45, metalness: 0.55 }),
    wood: pbr('wood', [3, 1], { roughness: 0.78, metalness: 0.02, color: '#8a6a4a', anisotropy }),
    planterStone: pbr('concreteWall', [1, 1], { roughness: 0.82, metalness: 0.04, color: '#9a9384', anisotropy, normalScale: 0.5 }),
    soil: new THREE.MeshStandardMaterial({ color: '#2b241d', roughness: 1 }),
    leafA: new THREE.MeshStandardMaterial({ color: '#2f4a35', roughness: 0.9 }),
    leafB: new THREE.MeshStandardMaterial({ color: '#3b5a3c', roughness: 0.9 }),
  };

  buildRoad(group, { ...settings, detail, anisotropy });
  const frontage = new THREE.Group();
  frontage.name = 'studio-row-2026-resited-frontage';
  const origin = placeFrontage(0, 0);
  frontage.position.set(origin.x, 0, origin.z);
  frontage.rotation.y = Math.PI / 2;
  frontage.scale.set(FRONTAGE.lengthScale, 1, FRONTAGE.depthScale);
  buildPavement(frontage, { ...settings, anisotropy });
  buildBays(frontage, { ...settings, detail, anisotropy }, state);
  group.add(frontage);

  // Pavement furniture, kept clear of the shop doors.
  const trees = [[-111.2, -86.3], [-102.5, -86.3], [-89.5, -86.3], [-75.5, -86.3], [-58.5, -86.3]];
  if (density >= 0.35) {
    trees.forEach(([x, z], index) => frontage.add(streetTree(x, z, index * 2.1, { detail })));
  }
  if (density >= 0.5) {
    frontage.add(bench(-99, -86.9, 0, { wood: materials.wood }));
    frontage.add(bench(-63, -86.9, 0, { wood: materials.wood }));
    frontage.add(bin(-95.5, -87.1, materials));
    frontage.add(bin(-61, -87.1, materials));
    frontage.add(hydrant(-110.5, -86.6, materials));
    frontage.add(bikeRack(-85.5, -87.1, materials));
    // Bollards line the kerb on the footway, not in the gutter.
    for (let i = 0; i < 5; i += 1) frontage.add(bollard(-110 + i * 2.2, -87.7, materials));
    for (let i = 0; i < 4; i += 1) frontage.add(bollard(-58 - i * 2.2, -87.7, materials));
    // The things a real footway has and this one did not: a pillar box, planted
    // beds, a night-bus flag, a loading restriction and the street name at the
    // corner. Each sits between the tree line and the kerb and clear of a door
    // (doors are at bay.x + width/2 - 1.15).
    frontage.add(mailbox(-94.6, -87.5, materials));
    frontage.add(planter(-95.9, -86.4, materials));
    frontage.add(planter(-72.4, -86.4, materials));
    frontage.add(busFlag(-68.9, -87.7, materials));
    frontage.add(poleSign(-51.9, -87.6, 'STUDIO ROW', 'W1 · STUDIO 808', '#d9e6f2', materials));
    frontage.add(poleSign(-108.2, -87.5, 'LOADING ONLY', '8AM – 11AM', '#f0c48a', materials));
  }
  if (density >= 0.35) {
    frontage.add(overheadCables({ x: -110, z: -87.55 }, { x: -54, z: -87.55 }, materials));
  }
  frontage.add(streetlight(-110, -87.55, 1, lightBudget >= 1, materials, state));
  frontage.add(streetlight(-54, -87.55, -1, lightBudget >= 2, materials, state));
  // Wall packs over the shop doors: small pools that lift the footway at night.
  STUDIO_ROW_2026.bays.forEach((bay) => {
    const pool = groundPool({ x: bay.x, z: -87.6, size: 5.5, color: '#ffe0b0', opacity: 0.22 });
    if (pool) {
      frontage.add(pool);
      state.pools.push(pool);
    }
  });

  // Two parked cars in the marked bays. They are street dressing; the van the
  // player drives is a separate, physical vehicle.
  STUDIO_ROW_2026.parking.forEach((bay, index) => {
    group.add(parkedCar({ ...bay, name: `studio-row-2026-car-${index}` }));
  });

  // Animate the shop practicals once the budget allows; the interiors already
  // glow through emissive fixtures, so this is depth, not the light source.
  state.interiorLamps.forEach((lamp) => {
    lamp.visible = true;
  });
  let time = 0;
  let night = 0.85;
  function setLighting(hour) {
    night = nightFactor(hour);
    const lampLevel = 0.35 + night * 0.65;
    state.streetLamps.forEach((lamp, index) => {
      lamp.intensity = (index === 0 ? 44 : 34) * lampLevel;
    });
    state.interiorLamps.forEach((lamp) => {
      lamp.intensity = 6 + night * 7;
    });
    if (state.windowLit) state.windowLit.emissiveIntensity = 0.06 + night * 1.35;
    state.pools.forEach((pool) => {
      const base = pool.userData.pool?.opacity ?? 0.3;
      pool.material.opacity = base * (0.25 + night * 0.95);
    });
    state.signs.forEach((material) => {
      material.emissiveIntensity = 0.35 + night * 0.85;
    });
  }
  setLighting(22);

  function animate(delta = 0) {
    time += delta;
    // A slow flicker on one shop tube keeps the row from looking frozen.
    const flicker = 0.94 + Math.sin(time * 9.3) * 0.04 + Math.sin(time * 2.1) * 0.02;
    if (state.interiorLamps[0]) state.interiorLamps[0].intensity = (6 + night * 7) * flicker;
    if (state.windowLit) state.windowLit.emissiveIntensity = (0.06 + night * 1.35) * (0.985 + Math.sin(time * 1.4) * 0.015);
  }

  // Solid volumes the player must not walk through.
  const colliders = [
    ...STUDIO_ROW_2026.colliders.map((entry) => frontageCollider({ ...entry, tag: 'studio-row-2026-frontage' })),
    ...STUDIO_ROW_2026.parking.map((bay, index) => ({
      minX: bay.x - 2.5,
      maxX: bay.x + 2.5,
      minZ: bay.z - 1.15,
      maxZ: bay.z + 1.15,
      tag: `studio-row-2026-car-${index}`,
    })),
    ...[
    { minX: -100, maxX: -98, minZ: -87.5, maxZ: -86.3, tag: 'studio-row-2026-bench' },
    { minX: -64, maxX: -62, minZ: -87.5, maxZ: -86.3, tag: 'studio-row-2026-bench-2' },
    ...trees.map(([x, z], index) => ({ minX: x - 0.8, maxX: x + 0.8, minZ: z - 0.8, maxZ: z + 0.8, tag: `studio-row-2026-tree-${index}` })),
    { minX: -94.95, maxX: -94.25, minZ: -87.85, maxZ: -87.15, tag: 'studio-row-2026-mailbox' },
    { minX: -96.5, maxX: -95.3, minZ: -86.72, maxZ: -86.08, tag: 'studio-row-2026-planter-a' },
    { minX: -73.0, maxX: -71.8, minZ: -86.72, maxZ: -86.08, tag: 'studio-row-2026-planter-b' },
    ].map(frontageCollider),
  ];

  return {
    group,
    colliders,
    layout: STUDIO_ROW_2026,
    lamps: state.streetLamps,
    pools: state.pools,
    cars: group.children.filter((child) => child.name?.startsWith('studio-row-2026-car')),
    setLighting,
    materials,
    animate,
    assets: street2026Assets(),
  };
}

/** Pure budget summary used by the settings tests and the phone readout. */
export function street2026Summary() {
  return {
    id: STUDIO_ROW_2026.id,
    street: STUDIO_ROW_2026.name,
    bays: STUDIO_ROW_2026.bays.map((bay) => ({ id: bay.id, name: bay.name, interior: bay.interior })),
    pbrTextures: Object.keys(STREET_TEXTURES).length,
    colliders: STUDIO_ROW_2026.colliders.length,
    parking: STUDIO_ROW_2026.parking.length,
  };
}
