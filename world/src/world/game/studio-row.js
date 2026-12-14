/**
 * Studio Row — the Studio 808 frontage and the label row beside it.
 *
 * The district already had a brick box with a sign bolted to it and a dressed
 * street further east (`street-2026.js`). This layer finishes the block the
 * player actually walks to in Act 1: the studio door, the lobby glass, the
 * marquee, the loading bay, the label office next door and two late storefronts,
 * with the pavement furniture that makes a frontage read as a street.
 *
 * It is additive. Nothing here replaces a district building, a collider or a
 * venue: the studio's own building, sign and door stay where they are, and this
 * group sits in front of them. Everything is authored from shared primitives
 * (boxes, cylinders, canvas signs) and one set of CC0 PBR textures already in
 * the project, and it is built at two levels of detail:
 *
 * - `pc` keeps the lobby, the shop interiors, the marquee row and two practical
 *   lights;
 * - `android` drops the interiors behind the glass, halves the bulbs and keeps
 *   only emissive signs, which is the same trade the rest of the district makes.
 *
 * Static meshes are left unmerged on purpose: `mergeStaticProps` in `city.js`
 * folds the whole group into per-material batches after it is built, so a block
 * this dense costs a handful of draw calls rather than a hundred.
 */
import * as THREE from 'three';
import { bench as kitBench, board, box, cylinder, glass, glow, groundPool, pbr, parkedCar, streetTree as kitTree } from './street-kit.js';
import { nightFactor } from '../lighting.js';

export const STUDIO_ROW_FRONTAGE = {
  id: 'studio-row-frontage',
  name: 'Studio Row',
  studio: { x: -124, z: -120, width: 34, height: 13 },
  door: { x: -124, z: -115 },
  pavement: { minX: -146, maxX: -66, minZ: -120, maxZ: -110 },
  booking: { x: -117.4, z: -113.2, radius: 2.6 },
  // `buzzer` is where the Northside meeting is answered; label-deal.js owns
  // the interaction point and a test keeps the two numbers equal.
  labelOffice: { x: -97.5, z: -116, width: 10, depth: 8, height: 9.6, buzzer: { x: -97.5, z: -110.6 } },
  units: [
    { id: 'press-house', name: 'PRESS HOUSE', sub: 'COFFEE · TAPES · 6AM', x: -85.5, width: 11, accent: '#f0a35e' },
    { id: 'vinyl-and-tape', name: 'VINYL & TAPE', sub: 'OPEN LATE · BUY · SELL', x: -73, width: 10, accent: '#ff7fa8' },
  ],
};

function litInterior(w, h, d, color, x, y, z) {
  const material = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  return box(w, h, d, material, x, y, z);
}

// --------------------------------------------------------------- materials --

