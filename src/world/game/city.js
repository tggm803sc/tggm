/**
 * Midtown Meridian geometry.
 *
 * Roads, sidewalks, storefronts, landmarks, street furniture and the district
 * skyline, all built from primitives and canvas textures. Every solid object
 * also contributes a collider, so what the player sees is what stops the van.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, material, objectiveRing, signBoard } from './meshes.js';
import {
  DISTRICT_BUILDINGS,
  DISTRICT_BOUNDS,
  DISTRICT_FREE_ROAM_SPAWN,
  DISTRICT_LANDMARKS,
  DISTRICT_NPCS,
  DISTRICT_ROADS,
  DISTRICT_SPAWN,
  DISTRICT_TRIGGERS,
  DISTRICT_VAN_SPAWN,
  INTERSECTIONS,
  NEON_SIGNS,
  PARKED_CARS,
  PED_ROUTES,
  SIDEWALK_WIDTH,
  STREETLIGHTS,
  TRAFFIC_LANES,
  buildDistrictMap,
  districtColliders,
} from '../data/district.js';

const hash = (n) => {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

const WALL_STYLES = {
  brick: { wall: '#4a3029', trim: '#6c4a3d', window: '#2b3742', lit: '#ffd9a0' },
  glass: { wall: '#283440', trim: '#3f5060', window: '#3c5364', lit: '#bfe3f2' },
  deco: { wall: '#5a5044', trim: '#8a7c66', window: '#2e3a44', lit: '#ffe0b0' },
  venue: { wall: '#241c24', trim: '#3a2c3a', window: '#1d222c', lit: '#ff8fb4' },
  radio: { wall: '#333a42', trim: '#4b555f', window: '#26333c', lit: '#9fe8d8' },
  bank: { wall: '#453f37', trim: '#6f6555', window: '#2a333c', lit: '#ffd8a6' },
  warehouse: { wall: '#3a3f44', trim: '#4f565c', window: '#232a30', lit: '#c9d6dd' },
};

/** One canvas per building face: windows, lit rooms and grime at low cost. */
function facadeTexture(building) {
  const palette = WALL_STYLES[building.style] || WALL_STYLES.brick;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = palette.wall;
  ctx.fillRect(0, 0, 512, 1024);

  // Vertical grain and rain streaks keep large walls from reading as flat
  // blocks when the camera moves.
  for (let x = 0; x < 512; x += 16) {
    ctx.globalAlpha = 0.03 + hash(x + building.z) * 0.05;
    ctx.fillStyle = palette.trim;
    ctx.fillRect(x, 0, 7, 1024);
  }
  for (let i = 0; i < 26; i += 1) {
    const x = hash(building.x * 2.3 + i * 8.1) * 512;
    const width = 2 + hash(i * 3.7 + building.z) * 9;
    const length = 120 + hash(i * 5.3 + building.x) * 620;
    const streak = ctx.createLinearGradient(0, 0, 0, length);
    streak.addColorStop(0, 'rgba(6,8,10,0.2)');
    streak.addColorStop(1, 'rgba(6,8,10,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(x, 0, width, length);
  }
  ctx.globalAlpha = 1;

  const floors = Math.max(3, Math.round(building.height / 3.4));
  const columns = Math.max(3, Math.round(building.w / 4.2));
  const floorHeight = 1024 / floors;
  const columnWidth = 512 / columns;

  for (let row = 0; row < floors; row += 1) {
    const rowTop = row * floorHeight;
    // Slab band with its shadow below it.
    ctx.fillStyle = palette.trim;
    ctx.globalAlpha = 0.26;
    ctx.fillRect(0, rowTop + floorHeight * 0.9, 512, 4);
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, rowTop + floorHeight * 0.94, 512, floorHeight * 0.06);
    ctx.globalAlpha = 1;
    for (let col = 0; col < columns; col += 1) {
      const seed = hash(building.x * 3.1 + building.z * 1.7 + row * 12.7 + col * 5.3);
      const lit = seed > 0.52;
      const x = col * columnWidth + columnWidth * 0.2;
      const y = rowTop + floorHeight * 0.16;
      const w = columnWidth * 0.6;
      const h = floorHeight * 0.56;

      // Recessed frame around each window, then glazing with a vertical
      // reflection gradient so panes read as glass rather than paint.
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#0b0e13';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.globalAlpha = 1;
      const glass = ctx.createLinearGradient(x, y, x, y + h);
      if (lit) {
        glass.addColorStop(0, palette.lit);
        glass.addColorStop(0.55, palette.lit);
        glass.addColorStop(1, '#2a1d12');
      } else {
        glass.addColorStop(0, '#7d95a8');
        glass.addColorStop(0.35, palette.window);
        glass.addColorStop(1, '#0d141c');
      }
      ctx.globalAlpha = lit ? 0.9 : 0.85;
      ctx.fillStyle = glass;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;

      // Mullion and transom.
      ctx.fillStyle = '#121820';
      ctx.globalAlpha = 0.8;
      ctx.fillRect(x + w * 0.49, y, 2, h);
      ctx.fillRect(x, y + h * 0.42, w, 2);
      ctx.globalAlpha = 1;

      if (lit && seed > 0.68) {
        // Half-drawn blinds.
        ctx.fillStyle = 'rgba(30,22,16,0.5)';
        for (let line = 0; line < 6; line += 1) ctx.fillRect(x, y + line * (h * 0.09), w, 2);
      } else if (!lit && seed > 0.8) {
        // A lit room behind a dark curtain.
        ctx.fillStyle = 'rgba(240,190,130,0.32)';
        ctx.fillRect(x + w * 0.12, y + h * 0.2, w * 0.3, h * 0.7);
      }
      if (seed > 0.9) {
        ctx.fillStyle = '#454d56';
        ctx.fillRect(x + w * 0.18, y + h - 6, w * 0.45, 10);
      }
      // Sill catches the light.
      ctx.fillStyle = palette.trim;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(x - 4, y + h + 4, w + 8, 4);
      ctx.globalAlpha = 1;
    }
  }

  // Street-level plinth; the shopfront sits on top of it.
  const plinth = ctx.createLinearGradient(0, 1024, 0, 1024 - floorHeight);
  plinth.addColorStop(0, 'rgba(20,23,27,0.9)');
  plinth.addColorStop(1, 'rgba(20,23,27,0)');
  ctx.fillStyle = plinth;
  ctx.fillRect(0, 1024 - floorHeight, 512, floorHeight);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A lit shop interior, baked once per building and shared by both faces. */
function interiorTexture(building, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const seed = hash(building.x * 1.9 + building.z * 2.7);
  const room = ctx.createLinearGradient(0, 0, 0, 256);
  room.addColorStop(0, '#120e0b');
  room.addColorStop(0.32, '#2a1f17');
  room.addColorStop(0.72, '#241a14');
  room.addColorStop(1, '#0d0a09');
  ctx.fillStyle = room;
  ctx.fillRect(0, 0, 512, 256);

  // Ceiling troughs and pendant lamps.
  ctx.fillStyle = 'rgba(255,214,160,0.16)';
  ctx.fillRect(0, 0, 512, 26);
  for (let i = 0; i < 5; i += 1) {
    const x = 52 + i * 102 + seed * 10;
    const glow = ctx.createRadialGradient(x, 34, 1, x, 34, 26);
    glow.addColorStop(0, 'rgba(255,235,205,0.95)');
    glow.addColorStop(0.25, 'rgba(255,205,140,0.5)');
    glow.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 28, 6, 56, 56);
    ctx.fillStyle = '#ffe2b4';
    ctx.fillRect(x - 7, 30, 14, 3);
    ctx.fillStyle = 'rgba(20,15,12,0.8)';
    ctx.fillRect(x - 1, 8, 2, 22);
  }

  // Back-wall shelving with product blocks.
  for (let band = 0; band < 3; band += 1) {
    const y = 92 + band * 34;
    ctx.fillStyle = 'rgba(12,9,7,0.85)';
    ctx.fillRect(24, y, 464, 5);
    for (let i = 0; i < 22; i += 1) {
      const tone = hash(building.z + band * 9.1 + i * 3.3);
      ctx.fillStyle = tone > 0.6 ? palette.lit : tone > 0.3 ? '#8a6a4a' : '#3a4a52';
      ctx.globalAlpha = 0.5 + tone * 0.4;
      ctx.fillRect(30 + i * 20, y - 14, 10 + tone * 5, 14);
      ctx.globalAlpha = 1;
    }
  }

  // Counter and stools.
  ctx.fillStyle = '#3d2c1f';
  ctx.fillRect(0, 186, 512, 20);
  ctx.fillStyle = 'rgba(255,206,150,0.35)';
  ctx.fillRect(0, 186, 512, 3);
  ctx.fillStyle = '#14100d';
  for (let i = 0; i < 4; i += 1) {
    const x = 58 + i * 118;
    ctx.fillRect(x, 206, 8, 26);
    ctx.fillRect(x - 12, 228, 32, 6);
    ctx.beginPath();
    ctx.arc(x + 4, 206, 12, Math.PI, 0);
    ctx.fill();
  }

  // Two patrons as soft silhouettes, not characters.
  [[150, 0.9], [318, 0.75]].forEach(([x, scale]) => {
    ctx.fillStyle = 'rgba(8,7,6,0.82)';
    ctx.beginPath();
    ctx.arc(x, 120, 10 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 12 * scale, 132, 24 * scale, 60 * scale);
  });

  // Glass reflections across the whole shopfront.
  for (let i = 0; i < 4; i += 1) {
    const x = 60 + i * 120 + seed * 40;
    const streak = ctx.createLinearGradient(x, 0, x + 70, 256);
    streak.addColorStop(0, 'rgba(190,215,235,0.1)');
    streak.addColorStop(1, 'rgba(190,215,235,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(x, 0, 46 + i * 8, 256);
  }
  // Floor sheen.
  const floor = ctx.createLinearGradient(0, 200, 0, 256);
  floor.addColorStop(0, 'rgba(120,90,60,0.12)');
  floor.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 200, 512, 56);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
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

function asphalt(width, depth, x, z, color = '#242a33') {
  const map = asphaltMap().clone();
  map.needsUpdate = true;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(Math.max(1, width / 16), Math.max(1, depth / 16));
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ color, map, roughness: 0.58, metalness: 0.12 }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(x, 0.01, z);
  plane.receiveShadow = true;
  return plane;
}

