/** Deterministic, local-only, preview-only recommendations for the authored
 * Chester family house. A suggestion is never a purchase, a save, or a model
 * execution. The native Build & Buy validator/Apply remains the authority.
 * Each new piece occupies one small authored pocket, not an arbitrary solver
 * coordinate. Existing career pieces and built-in functional fixtures stay. */
import { blockedByCapsule, FOOT } from '../game/foot-physics.js';
import { catalogFurniture, FAMILY_BUILD_UNIT, MAX_ROOM_ITEMS, PRO_ROOM_FORMAT,
  footprint, furnitureIsSolid } from './furniture-room.js';

import { FAMILY_AI_FURNISH_PICKS as PICKS, FAMILY_AI_FURNISH_WIDE_LIVING_PICK as WIDE_LIVING_PICK } from './family-furnishing-pockets.js';
const KEEP=Object.freeze({
 'sister-bedroom':'Keep existing bed, wardrobe, dresser and functional TV/vanity. The narrow doorway and access to the vanity need their space.',
 garage:'Keep existing workbench, tool chest, shelving and vehicle route; do not put furniture in the drive/garage door clearance.',
});
const ROOMS=[...PICKS.map(p=>p.room),...Object.keys(KEEP)];
// Recorded native house acceptance waypoints and small fixture approach
// paths. Preserve the capsule clearance of every baseline-clear sample.
const ROUTES=Object.freeze([
 [[-4.8,-3.03],[-1.5,-3],[-2,-5.7],[-2,-8.5],[-2,-7.75],[-2,-5.7],[1.65,-5.4],[4.6,-5.4],[5.05,-6.55],[5.05,-8.38],[5.05,-6.55],[4.6,-5.4],[1.65,-5.4],[0,-6],[0,-8.2]],
 [[0,-6],[-1.5,-1],[-1.6,1.91],[-4.44,1.91],[-1.6,1.91],[-1.6,2.8],[-1.6,4.2],[-1.6,2.8],[.3,1.58],[3.7,1.58],[6.6,1.2],[6.6,-1.94],[4.2,-2.05],[5.1,-2.05],[6.6,-1.94],[6.6,1.2],[7.62,1.25],[7.75,3],[8.35,3.25],[10.05,3.25],[10.52,2.91]],
 [[-4.44,1.91],[-5.3,2.1],[-6.5,1.9],[-7.5,1.4]],
 [[-1.6,4.2],[-3.9,4.4],[-3.9,5.6],[-4.86,5.6],[-7.14,5.6],[-6.78,5.95],[-7.14,5.6],[-4.86,5.6],[-3.9,5.6]],
 [[-.5,5.7],[0,6.6],[0,7.7]],
 [[-4.8,-3.03],[-6,-3.6],[-7.6,-3.2],[-6,-.9],[-4.8,-3.03]],
].map(route=>Object.freeze(route.map(p=>Object.freeze(p)))));
const validRect=b=>b&&[b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)&&b.minX<b.maxX&&b.minZ<b.maxZ;
const contains=(a,b)=>a.minX<=b.minX&&a.maxX>=b.maxX&&a.minZ<=b.minZ&&a.maxZ>=b.maxZ;
const overlap=(a,b,pad=.05)=>a.minX<b.maxX+pad&&a.maxX>b.minX-pad&&a.minZ<b.maxZ+pad&&a.maxZ>b.minZ-pad;
const localPoint=(x,z)=>({x,z});
const roomAt=(rooms,x,z)=>rooms.find(r=>x>=r.minX&&x<=r.maxX&&z>=r.minZ&&z<=r.maxZ);
const seatRoutes=seats=>seats.filter(s=>Number.isFinite(s.approachX)&&Number.isFinite(s.approachZ)).map(s=>[[s.approachX,s.approachZ]]);
const segmentSamples=(a,b)=>{
 const count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.10));
 return Array.from({length:count+1},(_,i)=>[a[0]+(b[0]-a[0])*i/count,a[1]+(b[1]-a[1])*i/count]);
};
export function familyFurnishingRouteGuard({colliders=[],rooms=[],seats=[],extraRoutes=[]}={}){
 const living=rooms.find(r=>r.id==='living');
 const wing=Number.isFinite(living?.minX)&&living.minX<-9.1
   ?[[[-3.9,5.64],[-7.14,5.64],[living.minX+.70,5.64],[living.minX+.70,4.4],[living.minX+.70,6.4]]]:[];
 // The rendered native width acceptance used -9.8 for medium and -11 for wide.
 const verifiedWingEnd=living?.minX<=-12+.001?[[[-7.14,5.64],[-9.8,5.64],[-11,5.64],[-11,4.4],[-11,6.4]]]:
  living?.minX<=-10.5+.001?[[[-7.14,5.64],[-9.8,5.64]]]:[];
 const samples=[];
 for(const path of [...ROUTES,...wing,...verifiedWingEnd,...seatRoutes(seats),...extraRoutes]){
  if(path.length===1)samples.push(path[0]);
  else for(let i=1;i<path.length;i++)samples.push(...segmentSamples(path[i-1],path[i]));
 }
 const clear=samples.filter(([x,z])=>!blockedByCapsule(colliders,x,z,.03));
 return additions=>({baselineSamples:samples.length,baselineClear:clear.length,
  newlyBlocked:clear.filter(([x,z])=>blockedByCapsule(additions,x,z,.03)).map(([x,z])=>localPoint(x,z))});
}

