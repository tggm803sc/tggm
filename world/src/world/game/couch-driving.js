import { createVehicleState, resolveVehicleFootprint, stepVehicle } from '../driving.js';
import { vehicleConfig } from './vehicle-config.js';

const LIMIT=5;
const REVERSE=2.3;
const inset=.05;
const closed=(id,title,z,minZ,maxZ,paint)=>Object.freeze({id,title,paint,
  start:Object.freeze({x:-175.5,z,heading:Math.PI/2}),
  bounds:Object.freeze({minX:-180,maxX:-151.8,minZ,maxZ}),
});

/** Two separate lanes on the existing Chester US-321 Motors Yard apron. */
export const COUCH_DRIVE_LANES=Object.freeze([
  closed('family-sedan','Meridian Horizon',-127.35,-129.65,-125.05,'#c08352'),
  closed('suv','Crown Summit',-122.49,-124.85,-120.15,'#4a80aa'),
]);
const finite=n=>Number.isFinite(n)?n:0;
const unit=n=>Math.min(1,Math.max(0,finite(n)));

export function makeCouchCar(lane){
  const config=vehicleConfig(lane.id);
  const footprint={radius:config.collision.halfWidth??config.collision.radius,halfLength:config.collision.halfLength??1.3};
  const spec={...config.tuning,maxSpeed:Math.min(LIMIT,config.tuning.maxSpeed),reverseSpeed:Math.min(REVERSE,config.tuning.reverseSpeed)};
  return {lane,spec,footprint,state:createVehicleState(lane.start)};
}

function withinLane(state,{radius,halfLength},bounds){
  const reachX=radius+Math.abs(Math.sin(state.heading))*halfLength;
  const reachZ=radius+Math.abs(Math.cos(state.heading))*halfLength;
  return state.x-reachX>=bounds.minX-inset&&state.x+reachX<=bounds.maxX+inset&&
    state.z-reachZ>=bounds.minZ-inset&&state.z+reachZ<=bounds.maxZ+inset;
}

/** Visible lane rails are static. No contact or state link to the other car. */
export function couchLaneWalls({minX,maxX,minZ,maxZ}){
  return [
    {minX:minX-2,maxX:minX,minZ:minZ-2,maxZ:maxZ+2},
    {minX:maxX,maxX:maxX+2,minZ:minZ-2,maxZ:maxZ+2},
    {minX:minX,maxX,minZ:minZ-2,maxZ:minZ},
    {minX:minX,maxX,minZ:maxZ,maxZ:maxZ+2},
  ];
}

export function couchPracticeInput(input,state,armed){
  if(!armed)return {throttle:0,steer:0,brake:1};
  const f=unit(input.forward),r=unit(input.reverse),stop=unit(input.brake);
  const steering=Math.min(1,Math.max(-1,-finite(input.x)));
  if(stop||(f&&r))return {throttle:0,steer:steering,brake:Math.max(stop,Math.min(f,r))};
  if((f&&state.speed<-.15)||(r&&state.speed>.15))return {throttle:0,steer:steering,brake:f||r};
  return {throttle:f-r,steer:steering,brake:0};
}

/** Use the native bicycle, tuner, and swept nose/centre/tail probes; keep the
 * whole car in its designated lane and discard a remaining overlap. */
export function tickCouchCar(car,input,armed,dt,colliders){
  const delta=Math.min(.1,Math.max(0,finite(dt)));
  const state=car.state;
  if(!delta)return {state,controls:couchPracticeInput(input,state,armed)};
  const travel=(Math.abs(state.speed)+car.spec.acceleration*delta)*delta;
  const substeps=Math.max(1,Math.ceil(delta/.05),Math.ceil(travel/car.footprint.radius));
  let next=state,controls=null;
  for(let i=0;i<substeps;i++){
    controls=couchPracticeInput(input,next,armed);
    const predicted=stepVehicle(next,controls,delta/substeps,car.spec);
    const resolved=resolveVehicleFootprint(predicted,colliders,car.footprint);
    if(!withinLane(resolved,car.footprint,car.lane.bounds)){
      next={...next,speed:0,steer:resolved.steer,impact:Math.abs(next.speed)};
      break;
    }
    next=resolved;
  }
  return {state:next,controls};
}