function makeMaterials(anisotropy) {
  return {
    // Every surface here comes from the shared CC0 set with a metric tiling:
    // 2.4 m per tile of brick, 1.2 m per paving slab, one lamina of steel plate
    // per panel. AO is sampled through the base-colour UVs.
    concrete: pbr('concrete', [33, 4], { roughness: 0.94, metalness: 0.02, color: '#7f7c73', anisotropy }),
    asphalt: pbr('asphalt', [20, 3], { roughness: 0.86, metalness: 0.06, color: '#5a6066', anisotropy }),
    brick: pbr('brick', [4, 4], { roughness: 0.9, color: '#cbb8a9', anisotropy, normalScale: 1.0 }),
    brickDark: pbr('brick', [4, 3], { roughness: 0.92, color: '#a49187', anisotropy, normalScale: 1.0 }),
    steel: pbr('metal', [3, 3], { roughness: 0.42, metalness: 0.72, color: '#4a525b', anisotropy, ao: false }),
    steelWarm: pbr('metal', [2, 2], { roughness: 0.5, metalness: 0.55, color: '#5c4a38', anisotropy, ao: false }),
    brass: new THREE.MeshStandardMaterial({ color: '#c8a468', roughness: 0.28, metalness: 0.85 }),
    glass: glass({ color: '#b6d6dc', opacity: 0.2, roughness: 0.12, metalness: 0.2, envMapIntensity: 0.6 }),
    darkGlass: glass({ color: '#1b2730', opacity: 0.62, roughness: 0.08, metalness: 0.45, envMapIntensity: 1.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#14171b', roughness: 0.85 }),
    paint: new THREE.MeshStandardMaterial({ color: '#e9e2d2', roughness: 0.7 }),
    kerb: pbr('concreteWall', [20, 1], { roughness: 0.78, metalness: 0.08, color: '#8f9190', anisotropy, normalScale: 0.5 }),
    timber: pbr('wood', [4, 1], { roughness: 0.78, metalness: 0.02, color: '#8a6a4a', anisotropy }),
    // Warm interior light is emissive, not an unlit white panel: the wall keeps
    // its texture and the room reads as lit rather than blanked out.
    interiorGlow: new THREE.MeshStandardMaterial({
      color: '#2a2018',
      emissive: new THREE.Color('#ffc98e'),
      emissiveIntensity: 0.55,
      roughness: 0.9,
      metalness: 0.02,
    }),
    stripLight: glow('#ffe3b5'),
    warmGlow: glow('#ffd3a0'),
    coolGlow: glow('#cfe6ff'),
    neonPink: glow('#ff7fa8'),
    bulb: glow('#ffdca6'),
    leaf: new THREE.MeshStandardMaterial({ color: '#2f4a35', roughness: 0.9 }),
    bark: new THREE.MeshStandardMaterial({ color: '#3a2c25', roughness: 0.95 }),
  };
}

// ------------------------------------------------------------------ studio --

// Recess the visible glass relative to the projecting masonry. All elements
// occupy the upper facade or roof: the working doors and sidewalk stay clear.
function studioUpperFacade(root, materials, quality) {
  const { x, z: front, width, height } = STUDIO_ROW_FRONTAGE.studio;
  const upper = new THREE.Group();
  upper.name = 'studio-808-upper-facade';
  const add = (name, w, h, d, mat, px, py, pz) => {
    const mesh = box(w, h, d, mat, px, py, pz);
    mesh.name = name;
    upper.add(mesh);
  };
  for (const [i, dx] of [-12.2, -6.2, 6.1, 12.2].entries()) {
    const px = x + dx;
    const y = 9.65;
    add('studio-upper-window-frame', 3.15, 2.78, .32, materials.kerb, px, y, front + .16);
    add('studio-upper-glazing', 2.68, 2.28, .07,
      i === 1 || i === 3 ? materials.interiorGlow : materials.steel, px, y, front + .34);
    add('studio-upper-window-sill', 3.38, .19, .62, materials.kerb, px, y - 1.36, front + .22);
    if (quality !== 'android') {
      add('studio-upper-window-mullion', .075, 2.28, .1, materials.steel, px, y, front + .44);
      add('studio-upper-window-transom', 2.68, .075, .1, materials.steel, px, y + .49, front + .44);
    }
  }
  add('studio-roof-cornice', width + .3, .43, .78, materials.kerb, x, height - .28, front + .13);
  add('studio-roof-parapet', width, .62, .45, materials.brickDark, x, height + .28, front - .14);
  add('studio-roof-coping', width + .3, .12, .68, materials.kerb, x, height + .62, front - .14);
  add('studio-roof-mechanical-screen', 6.4, 1.08, 2.6, materials.steel, x + 7.1, height + .54, front - 4.5);
  root.add(upper);
}

function studioFrontage(root, materials, quality) {
  const full = quality !== 'android';
  const { x } = STUDIO_ROW_FRONTAGE.studio;

  // Pavement, kerb and threshold. The kerb is the line the player reads as the
  // edge of the walkable block. The walk is a 265 mm slab whose top is flush
  // with the kerb stones and whose faces stop where those kerbs begin. It used
  // to be a plane at 0.225 under a 0.3 kerb: a 75 mm lip along the whole block
  // and a floating edge wherever the slab ended.
  root.add(box(80, 0.265, 9.58, materials.concrete, -106, 0.1325, -115.21));
  root.add(box(80, 0.265, 0.42, materials.kerb, -106, 0.1325, -110.21));
  root.add(box(0.42, 0.265, 10, materials.kerb, -146.21, 0.1325, -115));
  root.add(box(80, 0.02, 0.7, materials.paint, -106, 0.276, -110.9));

  // The building already has a sign and an awning from the district layer; this
  // is the portal underneath it, so the door reads as a working entrance.
  root.add(box(9.8, 0.34, 1.9, materials.steel, x, 4.62, -118.8));
  [-4.6, 4.6].forEach((offset) => {
    root.add(box(0.52, 4.5, 1.9, materials.steel, x + offset, 2.25, -118.8));
  });
  root.add(box(9.8, 0.5, 2.4, materials.steelWarm, x, 4.9, -118.5));

  // Lobby glass behind the portal: three panes and a transom, framed in steel.
  root.add(box(8.4, 3.4, 0.12, materials.darkGlass, x, 1.85, -119.6));
  [-2.2, 0, 2.2].forEach((offset) => root.add(box(0.1, 3.4, 0.2, materials.steel, x + offset, 1.85, -119.5)));
  root.add(box(8.5, 0.12, 0.22, materials.steel, x, 3.55, -119.5));
  root.add(box(8.4, 0.9, 0.1, materials.glass, x, 3.95, -119.6));

  // Two door leaves with brass pulls and a brass threshold.
  [-1.15, 1.15].forEach((offset) => {
    root.add(box(2.1, 2.95, 0.12, materials.glass, x + offset, 1.55, -118.85));
    root.add(box(2.2, 0.1, 0.16, materials.steel, x + offset, 3.03, -118.85));
    root.add(box(0.09, 0.95, 0.09, materials.brass, x + offset - (offset > 0 ? 0.8 : -0.8), 1.45, -118.7));
  });
  root.add(box(4.6, 0.06, 0.5, materials.brass, x, 0.26, -118.7));

  // Canopy, downlights and the marquee row of bulbs along its front edge.
  const bulbCount = full ? 18 : 9;
  const bulbSpacing = 10.4 / bulbCount;
  for (let i = 0; i < bulbCount; i += 1) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), materials.bulb);
    bulb.position.set(x - 5.2 + bulbSpacing * (i + 0.5), 4.44, -117.5);
    root.add(bulb);
  }
  if (full) {
    [-3.1, -1.2, 1.2, 3.1].forEach((offset) => {
      root.add(box(0.34, 0.05, 0.34, materials.warmGlow, x + offset, 4.42, -118.2));
    });
  }

  // The marquee board and the vertical blade. The district's own sign stays
  // above these; together they give the corner two readable heights.
  const marquee = board('STUDIO 808', 'RECORDING · MIXING · MASTERING', {
    width: 8.8,
    height: 0.92,
    accent: '#ffd7a2',
    background: '#120d09',
    canvasWidth: 768,
    canvasHeight: 96,
  });
  marquee.position.set(x, 5.32, -117.28);
  root.add(marquee);

  const bladeBack = box(1.0, 4.0, 0.2, materials.steel, -117.6, 7.2, -119.2);
  root.add(bladeBack);
  ['8', '0', '8'].forEach((digit, index) => {
    const face = board(digit, '', { width: 0.82, height: 0.92, accent: '#ff9f5e', background: '#120d09', canvasWidth: 96, canvasHeight: 112 });
    face.position.set(-117.6, 8.4 - index * 1.1, -119.08);
    root.add(face);
  });

  // Session state and posters either side of the door.
  const session = board('SESSION IN PROGRESS', '', { width: 3.4, height: 0.42, accent: '#ff8f5e', background: '#140b08', canvasWidth: 512, canvasHeight: 64 });
  session.position.set(x, 4.02, -118.72);
  root.add(session);

  [
    { px: -7.4, title: 'NEW PRESSING', sub: 'NORTHSIDE 008 · 180G' },
    { px: 7.4, title: 'ROOM TWO', sub: 'BOOKED BY THE HOUR' },
  ].forEach((poster) => {
    root.add(box(1.7, 2.1, 0.16, materials.steel, x + poster.px, 1.9, -119.85));
    const face = board(poster.title, poster.sub, {
      width: 1.5,
      height: 1.9,
      accent: '#f0c48a',
      background: '#0d1116',
      canvasWidth: 192,
      canvasHeight: 244,
    });
    face.position.set(x + poster.px, 1.9, -119.75);
    root.add(face);
  });

  // Address plate and a speaker in the lobby window.
  const plate = board('124', 'STUDIO ROW', { width: 0.9, height: 0.42, accent: '#c8a468', background: '#141210', canvasWidth: 192, canvasHeight: 96 });
  plate.position.set(x - 5.9, 1.6, -119.72);
  root.add(plate);
  if (full) {
    root.add(box(0.5, 1.1, 0.5, materials.rubber, x + 3.6, 1.5, -119.3));
    root.add(box(0.34, 0.34, 0.05, materials.warmGlow, x + 3.6, 1.72, -119.02));
  }

  // Loading bay on the west end: shutter, cases and a drum.
  const bayX = x - 13;
  root.add(box(6.2, 3.6, 0.3, materials.steel, bayX, 1.9, -119.85));
  for (let i = 0; i < 12; i += 1) {
    root.add(box(6.0, 0.2, 0.1, materials.steelWarm, bayX, 0.35 + i * 0.29, -119.66));
  }
  const baySign = board('LOAD-IN', 'KEEP CLEAR', { width: 3.0, height: 0.62, accent: '#8fb6c9', background: '#0b1014', canvasWidth: 384, canvasHeight: 80 });
  baySign.position.set(bayX, 4.05, -119.68);
  root.add(baySign);
  root.add(cylinder(0.55, 0.55, 0.8, materials.rubber, bayX + 4.2, 0.62, -118.6));
  root.add(cylinder(0.2, 0.2, 0.84, materials.steel, bayX + 4.2, 0.62, -118.6));
  if (full) {
    [
      { w: 1.1, h: 0.8, d: 0.9, px: bayX - 2.4, pz: -118.4 },
      { w: 0.9, h: 1.15, d: 0.8, px: bayX - 3.6, pz: -118.9 },
      { w: 1.4, h: 0.55, d: 0.7, px: bayX - 1.0, pz: -118.9 },
    ].forEach((caseBox) => {
      root.add(box(caseBox.w, caseBox.h, caseBox.d, materials.rubber, caseBox.px, caseBox.h / 2 + 0.24, caseBox.pz));
      root.add(box(caseBox.w, 0.05, caseBox.d, materials.steel, caseBox.px, caseBox.h + 0.24, caseBox.pz));
    });
  }

  // Bollards and cable runs along the frontage.
  for (let i = 0; i < 4; i += 1) {
    root.add(cylinder(0.09, 0.11, 0.95, materials.steel, x - 9 + i * 2.1, 0.72, -117.1));
  }
  root.add(box(0.16, 0.02, 8.6, materials.rubber, x + 10.2, 0.245, -116.4));
  root.add(box(0.16, 0.02, 5.2, materials.rubber, x - 10.4, 0.245, -115.8));
}

