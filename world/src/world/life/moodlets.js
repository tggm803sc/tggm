// Career-local bonuses use only the simulation clock. No offline catch-up,
// negative XP, repeated claiming for a single activity, or story gates.
import { readSlice, writeSlice } from './life-save.js';

export const MOODLETS = Object.freeze({
  inspired: Object.freeze({ label: 'Inspired', minutes: 240, bonus: 12, source: 'Tidy a room' }),
  energized: Object.freeze({ label: 'Energized', minutes: 180, bonus: 8, source: 'Eat a meal' }),
  focused: Object.freeze({ label: 'Focused', minutes: 180, bonus: 10, source: 'Rest for 15 in-game minutes' }),
});
const DAY = 1440;

export function moodletMinute(save, clock = {}) {
  const day = clock.day ?? save?.world?.day;
  const hour = clock.hour ?? save?.world?.hour;
  return (Number.isSafeInteger(day) && day >= 0 ? Math.min(day, 1000000) : 1) * DAY +
    Math.floor(Math.max(0, Math.min(23.99999, Number.isFinite(hour) ? hour : 12)) * 60);
}
const read = save => readSlice(save, 'moodlets', () => ({ effects: {}, restMinutes: 0, restDay: null, consoleBonusDay: null }));

export function activeMoodlets(save, clock) {
  const now = moodletMinute(save, clock);
  const raw = read(save);
  return Object.entries(MOODLETS).flatMap(([id, def]) => {
    const effect = raw.effects?.[id];
    return Number.isSafeInteger(effect?.began) && Number.isSafeInteger(effect.until) &&
      effect.began <= now && now < effect.until && effect.until - effect.began === def.minutes
      ? [{ id, ...def, remainingMinutes: effect.until - now }] : [];
  });
}

// A mood can be earned once per simulation day. An existing mood is not
// overwritten by a second button press, even if the player reloads.
export function grantMoodlet(save, id, clock = {}, at = Date.now()) {
  if (!save || !Object.hasOwn(MOODLETS, id)) return save;
  const state = read(save);
  const began = moodletMinute(save, clock);
  const previous = state.effects?.[id]?.began;
  if (Number.isSafeInteger(previous) && Math.floor(previous / DAY) >= Math.floor(began / DAY)) return save;
  return writeSlice(save, 'moodlets', {
    ...state, effects: { ...state.effects, [id]: { began, until: began + MOODLETS[id].minutes } },
  }, 'moodlet:' + id, at);
}

export function creditRestMoodlet(save, { seatedMinutes, ...clock } = {}, at = Date.now()) {
  if (!save || !Number.isFinite(seatedMinutes) || seatedMinutes <= 0) return save;
  const state = read(save);
  const day = Math.floor(moodletMinute(save, clock) / DAY);
  if (state.restDay !== null && state.restDay > day) return save;
  if (state.restDay === day && state.restMinutes >= 15) return save;
  const restMinutes = Math.min(15, (state.restDay === day ? Math.max(0, Number(state.restMinutes) || 0) : 0) + seatedMinutes);
  const next = writeSlice(save, 'moodlets', { ...state, restDay: day, restMinutes }, 'moodlet:rest-clock', at);
  return restMinutes === 15 ? grantMoodlet(next, 'focused', clock, at) : next;
}

export function studioMoodletBonus(save, clock) {
  return Math.min(20, activeMoodlets(save, clock).reduce((sum, row) => sum + row.bonus, 0));
}

export function claimConsoleMoodletBonus(save, { clock, at = Date.now() } = {}) {
  const state = read(save);
  const day = Math.floor(moodletMinute(save, clock) / DAY);
  const xp = studioMoodletBonus(save, clock);
  if (!xp || (Number.isSafeInteger(state.consoleBonusDay) && state.consoleBonusDay >= day)) return { save, xp: 0 };
  return { save: writeSlice(save, 'moodlets', { ...state, consoleBonusDay: day }, 'moodlet:studio-bonus', at), xp };
}
