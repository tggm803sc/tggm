/**
 * Reflection probe documents and placement maths.
 *
 * A probe is a sphere of influence over a capture point: meshes inside it can
 * reflect that point instead of the scene-wide environment. Kept free of
 * Three.js and scene access so the document, validation and nearest-probe
 * choice can be tested without a renderer.
 */
export const PROBE_FORMAT = 'tgg-reflection-probe';
export const PROBE_VERSION = 1;

export const PROBE_LIMITS = Object.freeze({
  minResolution: 16,
  maxResolution: 512,
  defaultResolution: 128,
  minRadius: 0.25,
  maxRadius: 60,
  defaultRadius: 6,
  maxIntensity: 4,
  maxProbes: 8,
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value)));

/** Position as a plain `[x, y, z]` array, accepting a vector-like object too. */
export function probePosition(value) {
  if (Array.isArray(value) && value.length >= 3) return value.slice(0, 3).map(Number);
  if (value && typeof value === 'object') return [Number(value.x), Number(value.y), Number(value.z)];
  return [0, 0, 0];
}

/** Cube captures want a power-of-two size so the mip chain is complete. */
export function probeResolution(value, fallback = PROBE_LIMITS.defaultResolution) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return fallback;
  const clamped = clamp(Math.round(number), PROBE_LIMITS.minResolution, PROBE_LIMITS.maxResolution);
  return 2 ** Math.round(Math.log2(clamped));
}

export function probeDocument(probe = {}) {
  return {
    format: PROBE_FORMAT,
    version: PROBE_VERSION,
    id: String(probe.id || ''),
    name: String(probe.name || 'Reflection Probe'),
    position: probePosition(probe.position),
    radius: clamp(probe.radius ?? PROBE_LIMITS.defaultRadius, PROBE_LIMITS.minRadius, PROBE_LIMITS.maxRadius),
    resolution: probeResolution(probe.resolution),
    intensity: clamp(probe.intensity ?? 1, 0, PROBE_LIMITS.maxIntensity),
    enabled: probe.enabled !== false,
  };
}

export function validateProbeDocument(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, errors: ['Reflection probe is missing.'] };
  }
  const errors = [];
  if (payload.format !== PROBE_FORMAT) errors.push('This is not a TGG reflection probe.');
  const version = Number(payload.version ?? PROBE_VERSION);
  if (!Number.isInteger(version) || version < 1) errors.push(`Unsupported probe version “${payload.version}”.`);
  else if (version > PROBE_VERSION) {
    errors.push(`This probe uses version ${version}; this studio supports version ${PROBE_VERSION}.`);
  }
  if (typeof payload.id !== 'string' || !payload.id.trim()) errors.push('Probe needs an id.');
  if (typeof payload.name !== 'string' || !payload.name.trim()) errors.push('Probe needs a name.');
  if (!Array.isArray(payload.position) || payload.position.length !== 3 || payload.position.some((value) => !Number.isFinite(Number(value)))) {
    errors.push('Probe position must be three numbers.');
  }
  if (!Number.isFinite(Number(payload.radius)) || Number(payload.radius) < PROBE_LIMITS.minRadius || Number(payload.radius) > PROBE_LIMITS.maxRadius) {
    errors.push(`Probe radius must be between ${PROBE_LIMITS.minRadius} and ${PROBE_LIMITS.maxRadius}.`);
  }
  const resolution = Number(payload.resolution);
  if (
    !Number.isInteger(resolution) ||
    resolution < PROBE_LIMITS.minResolution ||
    resolution > PROBE_LIMITS.maxResolution ||
    (resolution & (resolution - 1)) !== 0
  ) {
    errors.push(`Probe resolution must be a power of two between ${PROBE_LIMITS.minResolution} and ${PROBE_LIMITS.maxResolution}.`);
  }
  if (payload.intensity != null && (!Number.isFinite(Number(payload.intensity)) || Number(payload.intensity) < 0 || Number(payload.intensity) > PROBE_LIMITS.maxIntensity)) {
    errors.push(`Probe intensity must be between 0 and ${PROBE_LIMITS.maxIntensity}.`);
  }
  if (payload.enabled != null && typeof payload.enabled !== 'boolean') errors.push('Probe enabled must be a boolean.');
  return { ok: errors.length === 0, errors };
}

export function probeDistance(probe, point) {
  const [px, py, pz] = probePosition(probe?.position);
  const [x, y, z] = probePosition(point);
  return Math.hypot(px - x, py - y, pz - z);
}

export function probeCovers(probe, point) {
  if (!probe || probe.enabled === false) return false;
  return probeDistance(probe, point) <= Number(probe.radius ?? PROBE_LIMITS.defaultRadius);
}

/** Nearest enabled probe whose radius reaches the point, or null. */
export function findProbeForPoint(probes = [], point) {
  let best = null;
  let bestDistance = Infinity;
  for (const probe of probes) {
    if (!probe || probe.enabled === false) continue;
    const distance = probeDistance(probe, point);
    if (distance > Number(probe.radius ?? PROBE_LIMITS.defaultRadius)) continue;
    if (distance < bestDistance) {
      best = probe;
      bestDistance = distance;
    }
  }
  return best;
}

/** `[{ target, probe }]` for every positioned target inside a probe. */
export function probePlan(probes = [], targets = []) {
  const usable = (probes || []).filter((probe) => probe && probe.enabled !== false);
  const assignments = [];
  for (const target of targets || []) {
    if (!target?.position) continue;
    const probe = findProbeForPoint(usable, target.position);
    if (probe) assignments.push({ target, probe });
  }
  return assignments;
}
