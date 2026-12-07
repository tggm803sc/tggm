/**
 * Residential realism on real ground.
 *
 * Each home in this module sits on an actual OSM house footprint, at the height
 * the terrain grid reports for that spot, and faces the street the street data
 * says is nearest. Around the real walls we add what a suburban lot has: a
 * gabled roof, a porch with posts, framed windows, a front door and path, a side
 * garage with a concrete drive running out toward the road, a mailbox, a fenced
 * front edge and a few trees.
 *
 * Nothing here invents a house that is not in the licensed data — the geometry
 * is dressing on a real footprint, and `homes` returns the source building id
 * for each one. All geometry is merged per material, so a whole neighbourhood is
 * around a dozen draw calls.
 *
 * Determinism matters: every random choice is seeded from the building id, so
 * the same dataset always produces the same street.
 */
import * as THREE from 'three';
import { buildingBounds, buildingCentre, buildingHeight, ringOf } from './dataset.js';

const QUALITY = {
  high: { homes: 18, trees: [2, 3], fence: true, windows: 4, chimney: true },
  balanced: { homes: 10, trees: [1, 2], fence: true, windows: 2, chimney: false },
  low: { homes: 5, trees: [1, 1], fence: false, windows: 1, chimney: false },
};

const HOUSE_KINDS = new Set(['house', 'yes', 'detached', 'residential', 'semidetached_house', 'bungalow', 'terrace']);

const PALETTE = {
  'siding-a': { color: '#cfc7b6', roughness: 0.9 },
  'siding-b': { color: '#b7bfc2', roughness: 0.9 },
  'siding-c': { color: '#d9cdb9', roughness: 0.9 },
  roof: { color: '#4a4039', roughness: 0.95 },
  trim: { color: '#f1eee5', roughness: 0.8 },
  glass: { color: '#22333f', roughness: 0.12, metalness: 0.35 },
  door: { color: '#6b3f2c', roughness: 0.7 },
  concrete: { color: '#b6b2a8', roughness: 0.95 },
  garage: { color: '#dad7ce', roughness: 0.75 },
  fence: { color: '#b6a686', roughness: 0.95 },
  brick: { color: '#8d5c48', roughness: 0.92 },
  metal: { color: '#6d757a', roughness: 0.45, metalness: 0.5 },
  foliage: { color: '#3e5934', roughness: 1 },
  trunk: { color: '#40332a', roughness: 1 },
};

/* ── deterministic randomness ──────────────────────────────────────────── */

function hashId(id) {
  let h = 2166136261;
  const text = String(id);
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rngFor(id) {
  let state = hashId(id) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── geometry accumulation ─────────────────────────────────────────────── */

function bucketFor(buckets, key) {
  if (!buckets.has(key)) buckets.set(key, { pos: [], nrm: [], idx: [] });
  return buckets.get(key);
}

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();

/** Copy a geometry into a material bucket through a matrix, normalising attributes. */
function absorb(buckets, key, geometry, matrix) {
  const bucket = bucketFor(buckets, key);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex();
  const base = bucket.pos.length / 3;
  _nm.getNormalMatrix(matrix);
  for (let i = 0; i < position.count; i++) {
    _v.fromBufferAttribute(position, i).applyMatrix4(matrix);
    bucket.pos.push(_v.x, _v.y, _v.z);
    if (normal) {
      _n.fromBufferAttribute(normal, i).applyMatrix3(_nm).normalize();
      bucket.nrm.push(_n.x, _n.y, _n.z);
    } else {
      bucket.nrm.push(0, 1, 0);
    }
  }
  if (index) for (let i = 0; i < index.count; i++) bucket.idx.push(base + index.getX(i));
  else for (let i = 0; i < position.count; i++) bucket.idx.push(base + i);
  geometry.dispose();
}

const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scaleOne = new THREE.Vector3(1, 1, 1);

/** Axis-aligned box, optionally rotated about Y. */
function addBox(buckets, key, { x, y, z, w, h, d, rotation = 0 }) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotation);
  _matrix.compose(_pos.set(x, y, z), _quat, _scaleOne);
  absorb(buckets, key, geometry, _matrix);
}

