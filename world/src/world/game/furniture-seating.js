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
// The matching named chair is deliberately not a generic furniture action.
// A single breakfast interaction owns sit, eat, and stand in that order.
export const FAMILY_BREAKFAST_SEAT = Object.freeze({
  id: 'home-breakfast-chair', label: 'dining chair', kind: 'breakfast',
  x: 6.7, z: 3.98, y: 0.45, heading: 0, approachX: 6.7, approachZ: 3.0,
  colliderSeatId: 'home-breakfast-chair',
});
export const FAMILY_BREAKFAST_SECONDS = 2.4;
// The cursor travels from the plate to the mouth twice; it remains readable
// without the motion when the player prefers reduced motion.
export function breakfastBiteProgress(seconds, reduced = false) {
  if (reduced) return 0;
  const t = clamp(seconds / FAMILY_BREAKFAST_SECONDS);
  return Math.sin(t * Math.PI * 2) ** 2;
}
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

/** Only a nearby, clear approach can offer a seat; do not cross another prop. */
export function availableFurnitureSeat(seats, player, colliders, radius=0.36) {
  if (!Number.isFinite(player?.x) || !Number.isFinite(player?.z)) return null;
  let best=null, distance=Infinity;
  for(const seat of seats || []) {
    if (![seat.x,seat.z,seat.y,seat.heading,seat.approachX,seat.approachZ].every(Number.isFinite)) continue;
    const gap=Math.hypot(player.x-seat.approachX,player.z-seat.approachZ);
    if(gap>radius || gap>=distance) continue;
    if(blockedByCapsule(colliders,player.x,player.z,0) ||
       blockedByCapsule(colliders,seat.approachX,seat.approachZ,0)) continue;
    // The rendered body may enter its own cushion, never another piece of
    // furniture. Use a conservative body-centre sweep for this short motion.
    const other=(colliders||[]).filter(box=>seat.colliderSeatId
      ? box.seatId!==seat.colliderSeatId : box.tag!==seat.colliderTag);
    let clear=true;
    for(let i=0;i<=12;i++){
      const t=i/12;
      if(blockedByCapsule(other,mix(player.x,seat.x,t),mix(player.z,seat.z,t),0,{radius:0.20,height:FOOT.height})){
        clear=false;break;
      }
    }
    if(clear){best=seat;distance=gap;}
  }
  return best;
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
