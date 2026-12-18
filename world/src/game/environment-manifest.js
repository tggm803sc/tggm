/**
 * Environment export manifest (W5-34).
 *
 * The game export already names its palette; this expands that summary into a
 * structured record of the staging environment — source preset, colours,
 * lighting intensities, atmosphere, water and probe count — so a host can
 * reproduce or compare the look without loading a project. It describes the
 * environment and never mutates it.
 */
import { ENVIRONMENT_FORMAT, ENVIRONMENT_VERSION } from '../vfx/environment.js';

export const ENVIRONMENT_MANIFEST_FORMAT = 'tgg-environment-manifest';
export const ENVIRONMENT_MANIFEST_VERSION = 1;

const COLOR_KEYS = Object.freeze(['top', 'horizon', 'bottom', 'sun', 'hemiSky', 'hemiGround', 'rim', 'ground', 'fog']);

const color = (value) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : null);
const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const bounded = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) || null : null);

function position(value) {
  if (!Array.isArray(value)) return null;
  const coords = value.slice(0, 3).map(num);
  while (coords.length < 3) coords.push(null);
  return coords.every((entry) => entry != null) ? coords : null;
}

export function buildEnvironmentManifest(env = {}) {
  const palette = {};
  COLOR_KEYS.forEach((key) => { palette[key] = color(env[key]); });

  const weather = env.weather && typeof env.weather === 'object'
    ? { type: bounded(env.weather.type, 24), intensity: num(env.weather.intensity) }
    : null;

  return {
    format: ENVIRONMENT_MANIFEST_FORMAT,
    version: ENVIRONMENT_MANIFEST_VERSION,
    source: {
      format: env.format || null,
      version: num(env.version) ?? (env.format ? ENVIRONMENT_VERSION : null),
      preset: bounded(env.preset, 32),
    },
    palette,
    lighting: {
      sunIntensity: num(env.sunIntensity),
      hemiIntensity: num(env.hemiIntensity),
      rimIntensity: num(env.rimIntensity),
      exposure: num(env.exposure),
      sunPosition: position(env.sunPosition),
    },
    atmosphere: {
      fogDensity: num(env.fogDensity),
      stars: num(env.stars),
      clouds: num(env.clouds),
      weather,
    },
    water: { present: Boolean(env.water && typeof env.water === 'object') },
    probes: Array.isArray(env.probes) ? env.probes.length : 0,
  };
}
