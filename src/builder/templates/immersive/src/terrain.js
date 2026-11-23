/**
 * __PROJECT_NAME__ — deterministic terrain core.
 *
 * Pure heightfield maths: the browser mesh, placement, spawning, collision and
 * unit tests all read the same seed, preset and size. No Three.js or DOM
 * dependency.
 *
 * Two layers exist on purpose:
 * - heightAt() is the analytic heightfield used to build the render grid.
 * - sampleTerrainSurface() reads the triangles that grid actually draws, so
 *   anything resting on the world (placements, spawn, props, collision) uses
 *   the visible surface instead of a nearby approximation.
 */
export const TERRAIN_PRESETS = Object.freeze({
  'rolling-hills': { label: 'Rolling hills', color: '#31573e', height: 6 },
  valley: { label: 'Valley basin', color: '#3b5137', height: 8 },
  'city-basin': { label: 'City basin', color: '#343c42', height: 5 },
  flat: { label: 'Flat pad', color: '#232b2e', height: 0 },
});

/**
 * Sculpt strokes are stored in the world document and replayed over the
 * analytic heightfield, so the terrain stays deterministic: the same preset,
 * seed and stroke list always produce the same surface.
 */
export const SCULPT_VERSION = 1;
export const SCULPT_BRUSHES = Object.freeze(['raise', 'lower', 'smooth']);
export const SCULPT_MIN_RADIUS = 1;
export const SCULPT_MAX_RADIUS = 40;
export const SCULPT_MAX_STROKES = 120;
export const SCULPT_MAX_DABS = 128;
export const SCULPT_HEIGHT_LIMIT = 60;
const SCULPT_DAB_METRES = 2;

const TAU = Math.PI * 2;
const DEFAULT_SEED = 7;

const numeric = (value, fallback) => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, numeric(value, min)));

/**
 * Accepts a world document, a `world.terrain` block or a bare settings object.
 * The seed resolves from the terrain block first, then the world seed, so a
 * terrain block carrying its own seed is always authoritative.
 */
function terrainSource(input) {
  const source = input && typeof input === 'object' ? input : {};
  const terrain = source.terrain && typeof source.terrain === 'object' ? source.terrain : source;
  return { store: source, terrain };
}

export function terrainSettings(input = {}) {
  const { store, terrain } = terrainSource(input);
  return {
    preset: TERRAIN_PRESETS[terrain.preset] ? terrain.preset : 'rolling-hills',
    seed: Math.max(0, Math.round(numeric(terrain.seed ?? store.seed, DEFAULT_SEED))),
    size: clamp(terrain.size, 20, 300),
    segments: Math.round(clamp(terrain.segments, 16, 128)),
    height: clamp(terrain.height, 0, 40),
  };
}

function phases(seed) {
  const offset = Math.max(0, Math.round(Number(seed) || 0)) * 0.017;
  return { a: offset, b: offset * 1.73, c: offset * 0.61 };
}

function wave(x, z, size, seed) {
  const { a, b, c } = phases(seed);
  const u = (x / Math.max(1, size)) * TAU;
  const v = (z / Math.max(1, size)) * TAU;
  return (
    Math.sin(u * 1.2 + a) * 0.34 +
    Math.cos(v * 1.65 - b) * 0.3 +
    Math.sin((u + v) * 0.82 + c) * 0.22 +
    Math.cos((u - v) * 2.1 + a * 0.5) * 0.14
  );
}

/**
 * Analytic height in metres before sculpting. Terrain grid vertices are
 * generated with this function; prefer heightAt or sampleTerrainSurface for
 * anything that must sit on the rendered (and possibly sculpted) mesh.
 */
function baseHeightAt(settings, x = 0, z = 0) {
  if (settings.preset === 'flat' || settings.height === 0) return 0;
  const half = settings.size / 2;
  const px = clamp(x, -half, half);
  const pz = clamp(z, -half, half);
  const edge = Math.max(Math.abs(px), Math.abs(pz)) / Math.max(1, half);
  const base = wave(px, pz, settings.size, settings.seed);
  if (settings.preset === 'valley') {
    const bowl = Math.min(1, Math.hypot(px, pz) / Math.max(1, half * 0.78));
    return Math.max(0, settings.height * (0.08 + bowl * bowl * 0.82 + base * 0.08));
  }
  if (settings.preset === 'city-basin') {
    return Math.max(0, settings.height * (0.06 + Math.pow(edge, 2) * 0.78 + base * 0.08));
  }
  return Math.max(0, settings.height * (0.5 + base * 0.42));
}

