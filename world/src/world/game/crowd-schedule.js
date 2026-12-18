/**
 * TGG Living City — crowd schedule.
 *
 * Crowd density varies by time of day: quiet at night, rush hour in the morning
 * and evening, full during the day. Each district has a base density multiplier
 * and the schedule scales it. The session reads `crowdDensity(district, hour)`
 * to decide how many pedestrians to spawn.
 *
 * Pure data, testable in Node.
 */

/** Base crowd density per district (0..1, relative to maximum). */
export const DISTRICT_DENSITY = Object.freeze({
  chester: 0.6,
  midtown: 1.0,
  'east-lofts': 0.8,
  harborline: 0.3,
});

/** Hourly density multiplier (0..1): 0 at 3am, 1 at 5pm rush hour. */
export const HOUR_DENSITY = Object.freeze({
  0: 0.15, 1: 0.1, 2: 0.08, 3: 0.06, 4: 0.08, 5: 0.2,
  6: 0.45, 7: 0.85, 8: 0.95, 9: 0.85, 10: 0.75, 11: 0.8,
  12: 0.9, 13: 0.85, 14: 0.8, 15: 0.85, 16: 0.9, 17: 1.0,
  18: 0.95, 19: 0.85, 20: 0.7, 21: 0.55, 22: 0.35, 23: 0.2,
});

/** Maximum pedestrians per district at full density. */
export const MAX_PEDESTRIANS = Object.freeze({
  chester: 24,
  midtown: 48,
  'east-lofts': 32,
  harborline: 12,
});

/**
 * Crowd density for a district at an hour: base district density × hour density.
 * Returns 0..1.
 */
export function crowdDensity(districtId, hour) {
  const base = DISTRICT_DENSITY[districtId] ?? 0.5;
  const hourly = HOUR_DENSITY[Math.max(0, Math.min(23, Math.floor(hour)))] ?? 0.5;
  return Math.max(0, Math.min(1, base * hourly));
}

/** Target pedestrian count for a district at an hour. */
export function pedestrianCount(districtId, hour) {
  const max = MAX_PEDESTRIANS[districtId] ?? 16;
  return Math.floor(max * crowdDensity(districtId, hour));
}

/** Rush hour hours. */
export function isRushHour(hour) {
  const h = Math.max(0, Math.min(23, Math.floor(hour)));
  return (h >= 7 && h <= 9) || (h >= 16 && h <= 18);
}

/** Night hours (low crowd). */
export function isNightHour(hour) {
  const h = Math.max(0, Math.min(23, Math.floor(hour)));
  return h >= 22 || h <= 5;
}
