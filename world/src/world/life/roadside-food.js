import { buyChesterGrocery, CHESTER_GROCERIES } from './chester-market.js';
import { readActivities, writeActivities } from './city-activities.js';
import { needEffects } from './needs.js';

const offer = (id, label, price, hunger, energy, mode) =>
  Object.freeze({id, label, price, hunger, energy, mode});
export const DINER_DRIVE_THRU = offer('meridian-drive-thru','Diner sandwich & coffee',9,28,15,'vehicle');
export const PALMETTO_SNACK = offer('palmetto-snack','Trail mix',4,19,5,'foot');
export const PALMETTO_DRINK = offer('palmetto-drink','Iced coffee',3,5,17,'foot');
const grocery=CHESTER_GROCERIES.find(row=>row.id==='market-grocery-bag');
export const PALMETTO_GROCERIES=Object.freeze({...offer('palmetto-grocery-bag',grocery.name,grocery.price,0,0,'foot'),inventoryId:grocery.id});
const OFFERS = [DINER_DRIVE_THRU, PALMETTO_SNACK, PALMETTO_DRINK, PALMETTO_GROCERIES];

export const DINER_DRIVE_LANE = Object.freeze({
  entry: Object.freeze({x:-137,z:59}),
  exit: Object.freeze({x:-137,z:-13}),
  pickup: Object.freeze({offerId:DINER_DRIVE_THRU.id,x:-146,z:32,radius:2.15}),
});

export function nearbyRoadsideFood(points, {mode,position,speed,driver,blocked,hour}) {
  if(blocked || !Number.isFinite(position?.x) || !Number.isFinite(position?.z)) return null;
  if(mode==='vehicle' && !driver) return null;
  let nearest=null, best=Infinity;
  for(const site of points??[]){
    const menu=OFFERS.find(item=>item.id===site.offerId && item.mode===mode);
    if(!menu)continue;
    const range=Math.hypot(site.x-position.x,site.z-position.z);
    if(range<=site.radius && range<best){
      best=range;
      nearest={menu,hour,ready:mode==='foot'||(Number.isFinite(speed)&&Math.abs(speed)<.45)};
    }
  }
  return nearest;
}

export function buyRoadsideFood(save, itemId, context) {
  const menu=OFFERS.find(item=>item.id===itemId);
  if(!menu || context?.menu!==menu || !context.ready)
    return {ok:false,save,message:'Order at the marked counter or drive-thru window.'};
  if(menu.inventoryId){
    const result=buyChesterGrocery(save,menu.inventoryId,{hour:context.hour});
    return {...result,message:result.line||(context.hour<7||context.hour>=21?
      'Palmetto grocery checkout is open from 7 AM to 9 PM.':result.reason)};
  }
  const cash=save?.profile?.cash;
  if(!Number.isFinite(cash)||cash<menu.price)
    return {ok:false,save,message:`${menu.label} costs $${menu.price}.`};
  const stats=needEffects(readActivities(save).stats,{hunger:menu.hunger,energy:menu.energy});
  const charged={...save,profile:{...save.profile,cash:cash-menu.price}};
  const next=writeActivities(charged,{stats},'roadside-food:'+itemId);
  return {ok:true,save:next,message:`${menu.label} · $${menu.price} paid · Hunger and Energy restored`};
}
