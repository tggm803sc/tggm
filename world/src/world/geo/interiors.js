/**
 * Furniture-scale interior kits for TGG World's apartments and studio.
 *
 * Each kit is a self-contained room set: it drops a floor, the furniture, and
 * the small repeated parts (faders, knobs, tiles, foam panels, book spines) that
 * make a room read as furnished from across the street through a window and
 * from inside at arm's length. Repeated parts are merged per material so a
 * kitchen is a handful of draws rather than ninety.
 *
 * Every builder returns the same shape:
 *   { group, colliders, stats, dispose, anchors }
 *
 * Sizes are real: counters 0.9 m to the worktop, a fridge 1.85 m, a double bed
 * 1.6 × 2.0 m, a bath 1.7 m. `x`,`z`,`rotation` place the kit, `floorY` lifts it
 * onto an upper floor, and everything inside is authored in room-local metres
 * with the back wall at z = -depth/2 and +x to the right.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ── Palette ───────────────────────────────────────────────────────────── */

function createPalette() {
  const standard = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.04, ...options });
  return {
    floor: standard('#6b5a45', { roughness: 0.82 }),
    floorTile: standard('#9aa1a4', { roughness: 0.55 }),
    wall: standard('#cfc4b0', { roughness: 0.95 }),
    tile: standard('#dfe4e6', { roughness: 0.4 }),
    cabinet: standard('#5d4a3a', { roughness: 0.72 }),
    cabinetLight: standard('#877058', { roughness: 0.7 }),
    counter: standard('#b9b6ab', { roughness: 0.35, metalness: 0.06 }),
    steel: standard('#b6bec4', { roughness: 0.28, metalness: 0.82 }),
    chrome: standard('#cdd5da', { roughness: 0.16, metalness: 0.95 }),
    dark: standard('#22262c', { roughness: 0.45, metalness: 0.2 }),
    charcoal: standard('#34383f', { roughness: 0.62 }),
    black: standard('#12151a', { roughness: 0.3, metalness: 0.25 }),
    oak: standard('#8a6642', { roughness: 0.78 }),
    walnut: standard('#4d3828', { roughness: 0.8 }),
    linen: standard('#ded7c6', { roughness: 0.98 }),
    duvet: standard('#6e7d90', { roughness: 1 }),
    fabric: standard('#43515b', { roughness: 1 }),
    fabricWarm: standard('#7a6a5c', { roughness: 1 }),
    rug: standard('#5b4340', { roughness: 1 }),
    porcelain: standard('#eef2f4', { roughness: 0.22 }),
    glass: standard('#a9c2cc', { roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.34 }),
    mirror: standard('#c9d8de', { roughness: 0.05, metalness: 0.9 }),
    leaf: standard('#36523a', { roughness: 0.95 }),
    leafLight: standard('#4f7344', { roughness: 0.95 }),
    terracotta: standard('#9a5f45', { roughness: 0.9 }),
    bulb: standard('#f2d9a8', { emissive: '#ffb56b', emissiveIntensity: 0.55, roughness: 0.6 }),
    ledStrip: standard('#cfe6f2', { emissive: '#9fd6ef', emissiveIntensity: 0.7, roughness: 0.5 }),
    panel: standard('#3d4a50', { roughness: 1 }),
    screen: new THREE.MeshBasicMaterial({ color: '#8ef0c4' }),
    screenDim: new THREE.MeshBasicMaterial({ color: '#2b4a58' }),
    book: standard('#7d5c46', { roughness: 0.9 }),
  };
}

function disposePalette(palette) {
  for (const material of Object.values(palette)) {
    if (material?.dispose) material.dispose();
  }
}

/* ── Kit scaffolding ───────────────────────────────────────────────────── */

const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const CYL = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);

/**
 * A kit owns a group at (x, floorY, z) rotated about Y. Parts are authored in
 * room-local metres; merging happens per material at `finish()`.
 */