// --------------------------------------------------------------- booking --

/**
 * The booking desk on the pavement: a counter, a bell, a rate card and the
 * sign that tells the player the room can be bought without walking into it.
 * Its footprint matches `STUDIO_ROW_FRONTAGE.booking`, which is also the venue's
 * interaction point.
 */
function bookingDesk(root, materials) {
  const { x, z } = STUDIO_ROW_FRONTAGE.booking;

  root.add(box(2.4, 0.95, 0.72, materials.steelWarm, x, 0.72, z));
  root.add(box(2.5, 0.08, 0.82, materials.brass, x, 1.21, z));
  root.add(box(2.3, 0.5, 0.64, materials.steel, x, 0.48, z));
  root.add(cylinder(0.07, 0.13, 0.16, materials.brass, x + 0.7, 1.33, z + 0.05));
  root.add(box(0.34, 0.24, 0.06, materials.darkGlass, x - 0.62, 1.36, z + 0.22));

  // The back panel and its two boards: the desk name above, the rates below.
  root.add(box(2.4, 2.3, 0.14, materials.steel, x, 1.35, z - 0.42));
  const title = board('BOOK THE ROOM', 'STUDIO 808 · BY THE HOUR', {
    width: 2.2,
    height: 0.5,
    accent: '#ffd7a2',
    background: '#0c0e12',
    canvasWidth: 384,
    canvasHeight: 96,
  });
  title.position.set(x, 2.32, z - 0.33);
  root.add(title);
  const rates = board('2 HRS $180', 'THE NIGHT $420', {
    width: 1.9,
    height: 0.66,
    accent: '#f0c48a',
    background: '#101216',
    canvasWidth: 256,
    canvasHeight: 96,
  });
  rates.position.set(x, 1.52, z - 0.33);
  root.add(rates);

  // Two stools on the player's side, kept clear of the approach lane.
  [-0.95, 0.95].forEach((offset) => {
    root.add(cylinder(0.2, 0.2, 0.07, materials.rubber, x + offset + 0.35, 0.62, z + 0.85, 10));
    root.add(cylinder(0.05, 0.05, 0.62, materials.steel, x + offset + 0.35, 0.31, z + 0.85, 8));
  });
  root.add(box(2.4, 0.02, 1.9, materials.rubber, x, 0.24, z + 0.55));
}