/* --------------------------------------------------------------- sculpt --- */

const sculptCache = new WeakMap();

function sculptOf(input) {
  const { terrain } = terrainSource(input);
  return terrain.sculpt && typeof terrain.sculpt === 'object' && Array.isArray(terrain.sculpt.strokes) ? terrain.sculpt : null;
}

function smoothstep(weight) {
  const t = Math.min(1, Math.max(0, weight));
  return t * t * (3 - 2 * t);
}

function applySculptStroke(heights, settings, stroke) {
  const row = settings.segments + 1;
  const half = settings.size / 2;
  const cell = settings.size / Math.max(1, settings.segments);
  const brush = SCULPT_BRUSHES.includes(stroke?.brush) ? stroke.brush : 'raise';
  const radius = clamp(stroke?.radius, SCULPT_MIN_RADIUS, SCULPT_MAX_RADIUS);
  const strength = clamp(stroke?.strength, 0.05, 1);
  for (const dab of Array.isArray(stroke?.dabs) ? stroke.dabs : []) {
    const cx = numeric(dab?.x, 0);
    const cz = numeric(dab?.z, 0);
    if (Math.abs(cx) > half || Math.abs(cz) > half) continue;
    const minIx = Math.max(0, Math.ceil((cx - radius + half) / cell));
    const maxIx = Math.min(settings.segments, Math.floor((cx + radius + half) / cell));
    const minIz = Math.max(0, Math.ceil((cz - radius + half) / cell));
    const maxIz = Math.min(settings.segments, Math.floor((cz + radius + half) / cell));
    if (minIx > maxIx || minIz > maxIz) continue;
    // Smooth reads its neighbours from a snapshot so one dab is symmetric and
    // does not depend on vertex iteration order.
    const before = brush === 'smooth' ? heights.slice() : null;
    for (let iz = minIz; iz <= maxIz; iz += 1) {
      const vz = -half + iz * cell;
      for (let ix = minIx; ix <= maxIx; ix += 1) {
        const vx = -half + ix * cell;
        const distance = Math.hypot(vx - cx, vz - cz);
        if (distance > radius) continue;
        const weight = smoothstep(1 - distance / radius);
        const index = iz * row + ix;
        if (brush === 'raise') {
          heights[index] += strength * SCULPT_DAB_METRES * weight;
        } else if (brush === 'lower') {
          heights[index] -= strength * SCULPT_DAB_METRES * weight;
        } else {
          const left = before[iz * row + Math.max(0, ix - 1)];
          const right = before[iz * row + Math.min(settings.segments, ix + 1)];
          const up = before[Math.max(0, iz - 1) * row + ix];
          const down = before[Math.min(settings.segments, iz + 1) * row + ix];
          const average = (left + right + up + down) / 4;
          heights[index] += (average - before[index]) * strength * weight;
        }
      }
    }
  }
}

function buildSculptedHeights(settings, strokes) {
  const row = settings.segments + 1;
  const half = settings.size / 2;
  const cell = settings.size / Math.max(1, settings.segments);
  const heights = new Float64Array(row * row);
  for (let iz = 0; iz < row; iz += 1) {
    for (let ix = 0; ix < row; ix += 1) {
      heights[iz * row + ix] = baseHeightAt(settings, -half + ix * cell, -half + iz * cell);
    }
  }
  for (const stroke of strokes) applySculptStroke(heights, settings, stroke);
  for (let index = 0; index < heights.length; index += 1) {
    heights[index] = Math.min(SCULPT_HEIGHT_LIMIT, Math.max(0, heights[index]));
  }
  return heights;
}

/**
 * Grid heights for a sculpted terrain, memoized by the stroke list's identity.
 * Documents are immutable, so a new strokes array always means new terrain.
 */