function sidewalk(width, depth, x, z) {
  const slab = box(width, 0.22, depth, material('#575550', { roughness: 0.92, metalness: 0.04 }), [x, 0.11, z]);
  slab.receiveShadow = true;
  return slab;
}

function roadDecal(width, length, x, z, { color = '#d8d2bf', opacity = 0.75 } = {}) {
  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity }),
  );
  mark.rotation.x = -Math.PI / 2;
  mark.position.set(x, 0.035, z);
  return mark;
}

function crosswalk(x, z, orientation = 'z') {
  const stripes = [];
  for (let i = -3; i <= 3; i += 1) {
    stripes.push(
      orientation === 'z'
        ? roadDecal(0.55, 3.6, x + i * 1.35, z, { color: '#e6e2d6', opacity: 0.82 })
        : roadDecal(3.6, 0.55, x, z + i * 1.35, { color: '#e6e2d6', opacity: 0.82 }),
    );
  }
  return stripes;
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

const MERGEABLE_MATERIALS = new Set(['MeshStandardMaterial', 'MeshBasicMaterial', 'MeshLambertMaterial']);

/** Batch key for a material that can share one merged mesh. */
function staticBatchKey(mesh) {
  const mat = mesh.material;
  if (!mat || Array.isArray(mat) || mat.map || mat.transparent) return null;
  if (!MERGEABLE_MATERIALS.has(mat.type) || mat.side !== THREE.FrontSide) return null;
  return [
    mat.type,
    mat.color?.getHexString?.() || '',
    mat.roughness ?? '',
    mat.metalness ?? '',
    mat.emissive?.getHexString?.() ?? '',
    mat.emissiveIntensity ?? '',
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
export function mergeStaticProps(root, { skip = [], skipMaterials = new Set(), chunkSize = 160 } = {}) {
  const protectedNodes = new Set();
  skip.forEach((object) => object?.traverse?.((node) => protectedNodes.add(node)));

  const batches = new Map();
  root.traverse((mesh) => {
    if (!mesh.isMesh || protectedNodes.has(mesh) || skipMaterials.has(mesh.material)) return;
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
    const geometries = meshes.map((mesh) => {
      mesh.updateWorldMatrix(true, false);
      return mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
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
  const poleMat = material('#252b33', { metalness: 0.6, roughness: 0.4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 8.4, 8), poleMat);
  pole.position.y = 4.2;
  group.add(pole);
  const arm = box(2.1, 0.12, 0.12, poleMat, [1.0, 8.2, 0]);
  group.add(arm);
  const head = box(0.7, 0.16, 0.34, new THREE.MeshBasicMaterial({ color: '#fff0d0' }), [2.0, 8.12, 0]);
  group.add(head);
  // Cheap volumetric cone; it carries the lamp's glow into the rain and fog.
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(2.7, 7.4, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ffd7a2',
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  cone.position.set(2.0, 4.45, 0);
  group.add(cone);
  if (withLight) {
    const light = new THREE.PointLight('#ffd7a3', 130, 22, 2);
    light.position.set(2.0, 7.8, 0);
    group.add(light);
  }
  group.position.set(x, 0, z);
  group.rotation.y = face;
  return group;
}

function trafficSignal(x, z, rotation = 0, { axis = 'z', intersectionId = null } = {}) {
  const group = new THREE.Group();
  const poleMat = material('#1f242b', { metalness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.2, 8), poleMat);
  pole.position.y = 2.6;
  group.add(pole);
  const arm = box(4.6, 0.1, 0.1, poleMat, [2.3, 5.0, 0]);
  group.add(arm);
  const housing = box(0.32, 0.9, 0.3, material('#121417'), [4.2, 4.7, 0]);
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

function parkedCar({ x, z, heading, color }) {
  const group = new THREE.Group();
  const bodyMat = material(color, { metalness: 0.45, roughness: 0.35 });
  group.add(box(1.9, 0.75, 4.2, bodyMat, [0, 0.62, 0]));
  group.add(box(1.7, 0.55, 2.0, material('#141b22', { metalness: 0.55, roughness: 0.2 }), [0, 1.22, -0.15]));
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12);
  const wheelMat = material('#0e1013', { roughness: 0.95 });
  [[-0.92, 1.25], [0.92, 1.25], [-0.92, -1.3], [0.92, -1.3]].forEach(([wx, wz]) => {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.32, wz);
    group.add(wheel);
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffe6b8' });
  [-0.62, 0.62].forEach((lx) => group.add(box(0.3, 0.16, 0.06, lampMat, [lx, 0.68, 2.06])));
  group.position.set(x, 0, z);
  group.rotation.y = heading;
  return group;
}

function bench(x, z, rotation = 0) {
  const group = new THREE.Group();
  const wood = material('#5c4433', { roughness: 0.9 });
  group.add(box(1.9, 0.1, 0.5, wood, [0, 0.48, 0]));
  group.add(box(1.9, 0.4, 0.08, wood, [0, 0.76, -0.22]));
  [-0.8, 0.8].forEach((bx) => group.add(box(0.08, 0.48, 0.46, material('#2a2d33', { metalness: 0.5 }), [bx, 0.24, 0])));
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}

function planter(x, z) {
  const group = new THREE.Group();
  group.add(box(1.5, 0.55, 1.5, material('#3b3f45', { roughness: 0.9 }), [0, 0.27, 0]));
  group.add(box(1.3, 0.12, 1.3, material('#241f1a'), [0, 0.56, 0]));
  const shrub = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 7), material('#2f4a34', { roughness: 0.95 }));
  shrub.position.y = 1.1;
  group.add(shrub);
  group.position.set(x, 0, z);
  return group;
}

function hydrant(x, z) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.72, 8), material('#a8392f', { roughness: 0.6 })));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), material('#c24a3c'));
  cap.position.y = 0.36;
  group.add(cap);
  group.position.set(x, 0.36, z);
  return group;
}

function busShelter(x, z, rotation = 0) {
  const group = new THREE.Group();
  const frame = material('#2b3138', { metalness: 0.55, roughness: 0.4 });
  group.add(box(5.2, 0.14, 2.0, frame, [0, 2.6, 0]));
  group.add(box(0.12, 2.6, 0.12, frame, [-2.5, 1.3, 0.9]));
  group.add(box(0.12, 2.6, 0.12, frame, [2.5, 1.3, 0.9]));
  group.add(box(5.2, 2.4, 0.12, new THREE.MeshStandardMaterial({ color: '#7f9aa8', transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.5 }), [0, 1.3, -0.9]));
  group.add(box(4.6, 0.35, 0.4, material('#4b4038'), [0, 0.5, 0.4]));
  const panel = signBoard('91.7 THE CURRENT', 'MERIDIAN TRANSIT · 8TH ST', { width: 3.6, height: 1.1, color: '#7cf6c9' });
  panel.position.set(0, 2.1, -0.82);
  group.add(panel);
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  return group;
}

function landmarkDressing(landmark) {
  const group = new THREE.Group();
  if (landmark.id === 'neon-room') {
    const marquee = signBoard('THE NEON ROOM', 'LIVE · MIDNIGHT · 400 CAP', { width: 12, height: 3.4, color: '#ff8fb4', background: '#160d16' });
    marquee.position.set(0, 7.6, 0);
    group.add(marquee);
    // Neon tubes along the marquee edge.
    [-1.8, 1.8].forEach((offset) => {
      const tube = box(12, 0.12, 0.12, new THREE.MeshBasicMaterial({ color: '#ff5f8f' }), [0, 7.6 + offset, 0.08]);
      group.add(tube);
    });
    const canopy = box(9, 0.4, 3.2, material('#1b1219', { metalness: 0.4 }), [0, 4.6, 1.4]);
    group.add(canopy);
    for (let i = -2; i <= 2; i += 1) {
      group.add(box(0.12, 0.1, 3.0, new THREE.MeshBasicMaterial({ color: '#ffd0e2' }), [i * 1.9, 4.36, 1.4]));
    }
    const door = box(3.4, 3.4, 0.24, material('#0c0a0e', { metalness: 0.5 }), [0, 1.7, 0.1]);
    group.add(door);
    const doorGlow = box(3.0, 3.0, 0.06, new THREE.MeshBasicMaterial({ color: '#6b1f38' }), [0, 1.7, 0.24]);
    group.add(doorGlow);
  }
  if (landmark.id === 'the-current') {
    const sign = signBoard('91.7 THE CURRENT', 'MERIDIAN RADIO · LIVE', { width: 11, height: 2.6, color: '#7cf6c9', background: '#0a1517' });
    sign.position.set(0, 12.5, 0);
    group.add(sign);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 16, 6), material('#5c6670', { metalness: 0.7 }));
    mast.position.set(-10, 21, 8);
    group.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff5f4a' }));
    beacon.position.set(-10, 29, 8);
    group.add(beacon);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), material('#8c979f', { metalness: 0.6 }));
    dish.position.set(-6, 17, 6);
    dish.rotation.x = -0.6;
    group.add(dish);
  }
  if (landmark.id === 'vega-casting') {
    const sign = signBoard('VEGA CASTING', 'FILM · COMMERCIAL · OPEN CALL', { width: 11, height: 2.8, color: '#f0a35e', background: '#14100c' });
    sign.position.set(0, 9.4, 0);
    group.add(sign);
    const billboard = signBoard('OPEN CALL', 'TUESDAY · 09:00 · BRING HEADSHOTS', { width: 7, height: 3.4, color: '#f6e0c2', background: '#7a2a24' });
    billboard.position.set(6, 6.2, 0.4);
    billboard.rotation.y = -0.2;
    group.add(billboard);
  }
  if (landmark.id === 'the-vault') {
    const sign = signBoard('THE VAULT', 'MEMBERS · LIVE ROOM · AFTER HOURS', { width: 10, height: 2.6, color: '#c9a2ff', background: '#0f0b14' });
    sign.position.set(0, 8.6, 0);
    group.add(sign);
    for (let i = -2; i <= 2; i += 1) {
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 7.2, 10), material('#5a5347', { roughness: 0.85 }));
      column.position.set(i * 2.4, 3.6, 1.6);
      group.add(column);
    }
    group.add(box(12, 0.5, 3.4, material('#2c2a26'), [0, 7.4, 1.4]));
  }
  if (landmark.id === 'meridian-diner') {
    const sign = signBoard('MERIDIAN DINER', 'OPEN LATE · COUNTER · PIE', { width: 11, height: 2.8, color: '#f0c94a', background: '#160f08' });
    sign.position.set(0, 7.2, 0);
    group.add(sign);
    // Striped awning over the counter windows.
    for (let i = -4; i <= 4; i += 1) {
      group.add(box(1.15, 0.16, 2.6, new THREE.MeshBasicMaterial({ color: i % 2 ? '#f0c94a' : '#b8563f' }), [i * 1.15, 4.2, 1.5]));
    }
    group.add(box(11, 0.4, 0.5, material('#2b241d', { metalness: 0.3 }), [0, 4.4, 0.2]));
    const glow = box(7.4, 2.2, 0.08, new THREE.MeshBasicMaterial({ color: '#ffd89a' }), [0, 1.8, 0.18]);
    group.add(glow);
    const openSign = signBoard('OPEN', 'ALL NIGHT', { width: 2.2, height: 0.9, color: '#ff8fb4', background: '#1a0d12' });
    openSign.position.set(4.4, 3.4, 0.28);
    group.add(openSign);
  }
  if (landmark.id === 'crown-records') {
    const sign = signBoard('CROWN RECORDS', 'LISTENING ROOM · BUY · SELL', { width: 11, height: 2.8, color: '#9fe8d8', background: '#0a1517' });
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
      group.add(box(1.4, 1.4, 0.1, material(i % 2 ? '#2c3a38' : '#3a2c30'), [i * 1.6, 2.6, 0.22]));
    }
  }
  return group;
}

