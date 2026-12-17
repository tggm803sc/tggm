import { readApartment } from './apartments.js';
import { readSlice, writeSlice } from './life-save.js';
import { DEFAULT_NEEDS, needEffects } from './needs.js';

export const APARTMENT_WASH_UP = Object.freeze({ comfort: 8, stress: -4 });

/** An optional morning/evening ritual, not a move-in gate. */
export function washUpAtApartmentSink(save, { day, at = Date.now() } = {}) {
  const apartment = readApartment(save);
  if (!apartment.keys || apartment.lease?.unitId !== '2b') {
    return { ok: false, reason: 'Collect your Unit 2B keys first.', save };
  }
  const clockDay = Number.isFinite(day) ? day : Number(save?.world?.day);
  const currentDay = Number.isFinite(clockDay) ? Math.max(1, Math.trunc(clockDay)) : 1;
  const activities = readSlice(save, 'activities', () => ({ stats: DEFAULT_NEEDS, history: [], last: null, count: 0 }));
  if (Number.isFinite(activities.lastApartmentWashUpDay) && activities.lastApartmentWashUpDay >= currentDay) {
    return { ok: true, already: true, line: 'Already freshened up today.', save };
  }
  const next = writeSlice(save, 'activities', {
    ...activities,
    stats: needEffects(activities.stats, APARTMENT_WASH_UP),
    lastApartmentWashUpDay: currentDay,
  }, 'apartment:wash-up', at);
  return { ok: true, save: next, line: 'Washed up at the sink · comfort up, stress down.' };
}
