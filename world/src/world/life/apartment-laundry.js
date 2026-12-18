/**
 * 721 East coin laundry. A single prepaid load goes washer -> dryer -> basket.
 * The existing city clock drives readiness; no background timers or offline rewards.
 */
import { readApartment, writeApartment } from './apartments.js';
import { readSlice, writeSlice } from './life-save.js';
import { DEFAULT_NEEDS, needEffects } from './needs.js';

export const LAUNDRY_PRICE = 5;
export const WASH_MINUTES = 25;
export const DRY_MINUTES = 35;

function gameMinute(save, clock) {
  const day = Number.isFinite(clock?.day) ? clock.day : Number(save?.world?.day);
  const hour = Number.isFinite(clock?.hour) ? clock.hour : Number(save?.world?.hour);
  return (Math.max(1, Math.trunc(day) || 1) - 1) * 1440 + Math.floor(Math.min(23.999999, Math.max(0, hour || 0)) * 60);
}

export function laundryStatus(save, clock) {
  const apartment = readApartment(save);
  if (!apartment.lease || !apartment.keys) return { phase: 'locked' };
  const cash = Math.max(0, Math.floor(Number(save?.profile?.cash) || 0));
  const now = gameMinute(save, clock);
  const load = apartment.laundry?.load;
  if (!['washing', 'drying'].includes(load?.phase) || !Number.isSafeInteger(load?.readyAt)) {
    return { phase: 'idle', cash, now, loads: apartment.laundry?.loads || 0 };
  }
  const remaining = Math.max(0, load.readyAt - now);
  const phase = remaining > 0 ? load.phase : load.phase === 'washing' ? 'washed' : 'dry';
  return { phase, remaining, cash, now, loads: apartment.laundry?.loads || 0 };
}

export function laundryMenu(save, clock) {
  const state = laundryStatus(save, clock);
  const leave = { id: 'leave', label: 'Back to the laundry room', kind: 'close' };
  const money = { cash: state.cash ?? 0 };
  let line;
  let action;
  switch (state.phase) {
    case 'locked': line = 'Resident machines. Pick up your apartment keys from the leasing office first.'; break;
    case 'idle':
      line = 'One load includes both machines. Start the washer, then come back to transfer it to the dryer.';
      if (state.cash >= LAUNDRY_PRICE) action = { id: 'wash', label: 'Start washer', amount: '$' + LAUNDRY_PRICE, kind: 'buy' };
      else line += ' A load costs $5; you don’t have enough cash yet.';
      break;
    case 'washed':
      line = 'Your washer has finished. Move the load into the dryer. Drying is included in the $5 you already paid.';
      action = { id: 'dry', label: 'Transfer to dryer' };
      break;
    case 'dry':
      line = 'Your clothes are clean and dry. Take them back in your basket for a comfort boost.';
      action = { id: 'collect', label: 'Collect clean laundry' };
      break;
    default:
      line = (state.phase === 'washing' ? 'Washer running' : 'Dryer running') + ' · about ' + state.remaining + ' in-game minutes left. You can leave and come back.';
  }
  return {
    speaker: '721 East · Resident laundry', line,
    ...(state.phase === 'idle' ? { checkout: money } : {}),
    options: [...(action ? [action] : []), leave],
  };
}

export function useLaundry(save, action, clock, at = Date.now()) {
  const state = laundryStatus(save, clock);
  const deny = (reason) => ({ ok: false, save, reason });
  if (state.phase === 'locked') return deny('Collect your apartment keys first.');
  if (action === 'wash' && state.phase === 'idle' && state.cash < LAUNDRY_PRICE) return deny('A wash-and-dry load costs $5.');
  if ({ wash: 'idle', dry: 'washed', collect: 'dry' }[action] !== state.phase) return deny('That laundry step isn’t ready yet.');

  // The hourly clock writer may lag the true sim clock. Save the laundry
  // checkpoint and its clock together so a reload doesn't add phantom time.
  const savedClock = gameMinute(save);
  const clocked = state.now >= savedClock ? {
    ...save,
    world: { ...save.world, day: Math.floor(state.now / 1440) + 1, hour: (state.now % 1440) / 60 },
  } : save;
  if (action === 'wash') {
    const cash = Number(save.profile.cash) - LAUNDRY_PRICE;
    const charged = { ...clocked, profile: { ...save.profile, cash } };
    const next = writeApartment(charged, { laundry: { load: { phase: 'washing', readyAt: state.now + WASH_MINUTES }, loads: state.loads } }, 'laundry:wash', at);
    return { ok: true, save: next, line: 'Washer started · $5 paid · return to transfer your load.' };
  }
  if (action === 'dry') {
    const next = writeApartment(clocked, { laundry: { load: { phase: 'drying', readyAt: state.now + DRY_MINUTES }, loads: state.loads } }, 'laundry:dry', at);
    return { ok: true, save: next, line: 'Dryer started · no extra charge.' };
  }
  const collected = writeApartment(clocked, { laundry: { load: null, loads: state.loads + 1 } }, 'laundry:collect', at);
  const activities = readSlice(collected, 'activities', () => ({ stats: DEFAULT_NEEDS, history: [], last: null, count: 0 }));
  const next = writeSlice(collected, 'activities', {
    ...activities, stats: needEffects(activities.stats, { comfort: 14, stress: -5 }),
  }, 'laundry:collect', at);
  return { ok: true, save: next, line: 'Clean laundry collected · comfort up, stress down.' };
}