function storefrontBand(building, palette, shopMaterial, side) {
  const group = new THREE.Group();
  const width = building.w * 0.94;
  const depth = 0.5;
  group.position.set(0, 0, side * (building.d / 2));
  if (side < 0) group.rotation.y = Math.PI;
  const frame = material(palette.trim, { metalness: 0.3, roughness: 0.5 });
  const dark = material('#0f141a', { metalness: 0.55, roughness: 0.35 });

  // The lit interior sits behind the frame, so the bay has real parallax.
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, 3.7), shopMaterial);
  panel.position.set(0, 2.25, 0.03);
  group.add(panel);

  [-1, 1].forEach((sign) => group.add(box(0.6, 4.2, depth, frame, [sign * (width / 2 - 0.3), 2.1, depth / 2])));
  group.add(box(width, 0.5, depth, frame, [0, 4.15, depth / 2]));
  group.add(box(width, 0.34, 0.4, frame, [0, 0.17, 0.2]));

  const bays = Math.max(3, Math.round(building.w / 5));
  for (let i = 1; i < bays; i += 1) {
    group.add(box(0.09, 3.6, 0.12, dark, [-width / 2 + (width / bays) * i, 2.2, 0.48]));
  }
  const doorX = -width / 2 + (width / bays) * (Math.floor(bays / 2) + 0.5);
  group.add(box(1.5, 2.8, 0.14, dark, [doorX, 1.5, 0.44]));
  group.add(box(1.22, 2.35, 0.08, new THREE.MeshBasicMaterial({ color: '#ffd39a' }), [doorX, 1.5, 0.5]));
  group.add(box(0.07, 0.6, 0.1, material('#cbb27b', { metalness: 0.8, roughness: 0.2 }), [doorX + 0.5, 1.55, 0.52]));

  // Sloped awning with a warm underside strip.
  const awning = box(width, 0.18, 1.15, frame, [0, 4.6, 0.82]);
  awning.rotation.x = -0.22;
  group.add(awning);
  group.add(box(width * 0.98, 0.06, 0.08, new THREE.MeshBasicMaterial({ color: palette.lit }), [0, 4.33, 1.22]));
  return group;
}

