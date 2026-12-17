/**
 * Portable Director camera cues. Recipe replay performs the same lens moves
 * around the live subject in the current location. Export video to preserve
 * the original scene and performance, not only its shot instructions.
 */
import { resolveCameraCollision } from './world/game/vehicle-camera.js';

export const DIRECTOR_MAX_MS = 30_000;
export const DIRECTOR_MAX_CUES = 64;
export const DIRECTOR_SHOTS = Object.freeze({
  'dolly-in': 'Dolly In', 'dolly-out': 'Dolly Out', crane: 'Crane Rise',
  orbit: 'Arc Dolly', close: 'Locked Close-Up',
});
export const DIRECTOR_LIGHTS = Object.freeze({
  natural: 'Available Light', amber: 'Warm Key', neon: 'Neon Night', 'soft-box': 'Soft Studio',
});
export const DIRECTOR_LENSES = Object.freeze({ wide: 60, standard: 42, portrait: 30 });
export const DIRECTOR_FORMATS = Object.freeze({ music: 'Music Video', film: 'Film Scene' });
export const DIRECTOR_BACKING = Object.freeze({ silent: 'Silent', pulse: 'Original TGG Pulse', dusk: 'Original Dusk Score' });
export const DIRECTOR_DEFAULT_CUE = Object.freeze({ atMs: 0, shot: 'dolly-in', lighting: 'natural', lens: 'standard', azimuth: 25 });

const valid = (group, key) => typeof key === 'string' && Object.hasOwn(group, key);
const bounded = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const clean = (s) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 72) : '';

export function normalizeDirectorTake(value) {
  if (!value || value.version !== 1 || !bounded(value.durationMs, 250, DIRECTOR_MAX_MS)
    || !valid(DIRECTOR_FORMATS, value.format) || !valid(DIRECTOR_BACKING, value.music)
    || !Array.isArray(value.cues) || !value.cues.length || value.cues.length > DIRECTOR_MAX_CUES) return null;
  const title = clean(value.title);
  if (!title) return null;
  let previous = -1;
  const cues = [];
  for (const cue of value.cues) {
    if (!cue || !bounded(cue.atMs, 0, value.durationMs - 1) || cue.atMs <= previous
      || (!cues.length && cue.atMs !== 0) || !valid(DIRECTOR_SHOTS, cue.shot)
      || !valid(DIRECTOR_LIGHTS, cue.lighting) || !valid(DIRECTOR_LENSES, cue.lens)
      || !bounded(cue.azimuth, -180, 180)) return null;
    previous = cue.atMs;
    cues.push({ atMs: cue.atMs, shot: cue.shot, lighting: cue.lighting, lens: cue.lens, azimuth: cue.azimuth });
  }
  return { version: 1, title, format: value.format, music: value.music, durationMs: value.durationMs, cues };
}

export function directorCueAt(take, atMs) {
  let index = 0;
  while (index + 1 < take.cues.length && take.cues[index + 1].atMs <= atMs) index += 1;
  return take.cues[index];
}

const range = (t, a, b) => a + (b - a) * t;
export function directorLensPose(cue, elapsedMs, yaw = 0) {
  const p = Math.max(0, Math.min(1, (Number(elapsedMs) || 0) / 4200));
  const t = p * p * (3 - 2 * p);
  let theta = yaw + cue.azimuth * Math.PI / 180;
  let distance = 2.7;
  let height = 1.7;
  let aimHeight = 1.2;
  switch (cue.shot) {
    case 'dolly-in': distance = range(t, 3.6, 1.55); break;
    case 'dolly-out': distance = range(t, 1.55, 3.6); break;
    case 'crane': height = range(t, .85, 3.1); distance = range(t, 2.1, 3.1); break;
    case 'orbit': theta += range(t, -.6, .7); break;
    case 'close': distance = 1.25; height = 1.62; aimHeight = 1.53; break;
  }
  return { x: Math.sin(theta) * distance, y: height, z: Math.cos(theta) * distance, aimHeight, fov: DIRECTOR_LENSES[cue.lens] };
}


/** Keep a live lens below room ceilings and on the subject side of solid walls. */
export function boundDirectorLens(aim, desired, { colliders = [], ceiling } = {}) {
  const y = Number.isFinite(ceiling) ? Math.min(desired.y, ceiling - .25) : desired.y;
  const dx = desired.x - aim.x;
  const dz = desired.z - aim.z;
  const angle = Math.atan2(dx, dz);
  const distance = Math.hypot(dx, dz);
  let longest = null;
  for (const swivel of [0, -.6, .6, -1.3, 1.3, Math.PI]) {
    const bearing = angle + swivel;
    const pose = resolveCameraCollision(aim, { x: aim.x + Math.sin(bearing) * distance, y, z: aim.z + Math.cos(bearing) * distance }, colliders);
    if (!longest || pose.fraction > longest.fraction) longest = pose;
    if (!pose.collided || pose.fraction * distance >= .9) return pose;
  }
  return longest;
}
