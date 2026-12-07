/**
 * TGG World 2027 — the opening.
 *
 * A preset, not a second player: the sequence is built by the cinematic engine
 * (`cinematics.js`), which owns the shots, the transitions, the skip, the
 * subtitles and the once-per-profile mark. This module keeps the names the rest
 * of the game already calls (`playOpening`, `openingSeen`, `openingBeats`).
 *
 * It writes nothing to the career save, never queues input for the game, and
 * removes itself the moment it ends or is skipped, so the family home
 * underneath is exactly as it would have been.
 */
import {
  cinematicSeen,
  openingTimeline,
  playCinematic,
  creditsTimeline,
  missionIntroTimeline,
  missionCompleteTimeline,
} from './cinematics.js';

/** Has this profile already sat through the opening? */
export function openingSeen(save) {
  return cinematicSeen(save, 'opening');
}

/** The opening's shots, for a timeline editor or a preview. */
export function openingBeats(save) {
  return openingTimeline(save).shots;
}

/** Play the opening once per profile. Replaying it is explicit, never automatic. */
export function playOpening({ save = null, onDone = null, force = false } = {}) {
  return playCinematic({
    timeline: openingTimeline(save),
    save,
    once: !force,
    onDone,
    className: 'is-opening',
  });
}

/** The studio signature on its own, for a menu or a reel. */
export function playCredits({ save = null, onDone = null } = {}) {
  return playCinematic({ timeline: creditsTimeline(), save, once: false, onDone, className: 'is-credits' });
}

/** A short card when a written mission is introduced. */
export function playMissionIntro({ mission, save = null, onDone = null } = {}) {
  if (!mission) return null;
  return playCinematic({
    timeline: missionIntroTimeline(mission, save),
    save,
    once: false,
    onDone,
    className: 'is-mission-intro',
    skipLabel: 'Skip',
  });
}

/** The completion beat that runs before the results card. */
export function playMissionComplete({ mission = null, rewards = null, save = null, onDone = null } = {}) {
  return playCinematic({
    timeline: missionCompleteTimeline({ mission, rewards }),
    save,
    once: false,
    onDone,
    className: 'is-mission-complete',
  });
}