function createKit({ name, x = 0, z = 0, rotation = 0, floorY = 0, width, depth }) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(x, floorY, z);
  group.rotation.y = rotation;

  const palette = createPalette();
  const buckets = new Map();
  const loose = [];
  const colliders = [];
  const anchors = {};
  let partCount = 0;

  const bucket = material => {
    if (!buckets.has(material)) buckets.set(material, []);
    return buckets.get(material);
  };

  /** Add one part. `merge` folds it into the material's merged geometry. */
  const part = (material, geometry, lx, ly, lz, { merge = true, ry = 0, name: partName = null } = {}) => {
    partCount += 1;
    if (merge) {
      const g = geometry.clone();
      if (ry) g.rotateY(ry);
      g.translate(lx, ly, lz);
      bucket(material).push(g);
      geometry.dispose();
      return null;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(lx, ly, lz);
    if (ry) mesh.rotation.y = ry;
    if (partName) mesh.name = partName;
    group.add(mesh);
    loose.push(mesh);
    return mesh;
  };

  const box = (material, w, h, d, lx, ly, lz, options) => part(material, BOX(w, h, d), lx, ly, lz, options);
  const cyl = (material, rt, rb, h, lx, ly, lz, seg = 10, options) => part(material, CYL(rt, rb, h, seg), lx, ly, lz, options);

  /** Solid furniture: merged visual plus a world-space AABB collider. */
  const solid = (material, w, h, d, lx, ly, lz, tag, options = {}) => {
    const mesh = box(material, w, h, d, lx, ly, lz, { ...options, merge: false });
    colliders.push(worldBox(lx, lz, w, d, tag, ly + h / 2));
    return mesh;
  };

  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const toWorld = (lx, lz) => ({ x: x + lx * cos + lz * sin, z: z - lx * sin + lz * cos });

  function worldBox(lx, lz, w, d, tag, maxY) {
    const hw = w / 2;
    const hd = d / 2;
    const corners = [toWorld(lx - hw, lz - hd), toWorld(lx + hw, lz - hd), toWorld(lx + hw, lz + hd), toWorld(lx - hw, lz + hd)];
    return {
      minX: Math.min(...corners.map(c => c.x)),
      maxX: Math.max(...corners.map(c => c.x)),
      minZ: Math.min(...corners.map(c => c.z)),
      maxZ: Math.max(...corners.map(c => c.z)),
      tag,
      maxY: floorY + maxY,
    };
  }

  const finish = () => {
    let triangles = 0;
    let meshes = 0;
    const geometries = [];
    for (const [material, list] of buckets) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      for (const geometry of list) geometry.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `${name}:merged-${meshes}`;
      group.add(mesh);
      geometries.push(merged);
      meshes += 1;
      triangles += merged.index ? merged.index.count / 3 : merged.attributes.position.count / 3;
    }
    for (const mesh of loose) {
      const geometry = mesh.geometry;
      const count = geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3;
      triangles += count;
      meshes += 1;
      geometries.push(geometry);
    }
    const stats = {
      parts: partCount,
      meshes,
      triangles: Math.round(triangles),
      colliders: colliders.length,
      room: { width, depth },
    };
    return {
      group,
      colliders,
      anchors,
      stats,
      dispose() {
        for (const geometry of geometries) geometry.dispose();
        disposePalette(palette);
        group.traverse(object => {
          if (object.isMesh && object.material && !geometries.includes(object.geometry)) object.geometry.dispose();
        });
      },
    };
  };

  return { part, box, cyl, solid, finish, palette, toWorld, worldBox, colliders, anchors, width, depth };
}

