import { readActivities, writeActivities } from './city-activities.js';
import { readSlice, writeSlice } from './life-save.js';
import { needEffects } from './needs.js';

// A customer purchase, never a venue shift or a family meal. This explicit
// offer lives at one authored seat and cannot be ordered through the City hub.
export const MERIDIAN_DINER_SPECIAL = Object.freeze({
  id: 'meridian-lunch-plate', venueId: 'meridian-diner', label: 'Grilled chicken plate',
  price: 12, open: Object.freeze([7,22]),
});
const OFFERS = Object.freeze([MERIDIAN_DINER_SPECIAL]);

export function restaurantMealStatus(save, offerId, {venueId,day,hour}={}) {
  const menu=OFFERS.find(row=>row.id===offerId&&row.venueId===venueId);
  if(!menu||!save?.profile||!Number.isSafeInteger(day)||day<1||!Number.isFinite(hour)||hour<0||hour>=24)
    return {ok:false,reason:'This meal is not offered here.'};
  if(hour<menu.open[0]||hour>=menu.open[1])return {ok:false,reason:'The diner kitchen is closed.'};
  const prior=readSlice(save,'restaurantMeals')[menu.id];
  if(Number.isSafeInteger(prior?.day)&&prior.day>=day)return {ok:false,reason:'You already had a plate here today.'};
  const cash=Number(save.profile.cash);
  if(!Number.isFinite(cash)||cash<menu.price)return {ok:false,reason:`This plate costs $${menu.price}.`};
  return {ok:true,menu,cash};
}

export function buyRestaurantMeal(save, offerId, {venueId,day,hour,at=Date.now()}={}) {
  const status=restaurantMealStatus(save,offerId,{venueId,day,hour});
  if(!status.ok)return {...status,save};
  const {menu,cash}=status, receipt={id:menu.id,venueId:menu.venueId,day,hour,at,paid:menu.price};
  const paid={...save,profile:{...save.profile,cash:cash-menu.price}};
  const stats=needEffects(readActivities(save).stats,{hunger:34,mood:4});
  const fed=writeActivities(paid,{stats},'restaurant-meal');
  const next=writeSlice(fed,'restaurantMeals',{...readSlice(save,'restaurantMeals'),[menu.id]:receipt},'restaurant-meal:'+menu.id,at);
  return {ok:true,save:next,receipt,message:`${menu.label} · $${menu.price} paid.`};
}