function sculptedHeights(input, settings) {
  const sculpt = sculptOf(input);
  if (!sculpt || !sculpt.strokes.length) return null;
  let entries = sculptCache.get(sculpt);
  if (!entries) {
    entries = new Map();
    sculptCache.set(sculpt, entries);
  }
  const key = `${settings.preset}|${settings.seed}|${settings.size}|${settings.segments}|${settings.height}`;
  const cached = entries.get(key);
  if (cached) return cached;
  const heights = buildSculptedHeights(settings, sculpt.strokes);
  if (entries.size >= 4) entries.clear();
  entries.set(key, heights);
  return heights;
}

/**
 * Height at a world-space x/z coordinate, including any sculpt strokes. With
 * no strokes this is the analytic field; with strokes it is the same
 * triangle interpolation the mesh draws, so a sculpted world never samples
 * something different from what the user sees.
 */
export function heightAt(input = {}, x = 0, z = 0) {
  const settings = terrainSettings(input);
  const heights = sculptedHeights(input, settings);
  if (!heights) return baseHeightAt(settings, x, z);
  const half = settings.size / 2;
  const cell = settings.size / Math.max(1, settings.segments);
  const row = settings.segments + 1;
  const px = clamp(x, -half, half);
  const pz = clamp(z, -half, half);
  const gx = Math.min(settings.segments, Math.max(0, (px + half) / cell));
  const gz = Math.min(settings.segments, Math.max(0, (pz + half) / cell));
  const ix = Math.min(settings.segments - 1, Math.floor(gx));
  const iz = Math.min(settings.segments - 1, Math.floor(gz));
  const u = gx - ix;
  const v = gz - iz;
  const ya = heights[iz * row + ix];
  const yb = heights[iz * row + ix + 1];
  const yc = heights[(iz + 1) * row + ix];
  const yd = heights[(iz + 1) * row + ix + 1];
  return u + v <= 1 ? ya + (yb - ya) * u + (yc - ya) * v : yd + (yc - yd) * (1 - u) + (yb - yd) * (1 - v);
}

/**
 * Locate the drawn triangle under a point and interpolate its plane. Mirrors
 * the index buffer in buildTerrainGrid exactly: every cell is split a-c-b and
 * b-c-d along the b-c diagonal, where a=(ix,iz), b=(ix+1,iz), c=(ix,iz+1) and
 * d=(ix+1,iz+1).
 */
function surfaceTriangle(settings, input, x, z) {
  const half = settings.size / 2;
  const cell = settings.size / settings.segments;
  const px = clamp(x, -half, half);
  const pz = clamp(z, -half, half);
  const ix = Math.min(settings.segments - 1, Math.max(0, Math.floor((px + half) / cell)));
  const iz = Math.min(settings.segments - 1, Math.max(0, Math.floor((pz + half) / cell)));
  const x0 = -half + ix * cell;
  const z0 = -half + iz * cell;
  const u = Math.min(1, Math.max(0, (px - x0) / cell));
  const v = Math.min(1, Math.max(0, (pz - z0) / cell));
  const ya = heightAt(input, x0, z0);
  const yb = heightAt(input, x0 + cell, z0);
  const yc = heightAt(input, x0, z0 + cell);
  const yd = heightAt(input, x0 + cell, z0 + cell);
  const upper = u + v <= 1;
  return {
    x: px,
    z: pz,
    y: upper ? ya + (yb - ya) * u + (yc - ya) * v : yd + (yc - yd) * (1 - u) + (yb - yd) * (1 - v),
    dx: upper ? (yb - ya) / cell : (yd - yc) / cell,
    dz: upper ? (yc - ya) / cell : (yd - yb) / cell,
    triangle: upper ? 'a-c-b' : 'b-c-d',
    cell: { ix, iz },
    inside: Math.abs(x) <= half && Math.abs(z) <= half,
  };
}

/**
 * The authoritative terrain surface: the plane of the triangle the mesh draws
 * at this x/z. `y` is the placement/spawn/collision height, `normal` the face
 * normal and `slope` the exact plane gradient.
 */
