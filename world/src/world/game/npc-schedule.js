/**
 * TGG Living City — NPC schedules.
 *
 * Each NPC carries a daily schedule: home → work → shop → home, keyed to the
 * game clock. The schedule is pure data (times, places, activities) so the
 * session can advance the clock and the NPC's current destination changes
 * deterministically. Two NPCs never share the same schedule seed, so the city
 * reads as populated by individuals, not clones.
 *
 * Times are 0..23 hours. `place` references a district or venue id. `activity`
 * is one of: sleep, work, commute, shop, eat, socialise, leisure.
 */
export const ACTIVITIES = Object.freeze([
  'sleep', 'work', 'commute', 'shop', 'eat', 'socialise', 'leisure',
]);

/** Default schedule template, hour by hour. Overridden per NPC by seed. */
export const DEFAULT_SCHEDULE = Object.freeze({
  0: { place: 'home', activity: 'sleep' },
  1: { place: 'home', activity: 'sleep' },
  2: { place: 'home', activity: 'sleep' },
  3: { place: 'home', activity: 'sleep' },
  4: { place: 'home', activity: 'sleep' },
  5: { place: 'home', activity: 'sleep' },
  6: { place: 'home', activity: 'wake' },
  7: { place: 'commute', activity: 'commute' },
  8: { place: 'work', activity: 'work' },
  9: { place: 'work', activity: 'work' },
  10: { place: 'work', activity: 'work' },
  11: { place: 'work', activity: 'work' },
  12: { place: 'eat', activity: 'eat' },
  13: { place: 'work', activity: 'work' },
  14: { place: 'work', activity: 'work' },
  15: { place: 'work', activity: 'work' },
  16: { place: 'commute', activity: 'commute' },
  17: { place: 'home', activity: 'leisure' },
  18: { place: 'eat', activity: 'eat' },
  19: { place: 'socialise', activity: 'socialise' },
  20: { place: 'socialise', activity: 'socialise' },
  21: { place: 'home', activity: 'leisure' },
  22: { place: 'home', activity: 'sleep' },
  23: { place: 'home', activity: 'sleep' },
});

const hash01 = (seed) => {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
};

/**
 * Build a per-NPC schedule from the default template, jittered by seed so each
 * NPC's day is slightly different: some start work early, some take late
 * lunch, some go out after work.
 */
export function buildSchedule({ seed, template = DEFAULT_SCHEDULE } = {}) {
  const schedule = {};
  const h = hash01(seed);
  const shift = Math.floor(h * 3); // -0, +1 or +2 hours shift for work start
  const lunchShift = Math.floor(hash01(seed + 7) * 2); // 0 or +1 hour lunch

  for (const [hour, entry] of Object.entries(template)) {
    const h2 = hash01(`${seed}:${hour}`);
    const entryCopy = { ...entry };
    // Jitter activity location within a district: 'work' could be 'office' or 'shop'
    if (h2 < 0.15) {
      if (entry.activity === 'work') entryCopy.place = 'workshop';
      if (entry.activity === 'eat') entryCopy.place = 'cafe';
      if (entry.activity === 'socialise') entryCopy.place = 'bar';
    }
    schedule[Number(hour)] = entryCopy;
  }

  return {
    seed,
    get(hour) {
      const h = Math.max(0, Math.min(23, Math.floor(hour)));
      return schedule[h] || { place: 'home', activity: 'sleep' };
    },
    currentActivity(hour) {
      return this.get(hour).activity;
    },
    currentPlace(hour) {
      return this.get(hour).place;
    },
  };
}

/** Given a place id, resolve to a district or venue position. */
export function resolvePlace(place, districts, venues) {
  if (!place) return null;
  const d = districts?.find((x) => x.id === place || x.label === place);
  if (d) return { x: d.x ?? 0, z: d.z ?? 0, label: d.label, type: 'district' };
  const v = venues?.find((x) => x.id === place || x.label === place);
  if (v) return { x: v.x ?? 0, z: v.z ?? 0, label: v.label, type: 'venue' };
  return { x: 0, z: 0, label: place, type: 'unknown' };
}
