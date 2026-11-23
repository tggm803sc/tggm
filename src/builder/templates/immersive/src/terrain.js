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
 * Analytic height in metres at a world-space x/z coordinate. Terrain grid
 * vertices are generated with this function; prefer sampleTerrainSurface for
 * anything that must sit on the rendered mesh.
 */
export function heightAt(input = {}, x = 0, z = 0) {
  const settings = terrainSettings(input);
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

/**
 * Locate the drawn triangle under a point and interpolate its plane. Mirrors
 * the index buffer in buildTerrainGrid exactly: every cell is split a-c-b and
 * b-c-d along the b-c diagonal, where a=(ix,iz), b=(ix+1,iz), c=(ix,iz+1) and
 * d=(ix+1,iz+1).
 */
function surfaceTriangle(settings, x, z) {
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
  const ya = heightAt(settings, x0, z0);
  const yb = heightAt(settings, x0 + cell, z0);
  const yc = heightAt(settings, x0, z0 + cell);
  const yd = heightAt(settings, x0 + cell, z0 + cell);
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
  const triangle = surfaceTriangle(terrainSettings(input), x, z);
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
  for (let iz = 0; iz < row; iz += 1) {
    for (let ix = 0; ix < row; ix += 1) {
      const index = iz * row + ix;
      const x = -half + ix * cell;
      const z = -half + iz * cell;
      positions[index * 3] = x;
      positions[index * 3 + 1] = heightAt(settings, x, z);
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
