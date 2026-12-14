import { BUILD_ZONE, FURNITURE_CATALOG, emptyRoom, footprint, validateRoom } from './furniture-room.js';
import { blockedByCapsule } from '../game/foot-physics.js';

export const AISLE_SPOTS = Object.freeze([
  ['unit door',6.5,-.5],['inside door',7.2,-.5],['bedroom opening',11.5,1.6],
  ['bathroom approach',8.25,.35],['kitchen aisle',10.3,-2.3],['living aisle',10.5,4.2],
  ['recording aisle',14.8,.2],
].map(([label,x,z])=>Object.freeze({label,x,z})));
const radius=.42;
const step=.25;
const rotations=[0,90,180,270];

function probes(colliders) {
  return AISLE_SPOTS.map(spot=>{
    const obstacle=blockedByCapsule(colliders,spot.x,spot.z,0,{radius});
    return {...spot,clear:!obstacle,tag:obstacle?.tag??null};
  });
}

export function reviewRoomFit(raw, colliders=[]) {
  const current=validateRoom(raw,{colliders});
  const before=probes(colliders);
  if (!current.ok) return {ok:false,reason:current.reason,probes:before};
  const additions=current.room.items.map(item=>{
    const box=footprint(item);
    const height=FURNITURE_CATALOG.find(c=>c.id===item.catalogId).h;
    return {...box,y:0,maxY:height,top:height};
  });
  const after=probes([...colliders,...additions]);
  const newlyBlocked=after.filter((spot,i)=>before[i].clear&&!spot.clear).map(s=>s.label);
  return {ok:newlyBlocked.length===0,reason:newlyBlocked.length?'Furniture blocks a checked aisle.':null,
    room:current.room, probes:after, newlyBlocked, scope:'zone validator and seven authored capsule samples, not navigation or save proof'};
}

export function suggestRoomFit(catalogId,{room=emptyRoom(),colliders=[],max=5}={}) {
  const furniture=FURNITURE_CATALOG.find(item=>item.id===catalogId);
  if(!furniture)return {ok:false,reason:'Unknown existing TGG furniture.'};
  if(!Number.isInteger(max)||max<1||max>12)throw TypeError('Choose a result limit from 1 to 12.');
  const existing=reviewRoomFit(room,colliders);
  if(!existing.ok)return {ok:false,reason:existing.reason};
  const ids=new Set(existing.room.items.map(item=>item.id));
  let id='fit-probe',i=0;
  while(ids.has(id))id='fit-probe-'+(++i);
  let checked=0, fitCount=0;
  const matches=[];
  for(let x=BUILD_ZONE.minX; x<=BUILD_ZONE.maxX; x+=step)
    for(let z=BUILD_ZONE.minZ; z<=BUILD_ZONE.maxZ; z+=step)
      for(const rotation of rotations) {
        checked++;
        const item={id,catalogId,x,z,rotation};
        const result=reviewRoomFit({...existing.room,items:[...existing.room.items,item]},colliders);
        if(result.ok){fitCount++;if(matches.length<max)matches.push({x,z,rotation});}
      }
  return {ok:fitCount>0,catalogId,label:furniture.label,checked,fitCount,matches,
    reason:fitCount?null:'No placement fits the current furnishing zone and clearance rules.',
    scope:'suggestions only; checkout still owns availability, cost and storage'};
}
