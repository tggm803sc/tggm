import { normalizeNeeds } from './needs.js';
import { FURNITURE_CATALOG, footprint, furnitureSlots } from './furniture-room.js';
import { availableFurnitureSeat } from '../game/furniture-seating.js';

// Advertisements are previews, not applied needs. Existing save and animation
// owners keep authority. This does not create a second AI loop or move anyone.
const NEED_ORDER=['hunger','energy','comfort','stress'];
const CATALOG=new Map(FURNITURE_CATALOG.map(item=>[item.id,item]));
const HUNGER_GAIN=25;
const clearFloor=(slot,colliders)=>slot.approachX>=6.42&&slot.approachX<=17.58&&
  slot.approachZ>=2.02&&slot.approachZ<=7.58&&
  Boolean(availableFurnitureSeat([slot],{x:slot.approachX,z:slot.approachZ},colliders));

export function furnitureAdvertisements(room,{colliders=[]}={}){
  if(!Array.isArray(room?.items))return [];
  const items=room.items.filter(i=>i&&CATALOG.has(i.catalogId)&&Number.isFinite(i.x)&&
    Number.isFinite(i.z)&&[0,90,180,270].includes(i.rotation)).slice(0,8);
  const obstacles=[...colliders,...items.map(footprint).filter(Boolean)];
  const seats=furnitureSlots({items}).map(slot=>({
    id:slot.id,action:'sit',label:slot.label,slot,effects:{comfort:12,energy:4,stress:-5},
    clear:clearFloor(slot,obstacles),availableInLive:true,
  }));
  const appliances=items.filter(i=>i.catalogId==='tgg-compact-fridge').map(i=>{
    const model=CATALOG.get(i.catalogId),heading=i.rotation*Math.PI/180,dist=model.d/2+0.52;
    const x=i.x+Math.sin(heading)*dist,z=i.z+Math.cos(heading)*dist;
    const slot={id:'bought:'+i.id+':snack',kind:'stand',x,y:0,z,heading:(heading+Math.PI)%(2*Math.PI),
      approachX:x,approachZ:z,colliderTag:'bought:'+i.id};
    return {id:slot.id,action:'snack',label:model.label,slot,effects:{hunger:HUNGER_GAIN},
      clear:clearFloor(slot,obstacles),availableInLive:false};
  });
  return [...seats,...appliances];
}

export function suggestFurnitureAction(stats,options,{planned=false}={}){
  const needs=normalizeNeeds(stats);
  const urgency=key=>Math.max(0,50-(key==='stress'?100-needs.stress:needs[key]));
  const candidates=options.filter(c=>c.clear&&(planned||c.availableInLive)).map(c=>{
    const byNeed=NEED_ORDER.map(key=>[key,urgency(key)*Math.max(0,(c.effects[key]||0)*(key==='stress'?-1:1))]);
    byNeed.sort((a,b)=>b[1]-a[1]);
    return {option:c,need:byNeed[0][0],score:byNeed.reduce((a,x)=>a+x[1],0)};
  }).filter(c=>c.score>0);
  candidates.sort((a,b)=>b.score-a.score||a.option.id.localeCompare(b.option.id));
  return candidates[0]??null;
}
