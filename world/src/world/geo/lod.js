/**
 * Performance control for the real-geography layer.
 *
 * Everything here measures the scene that actually exists — triangle counts come
 * from real geometry attributes, draw calls from meshes that are actually
 * visible, and the adaptive profile is driven by real frame times. Nothing is a
 * budget estimate dressed up as a measurement.
 *
 * Pure three.js: no DOM, no renderer, so it can be unit-tested in node.
 */
import * as THREE from 'three';

/* ── Scene arithmetic ──────────────────────────────────────────────────── */

function trianglesOf(mesh) {
  const geometry = mesh.geometry;
  if (!geometry) return 0;
  const count = geometry.index
    ? geometry.index.count / 3
    : (geometry.attributes?.position?.count || 0) / 3;
  const instances = mesh.isInstancedMesh ? Math.max(1, mesh.count) : 1;
  return Math.round(count * instances);
}

function isDrawn(object) {
  let node = object;
  while (node) {
    if (node.visible === false) return false;
    node = node.parent;
  }
  return true;
}

function materialsOf(object) {
  const material = object.material;
  if (!material) return [];
  return Array.isArray(material) ? material : [material];
}

function texturesOf(material) {
  const list = [];
  for (const value of Object.values(material)) {
    if (value && value.isTexture) list.push(value);
  }
  return list;
}

/** Real counts for a scene graph: what would be drawn if it were rendered now. */
export function summariseScene(root) {
  const meshes = { total: 0, visible: 0, instanced: 0 };
  const materials = new Set();
  const textures = new Set();
  let triangles = 0;
  let draws = 0;
  let lights = 0;
  let programmes = new Set();

  root.traverse(object => {
    if (object.isLight) { lights += 1; return; }
    if (!object.isMesh && !object.isPoints && !object.isLine && !object.isSprite) return;
    meshes.total += 1;
    if (!isDrawn(object)) return;
    meshes.visible += 1;
    if (object.isInstancedMesh) meshes.instanced += 1;
    draws += 1;
    triangles += trianglesOf(object);
    for (const material of materialsOf(object)) {
      materials.add(material);
      if (material.uuid) programmes.add(material.type);
      for (const texture of texturesOf(material)) textures.add(texture);
    }
  });

  return {
    meshes: meshes.visible,
    meshesTotal: meshes.total,
    instancedMeshes: meshes.instanced,
    draws,
    triangles,
    materials: materials.size,
    textures: textures.size,
    // Distinct material types, not compiled GL programs: a rough proxy for shader variety.
    materialTypes: [...programmes].sort(),
    lights,
  };
}

/* ── Distance LOD ──────────────────────────────────────────────────────── */

function worldSphere(object, cached) {
  if (cached) return cached;
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) return new THREE.Sphere(new THREE.Vector3(), 0);
  return box.getBoundingSphere(new THREE.Sphere());
}

/**
 * Toggle tiers of detail by camera distance and frustum.
 *
 * tiers: [{group|object, maxDistance?, minDistance?, name?}]
 * A tier is drawn while the camera is between its minDistance and maxDistance
 * and its bounding sphere is inside the camera frustum.
 */
export function createDistanceLod({
  root,
  tiers = [],
  distances = [],
  camera = null,
  frustumCull = true,
  refresh = false,
} = {}) {
  const entries = tiers.map((tier, index) => {
    const object = tier.object || tier.group;
    if (!object) throw new Error(`LOD tier ${index} has no object`);
    const maxDistance = tier.maxDistance ?? distances[index] ?? distances.at(-1) ?? Infinity;
    const minDistance = tier.minDistance ?? 0;
    const sphere = worldSphere(object);
    return { object, maxDistance, minDistance, name: tier.name || object.name || `tier-${index}`, sphere, frustumVisible: true };
  });

  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  let lastCamera = camera;

  function update(nextCamera) {
    const cam = nextCamera || lastCamera;
    lastCamera = cam;
    if (!cam) return { visible: entries.map(e => e.name) };
    const hasFrustum = frustumCull && cam.projectionMatrix && cam.matrixWorldInverse;
    if (hasFrustum) {
      matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      frustum.setFromProjectionMatrix(matrix);
    }
    const visible = [];
    for (const entry of entries) {
      // Dynamic tiers (a streaming tile that moved) need a fresh sphere.
      if (refresh) entry.sphere = worldSphere(entry.object);
      const position = entry.object.getWorldPosition(new THREE.Vector3());
      const distance = cam.position ? cam.position.distanceTo(position) : 0;
      const inRange = distance >= entry.minDistance && distance <= entry.maxDistance + entry.sphere.radius;
      entry.frustumVisible = hasFrustum
        ? frustum.intersectsSphere(entry.sphere)
        : true;
      entry.distance = distance;
      entry.object.visible = Boolean(inRange && entry.frustumVisible);
      if (entry.object.visible) visible.push(entry.name);
    }
    return { visible };
  }

  if (camera) update(camera);

  return {
    update,
    stats() {
      return {
        ...summariseScene(root || { traverse: () => {} }),
        tiers: entries.map(entry => ({
          name: entry.name,
          visible: entry.object.visible !== false,
          distance: entry.distance != null ? Math.round(entry.distance * 10) / 10 : null,
          maxDistance: entry.maxDistance,
        })),
      };
    },
    dispose() {
      for (const entry of entries) entry.object.visible = true;
      entries.length = 0;
    },
  };
}

/**
 * Hide whole detail groups past a distance, by name prefix.
 * `cullByDistance(root, {camera, maxDistance: 250, tag: 'streets:'})`.
 */