export function sampleTerrainSurface(input = {}, x = 0, z = 0) {
  const settings = terrainSettings(input);
  const triangle = surfaceTriangle(settings, input, x, z);
  const length = Math.hypot(triangle.dx, 1, triangle.dz);
  return {
    x: triangle.x,
    y: triangle.y,
    z: triangle.z,
    normal: { x: -triangle.dx / length, y: 1 / length, z: -triangle.dz / length },
    slope: {
      dx: triangle.dx,
      dz: triangle.dz,
      degrees: (Math.atan(Math.hypot(triangle.dx, triangle.dz)) * 180) / Math.PI,
    },
    triangle: triangle.triangle,
    cell: triangle.cell,
    inside: triangle.inside,
  };
}

/**
 * Slope of the rendered surface. Collision and walkability checks must use
 * this rather than differencing the analytic field, which can disagree with
 * the visible triangles.
 */
export function slopeAt(input = {}, x = 0, z = 0) {
  return sampleTerrainSurface(input, x, z).slope;
}

const cross3 = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

const unit3 = (vector) => {
  const length = Math.hypot(vector.x, vector.y, vector.z) || 1;
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
};

/**
 * Orientation for something standing on the sampled surface: local up follows
 * the triangle normal and `yaw` turns around it. Pure maths, so a spawn quaternion
 * can be produced without Three.js or a render context.
 */
export function surfaceOrientation(normal = { x: 0, y: 1, z: 0 }, yaw = 0) {
  const up = unit3({
    x: numeric(normal?.x, 0),
    y: numeric(normal?.y, 1),
    z: numeric(normal?.z, 0),
  });
  const angle = numeric(yaw, 0);
  const heading = { x: Math.sin(angle), y: 0, z: Math.cos(angle) };
  const along = heading.x * up.x + heading.y * up.y + heading.z * up.z;
  let forward = {
    x: heading.x - up.x * along,
    y: heading.y - up.y * along,
    z: heading.z - up.z * along,
  };
  if (Math.hypot(forward.x, forward.y, forward.z) < 1e-6) {
    forward = Math.abs(up.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  }
  forward = unit3(forward);
  const right = unit3(cross3(up, forward));
  forward = cross3(right, up);
  const m00 = right.x;
  const m01 = up.x;
  const m02 = forward.x;
  const m10 = right.y;
  const m11 = up.y;
  const m12 = forward.y;
  const m20 = right.z;
  const m21 = up.z;
  const m22 = forward.z;
  const trace = m00 + m11 + m22;
  let scale;
  let x;
  let y;
  let z;
  let w;
  if (trace > 0) {
    scale = Math.sqrt(trace + 1) * 2;
    w = 0.25 * scale;
    x = (m21 - m12) / scale;
    y = (m02 - m20) / scale;
    z = (m10 - m01) / scale;
  } else if (m00 > m11 && m00 > m22) {
    scale = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / scale;
    x = 0.25 * scale;
    y = (m01 + m10) / scale;
    z = (m02 + m20) / scale;
  } else if (m11 > m22) {
    scale = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / scale;
    x = (m01 + m10) / scale;
    y = 0.25 * scale;
    z = (m12 + m21) / scale;
  } else {
    scale = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / scale;
    x = (m02 + m20) / scale;
    y = (m12 + m21) / scale;
    z = 0.25 * scale;
  }
  return { quaternion: { x, y, z, w }, yaw: angle };
}

/**
 * The player spawn on the rendered surface. Coordinates come from the world's
 * player block unless overridden. An outside or non-finite position is an
 * error, never a silent clamp.
 */
export function spawnPoint(world = {}, overrides = {}) {
  const source = world && typeof world === 'object' ? world : {};
  const player = source.player && typeof source.player === 'object' ? source.player : {};
  const x = overrides.x ?? player.x ?? 0;
  const z = overrides.z ?? player.z ?? 0;
  const yaw = overrides.yaw ?? player.yaw ?? 0;
  const lift = overrides.lift ?? 0;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, errors: ['Spawn x and z must be finite numbers.'] };
  if (!Number.isFinite(yaw)) return { ok: false, errors: ['Spawn yaw must be a finite number.'] };
  if (!Number.isFinite(lift)) return { ok: false, errors: ['Spawn lift must be a finite number.'] };
  const surface = sampleTerrainSurface(source, x, z);
  if (!surface.inside) {
    return { ok: false, errors: [`Spawn must stay within ±${terrainSettings(source).size / 2} m of the world centre.`] };
  }
  return {
    ok: true,
    surface,
    spawn: {
      x,
      y: surface.y + lift,
      z,
      yaw,
      normal: surface.normal,
      slopeDegrees: surface.slope.degrees,
      orientation: surfaceOrientation(surface.normal, yaw),
    },
  };
}

