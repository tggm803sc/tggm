/**
 * Studio Row 2026 — the visual acceptance street.
 *
 * One midtown block rebuilt with authored geometry and real CC0 PBR materials:
 * a new four-storey brick frontage with three working shop interiors behind
 * glass, granite kerbs, paving, drainage, trees, benches, bins, bollards, a
 * bike rack and two practical streetlights. The existing procedural block and
 * its gameplay colliders are untouched; this layer dresses the empty frontage
 * between West Depot and The Current.
 *
 * Assets: Poly Haven asphalt_02, concrete_floor_02 and red_brick_03 (CC0-1.0).
 * They are loaded as textures, not substituted for geometry.
 */
import * as THREE from 'three';

const ASSET = (file) => new URL(`../assets/2026/${file}`, import.meta.url).href;

export const STUDIO_ROW_2026 = {
  id: 'studio-row-2026',
  name: 'Studio Row',
  // The road segment dressed by this module.
  road: { minX: -112, maxX: -52, minZ: -104, maxZ: -88 },
  // The new frontage fills the empty lot between West Depot and The Current.
  row: { minX: -104, maxX: -58, frontZ: -84, backZ: -62, height: 15.4 },
  kerb: { y: 0.22 },
  colliders: [{ minX: -104.4, maxX: -57.6, minZ: -84.4, maxZ: -61.6 }],
  bays: [
    { id: 'signal-and-tape', name: 'SIGNAL & TAPE', sub: 'RECORDS · TAPES · LATE', x: -96, width: 14, accent: '#f0a35e', interior: 'records' },
    { id: 'analog-and-co', name: 'ANALOG & CO.', sub: 'SYNTH REPAIR · MODULAR', x: -81, width: 12, accent: '#7cf6c9', interior: 'synths' },
    { id: 'late-plate', name: 'LATE PLATE', sub: 'NOODLES TILL 3', x: -66, width: 15, accent: '#ff8f5e', interior: 'noodles' },
  ],
};

const TEXTURE_FILES = {
  asphalt: { map: 'asphalt_02_diff_1k.jpg', normal: 'asphalt_02_nor_1k.jpg', rough: 'asphalt_02_rough_1k.jpg', ao: 'asphalt_02_ao_1k.jpg' },
  concrete: { map: 'concrete_floor_02_diff_1k.jpg', normal: 'concrete_floor_02_nor_1k.jpg', rough: 'concrete_floor_02_rough_1k.jpg', ao: 'concrete_floor_02_ao_1k.jpg' },
  brick: { map: 'red_brick_03_diff_1k.jpg', normal: 'red_brick_03_nor_1k.jpg', rough: 'red_brick_03_rough_1k.jpg', ao: 'red_brick_03_ao_1k.jpg' },
};

