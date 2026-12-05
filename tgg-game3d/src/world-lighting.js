// Deterministic accelerated world clock and smooth day/night lighting envelope.
const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smoothstep = (edge0, edge1, value) => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const bell = (hour, center, width) => {
  const distance = Math.min(Math.abs(hour - center), 24 - Math.abs(hour - center));
  return Math.exp(-((distance / width) ** 2));
};

export const WORLD_DAY_SECONDS = 1200;
export const WORLD_START_HOUR = 21.25;

export function worldHourAt(elapsedSeconds, startHour = WORLD_START_HOUR) {
  const elapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const start = Number.isFinite(startHour) ? startHour : WORLD_START_HOUR;
  return ((start + (elapsed / WORLD_DAY_SECONDS) * 24) % 24 + 24) % 24;
}

export function sampleWorldLighting(hour) {
  const normalizedHour = ((Number.isFinite(hour) ? hour : WORLD_START_HOUR) % 24 + 24) % 24;
  const daylight = smoothstep(6.4, 8.1, normalizedHour)
    * (1 - smoothstep(16.7, 18.8, normalizedHour));
  const twilight = clamp01(Math.max(
    bell(normalizedHour, 6.8, 1.45),
    bell(normalizedHour, 18.25, 1.55),
  ) * (1 - daylight * 0.58));
  return Object.freeze({
    hour: normalizedHour,
    daylight,
    twilight,
    sunIntensity: 0.04 + daylight * 2.35 + twilight * 0.3,
    moonIntensity: 1.7 * (1 - daylight) * (1 - twilight * 0.62),
    hemisphereIntensity: 1.2 + daylight * 0.42,
    starOpacity: 0.75 * (1 - daylight) * (1 - twilight * 0.78),
    exposure: 1.3 - daylight * 0.12,
  });
}