function buildingMesh(building, { withPracticals = true } = {}) {
  const group = new THREE.Group();
  const palette = WALL_STYLES[building.style] || WALL_STYLES.brick;
  const facade = new THREE.Mesh(
    new THREE.BoxGeometry(building.w, building.height, building.d),
    new THREE.MeshStandardMaterial({
      map: facadeTexture(building),
      roughness: building.style === 'glass' ? 0.28 : 0.82,
      metalness: building.style === 'glass' ? 0.5 : 0.12,
    }),
  );
  facade.position.y = building.height / 2;
  facade.castShadow = true;
  facade.receiveShadow = true;
  group.add(facade);

  // Parapet and cornice.
  group.add(box(building.w + 0.5, 0.5, building.d + 0.5, material(palette.trim, { roughness: 0.85 }), [0, building.height + 0.2, 0]));
  group.add(box(building.w + 0.3, 0.28, building.d + 0.3, material(palette.trim, { metalness: 0.3 }), [0, building.height - 0.9, 0]));

  // Pilasters, slab ledges and a stone base break the box silhouette.
  const trim = material(palette.trim, { roughness: 0.72, metalness: 0.2 });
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

  // Storefronts project from the facade: piers, glazing, mullions and awning
  // give a real shopfront bay instead of a flat lit decal.
  if (building.storefront) {
    const interior = interiorTexture(building, palette);
    const shopMaterial = new THREE.MeshStandardMaterial({
      map: interior,
      emissive: '#fff2dd',
      emissiveMap: interior,
      emissiveIntensity: 0.5,
      roughness: 0.42,
      metalness: 0.08,
    });
    group.add(storefrontBand(building, palette, shopMaterial, 1));
    group.add(storefrontBand(building, palette, shopMaterial, -1));
    if (withPracticals && (building.landmarkId || building.w > 30)) {
      const spill = new THREE.PointLight(palette.lit, 110, 18, 2);
      spill.position.set(0, 3.2, building.d / 2 + 2.6);
      group.add(spill);
    }
  } else {
    group.add(box(building.w + 0.24, 1.1, building.d + 0.24, material(palette.trim, { roughness: 0.88 }), [0, 0.55, 0]));
  }

  // Sign over the entrance.
  const sign = signBoard(building.name, building.landmarkId ? 'MIDTOWN · MERIDIAN' : 'MERIDIAN', {
    width: Math.min(9, building.w * 0.72),
    height: 1.5,
    color: palette.lit,
    background: '#0c0f13',
  });
  sign.position.set(0, building.height > 16 ? 6.4 : 5.4, building.d / 2 + 0.12);
  group.add(sign);

  // Rooftop mechanicals and a water tower make the silhouette readable.
  const seed = Math.abs(Math.round(building.x * 13 + building.z * 7));
  const units = building.height > 24 ? 3 : 2;
  for (let i = 0; i < units; i += 1) {
    const unit = box(2.2 + hash(seed + i) * 2.4, 1.1, 1.8, material('#3a4048', { metalness: 0.4 }), [
      -building.w / 2 + 3 + i * 3.4,
      building.height + 1.0,
      -building.d / 4 + hash(seed + i * 2) * 4,
    ]);
    group.add(unit);
  }
  if (seed % 3 === 0 && building.height < 30) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.6, 10), material('#4a4038', { roughness: 0.9 }));
    tank.position.set(building.w / 4, building.height + 2.4, -building.d / 5);
    group.add(tank);
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6), material('#2c2c2c'));
    [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].forEach(([lx, lz]) => {
      const leg = legs.clone();
      leg.position.set(building.w / 4 + lx, building.height + 0.6, -building.d / 5 + lz);
      group.add(leg);
    });
  }

  group.position.set(building.x, 0, building.z);
  const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === building.landmarkId);
  if (landmark) {
    const dressing = landmarkDressing(landmark);
    dressing.position.set(0, 0, building.d / 2 + 0.2);
    group.add(dressing);
  }
  return group;
}

