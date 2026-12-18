/** Reusable life-simulation furniture interaction. Coordinates are metres.
 * A seat is a presentation anchor, not a teleport of the walking capsule.
 * Approach/exit remain on verified clear floor; furniture stays solid.
 */
import { blockedByCapsule, FOOT } from './foot-physics.js';
import { readApartment } from '../life/apartments.js';

export const HOME_FURNITURE_SEATS = Object.freeze([
  Object.freeze({id:'home-sofa-left',label:'sofa',x:-6.85,z:4.72,y:0.52,heading:0,approachX:-7.14,approachZ:5.60,colliderTag:'sofa'}),
  Object.freeze({id:'home-sofa-right',label:'sofa',x:-5.15,z:4.72,y:0.52,heading:0,approachX:-4.86,approachZ:5.60,colliderTag:'sofa'}),
]);
export const HOME_DINING_SEATS=Object.freeze([
  [5.3,4,5.3,3.27,0],
  [6.7,4,6.7,3.27,0],
  // Give the torso 6 cm of extra clearance from the table edge.
  [6.96,4.7,7.69,4.7,-Math.PI/2],
].map(([x,z,approachX,approachZ,heading],index)=>Object.freeze({
  id:'home-dining-'+index,label:'dining chair',kind:'sit',x,z,y:.45,heading,approachX,approachZ,
  colliderTag:'home-dining-chair-'+index,context:'dining',
})));
// The standing capsule stays beside the bed; only the rendered body moves
// to the bedding. Legacy saves use their existing completed 'bed' milestone.
const APARTMENT_BED_REST = Object.freeze({
  id: '2b-bed-rest', label: 'bed', kind: 'sleep',
  x: 15.4, z: 4.6, y: 0.79, heading: Math.PI,
  approachX: 13.91, approachZ: 4.35, colliderTag: 'bed',
});
export function apartmentBedRest(save) {
  const apartment = readApartment(save);
  return apartment.lease?.unitId === '2b' && apartment.keys && apartment.movedIn.includes('bed')
    ? APARTMENT_BED_REST : null;
}
export const SEAT_DURATION = 0.65;
const clamp = n => Math.max(0,Math.min(1,n));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = t => t*t*(3-2*t);

/** A clear short path, shared by immediate sits, auto-approach and fixture
 * context. Sample more often than the walking solver's collision radius. */
export function furniturePathClear(from, to, colliders, { feetY=0, radius=FOOT.radius, height=FOOT.height }={}) {
  if (![from?.x,from?.z,to?.x,to?.z,feetY,radius,height].every(Number.isFinite)) return false;
  const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.10));
  if(steps>90)return false;
  for(let i=0;i<=steps;i++){
    const t=i/steps;
    if(blockedByCapsule(colliders,mix(from.x,to.x,t),mix(from.z,to.z,t),feetY,{radius,height}))return false;
  }
  return true;
}

export function furnitureSeatApproaches(seat) {
  if(!seat)return [];
  return seat.approaches?.length ? seat.approaches : [{x:seat.approachX,z:seat.approachZ}];
}

function findFurnitureSeat(seats, player, colliders, radius, auto, occupied) {
  if (!Number.isFinite(player?.x) || !Number.isFinite(player?.z)) return null;
  const feetY=Number.isFinite(player.y)?player.y:0;
  if(blockedByCapsule(colliders,player.x,player.z,feetY))return null;
  let best=null, distance=Infinity;
  for(const seat of seats || []) {
    if (occupied?.has(seat?.id)||![seat?.x,seat?.z,seat?.y,seat?.heading].every(Number.isFinite)) continue;
    const standY=Number.isFinite(seat.approachY)?seat.approachY:feetY;
    if(Math.abs(standY-feetY)>.20)continue;
    // Target furniture's own footprint is the seat; all other solid props
    // remain obstacles during the rendered seating movement.
    const other=(colliders||[]).filter(box=>!seat.colliderTag||box.tag!==seat.colliderTag);
    for(const at of furnitureSeatApproaches(seat)){
      if(![at.x,at.z].every(Number.isFinite))continue;
      const gap=Math.hypot(player.x-at.x,player.z-at.z);
      if(gap>radius||gap>=distance||blockedByCapsule(colliders,at.x,at.z,standY))continue;
      if(!furniturePathClear(player,at,colliders,{feetY}))continue;
      if(!furniturePathClear(auto?at:player,seat,other,{feetY:standY,radius:.20}))continue;
      best=seat.approachX===at.x&&seat.approachZ===at.z?seat:{...seat,approachX:at.x,approachZ:at.z};
      distance=gap;
    }
  }
  return best;
}

/** Only a nearby, clear approach can offer an immediate sit. */
export function availableFurnitureSeat(seats, player, colliders, radius=0.36) {
  return findFurnitureSeat(seats,player,colliders,radius,false);
}

/** Select a short, currently walkable route to the seat, never a teleport.
 * Callers must move with the normal foot solver and recheck the seated motion
 * once Jordan reaches the returned standing anchor. */
export function nearestFurnitureApproach(seats,player,colliders,{radius=2.25,occupiedSeatIds}={}) {
  return findFurnitureSeat(seats,player,colliders,Math.max(0,Math.min(3,radius)),true,occupiedSeatIds);
}

export function beginFurnitureSeat(seat, player) {
  return {seat, origin:{x:player.x,y:player.y||0,z:player.z,heading:player.heading||0}, phase:'sitting-down',amount:0};
}
export function requestFurnitureStand(state) {
  if(!state || state.phase==='standing-up') return state;
  return {...state,phase:'standing-up'};
}
export function advanceFurnitureSeat(state, delta, reduced=false) {
  if(!state) return null;
  const step=reduced?1:Math.max(0,Number.isFinite(delta)?delta:0)/SEAT_DURATION;
  if(state.phase==='standing-up'){
    const amount=clamp(state.amount-step);
    return amount===0?null:{...state,amount};
  }
  const amount=clamp(state.amount+step);
  return {...state,amount,phase:amount===1?'seated':'sitting-down'};
}
export function furnitureSeatPose(state, standingHipY, hipClearance=0.08) {
  const {seat,origin}=state;
  const w=smooth(clamp(state.amount));
  const turn=Math.atan2(Math.sin(seat.heading-origin.heading),Math.cos(seat.heading-origin.heading));
  return {
    x:mix(origin.x,seat.x,w),z:mix(origin.z,seat.z,w),
    heading:origin.heading+turn*w,weight:w,
    pelvisY:mix(origin.y+standingHipY,seat.y+hipClearance,w),
    hip:-Math.PI/2*w,knee:Math.PI/2*w,
  };
}
