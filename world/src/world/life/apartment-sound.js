// Presentation only. The physical 2B actions own gameplay and persistence.
import { readApartment } from './apartments.js';

const CUES = Object.freeze({
  boxes: Object.freeze({ kind: 'apartment-box', gain: 0.7 }),
  studio: Object.freeze({ kind: 'apartment-studio-ready', gain: 0.55 }),
});

export function apartmentSoundCue(before, result, action) {
  if (!before || result?.ok !== true || !result.save || result.already || before.settings?.sound === false) return null;
  const prior = readApartment(before);
  const next = readApartment(result.save);
  if (prior.lease?.unitId !== '2b' || next.lease?.unitId !== '2b' || !prior.keys || !next.keys) return null;
  if (action === 'boxes' && !prior.movedIn.includes('boxes') && next.movedIn.includes('boxes')) return CUES.boxes;
  if (action === 'studio' && !prior.studio && next.studio) return CUES.studio;
  return null;
}

export function playApartmentSound(audio, before, result, action) {
  const cue = apartmentSoundCue(before, result, action);
  if (!cue || typeof audio?.cue !== 'function') return false;
  try {
    audio.cue(cue.kind, { gain: cue.gain });
    return true;
  } catch {
    // Unsupported or interrupted audio must not block a committed move-in.
    return false;
  }
}
