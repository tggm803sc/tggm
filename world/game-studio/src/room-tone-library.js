import { AMBIENCE_PROFILES, ambienceRain } from '../../src/world/ambience.js';
import { createAudio } from '../../src/world/game/audio.js';

export const AUDITION_SECONDS = 8;
export const TONE_PROFILES = Object.freeze(
  Object.entries(AMBIENCE_PROFILES).map(([id, profile]) => Object.freeze({ id, label: profile.label })),
);
const RAIN_INPUT = Object.freeze({ dry: 0, drizzle: 0.25, rain: 0.7 });

export function describeTone(id, condition) {
  if (!Object.hasOwn(AMBIENCE_PROFILES, id) || !Object.hasOwn(RAIN_INPUT, condition)) {
    throw new Error('Choose a valid room tone and rain setting.');
  }
  const profile = AMBIENCE_PROFILES[id];
  const rain = RAIN_INPUT[condition];
  return {
    format: 'tgg.room-tone-reference.v1',
    profileId: id,
    profileLabel: profile.label,
    source: 'world/src/world/ambience.js',
    synthesis: 'existing TGG World createAudio().startAmbience()',
    weatherPreset: condition,
    simulatedRain: rain,
    effectiveRain: ambienceRain(profile, { rain }),
    layers: {
      bedFilterHz: profile.filter, bedGain: profile.gain,
      humHz: profile.hum, humGain: profile.humGain,
      rainFilterHz: profile.rainFilter ?? 1600, rainScale: profile.rainScale,
      air: profile.air ? { ...profile.air } : null,
    },
    containsAudio: false,
  };
}

/** The studio preview owns exactly one, separate World ambience graph. No
 * runtime settings, live scene state, save or score is passed into it. */
export function createToneAudition({ makeAudio = createAudio, setTimer = setTimeout, clearTimer = clearTimeout, onStop = () => {} } = {}) {
  let muted = true;
  let engine = null;
  let timer = null;

  function stop(reason = 'stopped') {
    const wasActive = Boolean(engine);
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (engine) engine.dispose();
    engine = null;
    if (wasActive) onStop(reason);
  }

  return {
    get muted() { return muted; },
    get active() { return Boolean(engine); },
    setMuted(value) {
      muted = Boolean(value);
      if (muted) {
        engine?.setMuted(true);
        stop('muted');
      }
      // Unmute never starts or restores a sound.
    },
    play(id, condition) {
      const tone = describeTone(id, condition);
      if (muted) return { ok: false, reason: 'muted' };
      stop('replaced');
      engine = makeAudio({ enabled: true });
      try {
        engine.unlock();
        const key = engine.startAmbience({ venueId: tone.profileId, weather: { rain: tone.simulatedRain } });
        if (key !== tone.profileId) {
          stop('unavailable');
          return { ok: false, reason: 'unavailable' };
        }
      } catch {
        stop('unavailable');
        return { ok: false, reason: 'unavailable' };
      }
      timer = setTimer(() => stop('ended'), AUDITION_SECONDS * 1000);
      return { ok: true, tone };
    },
    stop,
  };
}
