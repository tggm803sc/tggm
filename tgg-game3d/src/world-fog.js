// Weather-aware exponential fog with a conservative gameplay visibility envelope.
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function sampleWorldFogDensity({ baseDensity = 0.0038, rainIntensity = 0, daylight = 0.5 } = {}) {
  const base = Number.isFinite(baseDensity) ? clamp(baseDensity, 0.001, 0.02) : 0.0038;
  const rain = Number.isFinite(rainIntensity) ? clamp(rainIntensity, 0, 1) : 0;
  const sun = Number.isFinite(daylight) ? clamp(daylight, 0, 1) : 0.5;
  const weatherLift = 1 + rain * 0.5;
  const nightLift = 1 + (1 - sun) * 0.06;
  const ceiling = Math.max(base, Math.min(0.009, base * 1.6));
  return clamp(base * weatherLift * nightLift, base, ceiling);
}
