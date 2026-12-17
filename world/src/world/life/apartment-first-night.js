import { readApartment } from './apartments.js';
import { readEntry } from '../entry.js';
import { readNeeds } from './needs.js';

// A presentation beat, not a second chapter system. The existing boxes,
// lease, bed and studio are the only persistence; no new completion bit.
export function firstNightArrival(before, result, { hour, rain = 0 } = {}) {
  if (!result?.ok || result.already || !result.save) return null;
  const prior = readApartment(before);
  const next = readApartment(result.save);
  if (prior.lease?.unitId !== '2b' || !prior.keys || prior.movedIn.includes('boxes')
      || next.lease?.unitId !== '2b' || !next.keys || !next.movedIn.includes('boxes')) return null;
  const { energy, stress } = readNeeds(result.save);
  const night = Number.isFinite(hour) && (hour >= 20 || hour < 5);
  const restFirst = night || energy <= 35 || stress >= 65;
  const bed = next.movedIn.includes('bed') ? 'Rest in the bedroom' : 'Set up the bed to rest';
  const studio = next.studio ? 'open the recording corner' : 'set up the recording corner';
  const options = restFirst ? bed + ' or ' + studio : studio[0].toUpperCase() + studio.slice(1) + ' or ' + bed.toLowerCase();
  const opener = Number.isFinite(rain) && rain >= 0.2
    ? 'First night in 2B. The boxes are down. Rain taps the window.'
    : 'First night in 2B. The boxes are down. The room settles.';
  return opener + ' ' + options + '. No rush.';
}

export function apartmentStudioPrompt(save) {
  const apartment = readApartment(save);
  return apartment.lease?.unitId === '2b' && apartment.keys && apartment.studio
    ? 'open your recording corner' : null;
}

// Use the authored floor rectangle, never distance from the lease or a new
// sound emitter. A small hysteresis band keeps the doorway from chattering.
export function apartmentListeningRoom({ save, sceneId, mode, position, rooms, previous } = {}) {
  if (sceneId !== 'scene-apartments' || mode !== 'foot') return null;
  const room = rooms?.find(entry => entry.id === 'unit-2b');
  const { x, y, z } = position || {};
  if (!room || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || Math.abs(y) >= 0.55) return null;
  const pad = previous === room.id ? -0.12 : 0.12;
  if (x < room.minX + pad || x > room.maxX - pad || z < room.minZ + pad || z > room.maxZ - pad) return null;
  const apartment = readApartment(save);
  return apartment.lease?.unitId === '2b' && apartment.keys ? room.id : null;
}

// An explicit in-world closing beat on the clear 2B entry aisle. No leases,
// boxes, studio releases, timers or mission prerequisites are changed here.
export const FIRST_NIGHT_CLOSE_ANCHOR = Object.freeze({
  id: 'first-night-close', label: 'First night in 2B', prompt: 'Finish Moving Day for tonight',
  x: 16.62, z: -2.5, radius: 0.67, priority: 2,
});

export function firstNightClosureStatus(save) {
  const entry = readEntry(save);
  if (entry.movingDay.firstNightClosed === true) return 'closed';
  if (!['new-life', 'free-roam'].includes(entry.mode) || entry.stage !== 'first-apartment') return 'unavailable';
  const a = readApartment(save);
  if (a.lease?.unitId !== '2b' || !a.keys || !a.movedIn.includes('boxes')) return 'unavailable';
  return a.movedIn.includes('bed') || a.studio ? 'ready' : 'needs-task';
}

export function finishFirstNight(save, { position, at = Date.now() } = {}) {
  const state = firstNightClosureStatus(save);
  if (state === 'closed') return { ok:true, already:true, save };
  const { x, y, z } = position || {};
  if (state !== 'ready' || ![x,y,z].every(Number.isFinite) || Math.abs(y) >= 0.55 ||
      Math.hypot(x - FIRST_NIGHT_CLOSE_ANCHOR.x, z - FIRST_NIGHT_CLOSE_ANCHOR.z) > FIRST_NIGHT_CLOSE_ANCHOR.radius) {
    return { ok:false, save };
  }
  const entry = readEntry(save);
  return {
    ok:true,
    save:{ ...save, modified:at, world:{ ...save.world, entry:{
      ...entry, movingDay:{ ...entry.movingDay, firstNightClosed:true },
    } } },
    line:'Moving Day complete. 2B is yours. Stay in or head back out.',
  };
}
