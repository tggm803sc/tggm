// Deterministic weather envelope for the Living City slice.
// Road moisture lingers after rainfall and evaporates more slowly than rain stops.
const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smoothstep = (start, end, value) => {
  const t = clamp01((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

export const WEATHER_CYCLE_SECONDS = 480;

export function sampleWeather(elapsedSeconds) {
  const elapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const phase = elapsed % WEATHER_CYCLE_SECONDS;
  let rainIntensity;
  let wetness;

  if (phase < 90) {
    rainIntensity = 1;
    wetness = 0.42;
  } else if (phase < 150) {
    rainIntensity = 1 - smoothstep(90, 150, phase);
    // Rain can taper off while the road remains fully soaked.
    wetness = 0.42;
  } else if (phase < 240) {
    rainIntensity = 0;
    // A dry spell gradually evaporates standing moisture.
    wetness = 0.42 * (1 - smoothstep(150, 240, phase));
  } else if (phase < 300) {
    rainIntensity = 0.65 * smoothstep(240, 300, phase);
    wetness = 0.30 * smoothstep(240, 300, phase);
  } else if (phase < 390) {
    rainIntensity = 0.65 + 0.25 * smoothstep(300, 390, phase);
    wetness = 0.30 + 0.10 * smoothstep(300, 390, phase);
  } else if (phase < 420) {
    rainIntensity = 0.9 + 0.1 * smoothstep(390, 420, phase);
    wetness = 0.40 + 0.02 * smoothstep(390, 420, phase);
  } else {
    rainIntensity = 1;
    wetness = 0.42;
  }

  return Object.freeze({
    phase,
    rainIntensity: clamp01(rainIntensity),
    wetness: clamp01(wetness),
  });
}
