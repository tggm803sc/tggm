// Reuse the existing apartment and producer save owners for in-world actions.
import { meetNeighbor, moveInStep, readApartment } from './life/apartments.js';
import { collaborate } from './life/producer.js';
import { readEntry } from './entry.js';

export function greetApartmentNeighbor(save, id, at = Date.now()) {
  const result = meetNeighbor(save, id, at);
  if (!result.ok) return result;
  let next = result.save;
  const apartment = readApartment(next);
  if (apartment.lease && apartment.keys && apartment.met.length >= 2 && !apartment.movedIn.includes('neighbors')) {
    const moved = moveInStep(next, 'neighbors', at);
    if (moved.ok) next = moved.save;
  }
  return { ...result, save: next, apartment: readApartment(next) };
}

export function inviteApartmentNeighbor(save, id, at = Date.now()) {
  if (!readApartment(save).studio) return { ok: false, save, reason: 'Set up your recording corner first.' };
  return collaborate(save, { neighborId: id, at });
}

const RETURN_SCENES = new Set(['scene-family-home','scene-neighborhood','scene-apartments','scene-district','scene-studio']);
export function adventureReturnScene(save, sceneId = null) {
  if (RETURN_SCENES.has(sceneId)) return sceneId;
  const entry = readEntry(save);
  if (entry.stage === 'family-home') return 'scene-family-home';
  if (entry.stage === 'chester') return 'scene-neighborhood';
  if (entry.stage === 'first-apartment') return 'scene-apartments';
  return 'scene-district';
}