export function cullByDistance(root, { camera, maxDistance = 300, tag = '' } = {}) {
  const target = camera?.position;
  const hidden = [];
  const shown = [];
  root.traverse(object => {
    if (!object.isMesh && !object.isPoints && !object.isLine) return;
    if (tag && !String(object.name || '').startsWith(tag)) return;
    const position = object.getWorldPosition(new THREE.Vector3());
    const distance = target ? target.distanceTo(position) : 0;
    const draw = distance <= maxDistance;
    object.visible = draw;
    (draw ? shown : hidden).push(object.name || object.uuid);
  });
  return {
    shown,
    hidden,
    draws: shown.length,
    triangles: root.traverse ? summariseScene(root).triangles : 0,
  };
}

const DETAIL_RANK = [
  [/glazing|markings|kerb|rail|window|surround|sill|lintel|trim/i, 0],
  [/grass|shrub|tree|vegetation|ripple|splash|planter|mailbox|fence/i, 1],
  [/sidewalk|prop|detail|decor|light|sign/i, 2],
];

function detailRank(name) {
  for (const [pattern, rank] of DETAIL_RANK) {
    if (pattern.test(name)) return rank;
  }
  return 3;
}

/**
 * Hide the least important detail until the scene fits a triangle/draw budget.
 * Returns the counts that remain, so a caller can log what it actually achieved.
 */
export function enforceBudget(root, { maxTriangles = Infinity, maxDraws = Infinity } = {}) {
  const meshes = [];
  root.traverse(object => {
    if (object.isMesh && isDrawn(object)) meshes.push(object);
  });
  let totals = summariseScene(root);
  const hidden = [];
  const candidates = meshes
    .map(mesh => ({ mesh, triangles: trianglesOf(mesh), rank: detailRank(mesh.name || '') }))
    // Lowest detail rank first; within a rank, the biggest cost first.
    .sort((a, b) => a.rank - b.rank || b.triangles - a.triangles);

  for (const candidate of candidates) {
    if (totals.triangles <= maxTriangles && totals.draws <= maxDraws) break;
    // Never strip the scene bare: something has to remain to be rendered.
    if (totals.draws <= 1) break;
    candidate.mesh.visible = false;
    hidden.push(candidate.mesh.name || candidate.mesh.uuid);
    totals = summariseScene(root);
  }

  return { draws: totals.draws, triangles: totals.triangles, hidden, materialTypes: totals.materialTypes };
}

/* ── Adaptive quality ──────────────────────────────────────────────────── */

export const QUALITY_LEVELS = Object.freeze(['low', 'balanced', 'high']);

/**
 * Rolling-mean frame-time governor with hysteresis.
 *
 * It steps down when the mean frame is meaningfully over target and steps up
 * only when it is comfortably under, and it refuses to change level again until
 * `dwell` frames have passed since the last change. Without that dwell a single
 * hitch walks the profile up and down every frame.
 */
export function createAdaptiveQuality({
  targetFrameMs = 16.7,
  onLevel = null,
  window = 30,
  dwell = 45,
  downAt = 1.3,
  upAt = 0.78,
  start = 'high',
} = {}) {
  const samples = [];
  let index = Math.max(0, QUALITY_LEVELS.indexOf(start));
  let sinceChange = 0;
  let changes = 0;

  function mean() {
    if (!samples.length) return 0;
    return samples.reduce((sum, value) => sum + value, 0) / samples.length;
  }

  function push(frameMs) {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return QUALITY_LEVELS[index];
    samples.push(frameMs);
    if (samples.length > window) samples.shift();
    sinceChange += 1;
    if (sinceChange < dwell || samples.length < Math.min(window, dwell)) return QUALITY_LEVELS[index];

    const average = mean();
    let next = index;
    if (average > targetFrameMs * downAt && index > 0) next = index - 1;
    else if (average < targetFrameMs * upAt && index < QUALITY_LEVELS.length - 1) next = index + 1;

    if (next !== index) {
      index = next;
      sinceChange = 0;
      changes += 1;
      // The new level is judged from fresh frames, not the ones that caused the move.
      samples.length = 0;
      onLevel?.(QUALITY_LEVELS[index], { mean: average, frame: frameMs });
    }
    return QUALITY_LEVELS[index];
  }

  return {
    push,
    get level() { return QUALITY_LEVELS[index]; },
    get mean() { return Math.round(mean() * 100) / 100; },
    get changes() { return changes; },
    stats() {
      return {
        level: QUALITY_LEVELS[index],
        meanMs: Math.round(mean() * 100) / 100,
        targetFrameMs,
        changes,
        samples: samples.length,
      };
    },
    reset() {
      samples.length = 0;
      index = Math.max(0, QUALITY_LEVELS.indexOf(start));
      sinceChange = 0;
      changes = 0;
    },
  };
}

/* ── Device profiles ───────────────────────────────────────────────────── */

/**
 * The two targets this build is tuned for: an RTX 4060 desktop and a mid-range
 * Android phone. Numbers are budgets, not measurements; `measure-gpu.mjs` is
 * where real frame times come from.
 */
export const DEVICE_PROFILES = Object.freeze({
  'rtx-4060': Object.freeze({
    label: 'Desktop · RTX 4060',
    pixelRatio: 1.5,
    targetFrameMs: 16.7,
    maxTriangles: 2_400_000,
    maxDraws: 420,
    shadows: 2048,
    lodDistances: [140, 420, 1200],
  }),
  android: Object.freeze({
    label: 'Android · mid-range',
    pixelRatio: 1,
    targetFrameMs: 33.3,
    maxTriangles: 480_000,
    maxDraws: 150,
    shadows: 1024,
    lodDistances: [70, 200, 520],
  }),
});

export function deviceProfile(name) {
  const profile = DEVICE_PROFILES[name];
  if (!profile) throw new RangeError(`Unknown device profile: ${name}`);
  return profile;
}
