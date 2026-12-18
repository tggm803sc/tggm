/**
 * Vehicle audio descriptors.
 *
 * This module deliberately contains no Web Audio, no DOM and no timers. It turns
 * the vehicle state the session already has into plain numbers — fundamental
 * frequency, gain, filter cutoff, per-source balance — so the values can be
 * unit-tested headlessly and a runtime can bind them to oscillators and
 * recorders later without the audio graph being untestable.
 *
 * Everything is clamped, so a teleporting or NaN state cannot produce an
 * inaudible engine or a gain that clips the mix.
 */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

export const AUDIO_DEFAULTS = Object.freeze({
  idleRpm: 750,
  redlineRpm: 6500,
  idleGain: 0.12,
  fullGain: 0.34,
  // Four-stroke engine: a four-cylinder fires twice per revolution.
  cylinders: 4,
});

/**
 * Engine note: rpm, firing frequency, gain and load timbre.
 *
 * The firing frequency is what an engine actually sounds like — rpm/60 times
 * half the cylinder count on a four-stroke — not the crank speed, which is an
 * octave low and reads as a hum rather than an engine.
 */
export function engineAudio({ speed = 0, throttle = 0, gear = 1, rpm: explicitRpm = null, running = true } = {}, options = {}) {
  const config = { ...AUDIO_DEFAULTS, ...options };
  const wheelSpeed = Math.abs(finite(speed, 0));
  const gearRatio = Math.max(0.4, finite(gear, 1));
  // A simple road-speed-to-rpm curve: 60 km/h per 1000 rpm in top, less in gear.
  const roadRpm = (wheelSpeed / gearRatio) * 1050 + config.idleRpm;
  const rpm = clamp(running ? finite(explicitRpm, roadRpm) : 0, 0, config.redlineRpm);
  const firing = (rpm / 60) * (config.cylinders / 2);
  const load = clamp(finite(throttle, 0), 0, 1);
  const gain = clamp(
    (config.idleGain + (config.fullGain - config.idleGain) * (rpm / config.redlineRpm)) * (running ? 1 : 0) + load * 0.05,
    0,
    0.45,
  );
  return {
    running: !!running,
    rpm: Math.round(rpm),
    frequency: Math.round(firing * 100) / 100,
    gain: Math.round(gain * 1000) / 1000,
    // A closed throttle closes the exhaust: darker, quieter, less bright.
    cutoffHz: Math.round(600 + load * 2600 + (rpm / config.redlineRpm) * 1200),
    harmonic: Math.round((1 + load * 0.6) * 100) / 100,
  };
}

/** Tyre scrub: audible above walking pace, peaking when the tyre is slipping. */
export function tyreAudio({ speed = 0, slip = 0, surface = 'asphalt' } = {}) {
  const wheelSpeed = Math.abs(finite(speed, 0));
  const roll = clamp(wheelSpeed / 30, 0, 1);
  const scrub = clamp(finite(slip, 0), 0, 1);
  const surfaceGain = surface === 'gravel' ? 0.9 : surface === 'wet' ? 0.65 : 0.5;
  return {
    gain: Math.round((roll * 0.22 + scrub * 0.5) * surfaceGain * 100) / 100,
    // Roughness shows up as a wider band, not a higher note.
    cutoffHz: Math.round(surface === 'gravel' ? 1800 : surface === 'wet' ? 1400 : 1000),
    scrub: Math.round(scrub * 100) / 100,
    surface,
  };
}

/** Brake squeal only above a threshold, so a stopped car is silent. */
export function brakeAudio({ brake = 0, speed = 0 } = {}) {
  const force = clamp(finite(brake, 0), 0, 1);
  const wheelSpeed = Math.abs(finite(speed, 0));
  const moving = wheelSpeed > 0.6;
  const squeal = force > 0.45 && moving ? clamp((force - 0.45) / 0.55, 0, 1) : 0;
  return {
    gain: Math.round(force * (moving ? 0.12 : 0) * 1000) / 1000,
    squeal: Math.round(squeal * 100) / 100,
    frequency: Math.round(2400 + squeal * 1400),
  };
}

/** Environment: speed-driven wind and the surface under it. */
export function environmentAudio({ speed = 0, surface = 'asphalt' } = {}) {
  const wheelSpeed = Math.abs(finite(speed, 0));
  return {
    windGain: Math.round(clamp(wheelSpeed / 40, 0, 1) * 0.18 * 1000) / 1000,
    windCutoffHz: Math.round(500 + clamp(wheelSpeed / 40, 0, 1) * 1500),
    surface,
  };
}

/** One call for the whole vehicle: what a runtime binds to the audio graph. */
export function vehicleAudioState(state = {}, options = {}) {
  return {
    engine: engineAudio(state, options),
    tyre: tyreAudio(state, options),
    brake: brakeAudio(state, options),
    environment: environmentAudio(state, options),
  };
}
