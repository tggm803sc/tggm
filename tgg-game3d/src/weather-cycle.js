// Deterministic weather envelope for the Living City slice.
// The loop begins in light rain, clears, then builds through rain to a storm.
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

  if (phase < 90) rainIntensity = 1;
  else if (phase < 150) rainIntensity = 1 - smoothstep(90, 150, phase);
  else if (phase < 240) rainIntensity = 0;
  else if (phase < 300) rainIntensity = 0.65 * smoothstep(240, 300, phase);
  else if (phase < 390) rainIntensity = 0.65 + 0.25 * smoothstep(300, 390, phase);
  else if (phase < 420) rainIntensity = 0.9 + 0.1 * smoothstep(390, 420, phase);
  else rainIntensity = 1;

  return Object.freeze({
    phase,
    rainIntensity: clamp01(rainIntensity),
    wetness: clamp01(rainIntensity * 0.42),
  });
}