/** Single quad from four corners, wound a-b-c / b-d-c. */
function addQuad(buckets, key, a, b, c, d) {
  const bucket = bucketFor(buckets, key);
  const base = bucket.pos.length / 3;
  bucket.pos.push(...a, ...b, ...c, ...b, ...d, ...c);
  for (let i = 0; i < 6; i++) bucket.nrm.push(0, 1, 0);
  bucket.idx.push(base, base + 1, base + 2, base + 3, base + 4, base + 5);
}

function addTriangle(buckets, key, a, b, c) {
  const bucket = bucketFor(buckets, key);
  const base = bucket.pos.length / 3;
  bucket.pos.push(...a, ...b, ...c);
  for (let i = 0; i < 3; i++) bucket.nrm.push(0, 1, 0);
  bucket.idx.push(base, base + 1, base + 2);
}

/* ── street context ────────────────────────────────────────────────────── */

function nearestRoadPoint(data, x, z, maxRoads = 400) {
  let best = null;
  let bestDistance = Infinity;
  let scanned = 0;
  for (const road of data.roads) {
    if (scanned++ > maxRoads && best) break;
    const points = road.points;
    if (!points || points.length < 2) continue;
    const step = Math.max(1, Math.floor(points.length / 60));
    for (let i = 0; i < points.length; i += step) {
      const [px, pz] = points[i];
      const dx = px - x;
      const dz = pz - z;
      const distance = dx * dx + dz * dz;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { x: px, z: pz };
      }
    }
  }
  return best ? { ...best, distance: Math.sqrt(bestDistance) } : null;
}

/** The footprint edge that faces the roadway, with an outward normal. */
function frontEdge(ring, target) {
  let best = null;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 2) continue;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const distance = Math.hypot(target.x - mx, target.z - mz);
    if (!best || distance < best.distance) {
      let nx = -(bz - az) / len;
      let nz = (bx - ax) / len;
      // Point the normal away from the house, toward the street.
      if (nx * (target.x - mx) + nz * (target.z - mz) < 0) { nx = -nx; nz = -nz; }
      best = { mx, mz, nx, nz, ux: (bx - ax) / len, uz: (bz - az) / len, len, distance };
    }
  }
  return best;
}

/* ── the home ──────────────────────────────────────────────────────────── */