const ASSET_LICENSES = [
  { id: 'asphalt_02', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — asphalt_02', source: 'https://polyhaven.com/a/asphalt_02' },
  { id: 'concrete_floor_02', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — concrete_floor_02', source: 'https://polyhaven.com/a/concrete_floor_02' },
  { id: 'red_brick_03', kind: 'texture', license: 'CC0-1.0', credit: 'Poly Haven — red_brick_03', source: 'https://polyhaven.com/a/red_brick_03' },
];

export function street2026Assets() {
  return ASSET_LICENSES.map((entry) => ({ ...entry }));
}

/** Texture loading is browser-only; Node tests build the layout, not pixels. */
function canLoadTextures() {
  // The headless test DOM has a canvas shim but no image element factory; the
  // street must build its geometry there without touching the GPU.
  return (
    typeof document !== 'undefined' &&
    typeof window !== 'undefined' &&
    typeof document.createElementNS === 'function' &&
    typeof Image !== 'undefined'
  );
}

const TEXTURE_CACHE = new Map();
function loadTexture(file, { srgb = false, repeat = [1, 1], anisotropy = 4 } = {}) {
  if (!canLoadTextures()) return null;
  const key = `${file}:${srgb}:${repeat.join('x')}:${anisotropy}`;
  if (TEXTURE_CACHE.has(key)) return TEXTURE_CACHE.get(key);
  const texture = new THREE.TextureLoader().load(ASSET(file));
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = anisotropy;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  TEXTURE_CACHE.set(key, texture);
  return texture;
}

function pbr(assets, key, repeat, { roughness = 1, metalness = 0.04, color = '#ffffff', anisotropy = 4 } = {}) {
  const files = TEXTURE_FILES[key];
  const map = loadTexture(files.map, { srgb: true, repeat, anisotropy });
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
  if (map) material.map = map;
  const normal = loadTexture(files.normal, { repeat, anisotropy });
  if (normal) {
    material.normalMap = normal;
    material.normalScale = new THREE.Vector2(0.75, 0.75);
  }
  const rough = loadTexture(files.rough, { repeat, anisotropy });
  if (rough) material.roughnessMap = rough;
  return material;
}

function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(rTop, rBottom, h, material, x, y, z, segments = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function plane(w, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

function signTexture(title, sub, { accent = '#f0a35e', background = '#0a0c11', width = 512, height = 128 } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 3;
  ctx.strokeRect(5, 5, width - 10, height - 10);
  ctx.globalAlpha = 1;
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(height * 0.42)}px "Helvetica Neue", Arial, sans-serif`;
  ctx.fillText(title, width / 2, height * (sub ? 0.4 : 0.5), width - 24);
  if (sub) {
    ctx.font = `500 ${Math.round(height * 0.16)}px "Helvetica Neue", Arial, sans-serif`;
    ctx.globalAlpha = 0.85;
    ctx.fillText(sub, width / 2, height * 0.72, width - 24);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function emissiveSign(title, sub, { accent, background, width = 5.4, height = 1.15 } = {}) {
  const texture = signTexture(title, sub, { accent, background });
  const material = texture
    ? new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    : new THREE.MeshBasicMaterial({ color: accent, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  return mesh;
}

// ------------------------------------------------------------------ street --

function buildRoad(root, materials, settings) {
  const road = STUDIO_ROW_2026.road;
  const width = road.maxX - road.minX;
  const depth = road.maxZ - road.minZ;
  const surface = pbr(materials, 'asphalt', [width / 4.5, depth / 4.5], { roughness: 0.92, metalness: 0.06, color: '#4e545a' });
  const mesh = plane(width, depth, surface, (road.minX + road.maxX) / 2, 0.028, (road.minZ + road.maxZ) / 2);
  mesh.name = 'studio-row-2026-road';
  root.add(mesh);

  // Wet patches: dark, smooth geometry over the asphalt, reading the sky and
  // the neon through the scene environment. Not a screenshot of a puddle.
  const wet = new THREE.MeshPhysicalMaterial({
    color: '#0b0f14',
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 1.5,
  });
  [
    [-100, -97, 3.1, 1.5], [-86, -93.5, 2.4, 1.1], [-72, -99.4, 3.8, 1.6], [-60, -95, 2.1, 0.9],
  ].forEach(([x, z, sx, sz]) => {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 26), wet);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(sx, sz, 1);
    puddle.position.set(x, 0.033, z);
    root.add(puddle);
  });

  // Kerb, gutter and drains.
  const granite = new THREE.MeshStandardMaterial({ color: '#8a8b88', roughness: 0.78, metalness: 0.06 });
  root.add(box(width, 0.16, 0.34, granite, (road.minX + road.maxX) / 2, 0.2, -88.24));
  root.add(box(width, 0.16, 0.34, granite, (road.minX + road.maxX) / 2, 0.2, -103.76));
  const grate = new THREE.MeshStandardMaterial({ color: '#20252b', roughness: 0.5, metalness: 0.7 });
  for (let x = -108; x < -54; x += 12) {
    root.add(box(0.9, 0.05, 0.42, grate, x, 0.21, -88.6));
  }
  const cover = cylinder(0.55, 0.55, 0.04, new THREE.MeshStandardMaterial({ color: '#33383e', roughness: 0.6, metalness: 0.6 }), -78, 0.031, -95, 20);
  root.add(cover);

  // Paint: double centre line, stop bar, crossing and a loading bay.
  const paint = new THREE.MeshStandardMaterial({ color: '#d9c87e', roughness: 0.62, metalness: 0.02 });
  const white = new THREE.MeshStandardMaterial({ color: '#d9d7cd', roughness: 0.6 });
  [-0.22, 0.22].forEach((offset) => {
    root.add(plane(width - 6, 0.14, paint, (road.minX + road.maxX) / 2, 0.036, -96 + offset));
  });
  for (let x = -110; x < -55; x += 9) {
    root.add(plane(4.2, 0.12, white, x, 0.036, -92.2));
  }
  for (let i = 0; i < 7; i += 1) {
    root.add(plane(0.62, 3.2, white, -56.4 + i * 1.35, 0.036, -96));
  }
  root.add(box(7.2, 0.012, 0.16, white, -66, 0.038, -101.8));
  if (settings?.propDensity !== 0.5) {
    // Tyre polish along the running line.
    const polish = new THREE.MeshBasicMaterial({ color: '#0d1117', transparent: true, opacity: 0.18 });
    [-2.8, 2.8].forEach((offset) => root.add(plane(width - 10, 0.55, polish, (road.minX + road.maxX) / 2, 0.034, -96 + offset)));
  }
}

function buildPavement(root, materials) {
  const row = STUDIO_ROW_2026.row;
  const width = 62;
  const pavement = pbr(materials, 'concrete', [width / 3.2, 1.4], { roughness: 0.96, metalness: 0.02, color: '#8b887e' });
  const slab = box(width, 0.05, 4.8, pavement, -80, 0.235, -85.9);
  slab.name = 'studio-row-2026-pavement';
  root.add(slab);
  // Paving joints, cut into the surface rather than painted on a photo.
  const joint = new THREE.MeshStandardMaterial({ color: '#5d5b55', roughness: 1 });
  for (let x = -110; x <= -50; x += 2.4) {
    root.add(box(0.035, 0.006, 4.7, joint, x, 0.262, -85.9));
  }
  root.add(box(60, 0.006, 0.03, joint, -80, 0.262, -85.9));
  // Tactile warning strip at the crossing.
  const tactile = new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: 0.72, metalness: 0.05 });
  root.add(box(5.6, 0.012, 0.5, tactile, -56.4, 0.266, -87.4));
  for (let i = 0; i < 12; i += 1) {
    root.add(cylinder(0.035, 0.035, 0.012, tactile, -58.8 + (i % 7) * 0.8, 0.268, -87.2 + Math.floor(i / 7) * 0.24, 8));
  }
  return { width, slab };
}

// --------------------------------------------------------------- frontage --

function interiorMaterials(accent, base) {
  return {
    wall: new THREE.MeshStandardMaterial({ color: base, roughness: 0.86 }),
    floor: new THREE.MeshStandardMaterial({ color: '#2b2119', roughness: 0.55, metalness: 0.08 }),
    ceiling: new THREE.MeshStandardMaterial({ color: '#17161a', roughness: 0.9 }),
    counter: new THREE.MeshStandardMaterial({ color: '#4a3323', roughness: 0.62 }),
    metal: new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.42, metalness: 0.65 }),
    accent: new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5, metalness: 0.2, emissive: accent, emissiveIntensity: 0.25 }),
    glow: new THREE.MeshBasicMaterial({ color: '#ffe3b5', toneMapped: false }),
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
    // A full-width modular synth: dark panel, pale keybed, coloured knobs.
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
    // Wall shelves of finished units behind the bench.
    const shelfMatA = new THREE.MeshStandardMaterial({ color: '#20262c', roughness: 0.55, metalness: 0.25 });
    const shelfMatB = new THREE.MeshStandardMaterial({ color: '#2c343a', roughness: 0.55, metalness: 0.25 });
    for (let row = 0; row < 2; row += 1) {
      group.add(box(w * 0.7, 0.04, 0.3, materials.metal, bay.x, floorY + 1.85 + row * 0.55, frontZ + 6.5));
      for (let i = 0; i < 5; i += 1) {
        group.add(box(0.34, 0.26, 0.24, i % 2 ? shelfMatA : shelfMatB, bay.x - w * 0.26 + i * w * 0.13, floorY + 2.0 + row * 0.55, frontZ + 6.5));
      }
    }
    group.add(box(1.15, 0.55, 0.45, materials.metal, bay.x + w * 0.22, floorY + 1.4, frontZ + 5.9));
    const trace = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.34), new THREE.MeshBasicMaterial({ color: '#7cf6c9', toneMapped: false }));
    trace.position.set(bay.x + w * 0.22, floorY + 1.4, frontZ + 5.67);
    group.add(trace);
    for (let i = 0; i < 6; i += 1) {
      group.add(box(0.34, 0.28, 0.34, materials.metal, bay.x - w * 0.34, floorY + 0.4 + i * 0.3, frontZ + 6.4));
    }
  } else {
    // Noodle bar: counter, stools, menu, steam tray, stacked bowls.
    for (let i = 0; i < 6; i += 1) {
      const stool = cylinder(0.17, 0.15, 0.06, materials.counter, bay.x - w * 0.24 + i * 0.34, floorY + 0.62, frontZ + 3.6, 12);
      group.add(stool);
      group.add(cylinder(0.03, 0.05, 0.6, materials.metal, bay.x - w * 0.24 + i * 0.34, floorY + 0.31, frontZ + 3.6, 8));
    }
    const menu = emissiveSign('MENU', 'BROTH · NOODLE · CHILI OIL', { accent: '#ffd7a2', background: '#1a0e0a', width: 2.2, height: 1.1 });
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

  if (typeof THREE.PointLight !== 'undefined') {
    const lamp = new THREE.PointLight(bay.accent, 10, 9, 2);
    lamp.position.set(bay.x, floorY + 2.3, frontZ + 3.2);
    lamp.visible = false; // enabled by the caller inside the light budget
    group.add(lamp);
    group.userData.lamp = lamp;
  }
  return group;
}

function buildBays(root, materials, settings) {
  const row = STUDIO_ROW_2026.row;
  const brick = pbr(materials, 'brick', [7, 5], { roughness: 0.88, metalness: 0.02, color: '#b9a79c' });
  const stone = new THREE.MeshStandardMaterial({ color: '#9b8f7d', roughness: 0.74, metalness: 0.04 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#23282e', roughness: 0.38, metalness: 0.72 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#bcd4dd',
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.12,
    envMapIntensity: 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const interiorGlass = new THREE.MeshBasicMaterial({ color: '#0c0f14', transparent: true, opacity: 0.25 });
  const width = row.maxX - row.minX;
  const centerX = (row.minX + row.maxX) / 2;
  const groundH = 3.7;
  const upperH = row.height - groundH;

  // Mass: solid brick above the shopfronts, structural piers between the three
  // ground-floor openings. The openings are real holes, not dark decals.
  root.add(box(width, upperH, 22, brick, centerX, groundH + upperH / 2, row.frontZ + 11));
  const piers = [];
  let cursor = row.minX;
  STUDIO_ROW_2026.bays.forEach((bay) => {
    const edge = bay.x - (bay.width - 1.0) / 2 - 0.45;
    piers.push([cursor, edge]);
    cursor = bay.x + (bay.width - 1.0) / 2 + 0.45;
  });
  piers.push([cursor, row.maxX]);
  piers.forEach(([from, to]) => {
    if (to - from <= 0.05) return;
    root.add(box(to - from, groundH, 22, brick, (from + to) / 2, groundH / 2, row.frontZ + 11));
  });
  // A rear wall closes the block behind the interiors.
  root.add(box(width, groundH, 0.4, brick, centerX, groundH / 2, row.backZ - 0.2));
  [groundH, groundH + upperH * 0.5, row.height].forEach((y) => {
    root.add(box(width + 0.5, 0.22, 0.6, stone, centerX, y, row.frontZ - 0.32));
  });
  // Cornice and parapet.
  root.add(box(width + 0.7, 0.5, 0.9, stone, centerX, row.height + 0.18, row.frontZ - 0.3));
  for (let x = row.minX + 1; x < row.maxX; x += 1.4) {
    root.add(box(0.22, 0.45, 0.3, stone, x, row.height + 0.55, row.frontZ - 0.5));
  }

  // Bays: glass, mullions, recessed doors and a lit fascia.
  STUDIO_ROW_2026.bays.forEach((bay) => {
    const bayWidth = bay.width - 1.0;
    // Interior first, then the glass in front of it.
    const interior = buildInterior({ ...bay, width: bayWidth }, interiorMaterials(bay.accent, bay.interior === 'synths' ? '#152022' : '#241a14'));
    root.add(interior);
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(bayWidth - 2.2, 2.75), glass);
    glassPane.position.set(bay.x, 1.85, row.frontZ - 0.06);
    root.add(glassPane);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.55), glass);
    door.position.set(bay.x + bayWidth / 2 - 1.15, 1.55, row.frontZ - 0.062);
    root.add(door);
    // Frame.
    const frameMat = new THREE.MeshStandardMaterial({ color: '#2c3138', roughness: 0.4, metalness: 0.6 });
    root.add(box(bayWidth - 2.1, 0.09, 0.1, frameMat, bay.x, 3.22, row.frontZ - 0.03));
    root.add(box(bayWidth - 2.1, 0.09, 0.1, frameMat, bay.x, 0.47, row.frontZ - 0.03));
    [-0.5, 0.5].forEach((offset) => {
      root.add(box(0.09, 2.8, 0.12, frameMat, bay.x + offset * (bayWidth - 2.2), 1.85, row.frontZ - 0.04));
    });
    root.add(box(0.06, 2.6, 0.1, frameMat, bay.x + bayWidth / 2 - 0.67, 1.55, row.frontZ - 0.04));
    // Fascia sign with a gooseneck lamp over it.
    const fascia = box(bayWidth + 0.4, 1.15, 0.36, new THREE.MeshStandardMaterial({ color: '#12151a', roughness: 0.55, metalness: 0.3 }), bay.x, 4.35, row.frontZ - 0.24);
    root.add(fascia);
    const sign = emissiveSign(bay.name, bay.sub, { accent: bay.accent, background: '#0a0c11', width: bayWidth - 0.4, height: 0.88 });
    sign.position.set(bay.x, 4.35, row.frontZ - 0.44);
    sign.rotation.y = Math.PI;
    root.add(sign);
    // A projecting blade, readable looking down the row rather than only head-on.
    const blade = emissiveSign(bay.name.split(' ')[0], '', { accent: bay.accent, background: '#080b10', width: 2.3, height: 0.62 });
    blade.position.set(bay.x - bayWidth / 2 - 0.9, 5.15, row.frontZ - 1.15);
    blade.rotation.y = Math.PI / 2;
    root.add(blade);
    root.add(box(0.08, 0.9, 0.08, darkMetal, bay.x - bayWidth / 2 - 0.35, 5.35, row.frontZ - 0.2));
    [-1, 1].forEach((side) => {
      const arm = cylinder(0.03, 0.03, 0.5, darkMetal, bay.x + side * (bayWidth / 2 - 0.2), 5.15, row.frontZ - 0.35, 6);
      arm.rotation.x = Math.PI / 2.6;
      root.add(arm);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 12, 1, true), darkMetal);
      shade.rotation.x = Math.PI;
      shade.position.set(bay.x + side * (bayWidth / 2 - 0.2), 4.98, row.frontZ - 0.62);
      root.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe0b0', toneMapped: false }));
      bulb.position.set(bay.x + side * (bayWidth / 2 - 0.2), 4.92, row.frontZ - 0.62);
      root.add(bulb);
    });
    // Awning: sloped, striped, real thickness.
    const awning = new THREE.Group();
    const awningMat = new THREE.MeshStandardMaterial({ color: bay.interior === 'synths' ? '#1f3e3c' : '#4a2a20', roughness: 0.9 });
    const top = box(bayWidth - 1.4, 0.06, 1.7, awningMat, 0, 0, 0);
    top.rotation.x = -0.28;
    awning.add(top);
    awning.add(box(bayWidth - 1.4, 0.28, 0.05, awningMat, 0, -0.03, 0.84));
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#c9b08a', roughness: 0.9 });
    for (let i = 0; i < 7; i += 1) {
      awning.add(box((bayWidth - 1.4) / 14, 0.26, 0.035, stripeMat, -(bayWidth - 1.4) / 2 + (i * 2 + 1) * (bayWidth - 1.4) / 14, -0.02, 0.87));
    }
    awning.position.set(bay.x, 3.0, row.frontZ - 0.95);
    root.add(awning);
    // Address plate and a small open sign.
    const open = emissiveSign('OPEN', '', { accent: bay.accent, background: '#080b0e', width: 0.9, height: 0.3 });
    open.position.set(bay.x + bayWidth / 2 - 1.15, 2.7, row.frontZ - 0.18);
    open.rotation.y = Math.PI;
    root.add(open);
  });

  // Upper floors: recessed windows, sills, lintels, AC units and fire escape.
  const windowLit = new THREE.MeshPhysicalMaterial({
    color: '#3a2a1c',
    roughness: 0.1,
    metalness: 0.25,
    envMapIntensity: 1.4,
    emissive: new THREE.Color('#ffd9a0'),
    emissiveIntensity: 1.25,
  });
  const windowDark = windowLit.clone();
  windowDark.emissiveIntensity = 0.01;
  windowDark.color.set('#0b1016');
  const floorCount = 3;
  const columns = 9;
  for (let floor = 0; floor < floorCount; floor += 1) {
    const y = groundH + 1.55 + floor * 3.45;
    for (let col = 0; col < columns; col += 1) {
      const x = row.minX + 3.4 + col * ((width - 6.8) / (columns - 1));
      const lit = (floor * 7 + col * 3) % 5 !== 0;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), lit ? windowLit : windowDark);
      win.position.set(x, y, row.frontZ - 0.22);
      // Planes face +z by default; the street is at -z.
      win.rotation.y = Math.PI;
      root.add(win);
      // Sill and lintel project; the glass itself stays visible.
      root.add(box(1.7, 0.14, 0.24, new THREE.MeshStandardMaterial({ color: '#16181c', roughness: 0.85 }), x, y + 1.1, row.frontZ - 0.06));
      root.add(box(1.9, 0.12, 0.34, stone, x, y - 1.16, row.frontZ - 0.26));
      root.add(box(1.85, 0.1, 0.22, stone, x, y + 1.2, row.frontZ - 0.2));
      if ((col + floor) % 4 === 0) {
        root.add(box(0.9, 0.5, 0.42, darkMetal, x + 0.35, y - 1.5, row.frontZ - 0.36));
        root.add(cylinder(0.24, 0.24, 0.03, darkMetal, x + 0.35, y - 1.5, row.frontZ - 0.58, 12));
      }
    }
    // Fire escape on the left third: platform, rails, ladder.
    if (floor < 2) {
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
  // Downpipes.
  [row.minX + 1.2, row.maxX - 1.2].forEach((x) => {
    root.add(cylinder(0.09, 0.09, row.height, darkMetal, x, row.height / 2, row.frontZ - 0.42, 8));
  });
  // Roof tank and antenna, visible above the parapet.
  root.add(cylinder(1.5, 1.5, 2.4, new THREE.MeshStandardMaterial({ color: '#5b4a38', roughness: 0.9 }), centerX + 7, row.height + 1.6, row.frontZ + 8, 16));
  root.add(cylinder(0.05, 0.05, 5.5, darkMetal, centerX - 9, row.height + 2.6, row.frontZ + 9, 6));

  return { glass, brick };
}

// ------------------------------------------------------------------ props ---

function streetTree(x, z, seed = 0) {
  const group = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.95 });
  const leafA = new THREE.MeshStandardMaterial({ color: '#2f4a34', roughness: 0.9 });
  const leafB = new THREE.MeshStandardMaterial({ color: '#3d5c3d', roughness: 0.86 });
  const iron = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.7, metalness: 0.3 });
  group.add(box(1.55, 0.12, 1.55, iron, x, 0.29, z));
  group.add(box(1.4, 0.06, 1.4, new THREE.MeshStandardMaterial({ color: '#221c16', roughness: 1 }), x, 0.36, z));
  const trunk = cylinder(0.1, 0.17, 3.4, bark, x, 2.0, z, 10);
  trunk.rotation.z = 0.03;
  group.add(trunk);
  // Branches.
  for (let i = 0; i < 5; i += 1) {
    const angle = seed + i * 1.35;
    const branch = cylinder(0.03, 0.07, 1.5, bark, x + Math.cos(angle) * 0.45, 3.15 + i * 0.12, z + Math.sin(angle) * 0.45, 6);
    branch.rotation.set(Math.sin(angle) * 0.6, 0, Math.cos(angle) * 0.6);
    group.add(branch);
  }
  // Canopy: overlapping irregular volumes in two greens.
  const canopy = [
    [0, 4.2, 0, 1.15], [-0.85, 3.95, 0.25, 0.82], [0.8, 4.0, -0.2, 0.88],
    [0.25, 4.7, 0.4, 0.76], [-0.35, 4.35, -0.75, 0.7], [0.7, 4.55, 0.72, 0.64],
    [-0.95, 4.6, -0.5, 0.6], [0.1, 3.6, 0.8, 0.68],
  ];
  canopy.forEach(([cx, cy, cz, size], index) => {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), index % 2 ? leafB : leafA);
    leaf.position.set(x + cx, cy, z + cz);
    leaf.castShadow = true;
    group.add(leaf);
  });
  return group;
}

function bench(x, z, rotation = 0) {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#5a4028', roughness: 0.82 });
  const iron = new THREE.MeshStandardMaterial({ color: '#242a30', roughness: 0.5, metalness: 0.55 });
  for (let i = 0; i < 4; i += 1) group.add(box(1.9, 0.055, 0.11, wood, 0, 0.46, -0.18 + i * 0.12));
  for (let i = 0; i < 3; i += 1) group.add(box(1.9, 0.1, 0.05, wood, 0, 0.62 + i * 0.14, -0.28));
  [-0.72, 0.72].forEach((ox) => {
    group.add(box(0.08, 0.46, 0.55, iron, ox, 0.23, 0));
    group.add(box(0.07, 0.65, 0.07, iron, ox, 0.75, -0.28));
  });
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}

function bin(x, z) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#2f4a3c', roughness: 0.46, metalness: 0.55 });
  group.add(cylinder(0.28, 0.24, 0.82, metal, x, 0.65, z, 14));
  group.add(cylinder(0.31, 0.31, 0.06, new THREE.MeshStandardMaterial({ color: '#161a1d', roughness: 0.4, metalness: 0.6 }), x, 1.08, z, 14));
  group.add(new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.02, 6, 16), metal));
  group.children[2].position.set(x, 0.94, z);
  group.children[2].rotation.x = Math.PI / 2;
  return group;
}

function bollard(x, z) {
  const group = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: '#1e242a', roughness: 0.42, metalness: 0.7 });
  group.add(cylinder(0.09, 0.11, 0.95, iron, x, 0.69, z, 10));
  group.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), iron));
  group.children[1].position.set(x, 1.18, z);
  group.add(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 6, 12), new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.8, roughness: 0.3 })));
  group.children[2].position.set(x, 1.02, z);
  group.children[2].rotation.x = Math.PI / 2;
  return group;
}

function bikeRack(x, z) {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#8f979f', roughness: 0.28, metalness: 0.85 });
  for (let i = 0; i < 3; i += 1) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 20, Math.PI), steel);
    hoop.position.set(x + i * 0.9, 0.68, z);
    hoop.rotation.y = Math.PI / 2;
    group.add(hoop);
    group.add(box(0.06, 0.36, 0.06, steel, x + i * 0.9 - 0.33, 0.42, z));
    group.add(box(0.06, 0.36, 0.06, steel, x + i * 0.9 + 0.33, 0.42, z));
  }
  return group;
}

function streetlight(x, z, face = 1, practical = false) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#262c32', roughness: 0.34, metalness: 0.78 });
  group.add(cylinder(0.16, 0.22, 0.4, metal, x, 0.42, z, 10));
  group.add(cylinder(0.1, 0.14, 7.2, metal, x, 4.0, z, 10));
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 7.55, z),
    new THREE.Vector3(x + face * 0.8, 7.9, z),
    new THREE.Vector3(x + face * 1.85, 7.86, z),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.075, 8, false), metal);
  group.add(arm);
  const head = box(0.9, 0.16, 0.34, metal, x + face * 2.0, 7.78, z);
  group.add(head);
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.26), new THREE.MeshBasicMaterial({ color: '#ffe6bc', toneMapped: false }));
  lens.rotation.x = Math.PI / 2;
  lens.position.set(x + face * 2.0, 7.69, z);
  group.add(lens);
  if (practical) {
    const light = new THREE.PointLight('#ffd2a0', 90, 20, 2);
    light.position.set(x + face * 2.0, 7.2, z);
    group.add(light);
  }
  return group;
}

function hydrant(x, z) {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#a83a2c', roughness: 0.45, metalness: 0.35 });
  group.add(cylinder(0.16, 0.19, 0.62, red, x, 0.53, z, 12));
  group.add(cylinder(0.1, 0.1, 0.16, red, x, 0.9, z, 10));
  group.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), red));
  group.children[2].position.set(x, 0.99, z);
  [-0.22, 0.22].forEach((side) => {
    const cap = cylinder(0.07, 0.07, 0.12, red, x + side, 0.65, z, 8);
    cap.rotation.z = Math.PI / 2;
    group.add(cap);
  });
  return group;
}

function parkedCoupe(x, z, heading, color) {
  const group = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#2a3a46', roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.62, envMapIntensity: 1.4 });
  const body = box(1.92, 0.55, 4.5, paint, 0, 0.62, 0);
  group.add(body);
  const hood = box(1.78, 0.22, 1.4, paint, 0, 0.92, 1.35);
  group.add(hood);
  const cabin = box(1.72, 0.5, 1.95, glass, 0, 1.16, -0.15);
  cabin.scale.z = 0.95;
  group.add(cabin);
  group.add(box(1.8, 0.1, 1.95, paint, 0, 1.45, -0.2));
  // Windscreen and rear screen make the cabin read as a car, not an open bed.
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.5), glass);
  screen.position.set(0, 1.24, 0.83);
  screen.rotation.x = -0.5;
  group.add(screen);
  const rear = screen.clone();
  rear.position.set(0, 1.24, -1.13);
  rear.rotation.x = 0.5;
  group.add(rear);
  group.add(box(0.08, 0.55, 0.08, paint, -0.82, 1.2, -0.15));
  group.add(box(0.08, 0.55, 0.08, paint, 0.82, 1.2, -0.15));
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#101216', roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#b6bbc1', roughness: 0.25, metalness: 0.9 });
  [[-0.95, 1.35], [0.95, 1.35], [-0.95, -1.42], [0.95, -1.42]].forEach(([wx, wz]) => {
    const wheel = cylinder(0.34, 0.34, 0.24, wheelMat, wx, 0.34, wz, 16);
    wheel.rotation.z = Math.PI / 2;
    group.add(wheel);
    const rim = cylinder(0.19, 0.19, 0.25, rimMat, wx, 0.34, wz, 12);
    rim.rotation.z = Math.PI / 2;
    group.add(rim);
  });
  [-0.62, 0.62].forEach((wx) => {
    group.add(box(0.34, 0.14, 0.05, new THREE.MeshBasicMaterial({ color: '#ffe9c4', toneMapped: false }), wx, 0.68, 2.26));
    group.add(box(0.3, 0.12, 0.05, new THREE.MeshBasicMaterial({ color: '#ff4b3a', toneMapped: false }), wx, 0.7, -2.26));
  });
  group.position.set(x, 0, z);
  group.rotation.y = heading;
  return group;
}

function lampPool(x, z, size, color) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: texture, color, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.04, z);
  return mesh;
}

// ------------------------------------------------------------------ entry ---

/**
 * Build the street layer. Returns the group plus the collider for the new
 * frontage and a small handle for animated shop light.
 */
export function buildStudioRow2026({ settings = { propDensity: 1, dynamicLights: 0, anisotropy: 4 } } = {}) {
  const group = new THREE.Group();
  group.name = 'studio-row-2026';
  const density = settings.propDensity ?? 1;
  const lightBudget = Math.min(2, settings.dynamicLights ?? 0);
  const materials = {
    anisotropy: settings.anisotropy || 4,
    ...TEXTURE_FILES,
  };
  // pbr() reads TEXTURE_FILES directly; pass a settings-only object so the
  // signature stays simple.
  const pbrSettings = { anisotropy: materials.anisotropy };

  buildRoad(group, pbrSettings, settings);
  buildPavement(group, pbrSettings);
  buildBays(group, pbrSettings, settings);

  // Pavement furniture, kept clear of the shop doors.
  const trees = [[-107.5, -86.2], [-90, -86.2], [-72, -86.2]];
  if (density >= 0.35) trees.forEach(([x, z], index) => group.add(streetTree(x, z, index * 2.1)));
  if (density >= 0.5) {
    group.add(bench(-92, -86.6, 0));
    group.add(bench(-72, -86.6, 0));
    group.add(bin(-90.5, -86.9));
    group.add(bin(-70, -86.9));
    group.add(hydrant(-107, -86.4));
    group.add(bikeRack(-77.5, -86.9));
    for (let i = 0; i < 5; i += 1) group.add(bollard(-106 + i * 2.2, -88.6));
    for (let i = 0; i < 4; i += 1) group.add(bollard(-58 - i * 2.2, -88.6));
  }
  group.add(streetlight(-108, -89.4, 1, lightBudget >= 1));
  group.add(streetlight(-56, -89.4, -1, lightBudget >= 2));
  group.add(parkedCoupe(-102, -101.2, 0.02, '#2f4a5a'));
  group.add(parkedCoupe(-90, -91.0, Math.PI, '#4a3038'));

  // Shop spill on the pavement, additive and cheap.
  STUDIO_ROW_2026.bays.forEach((bay) => {
    const pool = lampPool(bay.x, -86.6, 9.5, bay.accent);
    if (pool) group.add(pool);
  });
  const streetPool = lampPool(-108, -91, 12, '#ffd9a8');
  if (streetPool) group.add(streetPool);

  // Animate the shop practicals once the budget allows; the interiors already
  // glow through emissive fixtures, so this is depth, not the light source.
  const lamps = group.children
    .flatMap((child) => child.children || [])
    .filter((child) => child.isPointLight)
    .slice(0, lightBudget);
  lamps.forEach((lamp) => {
    lamp.visible = true;
  });

  let time = 0;
  function animate(delta = 0) {
    time += delta;
    // A slow flicker on one shop tube keeps the row from looking frozen.
    const flicker = 0.94 + Math.sin(time * 9.3) * 0.04 + Math.sin(time * 2.1) * 0.02;
    lamps.forEach((lamp, index) => {
      lamp.intensity = (index === 0 ? 12 : 9) * flicker;
    });
  }

  return {
    group,
    colliders: STUDIO_ROW_2026.colliders.map((entry) => ({ ...entry })),
    layout: STUDIO_ROW_2026,
    lamps,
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
    pbrTextures: Object.keys(TEXTURE_FILES).length,
    colliders: STUDIO_ROW_2026.colliders.length,
  };
}
