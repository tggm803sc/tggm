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

// Refrigerated groceries belong to the home, not the furniture instance: moving
// or upgrading a fridge cannot destroy or clone the food already purchased.
const FRIDGE_LIMIT = 8;
const isFridgeUnit = unit => ['family-living','2b','storefront-uptown-penthouse'].includes(unit);
function fridgeCounts(save,unit) {
  if (!isFridgeUnit(unit)) return {};
  const shelf=readSlice(save,'chesterFridges')?.[unit];
  const out={};
  let room=FRIDGE_LIMIT;
  for (const item of CHESTER_GROCERIES) {
    const value=shelf?.[item.id];
    const count=Number.isSafeInteger(value) ? Math.min(room,Math.max(0,value)) : 0;
    if(count>0) out[item.id]=count;
    room-=count;
  }
  return out;
}
export function readChesterFridge(save,unit) {
  const counts=fridgeCounts(save,unit);
  return CHESTER_GROCERIES.filter(item=>counts[item.id]>0).map(item=>({...item,count:counts[item.id]}));
}
const countTotal=counts=>Object.values(counts).reduce((sum,n)=>sum+n,0);
function writeFoodStorage(save,unit,bag,shelf,action,at,activities) {
  const life=readLife(save);
  return writeLife(save,{...life,chesterGroceries:bag,
    chesterFridges:{...life.chesterFridges,[unit]:shelf},
    ...(activities?{ activities }:{}),lastAction:{action}},at);
}

/** The open fridge action moves existing food in/out, with zero cash mutation. */
export function useChesterFridge(save,unit,{at=Date.now()}={}) {
  if (!save || !isFridgeUnit(unit)) return null;
  const bag=groceryCounts(save), shelf=fridgeCounts(save,unit);
  if (countTotal(bag)>0) {
    let stored=0;
    for (const item of CHESTER_GROCERIES) {
      const id=item.id, count=Math.min(bag[id]||0,FRIDGE_LIMIT-countTotal(shelf));
      if (count<=0) continue;
      shelf[id]=(shelf[id]||0)+count;
      if ((bag[id]-=count)===0) delete bag[id];
      stored+=count;
    }
    if (!stored) return {ok:false,save,message:'Fridge is full. Use its groceries at the dining table.'};
    return {ok:true,message:'Groceries stored · '+countTotal(shelf)+'/'+FRIDGE_LIMIT+' in fridge.',
      save:writeFoodStorage(save,unit,bag,shelf,'chester-fridge:restock',at)};
  }
  const item=CHESTER_GROCERIES.find(row=>shelf[row.id]>0);
  if (!item) return null; // preserve the existing cold drink when no groceries exist
  bag[item.id]=1;
  if (--shelf[item.id]===0) delete shelf[item.id];
  return {ok:true,message:'Took '+item.name.toLowerCase()+' from the fridge.',
    save:writeFoodStorage(save,unit,bag,shelf,'chester-fridge:retrieve',at)};
}

export function chesterFridgeLabel(save,unit) {
  if (!isFridgeUnit(unit)) return 'Get a cold drink';
  if (readChesterGroceries(save).length) return 'Restock the fridge';
  if (readChesterFridge(save,unit).length) return 'Take groceries from the fridge';
  return 'Get a cold drink';
}

/** Home dining consumes stocked groceries before carried food, never a second charge. */
export function eatHomeGrocery(save,unit,id,{at=Date.now()}={}) {
  const item=itemById(id);
  if (!item) return fail(save,'That item is not a grocery.');
  const shelf=fridgeCounts(save,unit);
  if (!shelf[id]) return eatChesterGrocery(save,id,{at});
  const activities=readSlice(save,'activities',()=>({history:[],last:null,count:0}));
  const stats=needEffects(activities.stats,{});
  if (stats.hunger===100) return fail(save,'You are already full. Save it for later.');
  if (--shelf[id]===0) delete shelf[id];
  const updated={...activities,stats:needEffects(stats,{hunger:item.fullness})};
  return {ok:true,line:'Ate from the fridge: '+item.name+'.',
    save:writeFoodStorage(save,unit,groceryCounts(save),shelf,'chester-fridge:eat',at,updated)};
}