function skyDome() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#050912');
  gradient.addColorStop(0.42, '#101b2c');
  gradient.addColorStop(0.68, '#2a3242');
  gradient.addColorStop(0.86, '#5a4a45');
  gradient.addColorStop(1, '#231d1d');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 16, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(360, 24, 16),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  dome.position.y = -20;
  dome.name = 'sky-dome';
  return dome;
}

function skyline() {
  const group = new THREE.Group();
  const ring = [
    [-138, 168, 26, 44], [-104, 186, 22, 56], [-58, 190, 30, 38], [16, 192, 26, 62],
    [62, 188, 24, 48], [110, 182, 30, 40], [140, 160, 24, 58], [-146, 128, 22, 34],
    [146, 118, 22, 46], [-148, 40, 20, 30], [148, 52, 26, 52], [-140, -40, 24, 36],
    [146, -34, 22, 44],
  ];
  ring.forEach(([x, z, w, h], index) => {
    const tower = box(w, h, w * 0.8, material(index % 3 === 0 ? '#1a2330' : '#141b25', { roughness: 0.95 }), [x, h / 2, z]);
    group.add(tower);
    // Sparse lit windows so the skyline is not a black wall.
    const lit = box(w * 0.8, 0.4, 0.2, new THREE.MeshBasicMaterial({ color: index % 2 ? '#ffd9a0' : '#9fd8e8' }), [x, h * 0.62, z + w * 0.4 + 0.1]);
    group.add(lit);
  });
  return group;
}

