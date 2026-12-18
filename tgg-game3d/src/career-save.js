// Reads the selected career and the saved progression for the three route HUDs.
//
// The player's chosen career lives in the profile save (local identity), while
// XP, reputation and milestones live in save v3. Nothing here writes: every
// award still goes through the verified save-v3 writer that owns the beat.

import { careerProgressSummary, careerStatusLabel, nextCareerMilestone } from './career-progression.js';
import { CAREER_OPTIONS, loadPlayerProfile } from './player-profile.js';
import { SAVE_KEY, careerProgression, parseProgress } from './progress.js';

function readable(storage) {
  return storage
    && typeof storage.getItem === 'function'
    ? storage
    : null;
}

/** The career chosen in the local profile, or null when no profile exists. */
export function readSelectedCareer(storage) {
  const store = readable(storage);
  if (!store) return null;
  try {
    const loaded = loadPlayerProfile(store);
    return loaded.status === 'ok' ? loaded.profile.career : null;
  } catch {
    return null;
  }
}

export function careerLabelFor(careerId) {
  return CAREER_OPTIONS.find((career) => career.id === careerId)?.label ?? 'Career';
}

/**
 * The latest saved progression for one career. A corrupt or newer-build save is
 * read the same way every other HUD read is: `parseProgress` keeps what it can
 * and reports the status, so a read-only save still shows its real numbers.
 */
export function readCareerProgress(storage, careerId = readSelectedCareer(storage)) {
  if (!careerId) return null;
  const store = readable(storage);
  let parsed = { progress: null, status: 'unavailable' };
  if (store) {
    try {
      parsed = parseProgress(store.getItem(SAVE_KEY));
    } catch {
      parsed = { progress: null, status: 'unavailable' };
    }
  }
  const progression = careerProgression(parsed.progress);
  return {
    careerId,
    status: parsed.status,
    summary: careerProgressSummary(progression, careerId),
    next: nextCareerMilestone(progression, careerId),
    text: careerStatusLabel(progression, careerId),
  };
}

/** The HUD line for any route: one call, no DOM. */
export function careerHud(storage) {
  const view = readCareerProgress(storage);
  if (!view) {
    return { careerId: null, text: careerStatusLabel(null, null), summary: null, next: null, status: 'no-profile' };
  }
  return view;
}