/** Kitchen units run along the back wall (z = -depth/2) and turn the corner. */
export function buildKitchen({
  x = 0, z = 0, rotation = 0, floorY = 0, width = 3.8, depth = 3.0, quality = 'high',
} = {}) {
  const kit = createKit({ name: 'kitchen', x, z, rotation, floorY, width, depth });
  const { palette: p } = kit;
  const backWall = -depth / 2;
  const baseDepth = 0.62;
  const baseZ = backWall + baseDepth / 2 + 0.02;
  const counterY = 0.9;
  const runLength = Math.min(width - 0.9, 3.0);
  const runStart = -width / 2 + 0.1;

  // Floor and the wall the cabinets stand against.
  kit.box(p.floorTile, width, 0.06, depth, 0, -0.03, 0);
  kit.box(p.wall, width, 2.6, 0.08, 0, 1.3, backWall - 0.04);

  // --- base run ---------------------------------------------------------
  kit.box(p.cabinet, runLength, 0.82, baseDepth, runStart + runLength / 2, 0.41, baseZ);
  kit.box(p.cabinet, baseDepth, 0.82, depth * 0.42, width / 2 - baseDepth / 2 - 0.02, 0.41, backWall + depth * 0.21 + 0.02);
  // A three-metre run of cupboards is furniture you cannot walk through.
  kit.colliders.push(kit.worldBox(runStart + runLength / 2, baseZ, runLength, baseDepth, 'counter', counterY));
  kit.colliders.push(kit.worldBox(width / 2 - baseDepth / 2 - 0.02, backWall + depth * 0.21 + 0.02, baseDepth, depth * 0.42, 'counter', counterY));
  // Door reveals: two per metre, so a run reads as cupboards rather than a slab.
  const doors = Math.max(2, Math.round(runLength / 0.6));
  for (let i = 0; i < doors; i++) {
    const lx = runStart + (i + 0.5) * (runLength / doors);
    kit.box(p.cabinetLight, runLength / doors - 0.05, 0.72, 0.02, lx, 0.42, baseZ + baseDepth / 2 + 0.01);
    kit.box(p.steel, 0.02, 0.16, 0.02, lx + runLength / doors / 2 - 0.09, 0.72, baseZ + baseDepth / 2 + 0.03);
  }
  // Worktop with a bullnose edge.
  kit.box(p.counter, runLength + 0.06, 0.05, baseDepth + 0.05, runStart + runLength / 2, counterY - 0.02, baseZ);
  kit.box(p.counter, baseDepth + 0.05, 0.05, depth * 0.42, width / 2 - baseDepth / 2 - 0.02, counterY - 0.02, backWall + depth * 0.21 + 0.02);

  // --- sink -------------------------------------------------------------
  const sinkX = runStart + runLength * 0.26;
  kit.box(p.steel, 0.56, 0.02, 0.4, sinkX, counterY + 0.015, baseZ);
  kit.box(p.charcoal, 0.46, 0.13, 0.3, sinkX, counterY - 0.06, baseZ);
  kit.cyl(p.chrome, 0.022, 0.022, 0.26, sinkX + 0.03, counterY + 0.16, baseZ - 0.18, 8);
  kit.cyl(p.chrome, 0.028, 0.028, 0.02, sinkX + 0.03, counterY + 0.29, baseZ - 0.18, 8);

  // --- range and hood ---------------------------------------------------
  const rangeX = runStart + runLength * 0.62;
  kit.box(p.black, 0.76, 0.86, baseDepth, rangeX, 0.43, baseZ, { merge: false, name: 'kitchen-range' });
  kit.box(p.dark, 0.66, 0.02, 0.52, rangeX, counterY + 0.02, baseZ);
  for (const [dx, dz] of [[-0.19, -0.13], [0.19, -0.13], [-0.19, 0.13], [0.19, 0.13]]) {
    kit.cyl(p.dark, 0.075, 0.075, 0.012, rangeX + dx, counterY + 0.035, baseZ + dz, 12);
    kit.cyl(p.steel, 0.05, 0.05, 0.016, rangeX + dx, counterY + 0.04, baseZ + dz, 12);
  }
  kit.box(p.steel, 0.68, 0.03, 0.02, rangeX, 0.55, baseZ + baseDepth / 2 + 0.01);
  kit.box(p.steel, 0.62, 0.3, 0.02, rangeX, 0.2, baseZ + baseDepth / 2 + 0.01);
  kit.box(p.cabinetLight, 0.8, 0.42, 0.42, rangeX, 1.72, backWall + 0.23);
  kit.box(p.steel, 0.5, 0.06, 0.3, rangeX, 1.49, backWall + 0.18);

  // --- fridge -----------------------------------------------------------
  const fridgeX = width / 2 - 0.52;
  kit.solid(p.steel, 0.78, 1.86, 0.72, fridgeX, 0.93, backWall + 0.38, 'fridge');
  kit.box(p.charcoal, 0.76, 0.02, 0.7, fridgeX, 1.16, backWall + 0.38);
  kit.cyl(p.chrome, 0.018, 0.018, 0.7, fridgeX - 0.33, 1.5, backWall + 0.75, 8);
  kit.box(p.dark, 0.18, 0.12, 0.02, fridgeX + 0.16, 1.62, backWall + 0.75);

  // --- wall cabinets ----------------------------------------------------
  const wallCabY = 1.75;
  const wallRun = Math.min(runLength - 0.4, 2.2);
  kit.box(p.cabinet, wallRun, 0.72, 0.34, runStart + wallRun / 2 + 0.1, wallCabY, backWall + 0.19);
  for (let i = 0; i < Math.max(2, Math.round(wallRun / 0.55)); i++) {
    const lx = runStart + 0.1 + (i + 0.5) * (wallRun / Math.max(2, Math.round(wallRun / 0.55)));
    kit.box(p.cabinetLight, wallRun / Math.max(2, Math.round(wallRun / 0.55)) - 0.04, 0.66, 0.02, lx, wallCabY, backWall + 0.37);
  }
  // Under-cabinet strip: the one light source a kitchen needs.
  kit.box(p.ledStrip, wallRun, 0.03, 0.06, runStart + wallRun / 2 + 0.1, 1.38, backWall + 0.2);

  // --- splashback tiles (merged grid) -----------------------------------
  const tileCols = Math.max(4, Math.round(wallRun / 0.15));
  const tileRows = 5;
  for (let row = 0; row < tileRows; row++) {
    for (let col = 0; col < tileCols; col++) {
      const lx = runStart + 0.1 + (col + 0.5) * (wallRun / tileCols);
      const ly = counterY + 0.02 + (row + 0.5) * 0.075;
      kit.box(p.tile, wallRun / tileCols - 0.012, 0.068, 0.014, lx, ly, backWall + 0.02);
    }
  }

  // --- pendants over the run --------------------------------------------
  for (const dx of [-0.55, 0.55]) {
    const lx = runStart + runLength * 0.45 + dx;
    kit.cyl(p.steel, 0.012, 0.012, 0.5, lx, 2.32, baseZ - 0.1, 6);
    kit.cyl(p.dark, 0.09, 0.14, 0.14, lx, 2.02, baseZ - 0.1, 12);
    kit.cyl(p.bulb, 0.11, 0.11, 0.01, lx, 1.955, baseZ - 0.1, 12);
  }
  // Kettle and a board, so the counter is not empty.
  kit.cyl(p.steel, 0.11, 0.12, 0.22, sinkX + 0.45, counterY + 0.11, baseZ - 0.05, 12, { merge: false });
  kit.box(p.oak, 0.34, 0.02, 0.24, sinkX + 0.85, counterY + 0.03, baseZ - 0.02);

  kit.anchors.sink = kit.toWorld(sinkX, baseZ);
  kit.anchors.range = kit.toWorld(rangeX, baseZ);
  kit.anchors.fridge = kit.toWorld(fridgeX, backWall + 0.38);
  kit.anchors.counter = kit.toWorld(runStart + runLength / 2, baseZ);
  return kit.finish();
}