// ------------------------------------------------------------ label office --

function labelOffice(root, materials, quality) {
  const { x, z, width, depth, height } = STUDIO_ROW_FRONTAGE.labelOffice;
  const front = z + depth / 2;

  root.add(box(width, 4.2, depth, materials.brick, x, 2.1, z));
  root.add(box(width + 0.5, 0.35, depth + 0.5, materials.kerb, x, 4.34, z));
  root.add(box(width - 0.4, 4.8, depth - 0.4, materials.darkGlass, x, 6.9, z));
  for (let i = 0; i <= 4; i += 1) {
    root.add(box(0.14, 4.8, 0.16, materials.steel, x - width / 2 + 0.5 + i * ((width - 1) / 4), 6.9, front - 0.18));
  }
  root.add(box(width + 0.8, 0.4, depth + 0.8, materials.kerb, x, 9.4, z));
  root.add(box(width - 0.8, 0.6, 0.3, materials.steel, x, 9.0, front - 0.2));

  // Entrance with a canopy, two steps and a brass plate.
  root.add(box(2.4, 2.9, 0.14, materials.darkGlass, x, 1.69, front + 0.02));
  root.add(box(2.7, 0.16, 0.3, materials.brass, x, 3.2, front + 0.04));
  root.add(box(0.1, 2.9, 0.2, materials.brass, x - 1.22, 1.69, front + 0.06));
  root.add(box(0.1, 2.9, 0.2, materials.brass, x + 1.22, 1.69, front + 0.06));
  root.add(box(3.8, 0.22, 1.9, materials.steel, x, 3.42, front + 0.95));
  root.add(box(3.2, 0.14, 1.1, materials.kerb, x, 0.28, front + 0.55));
  root.add(box(3.0, 0.14, 0.7, materials.kerb, x, 0.35, front + 0.25));

  const label = board('NORTHSIDE', 'LABEL & MANAGEMENT · SECOND FLOOR', {
    width: 6.4,
    height: 1.1,
    accent: '#9fe8d8',
    background: '#0a1416',
    canvasWidth: 640,
    canvasHeight: 112,
  });
  label.position.set(x, 4.95, front + 0.1);
  root.add(label);
  const plate = board('LABEL', 'PRESS · RADIO · ROSTER', { width: 2.4, height: 0.36, accent: '#c8a468', background: '#12100c', canvasWidth: 384, canvasHeight: 64 });
  plate.position.set(x + 3.1, 1.75, front + 0.08);
  root.add(plate);
  // The buzzer the Northside meeting is answered on, beside the door.
  root.add(box(0.28, 0.42, 0.1, materials.brass, x + 1.55, 1.42, front + 0.06));
  root.add(box(0.12, 0.12, 0.05, materials.bulb, x + 1.55, 1.5, front + 0.12));
  const buzzer = board('BUZZ', 'NORTHSIDE', { width: 0.72, height: 0.24, accent: '#9fe8d8', background: '#0a1416', canvasWidth: 192, canvasHeight: 64 });
  buzzer.position.set(x + 1.55, 1.86, front + 0.09);
  root.add(buzzer);

  // Two lit windows, with a desk and shelves as silhouettes behind the glass.
  [-3.0, 3.0].forEach((offset) => {
    root.add(box(1.9, 1.5, 0.12, materials.interiorGlow, x + offset, 1.9, front - 0.12));
    if (quality !== 'android') {
      root.add(box(1.3, 0.06, 0.5, materials.rubber, x + offset, 1.05, front - 0.5));
      root.add(box(0.7, 0.9, 0.14, materials.rubber, x + offset - 0.3, 1.7, front - 0.75));
      root.add(box(0.5, 1.4, 0.18, materials.rubber, x + offset + 0.55, 1.75, front - 0.8));
    }
    root.add(box(2.0, 1.6, 0.06, materials.glass, x + offset, 1.9, front + 0.02));
  });

  // Planters either side of the door.
  [-4.6, 4.6].forEach((offset) => {
    root.add(box(0.9, 0.6, 0.9, materials.kerb, x + offset, 0.54, front + 0.7));
    root.add(box(0.7, 0.2, 0.7, materials.leaf, x + offset, 0.9, front + 0.7));
  });
}