const guardedDoor=(door,box)=>{
 if(![door?.hingeX,door?.hingeZ,door?.width].every(Number.isFinite))return false;
 const x=Math.max(box.minX,Math.min(door.hingeX,box.maxX));
 const z=Math.max(box.minZ,Math.min(door.hingeZ,box.maxZ));
 // Conservative hinge-sweep protection, including the player radius.
 return Math.hypot(x-door.hingeX,z-door.hingeZ)<door.width+FOOT.radius;
};
const existingItemValid=i=>i&&typeof i.id==='string'&&/^[a-z0-9-]{1,40}$/.test(i.id)&&
 !!catalogFurniture(i.catalogId)&&[i.x,i.z,i.rotation].every(Number.isFinite)&&
 i.rotation>=0&&i.rotation<360&&validRect(footprint(i));
/** Existing items must be the native validated draft. Coordinates/colliders
 * are house-local; caller subtracts scene.familyPlotOffsetZ first. Quote only.
 * validateDraft, when supplied, must call actual validateRoom with current
 * colliders and current width/AI pockets. Preview UI must never Apply on
 * behalf of the user. */
export function proposeFamilyFurnishing({room,colliders,rooms,doors=[],seats=[],player=null,occupied=[],
 cash=Infinity,validateDraft=null}={}){
 if(room?.unit!==FAMILY_BUILD_UNIT||room.format!==PRO_ROOM_FORMAT||!Array.isArray(room.items)||
  room.items.length>MAX_ROOM_ITEMS||!room.items.every(existingItemValid)||
  new Set(room.items.map(i=>i.id)).size!==room.items.length||!Array.isArray(colliders)||
  !colliders.length||!colliders.every(validRect)||!Array.isArray(rooms)||!rooms.every(validRect)||
  !ROOMS.every(id=>rooms.some(r=>r.id===id))||!(cash===Infinity||(Number.isFinite(cash)&&cash>=0)))
  return {ok:false,reason:'A valid native family-house draft and its actual colliders/rooms are required.'};
 const draft={...room,items:[...room.items]};
 const additions=[],report=[],existing=room.items.filter(furnitureIsSolid).map(footprint);
 const baseline=[...colliders,...existing];
 const routeGuard=familyFurnishingRouteGuard({colliders:baseline,rooms,seats});
 const routeBase=routeGuard([]);
 if(routeBase.baselineClear<100)return {ok:false,reason:'No reliable baseline family walking route.'};
 let quotedCost=0;
 for(const basePick of PICKS){
  const currentRoom=rooms.find(r=>r.id===basePick.room),id='ai-furnish-'+basePick.room;
  const skip=reason=>report.push({room:basePick.room,label:basePick.label,state:'keep',reason});
  if(room.items.some(i=>roomAt(rooms,i.x,i.z)?.id===basePick.room||i.id===id)){skip('Existing career furnishing retained.');continue;}
  if(draft.items.length>=MAX_ROOM_ITEMS){skip('Native eight-item furnishing limit reached.');continue;}
  const choices=basePick.room==='living'&&currentRoom.minX<=-12+.001?[WIDE_LIVING_PICK,basePick]:[basePick];
  let placed=false,reason='Authored pocket is unavailable or occupied.';
  for(const p of choices){
   const item={id,catalogId:p.catalogId,x:p.x,z:p.z,rotation:p.rotation};
   const b=footprint(item),def=catalogFurniture(p.catalogId);
   if(quotedCost+def.price>cash){reason='Would exceed the available career cash.';continue;}
   if(!contains(currentRoom,b)||!contains(p.pocket,b)||[...baseline,...additions.map(footprint)].some(c=>overlap(c,b))){reason='Authored pocket is unavailable or occupied.';continue;}
   const solid=furnitureIsSolid(item);
   if(solid&&([player,...occupied].some(at=>at&&[at.x,at.z].every(Number.isFinite)&&blockedByCapsule([b],at.x,at.z,.03))||
     doors.some(door=>guardedDoor(door,b)))){reason='Keep the character or door swing clear.';continue;}
   const candidateBoxes=[...additions,item].filter(furnitureIsSolid).map(footprint);
   if(routeGuard(candidateBoxes).newlyBlocked.length){reason='Keep the measured ordinary walking/seat route clear.';continue;}
   const next={...draft,items:[...draft.items,item]};
   if(validateDraft&&!validateDraft(next)?.ok){reason='Native Build & Buy validation did not approve this placement.';continue;}
   draft.items=next.items;additions.push(item);quotedCost+=def.price;placed=true;
   report.push({room:p.room,label:p.label,state:'proposed',catalogId:p.catalogId,price:def.price});break;
  }
  if(!placed)skip(reason);
 }
 for(const [room,reason] of Object.entries(KEEP))report.push({room,state:'keep',reason});
 const route=routeGuard(additions.filter(furnitureIsSolid).map(footprint));
 // This receipt does not imply authorization, a saved career, or a full
 // browser walkthrough; UI must use authoritative Apply for purchases.
 return {ok:true,previewOnly:true,nativeValidationRequired:!validateDraft,room:draft,additions,quotedCost,report,route};
}