/** A double bedroom: bed on the back wall, nightstands, wardrobe, rug, art. */
export function buildBedroom({
  x = 0, z = 0, rotation = 0, floorY = 0, width = 4.0, depth = 3.4,
} = {}) {
  const kit = createKit({ name: 'bedroom', x, z, rotation, floorY, width, depth });
  const { palette: p } = kit;
  const backWall = -depth / 2;

  kit.box(p.floor, width, 0.06, depth, 0, -0.03, 0);
  kit.box(p.wall, width, 2.6, 0.08, 0, 1.3, backWall - 0.04);
  kit.box(p.rug, 3.0, 0.02, 2.1, 0, 0.012, 0.35);

  const bedW = 1.65;
  const bedL = 2.05;
  const bedX = -0.35;
  const bedZ = backWall + 0.28 + bedL / 2;
  kit.solid(p.oak, bedW + 0.14, 0.3, bedL + 0.1, bedX, 0.15, bedZ, 'bed');
  kit.box(p.linen, bedW, 0.26, bedL, bedX, 0.42, bedZ);
  kit.box(p.duvet, bedW + 0.05, 0.12, bedL * 0.68, bedX, 0.6, bedZ + bedL * 0.13);
  kit.box(p.fabric, bedW + 0.06, 0.07, 0.44, bedX, 0.68, bedZ + bedL * 0.34);
  kit.box(p.linen, 0.72, 0.14, 0.4, bedX - 0.4, 0.62, bedZ - bedL * 0.33);
  kit.box(p.linen, 0.72, 0.14, 0.4, bedX + 0.4, 0.62, bedZ - bedL * 0.33);
  kit.box(p.walnut, bedW + 0.3, 0.95, 0.1, bedX, 0.62, backWall + 0.22);
  for (const dx of [-0.62, 0, 0.62]) {
    kit.box(p.cabinet, 0.5, 0.5, 0.03, bedX + dx, 0.62, backWall + 0.28);
  }

  // Nightstands with lamps.
  for (const side of [-1, 1]) {
    const nx = bedX + side * (bedW / 2 + 0.42);
    kit.solid(p.walnut, 0.48, 0.54, 0.42, nx, 0.27, backWall + 0.35, 'nightstand');
    kit.box(p.charcoal, 0.4, 0.16, 0.02, nx, 0.38, backWall + 0.57);
    kit.box(p.oak, 0.28, 0.02, 0.02, nx, 0.38, backWall + 0.58);
    kit.cyl(p.steel, 0.03, 0.04, 0.2, nx, 0.64, backWall + 0.35, 8);
    kit.cyl(p.bulb, 0.11, 0.09, 0.14, nx, 0.8, backWall + 0.35, 12);
  }

  // Wardrobe with sliding doors.
  const wardW = 1.2;
  const wardX = width / 2 - wardW / 2 - 0.12;
  kit.solid(p.cabinet, wardW, 2.1, 0.6, wardX, 1.05, backWall + 0.32, 'wardrobe');
  for (const dx of [-wardW / 4, wardW / 4]) {
    kit.box(p.cabinetLight, wardW / 2 - 0.03, 2.0, 0.02, wardX + dx, 1.05, backWall + 0.63);
    kit.box(p.chrome, 0.02, 0.5, 0.02, wardX + dx + Math.sign(dx) * 0.12, 1.2, backWall + 0.65);
  }

  // Wall art and a floor plant in the corner.
  kit.box(p.walnut, 0.9, 0.66, 0.04, bedX, 1.62, backWall + 0.02);
  kit.box(p.fabricWarm, 0.78, 0.54, 0.02, bedX, 1.62, backWall + 0.05);
  kit.cyl(p.terracotta, 0.16, 0.12, 0.34, -width / 2 + 0.45, 0.17, depth / 2 - 0.45, 10);
  kit.cyl(p.leaf, 0.03, 0.05, 0.6, -width / 2 + 0.45, 0.6, depth / 2 - 0.45, 8);
  kit.part(p.leafLight, new THREE.SphereGeometry(0.3, 8, 6), -width / 2 + 0.45, 1.0, depth / 2 - 0.45, { merge: false });

  kit.anchors.bed = kit.toWorld(bedX, bedZ);
  kit.anchors.wardrobe = kit.toWorld(wardX, backWall + 0.32);
  kit.anchors.bedside = kit.toWorld(bedX - bedW / 2 - 0.42, backWall + 0.35);
  return kit.finish();
}

