import { SCENE_GATES } from '../geo/guidance.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt } from './foot-physics.js';

// One northbound in-game dispatch. This is not a real service timetable.
export const EXPRESS_LINE = '77x-express-northbound';
export const EXPRESS_ROCK_HILL = Object.freeze({
  scene:'scene-corridor', name:'Rock Hill Fuel & Go',
  coach:Object.freeze({x:-33.4,z:615.1,heading:0}),
  curb:Object.freeze({x:-31.85,z:615}),
});
const GATE = SCENE_GATES[EXPRESS_ROCK_HILL.scene].outbound;
export const EXPRESS_CHARLOTTE = Object.freeze({
  scene:GATE.scene, name:'Charlotte · 721 East',
  // Reverse-facing map edge of the existing apartments -> I-77 road link.
  // Eastbound entry stays on its existing signed paved driveway.
  entry:Object.freeze({x:-28,z:23.3,heading:Math.PI/2}),
  coach:Object.freeze({x:-12.1,z:23.3,heading:Math.PI/2}),
  // Right-front door in the eastbound heading, on the resident crossing.
  curb:Object.freeze({x:-9.9,z:21.55,heading:Math.PI}),
});

const CRUISE=14, ACCEL=2.4, BRAKE=3.4;
const HALF_LENGTH=3.1, HALF_WIDTH=1.1, HEIGHT=3.05;
const EPS=1e-7;
const point=(x,z)=>({x,z});
const lerp=(a,b,t)=>point(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const finitePoint=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const overlaps=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ&&
  (b.minY??b.y??0)<HEIGHT&&(b.maxY??b.top??Infinity)>0;

export function expressCoachBounds(pose, margin=0) {
  const x=Math.abs(Math.sin(pose.heading))*HALF_LENGTH+Math.abs(Math.cos(pose.heading))*HALF_WIDTH+margin;
  const z=Math.abs(Math.cos(pose.heading))*HALF_LENGTH+Math.abs(Math.sin(pose.heading))*HALF_WIDTH+margin;
  return {minX:pose.x-x,maxX:pose.x+x,minZ:pose.z-z,maxZ:pose.z+z,minY:0,maxY:HEIGHT};
}

// Rounded short turns keep the assigned bus straight in its berth and
// along the gate. Pre-sample these authored curves by distance, not by time.
function pack(points) {
  const samples=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    const round=Math.min(4,length(a,b)*.35,length(b,c)*.35);
    const from=lerp(b,a,round/length(a,b)),to=lerp(b,c,round/length(b,c));
    samples.push(from);
    for(let j=1;j<=12;j++){
      const t=j/12;
      samples.push(lerp(lerp(from,b,t),lerp(b,to,t),t));
    }
  }
  samples.push(points.at(-1));
  const edges=[];
  let total=0;
  for(let i=1;i<samples.length;i++){
    const from=samples[i-1],to=samples[i],d=length(from,to);
    if(d<=EPS)continue;
    edges.push({from,to,start:total,d,heading:Math.atan2(to.x-from.x,to.z-from.z)});
    total+=d;
  }
  return {total, at(distance){
    const dst=clamp(distance,0,total);
    const e=edges.find(e=>dst<e.start+e.d)||edges.at(-1);
    return {...lerp(e.from,e.to,clamp((dst-e.start)/e.d,0,1)),heading:e.heading};
  }};
}

// Lane-centred travel on the existing service road, through the protected
// northbound shoulder merge at z691..760, then the actual I-77 gate. This
// intentionally starts in Rock Hill: no unbuilt Chester feeder is implied.
const highway=pack([
  EXPRESS_ROCK_HILL.coach, point(-33.4,619.2), point(-30.25,631),
  point(-9.75,703), point(2.6,753), point(2.6,GATE.at),
]);
const charlotte=pack([EXPRESS_CHARLOTTE.entry, EXPRESS_CHARLOTTE.coach]);
export const EXPRESS_CORRIDOR_LENGTH=highway.total;
export const EXPRESS_ARRIVAL_LENGTH=charlotte.total;
export const expressCorridorPose=distance=>highway.at(distance);
export const expressArrivalPose=distance=>charlotte.at(distance);

function extractGeometry(info, blockers) {
  if(info?.root?.name!==EXPRESS_CHARLOTTE.scene || !info?.bounds || !Array.isArray(info?.grounds) ||
     !Array.isArray(info?.colliders) || !Array.isArray(info?.map?.roads) || !Array.isArray(blockers)) return null;
  const road=info.map.roads.find(r=>r.width>=9.99 && r.from?.z===24&&r.to?.z===24 &&
    Math.min(r.from.x,r.to.x)<=-32&&Math.max(r.from.x,r.to.x)>=-9);
  if(!road)return null;
  return {index:buildSurfaceIndex(info.grounds),bounds:info.bounds,obstacles:[...info.colliders,...blockers]};
}

function arrivalCurb(g) {
  const {x,z,heading}=EXPRESS_CHARLOTTE.curb;
  const ground=groundAt(g.index,x,z,{feetY:.28});
  if(!ground || blockedByCapsule([...g.obstacles,expressCoachBounds(EXPRESS_CHARLOTTE.coach)],x,z,ground.top))return null;
  return {x,y:ground.top,z,heading};
}