/**
 * Lift a placement onto the same rendered surface the spawn uses. The returned
 * placement is a copy with only `y` replaced; run it through
 * validatePlacement before committing it to a world.
 */
export function alignPlacement(world, placement, { lift = 0 } = {}) {
  if (!placement || typeof placement !== 'object' || Array.isArray(placement)) {
    return { ok: false, errors: ['Placement must be an object.'] };
  }
  const label = placement.id ? `Placement "${placement.id}"` : 'Placement';
  if (!Number.isFinite(placement.x) || !Number.isFinite(placement.z)) {
    return { ok: false, errors: [`${label} x and z must be finite numbers.`] };
  }
  if (!Number.isFinite(lift)) return { ok: false, errors: [`${label} lift must be a finite number.`] };
  const surface = sampleTerrainSurface(world, placement.x, placement.z);
  if (!surface.inside) return { ok: false, errors: [`${label} must stay inside the terrain bounds.`] };
  return {
    ok: true,
    surface,
    placement: { ...placement, y: surface.y + lift },
  };
}

export function terrainStats(input = {}) {
  const settings = terrainSettings(input);
  const cells = settings.segments * settings.segments;
  return {
    preset: settings.preset,
    size: settings.size,
    segments: settings.segments,
    height: settings.height,
    vertices: (settings.segments + 1) ** 2,
    triangles: cells * 2,
    bounds: settings.size / 2,
  };
}

/**
 * Positions are flat [x, y, z] triples, indexed for a Three.js BufferGeometry.
 */
export function buildTerrainGrid(input = {}) {
  const settings = terrainSettings(input);
  const row = settings.segments + 1;
  const half = settings.size / 2;
  const cell = settings.size / settings.segments;
  const positions = new Float32Array(row * row * 3);
  const indices = new Uint32Array(settings.segments * settings.segments * 6);
  const heights = sculptedHeights(input, settings);
  for (let iz = 0; iz < row; iz += 1) {
    for (let ix = 0; ix < row; ix += 1) {
      const index = iz * row + ix;
      const x = -half + ix * cell;
      const z = -half + iz * cell;
      positions[index * 3] = x;
      positions[index * 3 + 1] = heights ? heights[index] : baseHeightAt(settings, x, z);
      positions[index * 3 + 2] = z;
    }
  }
  let cursor = 0;
  for (let iz = 0; iz < settings.segments; iz += 1) {
    for (let ix = 0; ix < settings.segments; ix += 1) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[cursor++] = a;
      indices[cursor++] = c;
      indices[cursor++] = b;
      indices[cursor++] = b;
      indices[cursor++] = c;
      indices[cursor++] = d;
    }
  }
  return { ...terrainStats(settings), settings, positions, indices, row, cell, half };
}

/**
 * Clamp a point into the world bounds and lift it onto the rendered surface.
 */
export function clampToTerrain(input = {}, x = 0, z = 0) {
  const surface = sampleTerrainSurface(input, x, z);
  return {
    x: surface.x,
    y: surface.y,
    z: surface.z,
    normal: surface.normal,
    slopeDegrees: surface.slope.degrees,
  };
}

export function terrainColor(input = {}) {
  const settings = terrainSettings(input);
  return TERRAIN_PRESETS[settings.preset]?.color || '#31573e';
}

export function isTerrainWalkable(input = {}, x = 0, z = 0, maxSlopeDegrees = 40) {
  const surface = sampleTerrainSurface(input, x, z);
  if (!surface.inside) return false;
  return surface.slope.degrees <= maxSlopeDegrees;
}

/**
 * Repair a stored sculpt layer: unknown strokes fall back to a raise brush,
 * ranges are clamped and coordinates are rounded to millimetres so the saved
 * document stays compact. Incoming edits are validated instead.
 */