/** A wet room that reads as tiled, even at one metre from the glass. */
export function buildBathroom({
  x = 0, z = 0, rotation = 0, floorY = 0, width = 2.6, depth = 2.3,
} = {}) {
  const kit = createKit({ name: 'bathroom', x, z, rotation, floorY, width, depth });
  const { palette: p } = kit;
  const backWall = -depth / 2;

  kit.box(p.floorTile, width, 0.06, depth, 0, -0.03, 0);
  // Tiled floor grid and half-tiled walls (merged, so they are one draw each).
  const cols = Math.max(4, Math.round(width / 0.3));
  const rows = Math.max(4, Math.round(depth / 0.3));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      kit.box(p.wall, width / cols - 0.012, 0.004, depth / rows - 0.012,
        -width / 2 + (c + 0.5) * (width / cols), 0.004, -depth / 2 + (r + 0.5) * (depth / rows));
    }
  }
  kit.box(p.tile, width, 1.15, 0.05, 0, 0.58, backWall + 0.015);
  kit.box(p.tile, width, 1.15, 0.05, 0, 0.58, depth / 2 - 0.015);
  for (let i = 0; i < 6; i++) {
    kit.box(p.wall, 0.03, 1.15, depth, -width / 2 + 0.02, 0.58, 0);
  }
  kit.box(p.wall, width, 2.6, 0.08, 0, 1.3, backWall - 0.04);
  kit.box(p.wall, 0.08, 2.6, depth, -width / 2 - 0.02, 1.3, 0);
  kit.box(p.wall, 0.08, 2.6, depth, width / 2 + 0.02, 1.3, 0);

  // Vanity with basin, tap and mirror.
  const vanX = -width / 2 + 0.62;
  kit.solid(p.cabinet, 1.0, 0.78, 0.48, vanX, 0.39, backWall + 0.3, 'vanity');
  kit.box(p.counter, 1.06, 0.05, 0.52, vanX, 0.81, backWall + 0.3);
  kit.cyl(p.porcelain, 0.2, 0.16, 0.12, vanX, 0.86, backWall + 0.3, 14);
  kit.cyl(p.chrome, 0.02, 0.02, 0.22, vanX, 0.96, backWall + 0.12, 8);
  kit.box(p.mirror, 0.86, 0.9, 0.03, vanX, 1.62, backWall + 0.06);
  kit.box(p.dark, 0.9, 0.94, 0.02, vanX, 1.62, backWall + 0.04);

  // Toilet.
  const wcX = -width / 2 + 1.62;
  kit.solid(p.porcelain, 0.42, 0.4, 0.6, wcX, 0.2, backWall + 0.42, 'toilet');
  kit.box(p.porcelain, 0.46, 0.7, 0.2, wcX, 0.52, backWall + 0.16);
  kit.box(p.steel, 0.3, 0.02, 0.02, wcX, 0.88, backWall + 0.25);

  // Bath with a glass screen and chrome trim.
  const bathX = width / 2 - 0.45;
  kit.solid(p.porcelain, 0.86, 0.56, 1.7, bathX, 0.28, 0.15, 'tub');
  kit.box(p.charcoal, 0.7, 0.02, 1.54, bathX, 0.5, 0.15);
  kit.box(p.glass, 0.02, 1.1, 1.6, bathX - 0.44, 1.12, 0.15, { merge: false, name: 'bathroom-screen' });
  kit.box(p.chrome, 0.04, 0.04, 1.62, bathX - 0.44, 1.68, 0.15);
  kit.cyl(p.chrome, 0.02, 0.02, 0.3, bathX, 0.66, -0.62, 8);
  kit.box(p.chrome, 0.26, 0.03, 0.1, bathX, 0.8, -0.56);

  // Towel rail and extractor.
  kit.cyl(p.chrome, 0.018, 0.018, 0.8, width / 2 - 0.75, 1.2, depth / 2 - 0.06, 8, { ry: Math.PI / 2 });
  kit.box(p.linen, 0.42, 0.66, 0.04, width / 2 - 0.75, 1.12, depth / 2 - 0.1);
  kit.cyl(p.steel, 0.14, 0.14, 0.03, width / 2 - 0.6, 2.52, 0.2, 12);
  kit.box(p.dark, 0.5, 0.02, 0.3, width / 2 - 0.6, 2.54, 0.2);

  kit.anchors.vanity = kit.toWorld(vanX, backWall + 0.3);
  kit.anchors.tub = kit.toWorld(bathX, 0.15);
  kit.anchors.toilet = kit.toWorld(wcX, backWall + 0.42);
  return kit.finish();
}

