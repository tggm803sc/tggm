import { STORES } from './neighborhood.js';
import { readLife, readSlice, writeLife } from './life-save.js';
import { needEffects } from './needs.js';

export const CHESTER_MARKET = STORES.find(store => store.id === 'chester-market');
export const CHESTER_GROCERIES = Object.freeze([
  Object.freeze({ id: 'market-sandwich', name: 'Market sandwich', price: 8, fullness: 14 }),
  Object.freeze({ id: 'market-grocery-bag', name: 'Bag of groceries', price: 22, fullness: 32 }),
]);
const MAX = 12;
const itemById = id => CHESTER_GROCERIES.find(item => item.id === id);
const fail = (save, reason) => ({ ok: false, save, reason });

export function isChesterMarketOpen(hour) {
  if (!Number.isFinite(hour) || !CHESTER_MARKET) return false;
  const [open, close] = CHESTER_MARKET.open;
  return hour >= open && hour < close;
}

export function readChesterGroceries(save) {
  const raw = readSlice(save, 'chesterGroceries');
  return CHESTER_GROCERIES.flatMap(item => {
    const count = raw[item.id];
    return Number.isSafeInteger(count) && count > 0 ? [{ ...item, count: Math.min(MAX, count) }] : [];
  });
}

function groceryCounts(save) {
  return Object.fromEntries(readChesterGroceries(save).map(({ id, count }) => [id, count]));
}

export function buyChesterGrocery(save, id, { hour, at = Date.now() } = {}) {
  if (!save || !isChesterMarketOpen(hour)) return fail(save, 'Chester Market is open from 7 AM to 9 PM.');
  const item = itemById(id);
  if (!item) return fail(save, 'That item is not on the shelf.');
  const cash = save.profile?.cash;
  if (!Number.isFinite(cash) || cash < item.price) return fail(save, `You need $${item.price} in your wallet.`);
  const counts = groceryCounts(save);
  if (counts[id] >= MAX) return fail(save, 'You are carrying all you can of that item.');
  const base = { ...save, profile: { ...save.profile, cash: cash - item.price } };
  const next = writeLife(base, {
    ...readLife(base),
    chesterGroceries: { ...counts, [id]: (counts[id] || 0) + 1 },
    lastAction: { action: 'chester-market:buy:' + id },
  }, at);
  return { ok: true, save: next, line: `${item.name} added to inventory · −$${item.price}.` };
}

export function eatChesterGrocery(save, id, { at = Date.now() } = {}) {
  const item = itemById(id);
  const counts = groceryCounts(save);
  if (!save || !item || !counts[id]) return fail(save, 'You do not have that item.');
  const activities = readSlice(save, 'activities', () => ({ history: [], last: null, count: 0 }));
  const stats = needEffects(activities.stats, {});
  if (stats.hunger === 100) return fail(save, 'You are already full. Save it for later.');
  if (--counts[id] === 0) delete counts[id];
  const next = writeLife(save, {
    ...readLife(save),
    chesterGroceries: counts,
    activities: { ...activities, stats: needEffects(stats, { hunger: item.fullness }) },
    lastAction: { action: 'chester-market:eat:' + id },
  }, at);
  return { ok: true, save: next, line: `Ate: ${item.name}.` };
}