// --------------------------------------------------------------- shop row ---

function shopUnits(root, materials, quality) {
  const front = -111.9;
  STUDIO_ROW_FRONTAGE.units.forEach((unit, index) => {
    const half = unit.width / 2;
    const depth = 7;
    const z = front - depth / 2;

    root.add(box(0.7, 6.4, depth, index === 0 ? materials.brick : materials.brickDark, unit.x - half, 3.2, z));
    root.add(box(0.7, 6.4, depth, materials.brickDark, unit.x + half, 3.2, z));
    root.add(box(unit.width - 0.7, 1.6, depth, materials.brick, unit.x, 5.6, z));
    root.add(box(unit.width + 0.6, 0.4, depth + 0.5, materials.kerb, unit.x, 6.5, z));

    // A real shop room behind the glass: floor, ceiling, back wall, counter and
    // a warm ceiling strip. The old flat glow panel read as a white void.
    const roomW = unit.width - 1.6;
    root.add(box(roomW, 0.08, 4.2, materials.timber, unit.x, 0.3, front - 2.1));
    root.add(box(roomW, 0.08, 4.2, materials.interiorGlow, unit.x, 3.34, front - 2.1));
    root.add(box(roomW, 2.9, 0.1, materials.interiorGlow, unit.x, 1.85, front - 4.1));
    root.add(box(roomW * 0.7, 0.9, 0.6, materials.timber, unit.x, 0.75, front - 1.5));
    root.add(box(roomW * 0.72, 0.06, 0.66, materials.steel, unit.x, 1.2, front - 1.5));
    root.add(box(roomW * 0.92, 0.06, 0.28, materials.stripLight, unit.x, 3.1, front - 1.2));
    // Glazing 300 mm behind the wall, on a stone stallriser, with returns top,
    // sides and around the door. Flush glass made the room a picture instead of
    // a place; this reveal is what gives a shopfront thickness at 1080p.
    const reveal = 0.3;
    const glassZ = front - reveal;
    const doorX = unit.x + half - 1.2;
    root.add(box(roomW, 3.4, 0.08, materials.glass, unit.x, 1.85, glassZ));
    // Stallriser split around the doorway, so the step is at grade.
    [[unit.x - roomW / 2, doorX - 0.62], [doorX + 0.62, unit.x + roomW / 2]].forEach(([from, to]) => {
      if (to - from <= 0.02) return;
      root.add(box(to - from, 0.42, reveal, materials.kerb, (from + to) / 2, 0.51, front - reveal / 2));
    });
    root.add(box(roomW + 0.2, 0.18, reveal, materials.kerb, unit.x, 3.5, front - reveal / 2));
    [-1, 1].forEach((side) => {
      // Side return: the glazing is narrower than the structural opening, so
      // the gap beside it is closed at the recessed line rather than left open.
      root.add(box((unit.width - 0.7 - roomW) / 2, 3.2, 0.12, materials.kerb, unit.x + side * (roomW / 2 + (unit.width - 0.7 - roomW) / 4), 1.84, glassZ - 0.02));
      root.add(box(0.18, 3.4, reveal, materials.kerb, unit.x + side * (roomW / 2 + 0.1), 1.95, front - reveal / 2));
    });
    // Door surround and a 40 mm threshold sitting on the walk.
    [-1, 1].forEach((side) => {
      root.add(box(0.16, 2.4, reveal, materials.kerb, doorX + side * 0.52, 1.45, front - reveal / 2));
    });
    root.add(box(1.2, 0.16, reveal, materials.kerb, doorX, 2.72, front - reveal / 2));
    root.add(box(1.16, 0.04, 0.44, materials.kerb, doorX, 0.285, front + 0.02));
    root.add(box(unit.width - 1.6, 0.14, 0.2, materials.steel, unit.x, 3.62, front));
    // Bottom rail, flush with the raised walk rather than a step across the door.
    root.add(box(unit.width - 0.2, 0.16, 0.24, materials.steel, unit.x, 0.19, front));

    if (quality !== 'android') {
      root.add(box(unit.width - 2.6, 0.16, 0.8, materials.steelWarm, unit.x, 1.05, front - 1.2));
      root.add(box(unit.width - 2.6, 0.9, 0.2, materials.brickDark, unit.x, 1.6, front - 2.3));
      for (let shelf = 0; shelf < 4; shelf += 1) {
        root.add(box(unit.width - 3.2, 0.08, 0.5, materials.steel, unit.x, 0.9 + shelf * 0.45, front - 2.0));
      }
    }

    // Awning: alternating panels, hung off a steel bar.
    const panels = 6;
    for (let panel = 0; panel < panels; panel += 1) {
      const panelWidth = (unit.width - 1.2) / panels;
      const material = panel % 2 ? materials.steelWarm : materials.paint;
      const awning = box(panelWidth, 0.08, 1.7, material, unit.x - (unit.width - 1.2) / 2 + panelWidth * (panel + 0.5), 3.86, front + 0.85);
      awning.rotation.x = -0.22;
      root.add(awning);
    }
    root.add(box(unit.width - 1.0, 0.09, 0.12, materials.steel, unit.x, 4.12, front + 1.65));

    const sign = board(unit.name, unit.sub, {
      width: unit.width - 1.4,
      height: 0.95,
      accent: unit.accent,
      background: '#0a0c11',
      canvasWidth: 512,
      canvasHeight: 88,
    });
    sign.position.set(unit.x, 4.75, front + 0.14);
    root.add(sign);

    // One unit is half-shuttered at night; the other trades late.
    if (index === 1) {
      for (let slat = 0; slat < 5; slat += 1) {
        root.add(box(unit.width - 1.7, 0.34, 0.08, materials.steel, unit.x, 2.95 - slat * 0.36, front + 0.06));
      }
    } else {
      root.add(box(0.9, 2.2, 0.08, materials.darkGlass, doorX, 1.41, glassZ + 0.02));
      root.add(box(0.09, 0.5, 0.09, materials.brass, doorX - 0.3, 1.45, glassZ - 0.06));
    }

    // Street-side dressing per unit.
    root.add(box(0.8, 0.5, 0.8, materials.kerb, unit.x - half - 0.9, 0.49, front + 1.0));
    root.add(box(0.6, 0.16, 0.6, materials.leaf, unit.x - half - 0.9, 0.82, front + 1.0));
  });
}