/** The recording corner: desk, monitoring, controller, mics and treatment. */
export function buildStudio({
  x = 0, z = 0, rotation = 0, floorY = 0, width = 3.4, depth = 3.0,
} = {}) {
  const kit = createKit({ name: 'studio', x, z, rotation, floorY, width, depth });
  const { palette: p } = kit;
  const backWall = -depth / 2;
  const deskW = 1.9;
  const deskD = 0.78;
  const deskX = -0.1;
  const deskZ = backWall + deskD / 2 + 0.34;

  kit.box(p.floor, width, 0.06, depth, 0, -0.03, 0);
  kit.box(p.wall, width, 2.6, 0.08, 0, 1.3, backWall - 0.04);
  kit.box(p.rug, 3.0, 0.02, 2.0, deskX, 0.012, deskZ + 0.5);

  // Desk: legs, worktop, back riser.
  kit.solid(p.cabinet, deskW, 0.72, deskD, deskX, 0.4, deskZ, 'desk');
  kit.box(p.oak, deskW + 0.08, 0.05, deskD + 0.06, deskX, 0.79, deskZ);
  kit.box(p.cabinet, deskW, 0.12, 0.1, deskX, 0.13, deskZ);

  // Monitors on stands, angled in.
  for (const side of [-1, 1]) {
    const mx = deskX + side * 0.62;
    kit.cyl(p.dark, 0.05, 0.07, 0.28, mx, 0.95, deskZ - 0.1, 10);
    kit.box(p.dark, 0.14, 0.02, 0.14, mx, 0.82, deskZ - 0.1);
    const screen = kit.box(p.black, 0.62, 0.38, 0.04, mx, 1.28, deskZ - 0.13, { merge: false, ry: side * -0.16 });
    if (screen) screen.name = `studio-monitor-${side > 0 ? 'right' : 'left'}`;
    kit.box(p.screen, 0.56, 0.32, 0.01, mx, 1.28, deskZ - 0.1, { ry: side * -0.16 });
    kit.box(p.dark, 0.2, 0.05, 0.12, mx, 1.08, deskZ - 0.12);
  }

  // Mixing controller: 8 faders and 8 knobs, merged into the panel draw.
  const controllerX = deskX;
  kit.box(p.charcoal, 0.92, 0.07, 0.34, controllerX, 0.85, deskZ + 0.12);
  kit.box(p.dark, 0.86, 0.015, 0.28, controllerX, 0.885, deskZ + 0.12);
  for (let i = 0; i < 8; i++) {
    const fx = controllerX - 0.38 + i * 0.108;
    kit.box(p.steel, 0.014, 0.012, 0.2, fx, 0.895, deskZ + 0.12);
    kit.box(p.charcoal, 0.05, 0.03, 0.035, fx, 0.905, deskZ + 0.16 - (i % 3) * 0.03);
  }
  for (let i = 0; i < 8; i++) {
    const kx = controllerX - 0.38 + i * 0.108;
    kit.cyl(p.steel, 0.016, 0.016, 0.024, kx, 0.9, deskZ + 0.02, 6);
  }
  kit.box(p.screenDim, 0.16, 0.06, 0.01, controllerX + 0.36, 0.9, deskZ + 0.28);

  // Keyboard controller on a slide-out tray.
  kit.box(p.charcoal, 0.92, 0.04, 0.3, controllerX, 0.72, deskZ + 0.36);
  kit.box(p.black, 0.88, 0.03, 0.26, controllerX, 0.75, deskZ + 0.36);
  for (let i = 0; i < 22; i++) {
    kit.box(p.porcelain, 0.032, 0.018, 0.15, controllerX - 0.4 + i * 0.038, 0.772, deskZ + 0.34);
  }

  // Two microphones on boom stands with shock mounts.
  for (const side of [-1, 1]) {
    const sx = deskX + side * 1.02;
    kit.cyl(p.dark, 0.03, 0.03, 1.5, sx, 0.75, deskZ + 0.55, 8);
    kit.cyl(p.dark, 0.16, 0.16, 0.03, sx, 0.02, deskZ + 0.55, 10);
    kit.cyl(p.steel, 0.014, 0.014, 0.7, sx - side * 0.22, 1.42, deskZ + 0.4, 6, { ry: side * 1.1 });
    kit.part(p.dark, new THREE.SphereGeometry(0.075, 10, 8), sx - side * 0.46, 1.42, deskZ + 0.08);
    kit.part(p.steel, new THREE.TorusGeometry(0.09, 0.012, 6, 14), sx - side * 0.46, 1.42, deskZ + 0.08, { ry: Math.PI / 2, merge: false });
    kit.cyl(p.black, 0.045, 0.03, 0.15, sx - side * 0.46, 1.5, deskZ + 0.08, 10);
  }
  // Pop filter in front of the left mic.
  kit.part(p.dark, new THREE.TorusGeometry(0.08, 0.008, 6, 16), deskX - 0.72, 1.5, deskZ + 0.02, { ry: Math.PI / 2, merge: false });

  // Acoustic foam: two rows of wedges on the back wall and one side.
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      const lx = deskX - 1.0 + col * 0.5;
      const ly = 1.55 + row * 0.5;
      kit.box(p.panel, 0.44, 0.44, 0.06, lx, ly, backWall + 0.04);
      kit.box(p.charcoal, 0.3, 0.3, 0.03, lx, ly, backWall + 0.08);
    }
  }
  for (let i = 0; i < 3; i++) {
    kit.box(p.panel, 0.06, 0.44, 0.44, width / 2 - 0.06, 1.55 + i * 0.5, -0.2 + i * 0.5);
  }

  // Chair on castors, headphones on a hook, cables on the floor.
  kit.solid(p.fabric, 0.58, 0.5, 0.58, deskX, 0.42, deskZ + 1.05, 'chair');
  kit.box(p.charcoal, 0.56, 0.62, 0.1, deskX, 1.0, deskZ + 1.32);
  kit.cyl(p.dark, 0.03, 0.03, 0.3, deskX, 0.2, deskZ + 1.05, 8);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    kit.box(p.dark, 0.05, 0.04, 0.3, deskX + Math.cos(angle) * 0.15, 0.05, deskZ + 1.05 + Math.sin(angle) * 0.15, { ry: angle });
  }
  kit.cyl(p.steel, 0.012, 0.012, 0.16, width / 2 - 0.2, 1.5, backWall + 0.1, 6);
  kit.part(p.dark, new THREE.TorusGeometry(0.075, 0.022, 6, 12), width / 2 - 0.2, 1.4, backWall + 0.1, { merge: false });
  for (let i = 0; i < 3; i++) {
    kit.box(p.black, 0.9, 0.012, 0.012, deskX - 0.2 + i * 0.12, 0.02, deskZ + 0.5 + i * 0.15, { ry: 0.2 * i });
  }

  kit.anchors.desk = kit.toWorld(deskX, deskZ);
  kit.anchors.seat = kit.toWorld(deskX, deskZ + 1.05);
  kit.anchors.console = kit.toWorld(controllerX, deskZ + 0.12);
  kit.anchors.micLeft = kit.toWorld(deskX - 1.02, deskZ + 0.55);
  return kit.finish();
}

