import { activeVehicleId, applyRefuel, garageVehicles, refuelQuote } from '../garage.js';

// Local Chester street frame, west of both the garage and the Okafor lot.
// Main Street's drive lanes end at z=16.5. The private lot starts at x=-74.5.
// The entry crosses the existing sidewalk, without removing its crossings.
export const CHESTER_FUEL_BAY=Object.freeze({
  id:'main-street-garage-outdoor-bay',x:-83,z:25.4,
  minX:-86.05,maxX:-79.95,minZ:20.8,maxZ:30.0,
  label:'Main Street Garage · Outdoor Fuel',openHour:6,closeHour:22,
});
export const PALMETTO_FUEL_BAY_ID='palmetto-fuel-go-bay';
export function palmettoFuelBay(x,z){
  return {id:PALMETTO_FUEL_BAY_ID,x,z,minX:x-4.8,maxX:x+4.8,minZ:z-1.55,maxZ:z+1.55,
    heading:Math.PI/2,label:'Palmetto Fuel & Go',openHour:6,closeHour:22};
}
export const CROSS_POINTE_FUEL_BAY=Object.freeze({
  id:'rock-hill-cross-pointe-fuel-bay',x:-108.8,z:435,
  minX:-113.4,maxX:-104.2,minZ:433.4,maxZ:436.6,heading:Math.PI/2,
  label:'Cross Pointe Fuel',openHour:6,closeHour:22,
});
export const TOWN_PLAZA_FUEL_BAY=Object.freeze({
  id:'charlotte-town-plaza-fuel-bay',x:135.4,z:163,
  minX:130.8,maxX:140,minZ:161.4,maxZ:164.6,heading:Math.PI/2,
  label:'Town Center Fuel',openHour:6,closeHour:22,
});
const MAX_STOP_SPEED=.40,ALIGN=Math.cos(Math.PI/13);

export function nearChesterFuelBay(p,bay){
  return Boolean([CHESTER_FUEL_BAY.id,PALMETTO_FUEL_BAY_ID,CROSS_POINTE_FUEL_BAY.id,TOWN_PLAZA_FUEL_BAY.id].includes(bay?.id)&&Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&
    p.x>=bay.minX-1&&p.x<=bay.maxX+1&&p.z>=bay.minZ-.75&&p.z<=bay.maxZ+.75);
}

export function chesterFuelQuote(save,ctx={}){
  const quiet=(reason)=>({ok:false,reason});
  const allowedScene=ctx.bay?.id===CROSS_POINTE_FUEL_BAY.id
    ? ctx.sceneId==='scene-corridor'
    : ctx.bay?.id===TOWN_PLAZA_FUEL_BAY.id
      ? ctx.sceneId==='scene-district'
      : ['scene-family-home','scene-neighborhood'].includes(ctx.sceneId);
  if(!ctx.freeRoam||!ctx.onDriverSeat||!allowedScene||
      !nearChesterFuelBay(ctx,ctx.bay)||ctx.unsafe)
    return quiet('Pull the car into the marked outdoor fuel bay.');
  if(!Number.isFinite(ctx.hour)||ctx.hour<ctx.bay.openHour||ctx.hour>=ctx.bay.closeHour)
    return quiet(ctx.bay.label+' · open 6 a.m.–10 p.m.');
  if(!Number.isFinite(ctx.speed)||Math.abs(ctx.speed)>MAX_STOP_SPEED)
    return quiet('Stop fully inside the striped fuel bay.');
  const {heading,halfWidth,halfLength,x,z,bay}=ctx;
  if(![heading,halfWidth,halfLength].every(Number.isFinite)||halfWidth<=0||halfLength<=0||
      halfWidth>2.4||halfLength>5.0||Math.abs(Math.cos(heading-(bay.heading||0)))<ALIGN)
    return quiet('Line the car up with the bay stripes.');
  // Bounding projection of the actual rotated car, with a margin on all sides.
  const dx=Math.abs(Math.cos(heading))*halfWidth+Math.abs(Math.sin(heading))*halfLength+.16;
  const dz=Math.abs(Math.sin(heading))*halfWidth+Math.abs(Math.cos(heading))*halfLength+.16;
  if(x-dx<bay.minX||x+dx>bay.maxX||z-dz<bay.minZ||z+dz>bay.maxZ)
    return quiet('Pull the entire car inside the striped fuel bay.');
  const car=garageVehicles(save).find(entry=>entry.id===ctx.vehicleId);
  if(!save?.profile||!car||activeVehicleId(save)!==car.id||!Number.isFinite(car.fuel))
    return quiet('Only the currently driven owned car can refuel here.');
  const cost=refuelQuote(car);
  if(!cost)return quiet('Tank full · no purchase needed.');
  if(!Number.isFinite(save.profile.cash)||save.profile.cash<cost)
    return quiet('A full tank costs $'+cost+' in game cash.');
  return {ok:true,bayId:bay.id,vehicleId:car.id,name:car.name,fuel:car.fuel,cost};
}

export function completeChesterRefuel(save,quote,ctx,at=Date.now()){
  const current=chesterFuelQuote(save,ctx);
  if(!current.ok)return {...current,save};
  if(!quote?.ok||current.bayId!==quote.bayId||current.vehicleId!==quote.vehicleId||current.cost!==quote.cost||current.fuel!==quote.fuel)
    return {ok:false,reason:'Fuel or vehicle changed. Ask for a fresh quote.',save};
  const applied=applyRefuel(save,current.vehicleId,at);
  return applied?{ok:true,...applied}:{ok:false,reason:'The fuel purchase could not be applied.',save};
}

/** Refused storage never publishes or credits the candidate checkout. */
export function commitChesterRefuel(save,quote,ctx,write,at=Date.now()){
  const candidate=completeChesterRefuel(save,quote,ctx,at);
  if(!candidate.ok)return candidate;
  try{
    const receipt=write(candidate.save);
    if(receipt?.ok)return {...candidate,save:receipt.save||candidate.save};
  }catch{/* A denied save has the same no-charge behavior. */}
  return {ok:false,reason:'Fuel could not be saved. You were not charged.',save};
}
