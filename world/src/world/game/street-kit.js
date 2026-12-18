/**
 * Studio Row street kit — the primitives, materials, signs and street furniture
 * the authored streets share.
 *
 * `street-2026.js` (the block north of Studio Row) and `studio-row.js` (the
 * Studio 808 frontage) dress the same road with the same building blocks. One
 * copy here means one texture cache, one PBR recipe and one car model, so the
 * two blocks cannot drift apart or load the same JPEG twice.
 *
 * Six CC0-1.0 Poly Haven sets, each with base colour, tangent-space normal,
 * roughness and ambient occlusion: asphalt_02, concrete_floor_02,
 * concrete_wall_004, red_brick_03, metal_plate and wood_planks. Files live in
 * `src/world/assets/2026/`. AO is sampled through the same UV set as the base
 * colour (`channel = 0`), so no geometry needs a second UV channel.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The shipped texture set is the 512 px web copy under `public/assets/2026/web`.
 *
 * A Sites deployment is capped at 10 MiB and its R2 bucket is not always bound,
 * which is how the world ended up rendering with no maps at all. These fifteen
 * hundred kilobytes travel inside the deployment itself, so the road, the
 * pavement and the facades are textured on every environment, in dev and in
 * production. The 1k originals stay in `src/world/assets/2026` for the builder
 * and for archiving.
 */
/**
 * The texture URL must stay relative to the deployed page.
 *
 * It used to be `/assets/2026/web/...`, which resolves to the domain root. That
 * works on a dev server and 404s under the GitHub Pages project path
 * (`/tggm/world/`), so the live district has been drawing plain untextured
 * asphalt, pavement and concrete while every local check passed. Vite's BASE_URL
 * is `./` for this build, which resolves next to `world.html` on any host.
 */
export function streetTextureUrl(file) {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';
  return `${base.replace(/\/?$/, '/')}assets/2026/web/${file}`;
}

const ASSET = (file) => streetTextureUrl(file);

export const STREET_TEXTURES = {
  asphalt: {
    map: 'asphalt_02_diff_1k.jpg',
    normal: 'asphalt_02_nor_1k.jpg',
    rough: 'asphalt_02_rough_1k.jpg',
    ao: 'asphalt_02_ao_1k.jpg',
  },
  concrete: {
    map: 'concrete_floor_02_diff_1k.jpg',
    normal: 'concrete_floor_02_nor_1k.jpg',
    rough: 'concrete_floor_02_rough_1k.jpg',
    ao: 'concrete_floor_02_ao_1k.jpg',
  },
  concreteWall: {
    map: 'concrete_wall_diff_1k.jpg',
    normal: 'concrete_wall_nor_1k.jpg',
    rough: 'concrete_wall_rough_1k.jpg',
    ao: 'concrete_wall_ao_1k.jpg',
  },
  brick: {
    map: 'red_brick_03_diff_1k.jpg',
    normal: 'red_brick_03_nor_1k.jpg',
    rough: 'red_brick_03_rough_1k.jpg',
    ao: 'red_brick_03_ao_1k.jpg',
  },
  metal: {
    map: 'metal_plate_diff_1k.jpg',
    normal: 'metal_plate_nor_1k.jpg',
    rough: 'metal_plate_rough_1k.jpg',
    ao: 'metal_plate_ao_1k.jpg',
  },
  wood: {
    map: 'wood_planks_diff_1k.jpg',
    normal: 'wood_planks_nor_1k.jpg',
    rough: 'wood_planks_rough_1k.jpg',
    ao: 'wood_planks_ao_1k.jpg',
  },
};

/**
 * Texture loading is browser-only; Node tests build the layout, not pixels. The
 * headless DOM has a canvas shim but no image factory.
 */
function canLoadTextures() {
  return (
    typeof document !== 'undefined' &&
    typeof window !== 'undefined' &&
    typeof document.createElementNS === 'function' &&
    typeof Image !== 'undefined'
  );
}

const TEXTURE_CACHE = new Map();
/** One decoded image (and one GPU upload) per file, however many tilings use it. */
const SOURCE_CACHE = new Map();

