// In-game coordinates only. The course uses the existing Chester road mesh;
// no physics shortcuts, real-world driving instructions, or street resets.
import { projectChesterDowntown } from '../geo/chester-downtown.js';
import { CHESTER_DOWNTOWN_WAYS } from '../geo/chester-downtown-source.js';
import { CHESTER_SC9_POINTS, SC9_ENTRY_X, SC9_EXIT_X, sc9PointAt } from '../life/chester-sc9-route.js';

const way = (id, reverse = false) => {
  const points = CHESTER_DOWNTOWN_WAYS.find(row => row.id === id).points.map(projectChesterDowntown);
  return reverse ? points.reverse() : points;
};
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const valid = p => Number.isFinite(p?.x) && Number.isFinite(p?.z);
const interpolate = (a,b,t) => ({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const at = (a,b,t=.5) => interpolate(a,b,t);
const link = (...paths) => paths.flat().filter((point,i,all) => i===0 || gap(point,all[i-1])>.02);
const gate = (p,label,radius=4.2) => ({...p,label,radius});
const freezeList = rows => Object.freeze(rows.map(Object.freeze));

const columbia = way('w129916664');
const main = way('w12166774');
const gadsden = way('w1516891978',true);
const church = way('w12167518',true);
const cadz = way('w12164708');
const pundt = way('w12167162');
const summit = at(church.at(-2),church.at(-1),.75);
const circuit = Object.freeze({
  id:'chester-downtown-circuit', label:'Downtown Chester Circuit', time:90, pace:14.4, lane:1.3,
  path:freezeList(link([summit],columbia,main,gadsden,church.slice(1,-1),[summit])),
  checkpoints:freezeList([
    gate(at(columbia[0],columbia[1],.72),'Columbia Street'),
    gate(at(main[0],main[1]),'Main Street'),
    gate(gadsden[1],'Gadsden Street'),
    gate(church[3],'Church Street'),
    gate(summit,'Finish · Church / Columbia'),
  ]),
  // Optional neighborhood cut-through, along the two authored side streets.
  // It is slightly longer in switchback travel than a straight-line cut.
  shortcut:freezeList([
    gate(cadz[2],'Cadz Street cut-through',3.5),
    gate(pundt[1],'Pundt Street',3.7),
    gate(church[3],'Church Street'),
    gate(summit,'Finish · Church / Columbia'),
  ]),
});
const sprintStart = SC9_ENTRY_X + 29;
const sprintFinish = SC9_EXIT_X - 17;
const sprint = Object.freeze({
  id:'chester-exit-65-sprint', label:'Bypass-to-Exit 65 Drag Sprint', time:125, pace:24, lane:-2.42,
  path:freezeList(link([sc9PointAt(sprintStart)],CHESTER_SC9_POINTS
    .filter(point=>point.x>sprintStart&&point.x<sprintFinish),[sc9PointAt(sprintFinish)])),
  checkpoints:freezeList([
    ...CHESTER_SC9_POINTS.filter(point=>point.x>sprintStart&&point.x<sprintFinish)
      .map(point=>gate(point,'SC-9 East',5.8)),
    gate(sc9PointAt(sprintFinish),'Finish · Exit 65 approach',6),
  ]),
});
export const CHESTER_ROAD_RACES = Object.freeze([circuit,sprint]);
const routes = new Map(CHESTER_ROAD_RACES.map(route=>[route.id,route]));

function laneSamples(path,lateral) {
  return path.map((point,i) => {
    const incoming = path[Math.max(0,i-1)];
    const outgoing = path[Math.min(path.length-1,i+1)];
    const dx = outgoing.x-incoming.x,dz = outgoing.z-incoming.z;
    const norm = Math.hypot(dx,dz)||1;
    return {x:point.x-dz/norm*lateral,z:point.z+dx/norm*lateral};
  });
}
function compilePath(path){
  let length=0;
  const legs=path.slice(1).map((b,i)=>{
    const a=path[i],run=gap(a,b),begin=length;
    length+=run;
    return {a,b,run,begin,end:length,heading:Math.atan2(b.x-a.x,b.z-a.z)};
  });
  return {legs,length};
}
const paths = new Map(CHESTER_ROAD_RACES.map(route=>[route.id,compilePath(laneSamples(route.path,route.lane))]));
const angleGap = (a,b) => Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const shifted = (p,offsetZ) => ({...p,z:p.z+offsetZ});

export function raceStarts(offsetZ=0) {
  return CHESTER_ROAD_RACES.map(route=>{
    const [a,b]=route.path;
    return {...shifted(a,offsetZ),id:route.id,label:route.label,heading:Math.atan2(b.x-a.x,b.z-a.z)};
  });
}
export function nearbyChesterRace(p,{offsetZ=0}={}) {
  if(!valid(p)||!Number.isFinite(p.heading)||Math.abs(p.speed ?? 0)>1.5) return null;
  return raceStarts(offsetZ).find(start=>gap(start,p)<=5.2 && angleGap(start.heading,p.heading)<1.25) ?? null;
}
export function createChesterRace(id,p,{offsetZ=0}={}) {
  if (nearbyChesterRace(p,{offsetZ})?.id!==id) return null;
  return {id,offsetZ,status:'countdown',countdown:3,elapsed:0,next:0,choice:'main',
    previous:{x:p.x,z:p.z}, rivalDistance:12, rivalSpeed:0, rivalFinished:null, playerFinished:null, reason:null};
}

export function chesterRivalPose(state,atDistance=state.rivalDistance){
  const path=paths.get(state.id);
  if(!path)return null;
  const leg=path.legs.find(row=>atDistance<row.end) ?? path.legs.at(-1);
  const t=Math.min(1,Math.max(0,(atDistance-leg.begin)/leg.run));
  return {...shifted(interpolate(leg.a,leg.b,t),state.offsetZ),heading:leg.heading,
    speed:state.rivalSpeed,atEnd:atDistance>=path.length};
}
export function chesterRivalBox(state){
  if(!state || state.rivalFinished!==null || ['won','lost','aborted'].includes(state.status))return null;
  const p=chesterRivalPose(state);
  const hl=2.27,hw=.98,sin=Math.abs(Math.sin(p.heading)),cos=Math.abs(Math.cos(p.heading));
  const dx=hl*sin+hw*cos,dz=hl*cos+hw*sin;
  return {minX:p.x-dx,maxX:p.x+dx,minZ:p.z-dz,maxZ:p.z+dz,minY:0,maxY:1.48,tag:'chester-race-rival'};
}

function distanceToMove(a,b,p){
  const dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return gap(at(a,b,t),p);
}
function blockedRival(p,boxes){
  return boxes.some(box=>box && p.x>=box.minX-1.04 && p.x<=box.maxX+1.04 &&
    p.z>=box.minZ-1.04 && p.z<=box.maxZ+1.04);
}
function rivalTravel(state,dt,obstacles){
  const route=routes.get(state.id),path=paths.get(state.id);
  if(state.rivalFinished!==null)return {rivalDistance:state.rivalDistance,rivalSpeed:0,rivalFinished:state.rivalFinished};
  const prev=chesterRivalPose(state);
  const ahead=chesterRivalPose(state,state.rivalDistance+8);
  const limit = angleGap(prev.heading,ahead.heading)>.42 ? Math.min(route.pace,9.3) : route.pace;
  const probes=[2.3,4.1,6.5,8.5].filter(d=>blockedRival(
    chesterRivalPose(state,state.rivalDistance+d),obstacles));
  const clear=Math.max(0,(probes[0]??20)-3.1);
  const target=Math.min(limit,Math.sqrt(2*8.5*clear));
  const dv=Math.max(-12*dt,Math.min(5.5*dt,target-state.rivalSpeed));
  const rivalSpeed=state.rivalSpeed+dv;
  const rivalDistance=Math.min(path.length,state.rivalDistance+Math.min(clear,rivalSpeed*dt));
  return {rivalDistance,rivalSpeed,rivalFinished:rivalDistance>=path.length ? state.elapsed+dt : null};
}
function checkpointsFor(route,state){ return state.choice==='shortcut' ? route.shortcut : route.checkpoints; }
export function chesterRaceCue(state){
  const route=routes.get(state?.id);
  if(!route || ['won','lost','aborted'].includes(state.status))return null;
  const list=checkpointsFor(route,state);
  const current=shifted(list[state.next],state.offsetZ);
  const alternative=route.shortcut&&state.choice==='main'&&state.next===1&&state.status==='live'
    ? shifted(route.shortcut[0],state.offsetZ) : null;
  return {current,alternative,route:route.label,total:list.length,next:state.next+1,countdown:state.countdown,
    remaining:Math.max(0,route.time-state.elapsed)};
}
export function stepChesterRace(state,{position,dt,active=true,obstacles=[]}={}){
  if(!state||!routes.has(state.id)||!['countdown','live'].includes(state.status))return state;
  if(!active||!valid(position))return {...state,status:'aborted',reason:'left-driver-seat'};
  const route=routes.get(state.id);
  const seconds=Math.max(0,Math.min(.12,Number.isFinite(dt)?dt:0));
  if(!seconds)return state;
  const previous={x:position.x,z:position.z};
  if(gap(state.previous,position)>11)return {...state,status:'aborted',reason:'left-course'};
  if(state.status==='countdown'){
    if(gap(shifted(route.path[0],state.offsetZ),position)>11)return {...state,status:'aborted',reason:'false-start'};
    const countdown=Math.max(0,state.countdown-seconds);
    return {...state,previous,countdown,status:countdown===0?'live':'countdown'};
  }
  let next=state.next,choice=state.choice;
  const {current,alternative}=chesterRaceCue(state);
  if(distanceToMove(state.previous,position,current)<=current.radius)next++;
  else if(alternative&&distanceToMove(state.previous,position,alternative)<=alternative.radius){choice='shortcut';next=1;}
  const list=checkpointsFor(route,{choice});
  const elapsed=state.elapsed+seconds;
  const playerFinished=next>=list.length ? elapsed : null;
  const rival=rivalTravel(state,seconds,obstacles);
  const missed=elapsed>route.time;
  const status=playerFinished!==null ?
    (rival.rivalFinished===null||playerFinished<=rival.rivalFinished?'won':'lost') : missed?'lost':'live';
  return {...state,...rival,status,choice,next,previous,elapsed,playerFinished,reason:missed?'time-limit':null};
}