/** Living room: sofa facing a media unit, lamp, shelf and a plant. */
export function buildLivingRoom({
  x = 0, z = 0, rotation = 0, floorY = 0, width = 4.2, depth = 3.4,
} = {}) {
  const kit = createKit({ name: 'living-room', x, z, rotation, floorY, width, depth });
  const { palette: p } = kit;
  const backWall = -depth / 2;

  kit.box(p.floor, width, 0.06, depth, 0, -0.03, 0);
  kit.box(p.wall, width, 2.6, 0.08, 0, 1.3, backWall - 0.04);
  kit.box(p.rug, 2.8, 0.02, 2.0, 0, 0.012, 0.45);

  // Sofa against the back wall.
  const sofaW = 2.2;
  const sofaZ = backWall + 0.55;
  kit.solid(p.fabric, sofaW, 0.42, 0.92, 0, 0.21, sofaZ, 'sofa');
  kit.box(p.fabric, sofaW, 0.62, 0.2, 0, 0.72, backWall + 0.18);
  for (const dx of [-0.62, 0, 0.62]) {
    kit.box(p.fabricWarm, 0.6, 0.16, 0.78, dx, 0.5, sofaZ + 0.02);
    kit.box(p.fabric, 0.12, 0.5, 0.86, dx + 0.62, 0.45, sofaZ);
  }

  // Coffee table with a book and a bowl.
  kit.solid(p.oak, 1.15, 0.36, 0.6, 0, 0.18, sofaZ + 1.25, 'coffee-table');
  kit.box(p.walnut, 1.2, 0.04, 0.65, 0, 0.38, sofaZ + 1.25);
  kit.box(p.book, 0.26, 0.03, 0.2, -0.25, 0.42, sofaZ + 1.25);
  kit.cyl(p.porcelain, 0.11, 0.09, 0.06, 0.28, 0.42, sofaZ + 1.25, 12);

  // Media unit opposite, with the TV on it.
  const tvZ = depth / 2 - 0.35;
  kit.solid(p.walnut, 1.6, 0.45, 0.4, 0, 0.22, tvZ, 'media-unit');
  kit.box(p.charcoal, 1.5, 0.4, 0.02, 0, 0.24, tvZ - 0.21);
  kit.box(p.black, 1.3, 0.74, 0.05, 0, 1.05, tvZ - 0.02);
  kit.box(p.screenDim, 1.22, 0.66, 0.012, 0, 1.05, tvZ - 0.05);
  kit.box(p.dark, 0.3, 0.04, 0.2, 0, 0.47, tvZ - 0.05);

  // Floor lamp.
  kit.cyl(p.steel, 0.16, 0.18, 0.03, -width / 2 + 0.5, 0.02, sofaZ + 1.1, 12);
  kit.cyl(p.steel, 0.022, 0.022, 1.5, -width / 2 + 0.5, 0.78, sofaZ + 1.1, 8);
  kit.cyl(p.bulb, 0.2, 0.16, 0.28, -width / 2 + 0.5, 1.6, sofaZ + 1.1, 12);

  // Bookshelf with merged spines.
  const shelfX = width / 2 - 0.35;
  kit.solid(p.oak, 1.0, 1.9, 0.34, shelfX, 0.95, backWall + 0.2, 'shelf');
  for (let level = 0; level < 4; level++) {
    const ly = 0.35 + level * 0.45;
    kit.box(p.cabinet, 0.94, 0.03, 0.3, shelfX, ly, backWall + 0.2);
    for (let i = 0; i < 9; i++) {
      const h = 0.2 + ((i + level) % 3) * 0.035;
      kit.box(i % 3 === 0 ? p.book : p.fabricWarm, 0.045, h, 0.22,
        shelfX - 0.42 + i * 0.095, ly + 0.015 + h / 2, backWall + 0.2);
    }
  }

  // Plant in the corner.
  kit.cyl(p.terracotta, 0.17, 0.13, 0.36, -width / 2 + 0.45, 0.18, depth / 2 - 0.5, 10);
  kit.cyl(p.leaf, 0.03, 0.05, 0.7, -width / 2 + 0.45, 0.68, depth / 2 - 0.5, 8);
  kit.part(p.leafLight, new THREE.SphereGeometry(0.32, 8, 6), -width / 2 + 0.45, 1.1, depth / 2 - 0.5, { merge: false });

  kit.anchors.sofa = kit.toWorld(0, sofaZ);
  kit.anchors.television = kit.toWorld(0, tvZ);
  kit.anchors.shelf = kit.toWorld(shelfX, backWall + 0.2);
  return kit.finish();
}

/** Every kit in one call, for a whole apartment floor. */
export function buildApartmentInteriors({ floorY = 0, quality = 'high' } = {}) {
  const rooms = [
    buildKitchen({ x: -8, z: 0, rotation: Math.PI, floorY, quality }),
    buildBedroom({ x: 0, z: 0, rotation: Math.PI, floorY }),
    buildBathroom({ x: 6.5, z: 0, rotation: Math.PI, floorY }),
    buildStudio({ x: -8, z: 6, rotation: 0, floorY }),
    buildLivingRoom({ x: 2, z: 6, rotation: 0, floorY }),
  ];
  const group = new THREE.Group();
  group.name = 'apartment-interiors';
  let triangles = 0;
  let meshes = 0;
  const colliders = [];
  for (const room of rooms) {
    group.add(room.group);
    triangles += room.stats.triangles;
    meshes += room.stats.meshes;
    colliders.push(...room.colliders);
  }
  return {
    group,
    rooms,
    colliders,
    stats: { rooms: rooms.length, meshes, triangles },
    dispose() { for (const room of rooms) room.dispose(); },
  };
}