/** A UV variant borrows the same source but must not request a GPU upload
 * while the TextureLoader is still decoding it. Texture.clone() sets
 * needsUpdate unconditionally, warning every frame it draws an empty source. */
export function tiledTextureVariant(base, { repeat = [1, 1], anisotropy = 4 } = {}) {
  const texture = new THREE.Texture();
  texture.source = base.source;
  texture.name = base.name;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = anisotropy;
  texture.channel = 0;
  texture.colorSpace = base.colorSpace;
  if (texture.image && texture.image.complete !== false) texture.needsUpdate = true;
  return texture;
}

export function loadTexture(file, { srgb = false, repeat = [1, 1], anisotropy = 4 } = {}) {
  if (!canLoadTextures()) return null;
  const key = `${file}:${srgb}:${repeat.join('x')}:${anisotropy}`;
  if (TEXTURE_CACHE.has(key)) return TEXTURE_CACHE.get(key);
  const sourceKey = `${file}:${srgb}`;
  let entry = SOURCE_CACHE.get(sourceKey);
  if (!entry) {
    const variants = new Set();
    const base = new THREE.TextureLoader().load(ASSET(file), () => {
      // The decoder updated the shared Source; each existing variant needs
      // a new version as well so the renderer sees the ready pixel payload.
      for (const variant of variants) variant.needsUpdate = true;
    });
    base.name = file;
    base.channel = 0;
    if (srgb) base.colorSpace = THREE.SRGBColorSpace;
    entry = { base, variants };
    SOURCE_CACHE.set(sourceKey, entry);
  }
  const texture = tiledTextureVariant(entry.base,{ repeat, anisotropy });
  entry.variants.add(texture);
  TEXTURE_CACHE.set(key, texture);
  return texture;
}

/**
 * A PBR material from the shared texture set, tiled `repeat` times across the
 * surface. `ao: false` drops the occlusion map on the profiles that cannot
 * afford the extra sampler fetch.
 */
export function pbr(
  key,
  repeat,
  {
    roughness = 1,
    metalness = 0.04,
    color = '#ffffff',
    anisotropy = 4,
    normalScale = 0.8,
    ao = true,
    aoIntensity = 0.85,
  } = {},
) {
  const files = STREET_TEXTURES[key] || {};
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const map = files.map ? loadTexture(files.map, { srgb: true, repeat, anisotropy }) : null;
  if (map) material.map = map;
  const normal = files.normal ? loadTexture(files.normal, { repeat, anisotropy }) : null;
  if (normal) {
    material.normalMap = normal;
    material.normalScale = new THREE.Vector2(normalScale, normalScale);
  }
  const rough = files.rough ? loadTexture(files.rough, { repeat, anisotropy }) : null;
  if (rough) material.roughnessMap = rough;
  const occlusion = files.ao && ao ? loadTexture(files.ao, { repeat, anisotropy }) : null;
  if (occlusion) {
    material.aoMap = occlusion;
    material.aoMapIntensity = aoIntensity;
  }
  material.userData.pbr = key;
  return material;
}

/** Car and street-furniture paint: clear-coat over a real environment probe. */
export function paint(color, { roughness = 0.22, metalness = 0.55, clearcoat = 1, clearcoatRoughness = 0.06, envMapIntensity = 1.1 } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity,
  });
}

/** Storefront and vehicle glass: reflective, slightly tinted, never a hole. */
export function glass({ color = '#a9c4cf', opacity = 0.22, roughness = 0.05, metalness = 0.25, envMapIntensity = 1.5, depthWrite = false } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    transparent: true,
    opacity,
    envMapIntensity,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    depthWrite,
    side: THREE.DoubleSide,
  });
}

/** Unlit practical: lamp lenses, bulbs and neon tubes. */
export function glow(color) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}

let POOL_TEXTURE = null;
/** One radial falloff texture shared by every additive light pool. */
export function glowTexture() {
  if (POOL_TEXTURE) return POOL_TEXTURE;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  let canvas;
  try {
    canvas = document.createElement('canvas');
  } catch {
    return null;
  }
  const ctx = canvas?.getContext?.('2d');
  if (!ctx) return null;
  canvas.width = 128;
  canvas.height = 128;
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,0.62)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.2)');
  gradient.addColorStop(0.7, 'rgba(255,255,255,0.05)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  POOL_TEXTURE = new THREE.CanvasTexture(canvas);
  POOL_TEXTURE.colorSpace = THREE.SRGBColorSpace;
  return POOL_TEXTURE;
}

