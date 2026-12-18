import { applyAvatarToSave } from '../avatar-config.js';
import { normalizeDrip } from '../avatar/drip.js';

export const CHESTER_CUTS=Object.freeze([
  Object.freeze({id:'wave-fade',label:'Wave fade',price:24}),
  Object.freeze({id:'textured-crop',label:'Textured crop',price:26}),
  Object.freeze({id:'short-locs',label:'Short loc cleanup',price:28}),
]);
export const chesterBarberOpen=hour=>Number.isFinite(hour)&&hour>=9&&hour<19;

export function playChesterHaircut(save,choice,{hour,total,confirm=false}={}){
  const fail=reason=>({ok:false,reason,save});
  const cut=CHESTER_CUTS.find(row=>row.id===choice);
  if(!chesterBarberOpen(hour)||!cut||confirm!==true||total!==cut.price)return fail('Choose a posted cut during barbershop hours.');
  if(!save?.profile?.avatar||!Number.isSafeInteger(save.profile.cash)||save.profile.cash<cut.price)return fail('Not enough in-game cash for this cut.');
  const drip=normalizeDrip(save.profile.avatar.drip);
  if(drip.hair===cut.id)return fail('Jordan already has that cut.');
  const update=applyAvatarToSave(save,{...save.profile.avatar,drip:{...drip,hair:cut.id}});
  if(!update.ok)return fail('The haircut could not be applied.');
  return {ok:true,save:{...update.save,profile:{...update.save.profile,cash:save.profile.cash-cut.price}},message:cut.label+' · $'+cut.price};
}