function buildHome(context, entry) {
  const { buckets, colliders, data, transform, toScene, heightAt, preset, counters } = context;
  const { building, centre } = entry;
  const ringLocal = ringOf(building);
  if (ringLocal.length < 3) return null;
  const random = rngFor(building.id);

  const height = Math.max(3.0, buildingHeight(building));

  // World-space bounds of the real footprint, and the lot's ground height.
  const bounds = buildingBounds(building);
  const a = toScene(bounds.minX, bounds.minZ);
  const b = toScene(bounds.maxX, bounds.maxZ);
  const box = {
    minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x),
    minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z),
  };
  const w = Math.max(3, box.maxX - box.minX);
  const d = Math.max(3, box.maxZ - box.minZ);
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;
  const groundY = heightAt ? heightAt(cx, cz) : 0;

  // Walls on the real footprint: same construction as the footprint renderer so
  // a home and a building on the same parcel never disagree about the outline.
  const origin = ringLocal[0];
  const shape = new THREE.Shape();
  ringLocal.forEach(([x, z], index) => {
    const px = x - origin[0];
    const pz = -(z - origin[1]);
    if (index === 0) shape.moveTo(px, pz);
    else shape.lineTo(px, pz);
  });
  shape.closePath();
  const walls = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 });
  walls.rotateX(-Math.PI / 2);
  const anchor = toScene(origin[0], origin[1]);
  walls.translate(anchor.x, groundY, anchor.z);
  const sidingKey = ['siding-a', 'siding-b', 'siding-c'][hashId(building.id) % 3];
  absorb(buckets, sidingKey, walls, _matrix.identity());

  const eaveY = groundY + height;

  // --- gabled roof -------------------------------------------------------
  const overhang = 0.55;
  const rise = Math.min(w, d) * 0.2 + 0.9;
  const ridgeY = eaveY + rise;
  const x0 = box.minX - overhang;
  const x1 = box.maxX + overhang;
  const z0 = box.minZ - overhang;
  const z1 = box.maxZ + overhang;
  const ridgeAlongX = w >= d;
  if (ridgeAlongX) {
    const rz = cz;
    addQuad(buckets, 'roof', [x0, eaveY, z0], [x1, eaveY, z0], [x1, ridgeY, rz], [x0, ridgeY, rz]);
    addQuad(buckets, 'roof', [x1, eaveY, z1], [x0, eaveY, z1], [x0, ridgeY, rz], [x1, ridgeY, rz]);
    addTriangle(buckets, sidingKey, [box.minX, eaveY, z0], [box.minX, eaveY, z1], [box.minX, ridgeY, rz]);
    addTriangle(buckets, sidingKey, [box.maxX, eaveY, z1], [box.maxX, eaveY, z0], [box.maxX, ridgeY, rz]);
  } else {
    const rx = cx;
    addQuad(buckets, 'roof', [x0, eaveY, z0], [x0, eaveY, z1], [rx, ridgeY, z1], [rx, ridgeY, z0]);
    addQuad(buckets, 'roof', [x1, eaveY, z1], [x1, eaveY, z0], [rx, ridgeY, z0], [rx, ridgeY, z1]);
    addTriangle(buckets, sidingKey, [x0, eaveY, z0], [x1, eaveY, z0], [rx, ridgeY, z0]);
    addTriangle(buckets, sidingKey, [x1, eaveY, z1], [x0, eaveY, z1], [rx, ridgeY, z1]);
  }

  if (preset.chimney) {
    addBox(buckets, 'brick', {
      x: cx + (random() - 0.5) * w * 0.5, y: ridgeY - rise * 0.25, z: cz + (random() - 0.5) * d * 0.4,
      w: 0.75, h: rise * 0.9, d: 0.75,
    });
  }

  // --- street face -------------------------------------------------------
  const road = nearestRoadPoint(data, centre.x, centre.z);
  const front = road ? frontEdge(ringLocal, road) : null;
  const facing = front
    ? { x: front.mx, z: front.mz, nx: front.nx, nz: front.nz, ux: front.ux, uz: front.uz, len: front.len }
    : { x: cx, z: cz + d / 2, nx: 0, nz: 1, ux: 1, uz: 0, len: w };
  const frontScene = toScene(facing.x, facing.z);
  const rotation = Math.atan2(facing.nx, facing.nz);

  // Door and framed windows on the real street-facing wall.
  addBox(buckets, 'door', {
    x: frontScene.x + facing.nx * 0.06, y: groundY + 1.03, z: frontScene.z + facing.nz * 0.06,
    w: 1.02, h: 2.06, d: 0.14, rotation,
  });
  const windowCount = Math.min(preset.windows, Math.max(1, Math.round(facing.len / 3.2)));
  for (let i = 0; i < windowCount; i++) {
    const spread = facing.len * 0.62;
    const offset = windowCount === 1 ? 0 : (i / (windowCount - 1) - 0.5) * spread;
    const px = frontScene.x + facing.ux * offset + facing.nx * 0.05;
    const pz = frontScene.z + facing.uz * offset + facing.nz * 0.05;
    addBox(buckets, 'trim', { x: px, y: groundY + 1.65, z: pz, w: 1.34, h: 1.22, d: 0.1, rotation });
    addBox(buckets, 'glass', { x: px + facing.nx * 0.05, y: groundY + 1.65, z: pz + facing.nz * 0.05, w: 1.12, h: 1.0, d: 0.06, rotation });
    counters.windows += 2;
  }

  // --- porch -------------------------------------------------------------
  const porchWidth = Math.min(Math.max(3.4, facing.len * 0.7), 7.2);
  const porchDepth = 2.2;
  const porchX = frontScene.x + facing.nx * (porchDepth / 2);
  const porchZ = frontScene.z + facing.nz * (porchDepth / 2);
  addBox(buckets, 'concrete', {
    x: porchX, y: groundY + 0.16, z: porchZ,
    w: porchWidth, h: 0.16, d: porchDepth, rotation,
  });
  for (const side of [-1, 1]) {
    addBox(buckets, 'trim', {
      x: porchX + facing.ux * side * (porchWidth / 2 - 0.35),
      y: groundY + 1.25,
      z: porchZ + facing.uz * side * (porchWidth / 2 - 0.35),
      w: 0.16, h: 2.2, d: 0.16, rotation,
    });
  }
  // Porch roof, pitched away from the house wall.
  const porchRoofY = groundY + 2.55;
  addQuad(buckets, 'roof',
    [porchX - facing.ux * porchWidth / 2 - facing.nx * porchDepth / 2, porchRoofY - 0.16,
      porchZ - facing.uz * porchWidth / 2 - facing.nz * porchDepth / 2],
    [porchX + facing.ux * porchWidth / 2 - facing.nx * porchDepth / 2, porchRoofY - 0.16,
      porchZ + facing.uz * porchWidth / 2 - facing.nz * porchDepth / 2],
    [porchX + facing.ux * porchWidth / 2 + facing.nx * porchDepth / 2, porchRoofY + 0.22,
      porchZ + facing.uz * porchWidth / 2 + facing.nz * porchDepth / 2],
    [porchX - facing.ux * porchWidth / 2 + facing.nx * porchDepth / 2, porchRoofY + 0.22,
      porchZ - facing.uz * porchWidth / 2 + facing.nz * porchDepth / 2]);
  // Two steps down to the yard.
  for (let step = 0; step < 2; step++) {
    const reach = porchDepth / 2 + 0.5 + step * 0.42;
    addBox(buckets, 'concrete', {
      x: frontScene.x + facing.nx * reach, y: groundY + 0.12 - step * 0.1,
      z: frontScene.z + facing.nz * reach,
      w: 2.0, h: 0.14, d: 0.42, rotation,
    });
  }

  // --- garage and drive --------------------------------------------------
  const garageSide = hashId(building.id) % 2 === 0 ? 1 : -1;
  const garageW = 5.6;
  const garageD = 6.0;
  const garageX = cx + facing.ux * garageSide * (w / 2 + garageW / 2 - 0.4) - facing.nx * 0.6;
  const garageZ = cz + facing.uz * garageSide * (w / 2 + garageW / 2 - 0.4) - facing.nz * 0.6;
  const garageGround = heightAt ? heightAt(garageX, garageZ) : groundY;
  addBox(buckets, 'siding-b', { x: garageX, y: garageGround + 1.45, z: garageZ, w: garageW, h: 2.9, d: garageD, rotation });
  addQuad(buckets, 'roof',
    [garageX - garageW / 2 - 0.3, garageGround + 2.98, garageZ - garageD / 2 - 0.3],
    [garageX + garageW / 2 + 0.3, garageGround + 2.98, garageZ - garageD / 2 - 0.3],
    [garageX + garageW / 2 + 0.3, garageGround + 3.5, garageZ + garageD / 2 + 0.3],
    [garageX - garageW / 2 - 0.3, garageGround + 3.5, garageZ + garageD / 2 + 0.3]);
  // Garage door faces the drive, which runs out to the road.
  const driveTarget = road ? toScene(road.x, road.z) : { x: garageX + facing.nx * 10, z: garageZ + facing.nz * 10 };
  const dx = driveTarget.x - garageX;
  const dz = driveTarget.z - garageZ;
  const driveLength = Math.min(Math.max(4, Math.hypot(dx, dz)), 11);
  const driveRotation = Math.atan2(dx, dz);
  addBox(buckets, 'garage', {
    x: garageX + Math.sin(driveRotation) * (garageD / 2 + 0.04),
    y: garageGround + 1.32,
    z: garageZ + Math.cos(driveRotation) * (garageD / 2 + 0.04),
    w: 4.9, h: 2.35, d: 0.12, rotation: driveRotation,
  });
  addBox(buckets, 'concrete', {
    x: garageX + Math.sin(driveRotation) * (garageD / 2 + driveLength / 2),
    y: garageGround + 0.06,
    z: garageZ + Math.cos(driveRotation) * (garageD / 2 + driveLength / 2),
    w: 3.7, h: 0.12, d: driveLength, rotation: driveRotation,
  });
  counters.driveways += 1;

  // Front path from the steps to the drive, and a mailbox beside it.
  const pathLength = 4.2;
  addBox(buckets, 'concrete', {
    x: frontScene.x + facing.nx * (porchDepth + pathLength / 2),
    y: groundY + 0.05,
    z: frontScene.z + facing.nz * (porchDepth + pathLength / 2),
    w: 1.1, h: 0.1, d: pathLength, rotation,
  });
  const mailboxX = frontScene.x + facing.nx * (porchDepth + pathLength) + facing.ux * 1.5;
  const mailboxZ = frontScene.z + facing.nz * (porchDepth + pathLength) + facing.uz * 1.5;
  const mailboxGround = heightAt ? heightAt(mailboxX, mailboxZ) : groundY;
  addBox(buckets, 'trim', { x: mailboxX, y: mailboxGround + 0.55, z: mailboxZ, w: 0.12, h: 1.1, d: 0.12, rotation });
  addBox(buckets, 'metal', { x: mailboxX, y: mailboxGround + 1.12, z: mailboxZ, w: 0.28, h: 0.26, d: 0.52, rotation });

  // Fenced front edge, posts and two rails.
  if (preset.fence && facing.len > 4) {
    const fenceWidth = Math.min(facing.len * 1.25, 14);
    const fenceDistance = porchDepth + pathLength + 3.2;
    const steps = Math.max(2, Math.round(fenceWidth / 2.4));
    for (let i = 0; i <= steps; i++) {
      const offset = (i / steps - 0.5) * fenceWidth;
      const px = frontScene.x + facing.nx * fenceDistance + facing.ux * offset;
      const pz = frontScene.z + facing.nz * fenceDistance + facing.uz * offset;
      const y = heightAt ? heightAt(px, pz) : groundY;
      addBox(buckets, 'fence', { x: px, y: y + 0.55, z: pz, w: 0.12, h: 1.1, d: 0.12, rotation });
    }
    for (const railY of [0.45, 0.92]) {
      addBox(buckets, 'fence', {
        x: frontScene.x + facing.nx * fenceDistance,
        y: groundY + railY,
        z: frontScene.z + facing.nz * fenceDistance,
        w: fenceWidth, h: 0.1, d: 0.07, rotation,
      });
    }
    counters.fences += 1;
  }

  // --- trees -------------------------------------------------------------
  const treeCount = preset.trees[0] + Math.floor(random() * (preset.trees[1] - preset.trees[0] + 1));
  let planted = 0;
  const plantTree = (tx, tz) => {
    if (Math.hypot(tx - mailboxX, tz - mailboxZ) < 1.2) return false;
    const ty = heightAt ? heightAt(tx, tz) : groundY;
    const scale = 0.85 + random() * 0.5;
    addBox(buckets, 'trunk', { x: tx, y: ty + 1.4 * scale, z: tz, w: 0.28 * scale, h: 2.8 * scale, d: 0.28 * scale });
    const crown = new THREE.IcosahedronGeometry(1.9 * scale, 1);
    crown.scale(1, 1.15, 1);
    _matrix.makeTranslation(tx, ty + 3.5 * scale, tz);
    absorb(buckets, 'foliage', crown, _matrix);
    counters.trees += 1;
    planted += 1;
    return true;
  };
  for (let i = 0; i < treeCount; i++) {
    const lateral = (random() - 0.5) * (facing.len + 4);
    const depth = porchDepth + 3.5 + random() * 5;
    plantTree(frontScene.x + facing.nx * depth + facing.ux * lateral, frontScene.z + facing.nz * depth + facing.uz * lateral);
  }
  // Every lot gets a tree: a bare yard is the giveaway that a home is procedural.
  if (!planted) {
    const fallbackDepth = porchDepth + 5.5;
    plantTree(
      frontScene.x + facing.nx * fallbackDepth - facing.ux * (facing.len / 2 + 1.5),
      frontScene.z + facing.nz * fallbackDepth - facing.uz * (facing.len / 2 + 1.5),
    );
  }

  colliders.push({
    minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ,
    tag: 'house', maxY: eaveY,
  });
  colliders.push({
    minX: garageX - garageW / 2, maxX: garageX + garageW / 2,
    minZ: garageZ - garageD / 2, maxZ: garageZ + garageD / 2,
    tag: 'garage', maxY: garageGround + 2.9,
  });

  return {
    id: building.id,
    x: cx,
    z: cz,
    groundY,
    height,
    frontWidth: facing.len,
    roadDistance: road ? road.distance : null,
  };
}