/** A soft additive pool of lamp or window light on the ground. */
export function groundPool({ x, z, size = 8, color = '#ffd9a8', opacity = 0.5, y = 0.04 } = {}) {
  const texture = glowTexture();
  // Headless builds and canvas-less devices still get the geometry and the
  // material response; only the soft falloff mask is missing.
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({
      map: texture || null,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.name = 'street-light-pool';
  mesh.userData.pool = { color, opacity };
  return mesh;
}

export function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function cylinder(rTop, rBottom, h, material, x, y, z, segments = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function plane(w, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

/** Shop and studio lettering, drawn once into a canvas. Null when there is no canvas. */
export function signTexture(title, sub, { accent = '#f0a35e', background = '#0a0c11', width = 512, height = 128 } = {}) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  let canvas;
  try {
    canvas = document.createElement('canvas');
  } catch {
    return null;
  }
  const ctx = canvas?.getContext?.('2d');
  if (!ctx) return null;
  canvas.width = width;
  canvas.height = height;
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
  // The emissive map is the same drawing, so the letters glow without a second
  // canvas; glows read as neon at night and as painted metal in daylight.
  texture.userData.drawing = true;
  return texture;
}

/**
 * A lit sign board. The lettering is an emissive map over the same canvas, so
 * the sign behaves like a neon tube: it is not merely a white rectangle and it
 * survives tone mapping without turning the whole street into a white sheet.
 * Falls back to a flat accent panel without a canvas.
 */
export function board(
  title,
  sub,
  {
    accent = '#f0a35e',
    background = '#0a0c11',
    width = 5.4,
    height = 1.15,
    canvasWidth = 512,
    canvasHeight = 128,
    emissiveIntensity = 0.9,
    doubleSided = false,
  } = {},
) {
  const texture = signTexture(title, sub, { accent, background, width: canvasWidth, height: canvasHeight });
  const material = texture
    ? new THREE.MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity,
        roughness: 0.46,
        metalness: 0.1,
        side: THREE.FrontSide,
      })
    : new THREE.MeshBasicMaterial({ color: accent, toneMapped: false });
  const geometry = new THREE.PlaneGeometry(width, height);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.sign = { title, accent, baseEmissive: emissiveIntensity };
  // `doubleSided` means readable from both sides, not a DoubleSide material: a
  // plane seen from behind samples its map reversed, which is how the Studio Row
  // blade read its own name backwards from the pavement. The rear is a second
  // plane turned by π with the front's UVs, sharing the material, so it draws in
  // the same batch and reads forward from the other side.
  if (doubleSided && texture) {
    const rear = new THREE.Mesh(geometry.clone().rotateY(Math.PI).translate(0, 0, -0.02), material);
    rear.name = `sign-rear:${String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    rear.userData.sign = mesh.userData.sign;
    mesh.add(rear);
  }
  return mesh;
}

/* --------------------------------------------------------------- furniture */

/**
 * One parked car, built around its own origin so a heading rotates the car
 * instead of swinging it across the block. Paint and glass are physical
 * materials with clear coat, the wheels are real cylinders inside dark arches,
 * and the lamps, grille, mirrors, plate and exhaust are separate parts.
 *
 * This is street dressing only: the drivable vehicle is built by
 * `vehicle-factory.js` and its behaviour is untouched.
 */
/**
 * Fold a car's parts into one mesh per material.
 *
 * A parked car is 60-odd little boxes; three of them were 180 draw calls for
 * street dressing nobody can interact with. The group survives (so it can be
 * moved, rotated or queried) and its transform is applied after batching, so
 * placement is unchanged. Only meshes sharing a material *instance* merge, so
 * glass, paint and lamps keep their own response.
 */
function mergeParts(group) {
  const batches = new Map();
  group.traverse((node) => {
    if (!node.isMesh || Array.isArray(node.material) || !node.material) return;
    const key = [node.material.uuid, node.castShadow ? 1 : 0, node.receiveShadow ? 1 : 0].join('|');
    if (!batches.has(key)) {
      batches.set(key, {
        material: node.material,
        castShadow: node.castShadow,
        receiveShadow: node.receiveShadow,
        meshes: [],
      });
    }
    batches.get(key).meshes.push(node);
  });
  const merged = [];
  batches.forEach(({ material, castShadow, receiveShadow, meshes }) => {
    if (meshes.length < 2) return;
    const geometries = meshes.map((mesh) => {
      mesh.updateMatrix();
      const baked = mesh.geometry.clone().applyMatrix4(mesh.matrix);
      if (!baked.index) return baked;
      const flat = baked.toNonIndexed();
      baked.dispose();
      return flat;
    });
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach((entry) => entry.dispose());
    if (!geometry) return;
    meshes.forEach((mesh) => mesh.removeFromParent());
    const batch = new THREE.Mesh(geometry, material);
    batch.castShadow = castShadow;
    batch.receiveShadow = receiveShadow;
    merged.push(batch);
  });
  merged.forEach((mesh) => group.add(mesh));
}

/** A chamfered panel: the parked cars read as pressed steel, not as boxes. */
function panel(w, h, d, material, x, y, z, radius = 0.06) {
  const r = Math.min(radius, Math.min(w, h, d) * 0.45);
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, r), material);
  mesh.position.set(x, y, z);
  return mesh;
}

export function parkedCar({ x = 0, z = 0, heading = 0, color = '#33424f', trim = '#c9ccd1', name = 'parked-car', detail = 'high' } = {}) {
  // `low` keeps the silhouette (body, greenhouse, wheels, lamps) but drops the
  // rim spokes, calipers and mirror glass: ~120 fewer triangles a car, which is
  // where the Android profile gets its headroom.
  const full = detail !== 'low';
  const group = new THREE.Group();
  group.name = name;
  const paintMat = paint(color, { roughness: 0.2, metalness: 0.6 });
  const trimMat = paint(trim, { roughness: 0.3, metalness: 0.8, clearcoat: 0.6 });
  const glassMat = glass({ color: '#16222b', opacity: 0.72, roughness: 0.06, metalness: 0.5, envMapIntensity: 1.8 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#101216', roughness: 0.94, metalness: 0.02 });
  const dark = new THREE.MeshStandardMaterial({ color: '#14181d', roughness: 0.7, metalness: 0.3 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: 0.22, metalness: 0.95 });
  // Parked cars are parked: lenses carry colour and a little bounce light, but
  // they are not switched on at night the way the player's van is.
  const warmLamp = new THREE.MeshStandardMaterial({ color: '#d8d2c0', roughness: 0.18, metalness: 0.1, emissive: '#6a5c3a', emissiveIntensity: 0.3 });
  const redLamp = new THREE.MeshStandardMaterial({ color: '#6e1a14', roughness: 0.2, metalness: 0.1, emissive: '#3a0c07', emissiveIntensity: 0.35 });

  // Sills, body, shoulder line and roof. Proportions are a compact coupe:
  // 4.3 m long, 1.42 m tall, with a short greenhouse.
  group.add(panel(1.86, 0.2, 4.26, dark, 0, 0.34, 0, 0.04));
  const body = panel(1.92, 0.46, 4.3, paintMat, 0, 0.6, 0, 0.12);
  group.add(body);
  group.add(panel(1.94, 0.12, 4.2, paintMat, 0, 0.82, 0, 0.05));
  // Bonnet and boot sit below the shoulder, with a slight slope.
  const bonnet = panel(1.72, 0.14, 1.28, paintMat, 0, 0.86, 1.4, 0.06);
  bonnet.rotation.x = -0.04;
  group.add(bonnet);
  const boot = panel(1.72, 0.12, 0.95, paintMat, 0, 0.88, -1.62, 0.06);
  group.add(boot);
  // Cabin: glass volume, pillars and a crowned roof. The glass is inset so the
  // pillars read from the pavement.
  group.add(panel(1.6, 0.42, 1.5, glassMat, 0, 1.08, -0.18, 0.08));
  group.add(panel(1.38, 0.1, 1.22, paintMat, 0, 1.3, -0.2, 0.05));
  [-1, 1].forEach((side) => {
    group.add(box(0.07, 0.44, 1.52, paintMat, side * 0.81, 1.08, -0.18));
    group.add(box(0.1, 0.42, 0.1, dark, side * 0.77, 1.08, 0.56));
    group.add(box(0.1, 0.42, 0.1, dark, side * 0.77, 1.08, -0.9));
  });
  // Windscreen and rear screen, tilted to meet the roof.
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.56), glassMat);
  screen.position.set(0, 1.06, 0.6);
  screen.rotation.x = -0.66;
  group.add(screen);
  const rearScreen = screen.clone();
  rearScreen.position.set(0, 1.06, -0.92);
  rearScreen.rotation.x = 0.64;
  group.add(rearScreen);

  // Wheels: tyre, rim, hub and a caliper. Dark arches give the wheel depth.
  const caliper = glow('#c9552f');
  [[-0.9, 1.32], [0.9, 1.32], [-0.9, -1.34], [0.9, -1.34]].forEach(([wx, wz]) => {
    group.add(box(0.12, 0.6, 1.0, dark, wx * 0.98, 0.5, wz));
    const tyre = cylinder(0.35, 0.35, 0.25, rubber, wx, 0.37, wz, 20);
    tyre.rotation.z = Math.PI / 2;
    group.add(tyre);
    if (full) {
      const rim = cylinder(0.21, 0.21, 0.27, chrome, wx, 0.37, wz, 16);
      rim.rotation.z = Math.PI / 2;
      group.add(rim);
      const hub = cylinder(0.08, 0.08, 0.29, trimMat, wx, 0.37, wz, 10);
      hub.rotation.z = Math.PI / 2;
      group.add(hub);
      // Five spokes, readable at walking pace.
      for (let i = 0; i < 5; i += 1) {
        const angle = (i / 5) * Math.PI * 2;
        const spoke = box(0.29, 0.05, 0.06, trimMat, wx, 0.37 + Math.sin(angle) * 0.14, wz + Math.cos(angle) * 0.14);
        group.add(spoke);
      }
      group.add(box(0.1, 0.16, 0.1, caliper, wx + 0.12, 0.37, wz - 0.12));
    }
  });

  // Front end: grille, lamps, bumper and plate.
  group.add(box(1.96, 0.15, 0.22, dark, 0, 0.46, 2.14));
  group.add(box(1.18, 0.18, 0.12, dark, 0, 0.76, 2.15));
  for (let i = 0; i < 4; i += 1) group.add(box(1.14, 0.03, 0.06, chrome, 0, 0.69 + i * 0.05, 2.21));
  [-0.6, 0.6].forEach((wx) => {
    group.add(box(0.5, 0.15, 0.1, warmLamp, wx, 0.8, 2.16));
    group.add(box(0.56, 0.19, 0.08, dark, wx, 0.78, 2.1));
  });
  group.add(box(0.44, 0.13, 0.04, trimMat, 0, 0.53, 2.22));
  // Rear end: lamps, bumper, exhaust.
  [-0.62, 0.62].forEach((wx) => {
    group.add(box(0.46, 0.15, 0.09, redLamp, wx, 0.82, -2.16));
    group.add(box(0.52, 0.19, 0.07, dark, wx, 0.8, -2.1));
  });
  group.add(box(1.94, 0.15, 0.2, dark, 0, 0.46, -2.14));
  group.add(box(0.46, 0.13, 0.04, trimMat, 0, 0.55, -2.22));
  [-0.55, 0.55].forEach((wx) => {
    const pipe = cylinder(0.055, 0.055, 0.18, chrome, wx, 0.37, -2.24, 10);
    pipe.rotation.x = Math.PI / 2;
    group.add(pipe);
  });
  // Mirrors and door handles.
  [-1, 1].forEach((side) => {
    group.add(box(0.22, 0.11, 0.15, paintMat, side * 1.03, 1.02, 0.5));
    if (full) group.add(box(0.02, 0.08, 0.11, glassMat, side * 1.14, 1.02, 0.5));
    group.add(box(0.02, 0.05, 0.24, chrome, side * 0.99, 0.84, 0.06));
    group.add(box(0.02, 0.05, 0.24, chrome, side * 0.99, 0.84, -0.72));
  });

  // 60 small boxes per car become ~8 draws before the group is placed.
  mergeParts(group);
  group.position.set(x, 0.02, z);
  group.rotation.y = heading;
  group.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  return group;
}

/** Tree pit, tapered trunk, bark branches and an irregular three-tone canopy. */
export function streetTree(x, z, seed = 0, { detail = 'high' } = {}) {
  const group = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.95 });
  const leafA = new THREE.MeshStandardMaterial({ color: '#2f4a34', roughness: 0.92, flatShading: true });
  const leafB = new THREE.MeshStandardMaterial({ color: '#3f5f3f', roughness: 0.88, flatShading: true });
  const leafC = new THREE.MeshStandardMaterial({ color: '#243d2b', roughness: 0.94, flatShading: true });
  const iron = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.7, metalness: 0.3 });
  group.add(box(1.55, 0.12, 1.55, iron, x, 0.29, z));
  group.add(box(1.4, 0.06, 1.4, new THREE.MeshStandardMaterial({ color: '#221c16', roughness: 1 }), x, 0.36, z));
  const trunk = cylinder(0.11, 0.19, 3.6, bark, x, 2.05, z, 12);
  trunk.rotation.z = 0.03;
  group.add(trunk);
  const branchCount = detail === 'low' ? 3 : 6;
  for (let i = 0; i < branchCount; i += 1) {
    const angle = seed + i * 1.35;
    const lift = 3.0 + (i % 3) * 0.28;
    const branch = cylinder(0.025, 0.075, 1.7, bark, x + Math.cos(angle) * 0.5, lift, z + Math.sin(angle) * 0.5, 6);
    branch.rotation.set(Math.sin(angle) * 0.7, 0, Math.cos(angle) * 0.7);
    group.add(branch);
  }
  // Canopy: more, smaller clusters with a dark underside. The old eight large
  // icosas read as balloons; sixteen smaller ones with three tones read as leaves.
  const clusters = detail === 'low' ? 7 : 16;
  for (let i = 0; i < clusters; i += 1) {
    const angle = seed + i * 2.399;
    const radius = i === 0 ? 0 : 0.55 + ((i * 37) % 11) / 18;
    const size = i === 0 ? 0.95 : 0.46 + ((i * 17) % 9) / 26;
    const lift = 4.3 + Math.sin(i * 1.7) * 0.7 + (i % 3) * 0.2;
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), i % 3 === 0 ? leafC : i % 3 === 1 ? leafB : leafA);
    leaf.position.set(x + Math.cos(angle) * radius, lift, z + Math.sin(angle) * radius);
    leaf.rotation.set(i * 0.6, i * 1.1, i * 0.3);
    leaf.scale.set(1 + (i % 4) * 0.08, 0.86, 1 + (i % 3) * 0.1);
    leaf.castShadow = true;
    group.add(leaf);
  }
  return group;
}

/** Slatted bench, built at its own origin and then placed. */
export function bench(x, z, rotation = 0, { wood = null } = {}) {
  const group = new THREE.Group();
  const timber = wood || new THREE.MeshStandardMaterial({ color: '#5a4028', roughness: 0.82 });
  const iron = new THREE.MeshStandardMaterial({ color: '#242a30', roughness: 0.5, metalness: 0.55 });
  for (let i = 0; i < 4; i += 1) group.add(box(1.9, 0.055, 0.11, timber, 0, 0.46, -0.18 + i * 0.12));
  for (let i = 0; i < 3; i += 1) group.add(box(1.9, 0.1, 0.05, timber, 0, 0.62 + i * 0.14, -0.28));
  [-0.72, 0.72].forEach((offset) => {
    group.add(box(0.08, 0.46, 0.55, iron, offset, 0.23, 0));
    group.add(box(0.07, 0.65, 0.07, iron, offset, 0.75, -0.28));
  });
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}
