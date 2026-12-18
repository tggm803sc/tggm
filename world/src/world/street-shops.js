import { normalizeDrip } from './avatar/drip.js';
import { readSlice, writeSlice } from './life/life-save.js';
import { needEffects } from './life/needs.js';

const entry = (id, slot, label, price) => Object.freeze({id, slot, label, price});
export const STREET_SHOPS = Object.freeze({
  'nadine-salon': Object.freeze([
    entry('fresh-wave-fade', 'hair', 'Fresh wave fade', 25),
    entry('fresh-textured-crop', 'hair', 'Fresh textured crop', 32),
  ]),
  'tgg-boutique': Object.freeze([
    entry('shop-meridian-mids', 'sneakers', 'Meridian Mids', 65),
    entry('shop-west-end-runners', 'sneakers', 'West End Runners', 80),
  ]),
  'west-end-jewels': Object.freeze([
    entry('shop-sunrise-rope', 'chain', 'Sunrise rope chain', 110),
    entry('shop-midnight-watch', 'watch', 'Midnight watch', 130),
    entry('shop-platinum-grill', 'grill', 'Platinum grill', 155),
  ]),
});
const all = Object.values(STREET_SHOPS).flat();

export function streetShopMenu(save, shopId) {
  const state = readSlice(save, 'streetShops', () => ({}));
  const day = Number(save?.world?.day) || 1;
  return (STREET_SHOPS[shopId] || []).map(item => ({
    ...item,
    owned: item.slot !== 'hair' && state.owned?.includes?.(item.id) === true,
    equipped: save?.profile?.avatar?.drip?.[item.slot] === item.id,
    serviced: item.slot === 'hair' && state.lastCutDay === day,
  }));
}

export function visitStreetShop(save, shopId, id, day = Number(save?.world?.day) || 1) {
  const fail = message => ({ok:false, save, message});
  const item = streetShopMenu(save, shopId).find(row => row.id === id);
  if (!item) return fail('That item is not sold here.');
  const old = readSlice(save, 'streetShops', () => ({}));
  if (item.slot === 'hair' && old.lastCutDay === day) return fail('You already got a cut today.');
  const cost = item.owned ? 0 : item.price;
  const cash = save?.profile?.cash;
  if (!Number.isFinite(cash) || cash < cost) return fail('Not enough cash.');
  const drip = normalizeDrip({...save.profile.avatar?.drip, [item.slot]:id});
  const next = {...save, profile:{...save.profile, cash:cash-cost, avatar:{...save.profile.avatar, drip}}};
  const owned = all.filter(row => row.slot !== 'hair' && (row.id === id || old.owned?.includes?.(row.id))).map(row => row.id);
  const cut = item.slot === 'hair';
  const state = {...old, owned, ...(cut ? {lastCutDay:day, charisma: Math.min(10, Math.max(0, Number(old.charisma) || 0) + 2)} : {})};
  let result = writeSlice(next, 'streetShops', state, 'street-shop:' + id);
  if (cut) {
    const activities = readSlice(result, 'activities', () => ({}));
    result = writeSlice(result, 'activities', {...activities, stats:needEffects(activities.stats, {hygiene:25, mood:8, social:3})}, 'street-shop:haircut');
  }
  return {ok:true, save:result, message:cut ? 'Fresh cut · +2 charisma · hygiene restored' : `${item.label} equipped${cost ? ' · $' + cost : ''}.`};
}
