import { readActivities, writeActivities } from './city-activities.js';
import { readSlice, writeSlice } from './life-save.js';
import { needEffects } from './needs.js';
import { readWorldTour } from '../world-tour.js';

// A customer purchase, never a venue shift or a family meal. This explicit
// offer lives at one authored seat and cannot be ordered through the City hub.
export const MERIDIAN_DINER_SPECIAL = Object.freeze({
  id: 'meridian-lunch-plate', venueId: 'meridian-diner', label: 'Grilled chicken plate',
  price: 12, open: Object.freeze([7,22]),
});
export const publicDiningOffer=(id,venueId,label,price,open,{drink=null,hub=null}={})=>Object.freeze({
  id,venueId,label,price,open:Object.freeze(open),drink,hub,
});
export const AFTERLINE_MENU=Object.freeze([
  publicDiningOffer('afterline-jackfruit-sliders','afterline','Smoky jackfruit sliders and peach fizz',14,[22,4],
    {drink:'Carolina peach fizz'}),
]);
export const LONDON_SOUTHBANK_MENU=Object.freeze([
  publicDiningOffer('london-southbank-mushroom-pie','southbank-listening-hall','Mushroom and leek pie and apple spritz',13,[0,24],
    {drink:'Cloudy apple spritz',hub:'london'}),
]);
export const CROWN_ROYAL_BOX_SPECIAL=publicDiningOffer('crown-royal-box-supper','the-crown',
  'Royal Box supper',24,[18,24],{drink:'Water'});
const OFFERS=Object.freeze([MERIDIAN_DINER_SPECIAL,...AFTERLINE_MENU,...LONDON_SOUTHBANK_MENU,CROWN_ROYAL_BOX_SPECIAL]);
const hubStages=new Set(['hub-venue','hub-scheduled','hub-checked']);
export const isLondonDiningVisit=save=>{
  const tour=readWorldTour(save);
  return tour?.hub==='london'&&hubStages.has(tour.stage);
};
const menuKey=menu=>menu.hub?`${menu.hub}:${menu.venueId}:${menu.id}`:menu.id;
const servingHours=(hour,[open,close])=>open<close?hour>=open&&hour<close:hour>=open||hour<close;

export const hasStaticRestaurantMenu=venueId=>OFFERS.some(menu=>menu.venueId===venueId&&!menu.hub);

export function restaurantMealAtScene(save,{venueId,hub,sceneName,missionId}={}){
  if(missionId)return false;
  if(venueId==='southbank-listening-hall')return hub==='london'&&sceneName==='tour-hub'&&isLondonDiningVisit(save);
  return !hub&&hasStaticRestaurantMenu(venueId)&&sceneName===`venue-${venueId}`;
}

export function restaurantMealStatus(save, offerId, {venueId,hub,day,hour}={}) {
  const menu=OFFERS.find(row=>row.id===offerId&&row.venueId===venueId&&(row.hub||null)===(hub||null));
  if(!menu||!save?.profile||!Number.isSafeInteger(day)||day<1||!Number.isFinite(hour)||hour<0||hour>=24)
    return {ok:false,reason:'This meal is not offered here.'};
  if(menu.hub&&!isLondonDiningVisit(save))return {ok:false,reason:'Check in at Southbank Listening Hall first.'};
  if(!servingHours(hour,menu.open))return {ok:false,reason:menu.drink?'The kitchen is closed.':'The diner kitchen is closed.'};
  const key=menuKey(menu),prior=readSlice(save,'restaurantMeals')[key];
  const serviceDay=menu.open[0]>menu.open[1]&&hour<menu.open[1]?Math.max(1,day-1):day;
  if(Number.isSafeInteger(prior?.day)&&prior.day>=serviceDay)return {ok:false,already:true,reason:'You already had a plate here today.'};
  const cash=Number(save.profile.cash);
  if(!Number.isFinite(cash)||cash<menu.price)return {ok:false,reason:`This plate costs $${menu.price}.`};
  return {ok:true,menu,cash,key,serviceDay};
}

export function buyRestaurantMeal(save, offerId, {venueId,hub,day,hour,at=Date.now()}={}) {
  const status=restaurantMealStatus(save,offerId,{venueId,hub,day,hour});
  if(!status.ok)return {...status,save};
  const {menu,cash,key,serviceDay}=status, receipt={id:menu.id,venueId:menu.venueId,...(menu.hub?{hub:menu.hub}:{}),
    day:serviceDay,hour,at,paid:menu.price};
  const paid={...save,profile:{...save.profile,cash:cash-menu.price}};
  const stats=needEffects(readActivities(save).stats,{hunger:34,mood:4});
  const fed=writeActivities(paid,{stats},'restaurant-meal');
  const next=writeSlice(fed,'restaurantMeals',{...readSlice(save,'restaurantMeals'),[key]:receipt},'restaurant-meal:'+key,at);
  return {ok:true,save:next,receipt,message:`${menu.label} · $${menu.price} paid.`};
}