// ------------------------------------------------------------- street bits --

function bin(x, z) {
  const body = cylinder(0.28, 0.24, 0.85, new THREE.MeshStandardMaterial({ color: '#2b3138', metalness: 0.35, roughness: 0.6 }), x, 0.66, z, 10);
  const lid = cylinder(0.3, 0.3, 0.08, new THREE.MeshStandardMaterial({ color: '#1a1e22', metalness: 0.4, roughness: 0.5 }), x, 1.1, z, 10);
  const group = new THREE.Group();
  group.add(body, lid);
  return group;
}

function bollard(x, z, material) {
  return cylinder(0.1, 0.12, 0.95, material, x, 0.72, z, 8);
}

function bikeRack(x, z, material) {
  const group = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 12), material);
    hoop.position.set(x + i * 0.85, 0.55, z);
    group.add(hoop);
  }
  return group;
}

function streetlight(x, z, face = 1, practical = false, intensity = 10) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#22282e', metalness: 0.55, roughness: 0.5 });
  group.add(cylinder(0.11, 0.15, 6.4, metal, x, 3.2, z, 8));
  const arm = box(1.9, 0.11, 0.11, metal, x + face * 0.95, 6.32, z);
  group.add(arm);
  group.add(box(0.62, 0.16, 0.34, metal, x + face * 1.85, 6.24, z));
  group.add(box(0.54, 0.05, 0.26, new THREE.MeshBasicMaterial({ color: '#ffd9a8', toneMapped: false }), x + face * 1.85, 6.14, z));
  if (practical) {
    const light = new THREE.PointLight('#ffcf9a', intensity, 16, 2);
    light.position.set(x + face * 1.85, 6.0, z);
    group.add(light);
  }
  return group;
}

