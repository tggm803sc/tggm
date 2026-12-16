import { furnitureAdvertisements } from './furniture-advertisements.js';
import { ownsBuildZone, readRoom } from './furniture-room.js';
import { readNeeds, needEffects } from './needs.js';
import { readSlice, writeSlice } from './life-save.js';
import { availableFurnitureSeat } from '../game/furniture-seating.js';

/** The bought model and its authored stand slot are authoritative. */
export function availableApartmentSnack(save,player,colliders=[]){
 if(!ownsBuildZone(save)||!Number.isFinite(player?.x)||!Number.isFinite(player?.z))return null;
 const options=furnitureAdvertisements(readRoom(save),{colliders:colliders.filter(b=>!b.tag?.startsWith('bought:'))});
 return options.filter(o=>o.action==='snack'&&o.clear&&availableFurnitureSeat([o.slot],player,colliders))
  .sort((a,b)=>Math.hypot(a.slot.x-player.x,a.slot.z-player.z)-Math.hypot(b.slot.x-player.x,b.slot.z-player.z))[0]||null;
}

export function eatApartmentSnack(save,{player,colliders=[],day,hour,id}={},at=Date.now()){
 const fail=reason=>({ok:false,reason,save});
 if(!Number.isInteger(day)||day<0||!Number.isFinite(hour)||hour<0||hour>=24)return fail('Game time is unavailable.');
 const snack=availableApartmentSnack(save,player,colliders);
 if(!snack||snack.id!==id)return fail('Stand on clear floor in front of your fridge.');
 const current=readNeeds(save);
 if(current.hunger>=100)return fail('You are not hungry right now.');
 const activities=readSlice(save,'activities');
 const slot=day*24+Math.floor(hour);
 if(Number.isFinite(activities.apartmentSnackHour)&&activities.apartmentSnackHour>=slot)return fail('You already grabbed a snack this game hour.');
 const next=needEffects(current,snack.effects);
 const gain=next.hunger-current.hunger;
 return {ok:true,gain,save:writeSlice(save,'activities',{...activities,stats:next,apartmentSnackHour:slot},'life:apartment-snack',at)};
}
