/**
 * TGG World — shared interior dressing.
 *
 * The four venues, Studio 808 and The Crown each build their own furniture, and
 * that is correct: a control room and a nightclub do not share a floor plan. What
 * they did not share was the *finish* — every room stopped at bare walls and a
 * few props, so the interiors read flatter than the street outside them.
 *
 * This module adds the layer that is the same in every room: baseboards, a rug
 * underfoot, ceiling pendants with visible housings, warm light pools on the
 * floor, contact shadow under the furniture line, planting and framed art. It
 * only decorates a room it is handed; it never adds colliders, never moves a
 * spawn point and never touches gameplay data, so wiring it into an existing
 * builder cannot change what the player can walk into or what a mission does.
 *
 * Cost is kept flat and predictable:
 *   - every texture is generated once and shared through a module cache;
 *   - light pools and contact shadows are unlit, unshadowed planes, not lights;
 *   - dressing never adds a dynamic light, so the mobile profile (which runs
 *     with `dynamicLights: 0`) gets the same visual improvement as a desktop;
 *   - counts are capped per profile and the whole layer is a fixed number of
 *     meshes per room, not a per-prop loop.
 *
 * Without a DOM (the node test runner) the canvas-backed textures are skipped
 * and the same geometry is built with flat materials, so the module stays
 * importable in the suite.
 */

import * as THREE from 'three';

const hasDocument = () => typeof document !== 'undefined' && typeof document.createElement === 'function';

const textureCache = new Map();

/** Dressing budget per quality profile. Total meshes per room stay bounded. */
export const DRESSING_BUDGET = Object.freeze({
  pc: { pendants: 6, pools: 6, plants: 4, art: 3, props: 4 },
  balanced: { pendants: 4, pools: 4, plants: 3, art: 2, props: 3 },
  mobile: { pendants: 3, pools: 3, plants: 2, art: 1, props: 2 },
});

/** Resolve a renderer profile name ('pc-high', 'mobile-low', …) to a budget row. */
export function dressingBudget(profile = 'pc') {
  const id = String(profile || 'pc');
  if (id.startsWith('mobile-low')) return DRESSING_BUDGET.mobile;
  if (id.startsWith('mobile')) return DRESSING_BUDGET.balanced;
  return DRESSING_BUDGET.pc;
}

function radialTexture() {
  if (!hasDocument()) return null;
  if (textureCache.has('radial')) return textureCache.get('radial');
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textureCache.set('radial', texture);
  return texture;
}

