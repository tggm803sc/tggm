import { buildRoadGraph, findRoute, nearestNode, nextInstruction } from './geo/route.js';
import { formatDistance } from './geo/guidance.js';
import { missionAvailable } from './progression.js';

const MISSION_ID=/^m[1-9][0-9]?-[0-9]{2}-[a-z0-9-]{1,42}$/;
const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&Math.abs(p.x)<100000&&Math.abs(p.z)<100000;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

/** Stable intent only. A checkpoint never serializes coordinates, route steps,
 * rewards, a running mission, an unlocked flag, or a foreign game's save. */
export function readStoryGps(save,missions){
  const value=save?.world?.storyGps;
  if(value?.version!==1||typeof value.missionId!=='string'||!MISSION_ID.test(value.missionId))return null;
  const mission=missions?.find(m=>m.id===value.missionId);
  if(!mission||mission.status!=='implemented'||save?.progress?.missionsCompleted?.includes(mission.id)||
      !missionAvailable(save,mission,missions).available)return null;
  return {version:1,missionId:mission.id};
}

export function withStoryGps(save,missionId,missions) {
  if(!save)return save;
  const candidate={...save,world:{...save.world,storyGps:missionId==null?null:{version:1,missionId}}};
  return missionId!=null&&!readStoryGps(candidate,missions)?save:candidate;
}

const inAirport={
  'meet-tariq':'tariq', 'reach-van':'van', 'drive-cargo':'pickup','load-cargo':'crate',
  'deliver-studio':'delivery','unload-cargo':'delivery',
  'cf-collect-van':'van','cf-load-cargo':'pickup','cf-deliver-airport':'hall','cf-return-van':'curb','cf-master-to-studio':'delivery',
};
const atStudio={
  'enter-studio':'threshold','m7-enter-studio':'threshold','meet-maya':'maya','m7-meet-maya':'maya',
  'build-loop':'console','play-for-maya':'console','save-session':'console',
};
export function storyPhysicalPoint(step,{sceneId,info,npcs=[],van=null,label}={}){
  if(!info||typeof step!=='string')return null;
  const actor=id=>{
    const npc=npcs.find(n=>n.data?.id===id);
    return npc?.mesh?.position||npc?.data?.position||info.npcs?.find(n=>n.id===id)?.position||null;
  };
  const toPoint=p=>finite(p)?{x:p.x,z:p.z,radius:Number.isFinite(p.radius)?p.radius:3,label:label||'Story objective'}:null;
  if(sceneId==='scene-airport'&&Object.hasOwn(inAirport,step)){
    const key=inAirport[step];
    const point=key==='tariq'?actor('tariq-vaughn'):key==='van'?van:key==='crate'?
      info.triggers?.crateAccess||info.triggers?.pickup:info.triggers?.[key];
    return toPoint(point);
  }
  if(sceneId==='scene-studio'){
    const key=atStudio[step]||(/^m7-(build|play|save)/.test(step)?'console':null);
    if(key==='threshold')return toPoint(info.spawn&&{x:info.spawn.x,z:info.spawn.z+2.3,radius:1.4});
    if(key==='maya')return toPoint(actor('maya-osei'));
    if(key==='console')return toPoint(info.console);
  }
  if(step==='meet-zara-kade'||step==='collect-pay')return toPoint(actor('zara-kade')||info.triggers?.venue);
  return null;
}

const graphs=new WeakMap();
const EMPTY=Object.freeze([]);
function roadsFor(map,extra){
  // Only actual road geometry, not buildings, points of interest, or a
  // guessed straight line to the destination. Rectangles project their axis.
  const rows=[...(map?.roads||[]),...extra].slice(0,250).flatMap(row=>{
    let points;
    if(finite(row.from)&&finite(row.to))points=[row.from,...(row.via||[]).filter(finite),row.to];
    else if(finite(row)&&Number.isFinite(row.w)&&Number.isFinite(row.d)&&Math.max(row.w,row.d)>=9&&Math.max(row.w,row.d)>=Math.min(row.w,row.d)*1.15){
      points=row.w>row.d?[{x:row.x-row.w/2,z:row.z},{x:row.x+row.w/2,z:row.z}]:[{x:row.x,z:row.z-row.d/2},{x:row.x,z:row.z+row.d/2}];
    } else return [];
    const path=[[points[0].x,points[0].z]];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      const n=Math.min(150,Math.max(1,Math.ceil(distance(a,b)/9)));
      for(let j=1;j<=n;j++)path.push([a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n]);
    }
    return [{name:row.name||row.label||`Road ${path[0].join(',')}`,kind:row.kind||'service',points:path,oneway:row.oneway===true}];
  });
  return buildRoadGraph([{slug:'story-local',data:{roads:rows},transform:{}}],{radius:3200,cell:1.5});
}

/** Only return road-connected breadcrumbs. The last docking/walk approach
 * stays available as a live objective pin; the GPS never moves the avatar. */
export function storyRoadRoute(map,origin,target,{extra=EMPTY,maxSnap=16}={}){
  if(!map||!finite(origin)||!finite(target))return null;
  let cached=graphs.get(map);
  const k=[Math.round(origin.x/6),Math.round(origin.z/6),target.x,target.z,maxSnap].join(':');
  if(!cached||cached.extra!==extra){
    cached={graph:roadsFor(map,extra),extra,key:null,route:null};graphs.set(map,cached);
  }
  if(cached.key===k)return cached.route;
  const graph=cached.graph,start=nearestNode(graph,origin.x,origin.z,maxSnap),end=nearestNode(graph,target.x,target.z,maxSnap);
  const route=start&&end?findRoute(graph,start.id,end.id,{maxNodes:15000}):null;
  cached.key=k;cached.route=route?.geometry?.length>1?route:null;
  return cached.route;
}

export function storyGpsReadout({kind,origin,target,map,extra=EMPTY,existingRoute,label,driving,arrived=false}={}){
  if(!finite(target))return {status:'unavailable',label:label||'Story GPS',instruction:'No supported route available here yet',route:[]};
  const meters=finite(origin)?distance(origin,target):0;
  const named=target.label||label||'Story objective';
  const currentRoute=existingRoute?.filter(finite);
  if(arrived||meters<=(target.radius||3))return {status:'arrived',label:named,instruction:'Follow the on-screen objective prompt',meters,route:[]};
  if(!driving||kind==='door')return {status:'walk',label:named,instruction:`${formatDistance(meters)} · follow the objective marker on foot`,meters,route:[]};
  if(currentRoute?.length>1)return {status:'route',label:named,instruction:label||`${formatDistance(meters)} · follow the posted route`,meters,route:currentRoute};
  const route=storyRoadRoute(map,origin,target,{extra});
  if(!route)return {status:'marker',label:named,instruction:`${formatDistance(meters)} · no connected GPS line; follow signs to the marker`,meters,route:[]};
  const next=nextInstruction(route,origin.x,origin.z);
  const turn=next?.inMetres<=36?next.next?.turn:null;
  const guide=turn==='left'?'Turn left':turn==='right'?'Turn right':turn==='uturn'?'Turn around':'Follow the road';
  return {status:'route',label:named,instruction:`${formatDistance(meters)} · ${guide}`,meters,route:route.geometry};
}