function wayfindingTotem(x, z, sign) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#232a30', metalness: 0.5, roughness: 0.5 });
  group.add(box(0.2, 2.9, 0.24, metal, x, 1.45, z));
  group.add(box(1.7, 1.15, 0.16, metal, x, 2.2, z + 0.05));
  if (sign) {
    sign.position.set(x, 2.2, z + 0.15);
    group.add(sign);
  }
  return group;
}

// ------------------------------------------------------------------ entry --

/**
 * Build the Studio Row frontage.
 *
 * `quality` is the renderer's profile. `pc` keeps every interior and both
 * practicals; `android` keeps the silhouette, the signage and the glass, and
 * lets the emissive materials carry the light instead of the dynamic budget.
 */
export function buildStudioRowFrontage({ settings = {}, quality = 'pc' } = {}) {
  const detail = settings.detail || (quality === 'android' ? 'medium' : 'high');
  const group = new THREE.Group();
  group.name = STUDIO_ROW_FRONTAGE.id;
  const density = settings.propDensity ?? 1;
  const anisotropy = settings.anisotropy || 4;
  // The mobile build keeps one practical for the whole block; the emissive
  // signage, the lamp pools and the shop glass carry the rest of the light.
  const lightBudget = Math.min(quality === 'android' ? 1 : 2, settings.dynamicLights ?? 0);
  const materials = makeMaterials(anisotropy);

  studioFrontage(group, materials, quality);
  studioUpperFacade(group, materials, quality);
  bookingDesk(group, materials);
  labelOffice(group, materials, quality);
  shopUnits(group, materials, quality);

  // Pavement furniture, laid out to keep the door approach clear.
  if (density >= 0.35) {
    [-137, -112, -84, -69].forEach((x, index) => group.add(kitTree(x, -110.9, index * 1.7, { detail })));
  }
  if (density >= 0.5) {
    group.add(kitBench(-133, -111.6, Math.PI, { wood: materials.timber }));
    group.add(kitBench(-80.5, -111.6, Math.PI, { wood: materials.timber }));
    group.add(bin(-110.2, -110.9));
    group.add(bin(-66.8, -110.9));
    group.add(bikeRack(-105.2, -110.6, materials.steel));
    group.add(cylinder(0.14, 0.14, 0.7, materials.steel, -139.6, 0.62, -110.6, 8));
    for (let i = 0; i < 5; i += 1) group.add(bollard(-145 + i * 2.2, -110.4, materials.steel));
    for (let i = 0; i < 6; i += 1) group.add(bollard(-94 + i * 2.2, -110.4, materials.steel));
  }
  group.add(streetlight(-140.5, -110.8, 1, lightBudget >= 1, 11));
  group.add(streetlight(-106, -110.8, 1, lightBudget >= 2, 9));
  const totemSign = board('STUDIO ROW', 'STUDIO 808 · WEST DEPOT · THE CURRENT', {
    width: 1.55,
    height: 1.0,
    accent: '#ffd7a2',
    background: '#0b0e12',
    canvasWidth: 256,
    canvasHeight: 168,
  });
  group.add(wayfindingTotem(-131.4, -110.5, totemSign));

  // Two cars in the curb bays, built around their own origins so the heading
  // turns the car instead of swinging it across the block.
  group.add(parkedCar({ x: -136.5, z: -113.4, heading: 0, color: '#2f4a5a', name: 'studio-row-parked-car' }));
  group.add(parkedCar({ x: -71.5, z: -113.6, heading: Math.PI, color: '#4a3038', name: 'studio-row-parked-car-2' }));

  // Lamp and window spill on the pavement. These additive pools are what makes
  // the row legible at night without paying for more shadow-casting lights.
  const poolSpecs = [
    { x: -124, z: -114.5, size: 14, color: '#ffd3a0', opacity: 0.5 },
    { x: -138.6, z: -109.6, size: 11, color: '#ffd9a8', opacity: 0.42 },
    { x: -104.1, z: -109.6, size: 10, color: '#ffd9a8', opacity: 0.4 },
    { x: -97.5, z: -111.4, size: 9, color: '#cfe6ff', opacity: 0.4 },
    { x: -85.5, z: -112.4, size: 8, color: '#ffc98a', opacity: 0.38 },
    { x: -73, z: -112.4, size: 8, color: '#ff9ec0', opacity: 0.38 },
    { x: -124, z: -111.4, size: 7, color: '#ffd3a0', opacity: 0.28 },
    { x: -124, z: -117.2, size: 6, color: '#ffd3a0', opacity: 0.24 },
  ];
  const pools = poolSpecs.map((spec) => groundPool(spec)).filter(Boolean);
  pools.forEach((pool) => group.add(pool));

  // Emissive lettering is collected once, after every board is placed, so the
  // clock can dim the signs through dusk and bring them up at night.
  const signMaterials = [];
  group.traverse((node) => {
    if (node.isMesh && node.material?.emissiveMap && node.material.emissiveMap === node.material.map) {
      signMaterials.push(node.material);
    }
  });
  const practicals = [];
  group.traverse((node) => {
    if (node.isPointLight) practicals.push(node);
  });

  let night = 0.85;
  function setLighting(hour) {
    night = nightFactor(hour);
    practicals.forEach((lamp, index) => {
      lamp.intensity = (index === 0 ? 12 : 9) * (0.35 + night * 0.8);
    });
    pools.forEach((pool) => {
      pool.material.opacity = (pool.userData.pool?.opacity ?? 0.3) * (0.25 + night);
    });
    signMaterials.forEach((material) => {
      material.emissiveIntensity = 0.35 + night * 0.85;
    });
    materials.interiorGlow.emissiveIntensity = 0.3 + night * 0.75;
    materials.warmGlow.color.setRGB(1, 0.78 + night * 0.08, 0.58 + night * 0.06);
  }
  setLighting(22);

  // Only materials are animated, never transforms, so `mergeStaticProps` can
  // fold the whole frontage into per-material batches without breaking any of it.
  let time = 0;
  function animate(delta = 0) {
    time += delta;
    const breathe = 0.92 + Math.sin(time * 1.6) * 0.06 + Math.sin(time * 4.3) * 0.02;
    materials.bulb.color.setRGB(1 * breathe, 0.86 * breathe, 0.65 * breathe);
    const neon = 0.86 + Math.sin(time * 2.4 + 1.1) * 0.1;
    materials.neonPink.color.setRGB(1 * neon, 0.5 * neon, 0.66 * neon);
    materials.warmGlow.color.setRGB(1, 0.78 + night * 0.08 + Math.sin(time * 0.8) * 0.02, 0.58 + night * 0.06);
  }

  // Solid volumes the player and the van must not walk through. The door
  // approach (x -128…-119, z -118…-110) is deliberately left open.
  const office = STUDIO_ROW_FRONTAGE.labelOffice;
  const colliders = [
    {
      minX: office.x - office.width / 2,
      maxX: office.x + office.width / 2,
      minZ: office.z - office.depth / 2,
      maxZ: office.z + office.depth / 2,
      tag: 'studio-row-label-office',
    },
    ...STUDIO_ROW_FRONTAGE.units.map((unit) => ({
      minX: unit.x - unit.width / 2,
      maxX: unit.x + unit.width / 2,
      minZ: -119.2,
      maxZ: -111.9,
      tag: `studio-row-${unit.id}`,
    })),
    { minX: -138.5, maxX: -134.5, minZ: -114.5, maxZ: -112.3, tag: 'studio-row-parked-car' },
    { minX: -73.5, maxX: -69.5, minZ: -114.7, maxZ: -112.5, tag: 'studio-row-parked-car-2' },
    { minX: -138, maxX: -136, minZ: -111.9, maxZ: -109.9, tag: 'studio-row-tree' },
    { minX: -87, maxX: -81, minZ: -112.6, maxZ: -110.6, tag: 'studio-row-bench' },
  ];

  const practicalCount = practicals.length;

  return {
    group,
    quality,
    layout: STUDIO_ROW_FRONTAGE,
    materials,
    animatedMaterials: [materials.bulb, materials.neonPink, materials.warmGlow],
    pools,
    colliders,
    practicals: practicalCount,
    setLighting,
    animate,
  };
}