export function normalizeSculpt(input = {}, { half = 150 } = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const strokes = Array.isArray(source.strokes)
    ? source.strokes.slice(0, SCULPT_MAX_STROKES).map((stroke, index) => normalizeSculptStroke(stroke, { index, half }))
    : [];
  return { version: SCULPT_VERSION, strokes };
}

export function normalizeSculptStroke(input = {}, { index = 0, half = 150, id } = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const round = (value) => Number(clamp(value, -half, half).toFixed(3));
  return {
    id: String(id ?? source.id ?? '').trim().slice(0, 100) || `stroke-${index + 1}`,
    brush: SCULPT_BRUSHES.includes(source.brush) ? source.brush : 'raise',
    radius: Number(clamp(source.radius, SCULPT_MIN_RADIUS, SCULPT_MAX_RADIUS).toFixed(3)),
    strength: Number(clamp(source.strength, 0.05, 1).toFixed(3)),
    dabs: Array.isArray(source.dabs)
      ? source.dabs.slice(0, SCULPT_MAX_DABS).map((dab) => ({ x: round(dab?.x), z: round(dab?.z) }))
      : [],
  };
}

/** Strict validation for one sculpt stroke; submitted values are not clamped. */
export function validateSculptStroke(input, { index = 0, half = 150, taken = new Set() } = {}) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: [`Sculpt stroke ${index + 1} must be an object.`] };
  }
  const label = typeof input.id === 'string' && input.id.trim() ? `Sculpt stroke "${input.id.trim()}"` : `Sculpt stroke ${index + 1}`;
  const id = typeof input.id === 'string' ? input.id.trim() : '';
  if (!id) errors.push(`${label} needs an id.`);
  else if (taken.has(id)) errors.push(`${label} reuses an existing stroke id.`);
  if (!SCULPT_BRUSHES.includes(input.brush)) errors.push(`${label} has an unknown brush.`);
  if (!Number.isFinite(input.radius) || input.radius < SCULPT_MIN_RADIUS || input.radius > SCULPT_MAX_RADIUS) {
    errors.push(`${label} radius must be between ${SCULPT_MIN_RADIUS} and ${SCULPT_MAX_RADIUS} m.`);
  }
  if (!Number.isFinite(input.strength) || input.strength < 0.05 || input.strength > 1) {
    errors.push(`${label} strength must be between 0.05 and 1.`);
  }
  if (!Array.isArray(input.dabs) || !input.dabs.length) {
    errors.push(`${label} needs at least one dab.`);
  } else if (input.dabs.length > SCULPT_MAX_DABS) {
    errors.push(`${label} supports at most ${SCULPT_MAX_DABS} dabs.`);
  } else {
    for (const [position, dab] of input.dabs.entries()) {
      if (!Number.isFinite(dab?.x) || !Number.isFinite(dab?.z)) {
        errors.push(`${label} dab ${position + 1} must have finite x and z.`);
      } else if (Math.abs(dab.x) > half || Math.abs(dab.z) > half) {
        errors.push(`${label} dab ${position + 1} must stay within ±${half} m of the world centre.`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

/** Validate a whole sculpt layer, including stroke count and unique ids. */
export function validateSculpt(input, { half = 150 } = {}) {
  const errors = [];
  if (input === undefined || input === null) return { ok: true, errors };
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['Terrain sculpt must be an object.'] };
  if (input.version !== SCULPT_VERSION) errors.push(`Unsupported terrain sculpt version "${input.version ?? 'missing'}".`);
  if (!Array.isArray(input.strokes)) return { ok: false, errors: [...errors, 'Terrain sculpt strokes must be an array.'] };
  if (input.strokes.length > SCULPT_MAX_STROKES) errors.push(`Terrain supports at most ${SCULPT_MAX_STROKES} sculpt strokes.`);
  const taken = new Set();
  for (const [index, stroke] of input.strokes.entries()) {
    const check = validateSculptStroke(stroke, { index, half, taken });
    errors.push(...check.errors);
    if (typeof stroke?.id === 'string') taken.add(stroke.id.trim());
  }
  return { ok: errors.length === 0, errors };
}