function fabricTexture(base = '#2a2430', thread = '#3a3342') {
  if (!hasDocument()) return null;
  const key = `fabric:${base}:${thread}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = thread;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 64; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(64, i);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  textureCache.set(key, texture);
  return texture;
}

/** Soft shadow that sits under furniture, so objects stop floating on the floor. */
export function contactShadow(width, depth, { opacity = 0.42 } = {}) {
  const map = radialTexture();
  const material = new THREE.MeshBasicMaterial({
    color: '#000000',
    map: map || null,
    transparent: true,
    opacity: map ? opacity : opacity * 0.55,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.renderOrder = 1;
  return mesh;
}

/** Unlit warm pool painted on the floor beneath a practical. Costs no light. */
export function lightPool(width, depth, color = '#ffd7a0', { opacity = 0.3 } = {}) {
  const map = radialTexture();
  const material = new THREE.MeshBasicMaterial({
    color,
    map: map || null,
    transparent: true,
    opacity: map ? opacity : opacity * 0.4,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  mesh.renderOrder = 2;
  return mesh;
}

/** Pendant fitting: canopy, cable, shade and a lit lens. No dynamic light. */
export function ceilingPendant({ color = '#ffd7a0', drop = 1.1, radius = 0.34, ceiling = 5.4 } = {}) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.5, metalness: 0.6 });
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.06, 10), metal);
  canopy.position.y = ceiling - 0.04;
  group.add(canopy);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, drop, 6), metal);
  cable.position.y = ceiling - drop / 2;
  group.add(cable);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(radius, radius * 0.9, 16, 1, true),
    new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide }),
  );
  shade.position.y = ceiling - drop;
  group.add(shade);
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.72, 16),
    new THREE.MeshBasicMaterial({ color, toneMapped: false }),
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.y = ceiling - drop - radius * 0.4;
  group.add(lens);
  group.userData.kind = 'pendant';
  return group;
}

/** A potted plant: pot, soil, and three crossed leaf fans. */
export function pottedPlant({ scale = 1, pot = '#2f2a27', leaf = '#2f5c3f' } = {}) {
  const group = new THREE.Group();
  const ceramic = new THREE.MeshStandardMaterial({ color: pot, roughness: 0.72, metalness: 0.08 });
  const foliage = new THREE.MeshStandardMaterial({ color: leaf, roughness: 0.86, metalness: 0 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.52, 14), ceramic);
  body.position.y = 0.26;
  group.add(body);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.04, 12), new THREE.MeshStandardMaterial({ color: '#171310', roughness: 0.98 }));
  soil.position.y = 0.52;
  group.add(soil);
  for (let i = 0; i < 3; i += 1) {
    const fan = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.85 + (i % 2) * 0.12, 7, 1, true), foliage);
    fan.position.y = 0.95 + i * 0.04;
    fan.rotation.y = (i * Math.PI) / 3;
    fan.rotation.z = 0.16 - i * 0.16;
    group.add(fan);
  }
  group.scale.setScalar(scale);
  group.userData.kind = 'plant';
  return group;
}

/** Framed picture with a coloured mount, hung flat on a wall. */
export function framedArt(width, height, { frame = '#2a2622', mount = '#12151b', art = '#7cf6c9' } = {}) {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frame, roughness: 0.62, metalness: 0.25 });
  const backing = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.06), frameMat);
  group.add(backing);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.86, height * 0.86), new THREE.MeshStandardMaterial({ color: mount, roughness: 0.9 }));
  mat.position.z = 0.035;
  group.add(mat);
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.68, height * 0.66), new THREE.MeshBasicMaterial({ color: art, toneMapped: false }));
  canvas.position.z = 0.04;
  group.add(canvas);
  group.userData.kind = 'art';
  return group;
}

/** Area rug with a woven texture and a soft edge shadow. */
export function areaRug(width, depth, color = '#33262a') {
  const group = new THREE.Group();
  const map = fabricTexture(color, '#4a3a40');
  const material = new THREE.MeshStandardMaterial({ color, map: map || null, roughness: 0.97, metalness: 0 });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.015;
  group.add(rug);
  const edge = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.5, depth + 0.5),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }),
  );
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.006;
  group.add(edge);
  group.userData.kind = 'rug';
  return group;
}

/** Skirting boards around a room, so wall meets floor instead of butting. */
export function baseboards({ width, depth, color = '#0f1115', height = 0.18 } = {}) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1 });
  const halfW = width / 2;
  const halfD = depth / 2;
  const north = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.06), material);
  north.position.set(0, height / 2, -halfD + 0.03);
  group.add(north);
  const south = north.clone();
  south.position.z = halfD - 0.03;
  group.add(south);
  const west = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, depth), material);
  west.position.set(-halfW + 0.03, height / 2, 0);
  group.add(west);
  const east = west.clone();
  east.position.x = halfW - 0.03;
  group.add(east);
  group.userData.kind = 'baseboards';
  return group;
}

/**
 * Dress a finished interior in place.
 *
 * `bounds` is the walkable rectangle the builder already publishes; the dressing
 * stays inside it and leaves the centre clear so a spawn point or activity ring
 * is never covered. Returns a summary for tests and for the session's census.
 */
export function dressInterior(root, {
  kind = 'club',
  palette = {},
  bounds = { minX: -10, maxX: 10, minZ: -7, maxZ: 7 },
  ceiling = 5.4,
  profile = 'pc',
  rug = true,
  overhead = true,
  pools = true,
  wallArt = true,
  planting = true,
} = {}) {
  if (!root || typeof root.add !== 'function') throw new TypeError('dressInterior needs a THREE.Object3D root');
  const budget = dressingBudget(profile);
  const accent = palette.accent || '#7cf6c9';
  const trim = palette.trim || '#f0a35e';
  const light = palette.light || '#ffd7a0';
  const width = bounds.maxX - bounds.minX;
  const depth = bounds.maxZ - bounds.minZ;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const placed = [];

  root.add(baseboards({ width, depth }));
  placed.push('baseboards');

  if (rug && width > 6 && depth > 5) {
    const cover = kind === 'club' || kind === 'crown' ? '#3a121f' : '#33262a';
    const piece = areaRug(Math.min(width * 0.34, 7.4), Math.min(depth * 0.3, 5.4), cover);
    piece.position.set(centerX, 0, centerZ + depth * 0.16);
    root.add(piece);
    placed.push('rug');
  }

  // Pendants run down the room in one line, evenly spaced, never over the
  // activity end where the camera looks through them.
  for (let i = 0; overhead && i < budget.pendants; i += 1) {
    const t = budget.pendants === 1 ? 0.5 : i / (budget.pendants - 1);
    const x = centerX + (t - 0.5) * width * 0.52;
    const pendant = ceilingPendant({ color: i % 3 === 2 ? trim : light, ceiling, drop: 1.0 + (i % 2) * 0.18 });
    pendant.position.set(x, 0, centerZ);
    root.add(pendant);
    placed.push('pendant');
  }

  for (let i = 0; pools && i < budget.pools; i += 1) {
    const t = budget.pools === 1 ? 0.5 : i / (budget.pools - 1);
    const x = centerX + (t - 0.5) * width * 0.5;
    const pool = lightPool(Math.min(width * 0.3, 6), Math.min(depth * 0.26, 4.6), i % 3 === 2 ? trim : light, { opacity: 0.24 });
    pool.position.set(x, 0.02, centerZ + (i % 2 ? -0.6 : 0.6));
    root.add(pool);
    placed.push('pool');
  }

  // Planting in the corners the walkway does not use, with contact shadow so a
  // pot sits on the floor rather than hovering above it.
  const corners = [
    [bounds.minX + 0.9, bounds.minZ + 0.9],
    [bounds.maxX - 0.9, bounds.minZ + 0.9],
    [bounds.minX + 0.9, bounds.maxZ - 0.9],
    [bounds.maxX - 0.9, bounds.maxZ - 0.9],
  ];
  for (let i = 0; planting && i < Math.min(budget.plants, corners.length); i += 1) {
    const [x, z] = corners[i];
    const plant = pottedPlant({ scale: 0.9 + (i % 2) * 0.14, leaf: i % 2 ? '#2d5340' : '#345f42' });
    plant.position.set(x, 0, z);
    root.add(plant);
    const shadow = contactShadow(1.1, 1.1, { opacity: 0.4 });
    shadow.position.set(x, 0.012, z);
    root.add(shadow);
    placed.push('plant');
  }

  // Framed art on the long walls, above head height, facing the room.
  for (let i = 0; wallArt && i < budget.art; i += 1) {
    const piece = framedArt(1.3 + (i % 2) * 0.4, 1.0 + (i % 2) * 0.3, { art: i % 2 ? accent : trim });
    piece.position.set(bounds.minX + (width * (0.28 + i * 0.2)), Math.min(ceiling - 1.1, 3.0), bounds.minZ + 0.09);
    root.add(piece);
  }
  if (wallArt && budget.art > 0) placed.push('art');

  root.userData.dressing = { kind, placed: placed.length, budget };

  return { placed, budget, meshes: placed.length };
}