// Pass the destination's authored scene-info after dressRoadLinks, before
// destroying/disconnecting the existing corridor view. Dynamic blockers can
// include a parked car, a pedestrian crossing, or another waiting coach.
export function preflightExpressArrival(info, blockers=[]) {
  const g=extractGeometry(info,blockers);
  if(!g)return {ok:false,reason:'missing-authored-apartment-driveway'};
  for(let d=0;;d=Math.min(charlotte.total,d+.25)){
    const p=charlotte.at(d), b=expressCoachBounds(p,.02);
    const pavementMinZ=b.minX<-15 ? 19 : 17;
    if(b.minX<g.bounds.minX||b.maxX>g.bounds.maxX||b.minZ<Math.max(g.bounds.minZ,pavementMinZ)||
       b.maxZ>Math.min(g.bounds.maxZ,27)||
       [b.minX,b.maxX].some(x=>[b.minZ,b.maxZ].some(z=>!groundAt(g.index,x,z,{feetY:.28})))||
       g.obstacles.some(o=>overlaps(b,o)))return {ok:false,reason:'apartment-coach-path-blocked'};
    if(d===charlotte.total)break;
  }
  const curb=arrivalCurb(g);
  return curb?{ok:true,entry:{...EXPRESS_CHARLOTTE.entry},curb}:
    {ok:false,reason:'apartment-curb-blocked'};
}

// Only an actual stopped, reserved coach in the shared Rock Hill berth
// can start this ride. Integration owns bay reservation and fare handling.
export function boardExpress({scene,player,coach,checkpoint=null,look=0}={}) {
  if(scene!==EXPRESS_ROCK_HILL.scene||!finitePoint(player)||!finitePoint(coach)||
     coach.id!==EXPRESS_LINE||!coach.atStop||!Number.isFinite(coach.speed)||Math.abs(coach.speed)>.05||
     !Number.isFinite(coach.heading)||Math.cos(coach.heading)<.98||
     length(player,EXPRESS_ROCK_HILL.curb)>1.65||length(coach,EXPRESS_ROCK_HILL.coach)>.2)return null;
  return {lineId:EXPRESS_LINE,scene,phase:'corridor',distance:0,pose:highway.at(0),speed:0,
    role:'passenger',seat:'window',look:Number.isFinite(look)?look:0, stopQueued:false,
    checkpoint, handoff:null};
}

export function requestExpressStop(run) {
  // This pilot has no safe intermediate stop after Fuel & Go. Exit at the
  // only next door opening, never on I-77 or during the scene transition.
  return run?.role==='passenger'?{...run,stopQueued:true}:run;
}

export function advanceExpress(run,seconds,{
  clear, arrivalInfo,arrivalBlockers=[],look=run?.look,
}={}) {
  if(!run||!['corridor','approach'].includes(run.phase)||run.lineId!==EXPRESS_LINE||
     !Number.isFinite(seconds)||seconds<=0||typeof clear!=='function')return run;
  const segment=run.phase==='corridor'?highway:charlotte;
  const dt=clamp(seconds,0,.1);
  const remaining=segment.total-run.distance;
  // Brake naturally from interstate speed to driveway speed before the seam.
  const target=run.phase==='corridor'?Math.min(CRUISE,Math.sqrt(25+2*BRAKE*Math.max(0,remaining))):
    Math.min(5,Math.sqrt(2*BRAKE*Math.max(0,remaining)));
  const speed=Math.max(0,run.speed+clamp(target-run.speed,-BRAKE*dt,ACCEL*dt));
  const distance=Math.min(segment.total,run.distance+speed*dt);
  const pose=segment.at(distance);
  if(clear(pose,run.pose)!==true)return {...run,speed:0};
  const state={...run,distance,pose,speed,look:Number.isFinite(look)?look:run.look};
  if(distance<segment.total-EPS)return state;
  if(run.phase==='approach')return {...state,phase:'terminal',speed:0};

  // Do not transfer on a timer, a future estimate, or an arbitrary coordinate.
  // Ground integration should stop at this authored gate if loading is slow.
  const prepared=preflightExpressArrival(arrivalInfo,arrivalBlockers);
  if(pose[GATE.axis]+EPS<GATE.at||Math.cos(pose.heading)<.98||!prepared.ok)
    return {...state,speed:0,handoff:null};
  return {...state,phase:'handoff',handoff:{from:run.scene,to:GATE.scene,
    gate:pose,entry:prepared.entry, speed:Math.min(speed,5), sourceVisual:'corridor-forecourt'}};
}

// The renderer may rebuild/remount the coach under the existing road-scene
// seam. Retain one logical passenger, ticket, look and seat. There is no
// implied seamless chunk streaming or guarantee against a loading fade.
export function commitExpressHandoff(run,{scene,info,blockers=[]}={}) {
  if(!run||run.phase!=='handoff'||run.scene!==EXPRESS_ROCK_HILL.scene||
     run.lineId!==EXPRESS_LINE||run.role!=='passenger'||scene!==GATE.scene||
     run.handoff?.to!==scene||run.distance<highway.total-EPS||
     !finitePoint(run.pose)||!Number.isFinite(run.pose.heading)||run.pose[GATE.axis]+EPS<GATE.at||
     length(run.pose,highway.at(highway.total))>EPS||Math.cos(run.pose.heading)<.98)return run;
  const checked=preflightExpressArrival(info,blockers);
  if(!checked.ok)return run;
  return {...run,scene,phase:'approach',distance:0,pose:charlotte.at(0),speed:Number.isFinite(run.handoff.speed)?clamp(run.handoff.speed,0,5):0,handoff:null};
}

export function disembarkExpress(run,{info,blockers=[]}={}) {
  if(!run||run.phase!=='terminal'||run.scene!==EXPRESS_CHARLOTTE.scene||
     run.role!=='passenger'||run.distance<charlotte.total-EPS||
     !finitePoint(run.pose)||length(run.pose,EXPRESS_CHARLOTTE.coach)>EPS)return null;
  const geometry=extractGeometry(info,blockers);
  const curb=geometry&&arrivalCurb(geometry);
  return curb?{state:{...run,phase:'complete',role:null,stopQueued:false},player:curb}:null;
}