/**
 * @param data    validated dataset (see dataset.js)
 * @param options.transform  {x,z,scale,rotation} scene placement for the whole place
 * @param options.quality    'high' | 'balanced' | 'low'
 * @param options.radius     metres from `centre` to consider, in dataset space
 * @param options.heightAt   scene-space ground sampler; defaults to flat 0
 * @param options.centre     {x,z} in dataset space, default origin
 * @param options.homes      explicit home count, overrides the quality preset
 */
export function buildResidential(data, {
  transform = {},
  quality = 'balanced',
  radius = 320,
  heightAt = null,
  centre = { x: 0, z: 0 },
  homes = null,
} = {}) {
  const preset = QUALITY[quality] || QUALITY.balanced;
  const limit = Number.isInteger(homes) && homes > 0 ? homes : preset.homes;
  const scale = transform.scale ?? 1;
  const cos = Math.cos(transform.rotation ?? 0);
  const sin = Math.sin(transform.rotation ?? 0);
  const toScene = (x, z) => ({
    x: (transform.x ?? 0) + x * scale * cos - z * scale * sin,
    z: (transform.z ?? 0) + x * scale * sin + z * scale * cos,
  });

  const candidates = [];
  for (const building of data.buildings) {
    if (!HOUSE_KINDS.has(String(building.kind))) continue;
    // A parcel is a home, not a strip mall: OSM leaves most US buildings as
    // `yes`, so an area cap is what separates a bungalow from a shopping centre.
    if ((building.area || 0) > 700) continue;
    const centreOf = buildingCentre(building);
    const distance = Math.hypot(centreOf.x - centre.x, centreOf.z - centre.z);
    if (distance > radius) continue;
    candidates.push({ building, centre: centreOf, distance });
  }
  candidates.sort((a, b) => a.distance - b.distance || String(a.building.id).localeCompare(String(b.building.id)));

  const buckets = new Map();
  const colliders = [];
  const counters = { windows: 0, driveways: 0, fences: 0, trees: 0 };
  const context = { buckets, colliders, data, transform, toScene, heightAt, preset, counters };
  const built = [];

  for (const entry of candidates.slice(0, limit)) {
    const home = buildHome(context, entry);
    if (home) built.push(home);
  }

  const group = new THREE.Group();
  group.name = 'geo-residential';
  const materials = [];
  const geometries = [];
  let triangles = 0;
  for (const [key, bucket] of buckets) {
    if (!bucket.idx.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.nrm, 3));
    geometry.setIndex(bucket.idx);
    geometry.computeBoundingSphere();
    const spec = PALETTE[key] || PALETTE.trim;
    const material = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: spec.roughness ?? 0.85,
      metalness: spec.metalness ?? 0.05,
      side: key === 'roof' ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `residential:${key}`;
    mesh.castShadow = quality !== 'low';
    mesh.receiveShadow = true;
    group.add(mesh);
    materials.push(material);
    geometries.push(geometry);
    triangles += bucket.idx.length / 3;
  }

  return {
    group,
    colliders,
    homes: built,
    stats: {
      draws: geometries.length,
      triangles: Math.round(triangles),
      homes: built.length,
      considered: candidates.length,
      fences: counters.fences,
      trees: counters.trees,
      driveways: counters.driveways,
      windows: counters.windows,
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      group.clear();
    },
  };
}