export function buildDistrict({ settings = { propDensity: 1 } } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-district';
  const density = settings.propDensity ?? 1;
  const withPracticals = (settings.dynamicLights ?? 0) > 0;
  const lightBudget = settings.dynamicLights ?? 4;

  root.add(skyDome());

  // Ground: asphalt base with lighter block interiors. The materials are kept
  // so the weather layer can darken and gloss the roads when it rains.
  const roads = [];
  const baseRoad = asphalt(460, 460, 0, 20, '#313844');
  roads.push(baseRoad.material);
  root.add(baseRoad);
  DISTRICT_ROADS.forEach((road) => {
    const plane = asphalt(road.w, road.d, road.x, road.z, '#3d4551');
    roads.push(plane.material);
    root.add(plane);
  });
  DISTRICT_BUILDINGS.filter((b) => b.style !== 'lot').forEach((building) => {
    root.add(sidewalk(building.w + SIDEWALK_WIDTH * 2, building.d + SIDEWALK_WIDTH * 2, building.x, building.z));
  });
  // Sidewalk strips along both carriageways of the avenue and cross streets.
  root.add(sidewalk(4.5, 358, 14.25, 27));
  root.add(sidewalk(4.5, 358, -14.25, 27));
  [-96, -18, 64, 146].forEach((z) => {
    root.add(sidewalk(280, 4.5, 0, z - 10.25));
    root.add(sidewalk(280, 4.5, 0, z + 10.25));
  });
  root.add(sidewalk(4.5, 358, -84.25, 27));

  // Curbs and expansion joints: close-up pavement detail that reads from the
  // van and on foot without adding draw calls after batching.
  const curb = material('#6a6e74', { roughness: 0.8, metalness: 0.08 });
  root.add(box(0.32, 0.3, 356, curb, [-12, 0.15, 27]));
  root.add(box(0.32, 0.3, 356, curb, [12, 0.15, 27]));
  const joint = material('#3f444b', { roughness: 0.92 });
  for (let z = -128; z < 192; z += 6) {
    [-14.25, 14.25].forEach((x) => root.add(box(4.4, 0.03, 0.12, joint, [x, 0.225, z])));
  }
  root.add(sidewalk(4.5, 358, 84.25, 27));

  // Lane paint: dashed centre lines, solid lane edges and crosswalks. They are
  // collected and merged into one mesh per paint material below.
  const lanePaint = [];
  for (let z = -132; z < 196; z += 14) {
    lanePaint.push(roadDecal(0.34, 6, 0, z, { color: '#d8c98a', opacity: 0.62 }));
    lanePaint.push(roadDecal(0.16, 6, 6.2, z + 3, { color: '#cfd6dd', opacity: 0.28 }));
    lanePaint.push(roadDecal(0.16, 6, -6.2, z + 3, { color: '#cfd6dd', opacity: 0.28 }));
  }
  [ -96, -18, 64, 146 ].forEach((z) => {
    for (let x = -132; x < 140; x += 14) {
      if (Math.abs(x) < 16 || Math.abs(x + 92) < 12 || Math.abs(x - 92) < 12) continue;
      lanePaint.push(roadDecal(6, 0.3, x, z, { color: '#d8c98a', opacity: 0.55 }));
    }
  });

  INTERSECTIONS.forEach((intersection) => {
    lanePaint.push(...crosswalk(intersection.x + 14, intersection.z, 'z'));
    lanePaint.push(...crosswalk(intersection.x - 14, intersection.z, 'z'));
    lanePaint.push(...crosswalk(intersection.x, intersection.z + 11, 'x'));
  });
  mergeRoadPaint(lanePaint).forEach((batch) => root.add(batch));

  // Buildings, colliders and landmark dressing.
  DISTRICT_BUILDINGS.forEach((building) => {
    if (building.style === 'lot') {
      // Park-and-ride: marked bays and low kerbs, no building.
      const lot = new THREE.Mesh(
        new THREE.PlaneGeometry(building.w, building.d),
        new THREE.MeshStandardMaterial({ color: '#20242b', roughness: 0.6, metalness: 0.2 }),
      );
      lot.rotation.x = -Math.PI / 2;
      lot.position.set(building.x, 0.03, building.z);
      root.add(lot);
      for (let i = 0; i < 5; i += 1) {
        const bay = roadDecal(0.16, 5, building.x - building.w / 2 + 4 + i * 6.4, building.z, { color: '#c9c3ae', opacity: 0.35 });
        bay.position.y = 0.04;
        root.add(bay);
      }
      const pay = box(2.4, 2.6, 1.6, material('#2c323a', { metalness: 0.4 }), [building.x - 10, 1.3, building.z + 4]);
      root.add(pay);
      const paySign = signBoard('PARK & RIDE', '$6 ALL NIGHT', { width: 2.2, height: 1.0, color: '#f0a35e' });
      paySign.position.set(building.x - 10, 3.1, building.z + 4.5);
      root.add(paySign);
      return;
    }
    root.add(buildingMesh(building, { withPracticals }));
  });

  // Street furniture and lighting.
  STREETLIGHTS.forEach((lamp, index) => {
    root.add(streetlight(lamp, index < lightBudget));
  });

  // Blade signs along the avenue: readable landmarks and extra practical glow.
  NEON_SIGNS.forEach((entry, index) => {
    const board = signBoard(entry.title, entry.subtitle, { width: entry.width, height: entry.height, color: entry.color, background: '#080b10' });
    board.position.set(entry.x, 6.8, entry.z);
    board.rotation.y = entry.rotation;
    root.add(board);
    const bar = box(0.12, entry.height + 0.4, 0.12, new THREE.MeshBasicMaterial({ color: entry.color }), [entry.x, 6.3, entry.z]);
    root.add(bar);
    if (withPracticals && index < lightBudget) {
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
  });
  PARKED_CARS.forEach((car) => root.add(parkedCar(car)));
  if (density >= 0.5) {
    [
      [-16, -52, Math.PI / 2], [16, -46, -Math.PI / 2], [-16, 18, Math.PI / 2],
      [16, 30, -Math.PI / 2], [-16, 100, Math.PI / 2], [16, 118, -Math.PI / 2],
    ].forEach(([x, z, rotation]) => root.add(bench(x, z, rotation)));
    [
      [-16, -70], [16, -64], [-16, 44], [16, 52], [-16, 120], [16, 130],
    ].forEach(([x, z]) => root.add(planter(x, z)));
    root.add(hydrant(15.5, -38));
    root.add(hydrant(-15.5, 78));
    root.add(busShelter(-19, -26, Math.PI / 2));
    // Bins.
    [[-15.8, -60], [15.8, 8], [-15.8, 92]].forEach(([x, z]) => {
      root.add(box(0.7, 1.1, 0.7, material('#2f4a3c', { metalness: 0.3 }), [x, 0.55, z]));
    });
  }
  root.add(skyline());

  // Stage door on the alley side of The Neon Room: line check and live set.
  root.add(box(0.22, 3.2, 2.6, material('#0b0c10', { metalness: 0.4 }), [22.86, 1.6, -52]));
  root.add(box(0.5, 0.14, 0.4, new THREE.MeshBasicMaterial({ color: '#9fe8d8' }), [22.6, 4.3, -52]));
  const stageSign = signBoard('STAGE DOOR', 'LINE CHECK · CREW ONLY', { width: 2.6, height: 0.9, color: '#7cf6c9' });
  stageSign.position.set(22.62, 3.66, -52);
  stageSign.rotation.y = -Math.PI / 2;
  root.add(stageSign);

  // Gateway arch where Studio Row meets Meridian: the route into Midtown.
  const gateway = new THREE.Group();
  const gateMat = material('#2b3138', { metalness: 0.55, roughness: 0.4 });
  gateway.add(box(30, 0.34, 0.34, gateMat, [0, 6.6, 0]));
  [-14, 14].forEach((x) => gateway.add(box(0.34, 6.6, 0.34, gateMat, [x, 3.3, 0])));
  const gatewaySign = signBoard('MIDTOWN', 'THE NEON ROOM · 8TH STREET', { width: 10, height: 2.2, color: '#ff8fb4' });
  gatewaySign.position.set(0, 6.1, 0.22);
  gateway.add(gatewaySign);
  gateway.position.set(0, 0, -82);
  root.add(gateway);

  // Landmark objective anchors.
  const venueRing = objectiveRing(5.5);
  venueRing.position.set(DISTRICT_TRIGGERS.venue.x, 0, DISTRICT_TRIGGERS.venue.z);
  root.add(venueRing);
  const boothRing = objectiveRing(1.6);
  boothRing.position.set(DISTRICT_TRIGGERS.booth.x, 0, DISTRICT_TRIGGERS.booth.z);
  root.add(boothRing);

  // A few parked extras in the lot for scale.
  [[30, -132, 0], [46, -132, 0]].forEach(([x, z, heading]) => root.add(parkedCar({ x, z, heading, color: '#3a3f47' })));

  // Static props account for most of Midtown's draw calls; batch them after
  // everything is placed. Roads, signal lenses and the objective rings stay
  // separate because the runtime mutates them. A signal's pole, arm and housing
  // are static even though its lenses are repainted every phase.
  const signalLenses = signalHeads.flatMap((head) =>
    head.children.filter((child) => child.geometry?.type === 'CircleGeometry'),
  );
  mergeStaticProps(root, {
    skip: [venueRing, boothRing, ...signalLenses],
    skipMaterials: new Set(roads),
  });

  return {
    root,
    colliders: districtColliders(),
    roads,
    npcs: DISTRICT_NPCS,
    landmarks: DISTRICT_LANDMARKS,
    rings: { venue: venueRing, booth: boothRing },
    spawn: DISTRICT_SPAWN,
    freeRoamSpawn: DISTRICT_FREE_ROAM_SPAWN,
    vanSpawn: DISTRICT_VAN_SPAWN,
    triggers: DISTRICT_TRIGGERS,
    bounds: DISTRICT_BOUNDS,
    traffic: {
      lanes: TRAFFIC_LANES,
      routes: PED_ROUTES,
      signals: signalHeads,
      intersections: INTERSECTIONS,
      density: Math.max(0.4, Math.min(1, density)),
    },
    map: buildDistrictMap(),
  };
}

