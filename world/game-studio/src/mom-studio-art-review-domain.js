/** TGG Art Lab — Mom Studio concept in an existing Family House pocket.
 * Current canonical house has Jordan's music desk, not an authored separate
 * Mom recording room. This proposal uses an available living-area furnishing
 * pocket, never renames/removes a real room or writes a career.
 */
import * as THREE from 'three';
import {FAMILY_BUILD_UNIT,buildZones,emptyRoom,catalogFurniture,validateRoom,footprint} from '../../src/world/life/furniture-room.js';
import {FOOT,FOOT_PHYSICS_VERSION,blockedByCapsule,stepFoot,buildSurfaceIndex,groundAt} from '../../src/world/game/foot-physics.js';
import {furniturePathClear} from '../../src/world/game/furniture-seating.js';
import {planKitchenWalk} from '../../src/world/game/live-kitchen-sequence.js';
import {makeFurnitureVisual} from '../../src/world/game/apartment-furniture.js';
import {resolveCatalogAsset} from '../../src/world/ui/tgg-catalog-asset-map.js';
const unit=FAMILY_BUILD_UNIT;
export const ART_ASSET='tgg-build-booth';
export const ART_SOURCE=Object.freeze({base:'db81d41ea68ce8314adfc7b6f509502095f0873e',room:'world/src/world/game/family-home.js',catalog:'world/src/world/life/tgg-build-catalog.js',visual:'world/src/world/game/tgg-build-objects.js',registry:'world/src/world/ui/tgg-catalog-asset-map.js',origin:'Existing original TGG authored procedural catalog and source mesh recipe; no new external asset or separate third-party license claim.'});
export const WALK_START=Object.freeze({x:-1.6,z:4.2,y:0});
export const WALK_GOAL=Object.freeze({x:4.4,z:3.6});
const waypoints=[{x:-1.6,z:4.2},{x:-1.6,z:5.2},{x:0,z:5.6},{x:0,z:6.20},{x:2.5,z:5.7},{x:4,z:5.7},{x:4.4,z:3.6},{x:-2.3,z:4.8},{x:-3.4,z:5.3},{x:-2.2,z:5.2}];
const fail=reason=>({ok:false,reason});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const cleanPoint=p=>({x:p.x,z:p.z});
const routeClear=(start,path,solids)=>Array.isArray(path)&&path.length&&[start,...path].slice(0,-1).every((p,i)=>furniturePathClear(p,path[i],solids,{feetY:start.y??0}));
function approach(item,c){
 const angle=item.rotation*Math.PI/180,d=c.d/2+FOOT.radius+.16;
 return {x:item.x+Math.sin(angle)*d,z:item.z+Math.cos(angle)*d};
}
export function simulateArtRoute(path,solids,surfaces,start=WALK_START){
 if(!routeClear(start,path,solids)||!Array.isArray(surfaces)||!surfaces.length)return fail('No collision-clear route or ground surfaces.');
 const ground=buildSurfaceIndex(surfaces);const initial=groundAt(ground,start.x,start.z,{feetY:start.y??0});if(!initial)return fail('Start ground missing.');
 let player={x:start.x,z:start.z,y:initial.top,vy:0,grounded:true},progress=0,ticks=0,travel=0;const samples=[{...player}];
 while(progress<path.length&&ticks<1800){
  const p=path[progress],gap=distance(player,p);if(gap<.015){progress++;continue;}
  const next=stepFoot(player,{dirX:(p.x-player.x)/gap,dirZ:(p.z-player.z)/gap,speed:Math.min(2.75,gap*60)},{colliders:solids,surfaces:ground,floorY:0},1/60);
  travel+=distance(player,next);player=next;ticks++;
  if(next.blocked||next.depenetrated||!next.grounded||blockedByCapsule(solids,next.x,next.z,next.y))return fail('Real World capsule stopped or left ground before completing review.');
  samples.push({x:next.x,y:next.y,z:next.z,grounded:next.grounded});
 }
 if(progress!==path.length)return fail('Bounded route review limit reached.');
 return {ok:true,travelMetres:Number(travel.toFixed(3)),collisionSamples:samples.length,overlaps:0,grounded:player.grounded,solverVersion:FOOT_PHYSICS_VERSION,samples};
}
export function findMomStudioReview(home){
 if(!home||!Array.isArray(home.colliders)||!Array.isArray(home.grounds))return fail('Existing Family House geometry unavailable.');
 const def=catalogFurniture(ART_ASSET),asset=resolveCatalogAsset(ART_ASSET,'original',unit);
 if(!def||!asset.available)return fail('Approved existing TGG booth asset unavailable.');
 const base=home.colliders,baseline=planKitchenWalk(WALK_START,WALK_GOAL,waypoints,base);
 if(!routeClear(WALK_START,baseline,base))return fail('Existing living-to-kitchen route unavailable at this revision.');
 // Prefer a defined existing living furnishing pocket, not a fabricated Mom
 // room, Jordan's bedroom, the kitchen or a garage circulation lane.
 const zones=buildZones(unit).filter(z=>['living-entry','living'].includes(z.id));let attempts=0;
 for(const zone of zones){
  const positions=[];
  for(let xi=Math.ceil(zone.minX*4);xi<=Math.floor(zone.maxX*4);xi++)for(let zi=Math.ceil(zone.minZ*4);zi<=Math.floor(zone.maxZ*4);zi++)positions.push({x:xi/4,z:zi/4});
  const cx=(zone.minX+zone.maxX)/2,cz=(zone.minZ+zone.maxZ)/2;
  positions.sort((a,b)=>Math.hypot(a.x-cx,a.z-cz)-Math.hypot(b.x-cx,b.z-cz));
  for(const p of positions)for(const rotation of [0,90,180,270]){
   if(++attempts>3000)return fail('Bounded booth placement search reached its limit.');
   const item={id:'mom-studio-review-booth',catalogId:ART_ASSET,...p,rotation};
   const checked=validateRoom({...emptyRoom(unit),items:[item]},{unit,colliders:base});if(!checked.ok)continue;
   const bounds={...footprint(item),minY:0,maxY:def.h,tag:'mom-studio-graybox-envelope'};
   const solids=[...base,bounds],at=approach(item,def);
   if(blockedByCapsule(solids,at.x,at.z,0)||!routeClear(WALK_START,baseline,solids))continue;
   // Preserve original route exactly, and separately validate approach to the
   // front of the existing catalog booth (do not walk through its solid envelope).
   const access=planKitchenWalk(WALK_START,at,waypoints,solids);
   if(!routeClear(WALK_START,access,solids))continue;
   const baselineReceipt=simulateArtRoute(baseline,base,home.grounds);
   const gray=simulateArtRoute(baseline,solids,home.grounds);
   const reaches=simulateArtRoute(access,solids,home.grounds);
   if(!baselineReceipt.ok||!gray.ok||!reaches.ok)continue;
   return {ok:true,unit,zone:zone.id,zoneLabel:zone.label,item,bounds,solids,baseline:baseline.map(cleanPoint),access:access.map(cleanPoint),approach:at,
    baselineReceipt,grayReceipt:gray,approachReceipt:reaches,
    dimensions:{width:def.w,depth:def.d,height:def.h},source:ART_SOURCE,swatch:asset.swatch};
  }
 }
 return fail('No canonical candidate preserves the living route and booth approach. The existing house stays unchanged.');
}
export function inspectArtSwap(plan,model){
 if(!plan?.ok||!model?.isObject3D)return fail('No validated graybox or existing model.');
 const box=new THREE.Box3().setFromObject(model);
 const b=plan.bounds,tol=.045;
 const fit=box.min.x>=b.minX-tol&&box.max.x<=b.maxX+tol&&box.min.z>=b.minZ-tol&&box.max.z<=b.maxZ+tol&&box.min.y>=-.015&&box.max.y<=plan.dimensions.height+tol;
 const size=box.getSize(new THREE.Vector3());
 if(!fit||size.y<plan.dimensions.height*.9||size.x<.1||size.z<.1)return fail('Existing mesh does not fit the validated greybox scale.');
 return {ok:true,measuredMetres:{width:Number(size.x.toFixed(3)),depth:Number(size.z.toFixed(3)),height:Number(size.y.toFixed(3))},fitsEnvelope:true,uniformScale:model.scale.toArray(),meshCount:(()=>{let n=0;model.traverse(o=>{if(o.isMesh)n++;});return n;})()};
}
export function makeArtSwap(plan){
 if(!plan?.ok)return fail('Validate graybox first.');
 const model=makeFurnitureVisual(plan.item,unit);
 const result=inspectArtSwap(plan,model);return result.ok?{...result,model}:result;
}
export function artReceipt(plan,swap){
 if(!plan?.ok||!swap?.ok)return fail('Missing route or model scale proof.');
 const trim=r=>({travelMetres:r.travelMetres,collisionSamples:r.collisionSamples,overlaps:r.overlaps,grounded:r.grounded,solverVersion:r.solverVersion});
 return {ok:true,receipt:{schema:'tgg.art-lab.mom-studio-review.v1',scope:'detached-family-house-living-pocket-concept',originalRoomIdentity:'Existing living-area furnishings; no authored separate Mom room in this base.',unit,zone:plan.zone,
  source:plan.source,catalogId:plan.item.catalogId,item:plan.item,authoredDimensions:plan.dimensions,measured:swap.measuredMetres,fitsEnvelope:swap.fitsEnvelope,
  grayboxTrace:trim(plan.grayReceipt),beforeTrace:trim(plan.baselineReceipt),frontApproachTrace:trim(plan.approachReceipt),collisionFootprintUnchanged:true,
  route:plan.baseline,approachRoute:plan.access,externalAssetDownloads:0,careerWrites:0,nativeCertification:false}};
}
