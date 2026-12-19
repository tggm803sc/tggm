import {
  authorizeRockHillCrossover, canAdvanceRockHillReturn, ROCK_RETURN_ARRIVAL, ROCK_RETURN_CHARLOTTE,
  ROCK_RETURN_CORRIDOR_LENGTH, ROCK_RETURN_CROSSING_END, ROCK_RETURN_HOLD_DISTANCE, ROCK_RETURN_LINE,
  rockHillReturnPose, rockReturnFootprint,
} from './rock-hill-return-frontage.js';
import { roadLinksFor } from '../world-road-links.js';

const LINK=roadLinksFor(ROCK_RETURN_CHARLOTTE.scene).find(link=>link.id==='apartments-i77-south');
const START=ROCK_RETURN_CHARLOTTE.coach;
export const ROCK_RETURN_DRIVEWAY_LENGTH=START.x-(LINK.edge-.12);
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export function rockReturnDrivewayPose(distance){
  const x=START.x-clamp(distance,0,ROCK_RETURN_DRIVEWAY_LENGTH);
  const t=clamp(distance/8.5,0,1);
  const drop=START.z-23.6;
  const z=START.z-drop*t*t*(3-2*t);
  const tangent=t>0&&t<1?-drop*6*t*(1-t)/8.5:0;
  return {x,z,heading:Math.atan2(-1,tangent)};
}
const near=(a,b,range)=>a&&b&&Math.hypot(a.x-b.x,a.z-b.z)<=range;

export function boardRockHillReturn({coach,curb,checkpoint,lease}={}){
  if(!lease?.held||lease.line!==ROCK_RETURN_LINE||lease.destination!==ROCK_RETURN_ARRIVAL.id||
     !coach?.atStop||!near(coach.pose,START,.13)||!near(curb,ROCK_RETURN_CHARLOTTE.curb,1.65)||!checkpoint)return null;
  return {line:ROCK_RETURN_LINE,role:'passenger',seat:'window',look:.62,scene:ROCK_RETURN_CHARLOTTE.scene,
    phase:'driveway',distance:0,pose:rockReturnDrivewayPose(0),speed:0,stopQueued:false,checkpoint,
  };
}

export function stepRockHillReturn(ride,seconds,{clear,lease,trafficClear}={}){
  if(!ride||ride.role!=='passenger'||ride.line!==ROCK_RETURN_LINE||!Number.isFinite(seconds)||seconds<=0||
     typeof clear!=='function'||!['driveway','to-pocket','wait-cross','crossing','frontage'].includes(ride.phase))return ride;
  if(ride.phase==='wait-cross'){
    const permit=authorizeRockHillCrossover({pose:ride.pose,lease,crossoverClear:trafficClear});
    return permit?{...ride,phase:'crossing',permit}:ride;
  }
  const driveway=ride.phase==='driveway', pocket=ride.phase==='to-pocket', crossing=ride.phase==='crossing';
  const total=driveway?ROCK_RETURN_DRIVEWAY_LENGTH:pocket?ROCK_RETURN_HOLD_DISTANCE:ROCK_RETURN_CORRIDOR_LENGTH;
  const cruise=driveway?4.6:pocket?9:crossing?5:8;
  const remain=Math.max(0,total-ride.distance);
  const goal=driveway?cruise:Math.min(cruise,Math.sqrt(6.8*remain));
  const dt=Math.min(.1,seconds),speed=Math.max(0,ride.speed+clamp(goal-ride.speed,-3.4*dt,2.4*dt));
  const distance=Math.min(total,ride.distance+speed*dt);
  const pose=(driveway?rockReturnDrivewayPose:rockHillReturnPose)(distance);
  const allowed=driveway?clear(rockReturnFootprint(pose),rockReturnFootprint(ride.pose)):
    canAdvanceRockHillReturn({from:ride.distance,to:distance,lease,permit:ride.permit,clear});
  if(allowed!==true)return {...ride,speed:0};
  const gateSource=driveway&&ride.pose.x>=LINK.edge&&pose.x<LINK.edge?ride.pose:ride.gateSource;
  const moved={...ride,pose,distance,speed,gateSource};
  if(crossing&&distance>=ROCK_RETURN_CROSSING_END)return {...moved,phase:'frontage'};
  if(distance<total-.0000001)return moved;
  if(driveway)return {...moved,phase:'gate'};
  if(pocket)return {...moved,phase:'wait-cross',speed:0};
  return {...moved,phase:'terminal',speed:0};
}

export function carryRockHillReturn(ride,handoff){
  if(ride?.phase!=='gate'||handoff?.to!==ROCK_RETURN_ARRIVAL.scene||handoff.role!=='passenger')return ride;
  return {...ride,scene:handoff.to,phase:'to-pocket',distance:0,pose:handoff.pose,speed:handoff.speed,gateSource:null};
}
