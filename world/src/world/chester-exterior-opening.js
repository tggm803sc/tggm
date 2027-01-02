/**
 * Opt-in, disposable Chester opening review. The normal career still starts
 * inside the family home; this candidate never changes its storage key.
 */
import { leaveParentsHouse, readEntry } from './entry.js';
import { FAMILY_PORCH_EXIT, familyToChester } from './life/chester-property-layout.js';

export const CHESTER_OPENING_QUERY = 'chester-exterior-review';
export const CHESTER_OPENING_HOUR = 7;
export const CHESTER_OPENING_STUDIO_MARKER = 'local:chester-opening-studio';
export const CHESTER_OPENING_SPAWN = Object.freeze(familyToChester({
  ...FAMILY_PORCH_EXIT, heading: Math.PI,
}));
export const CHESTER_OPENING_CHOICES = Object.freeze([
  Object.freeze({ id: 'free-roam', label: 'Explore Chester · free roam' }),
  Object.freeze({ id: 'studio', label: 'First local studio visit · Studio 808 Chester Annex' }),
]);

export function isChesterOpeningReview(search = '') {
  return new URLSearchParams(search).get('opening') === CHESTER_OPENING_QUERY;
}

export function readChesterOpeningReview(save) {
  const row = save?.world?.chesterExteriorOpening;
  if (row?.version !== 1 || !['pending', 'free-roam', 'studio', 'studio-arrived'].includes(row.state)) return null;
  return row;
}

function withReview(save, state, at) {
  return {
    ...save,
    world: {
      ...save.world,
      chesterExteriorOpening: { version: 1, state },
    },
    modified: at,
  };
}

/** This is the fresh-create vehicle picker only, never a Continue or replay. */
export function prepareChesterOpeningReview(save, {
  requested = false, freshCreation = false, at = Date.now(),
} = {}) {
  const entry = readEntry(save);
  const done = entry.movingDay?.done;
  if (!requested || !freshCreation ||
      entry.mode !== 'new-life' || entry.stage !== 'family-home' ||
      entry.origin?.hometown !== 'Chester' || entry.legacy ||
      entry.missionId || entry.suspendedMission || entry.chapterOneKit ||
      entry.movingDay?.firstNightClosed || readChesterOpeningReview(save) ||
      save?.world?.position || save?.session ||
      !Array.isArray(done) || done.length !== 1 || done[0] !== 'ride' ||
      save?.progress?.missionsCompleted?.length ||
      save?.world?.day !== 1 || save?.playSeconds !== 0) {
    return { ok: false, save };
  }
  // Use the existing stage-only home departure transition, never skipMovingDay.
  // The chosen car is already in the garage record and its purchase receipt is
  // unchanged. The review starts at dawn rather than advancing any checklist.
  const departed = leaveParentsHouse(save, at);
  if (!departed.ok) return { ok: false, save };
  const next = withReview(departed.save, 'pending', at);
  next.world = { ...next.world, hour: CHESTER_OPENING_HOUR, timeOfDay: 'dusk' };
  return { ok: true, save: next };
}

export function chooseChesterOpeningReview(save, choice, at = Date.now()) {
  if (readChesterOpeningReview(save)?.state !== 'pending' ||
      !CHESTER_OPENING_CHOICES.some(row => row.id === choice)) return { ok: false, save };
  return { ok: true, save: withReview(save, choice, at) };
}

/** Record only that the player actually used the existing physical studio door.
 * No mission is created or credited here, and no studio session reward paid. */
export function arriveChesterOpeningStudio(save, at = Date.now()) {
  if (readChesterOpeningReview(save)?.state !== 'studio') return { ok: false, save };
  return { ok: true, save: withReview(save, 'studio-arrived', at) };
}

/** Marker uses the door from the actual scene builder in its current coordinate
 * frame. Never substitute a Meridian venue, guessed coordinate or teleport. */
export function chesterOpeningStudioPoint(sceneId, sceneInfo) {
  if (!['scene-neighborhood', 'scene-family-home'].includes(sceneId)) return null;
  const door = sceneInfo?.chesterArchitecture?.studioDoor;
  if (![door?.x, door?.z, door?.radius].every(Number.isFinite) || door.radius <= 0) return null;
  return {
    id: CHESTER_OPENING_STUDIO_MARKER,
    kind: 'location',
    x: door.x, z: door.z, radius: door.radius,
    label: 'Studio 808 · Chester Annex',
    detail: 'Walk to the marked door and press E to enter the real local studio.',
  };
}
