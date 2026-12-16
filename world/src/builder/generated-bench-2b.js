/** The first #805 generated bench, in a disposable instance of the real 2B scene. */
import { Box3, Vector3 } from 'three';
import { generateFurnitureModel, disposeFurnitureModel } from './furniture-image-maker-model.js';
import { BUILD_ZONE } from '../world/life/furniture-room.js';
import { solidDoorPanels } from '../world/game/door-system.js';
import { availableFurnitureSeat } from '../world/game/furniture-seating.js';

export const RECIPE_COMMIT='71a0e6e53a33ddd4bfc74293dade7d17a3f96469';
const TAG='qa-only:generated-bench';
const overlaps=(a,b,pad=.05)=>a.minX<b.maxX+pad&&a.maxX>b.minX-pad&&a.minZ<b.maxZ+pad&&a.maxZ>b.minZ-pad;
const grid=n=>Number.isFinite(n)&&Number.isInteger(n*4);
const snap=n=>Math.round(n*1e5)/1e5;

export function make2BBench(recipe,pose,stage){
 if(stage?.unit?.id!=='2b'||!pose||!grid(pose.x)||!grid(pose.z)||![0,90,180,270].includes(pose.rotation))
   return {ok:false,reason:'Use the disposable 2B scene and a quarter-meter grid position.'};
 if(recipe?.kind!=='bench')return {ok:false,reason:'The first 2B test accepts the original generated bench only.'};
 let node;
 try{node=generateFurnitureModel(recipe);}catch{return {ok:false,reason:'Choose a supported #805 bench finish and size.'};}
 const physical=new Box3().setFromObject(node);
 const size=physical.getSize(new Vector3());
 const expected=node.userData.footprintM;
 if(Math.abs(physical.min.y)>1e-6||Math.abs(size.x-expected.width)>1e-6||
   Math.abs(size.z-expected.depth)>1e-6||Math.abs(size.y-node.userData.heightM)>1e-6){
  disposeFurnitureModel(node);return {ok:false,reason:'The generated bench does not match its meter-scale recipe.'};
 }
 const rotate=pose.rotation*Math.PI/180, swap=pose.rotation%180!==0,w=swap?size.z:size.x,d=swap?size.x:size.z;
 const collider={minX:pose.x-w/2,maxX:pose.x+w/2,minZ:pose.z-d/2,maxZ:pose.z+d/2,
   y:0,top:size.y,maxY:size.y,tag:TAG};
 // Reject the actual closed door leaf before the bounds check, so the
 // diagnostic can prove the doorway case rather than only the zone clamp.
 const doors=solidDoorPanels(stage.doors||[]);
 const staticColliders=stage.colliders.filter(box=>box.tag!==TAG);
 const heading={x:Math.sin(rotate),z:Math.cos(rotate)};
 const seat={id:TAG,label:'generated TGG bench',kind:'sit',x:pose.x,z:pose.z,y:.45,
   heading:rotate,approachX:pose.x+heading.x*(size.z/2+.52),approachZ:pose.z+heading.z*(size.z/2+.52),colliderTag:TAG};
 let reason='';
 if(doors.some(box=>overlaps(collider,box)))reason='Blocked: actual apartment doorway. Move the bench clear of the door.';
 else if(staticColliders.some(box=>overlaps(collider,box)))reason='Blocked: the bench overlaps existing apartment geometry.';
 else if(collider.minX<BUILD_ZONE.minX||collider.maxX>BUILD_ZONE.maxX||collider.minZ<BUILD_ZONE.minZ||collider.maxZ>BUILD_ZONE.maxZ)
  reason='Blocked: move the bench into the 2B furnishing zone.';
 else if(seat.approachX<6.42||seat.approachX>17.58||seat.approachZ<2.02||seat.approachZ>7.58||
   !availableFurnitureSeat([seat],{x:seat.approachX,z:seat.approachZ},[...staticColliders,...doors,collider]))
  reason='Blocked: rotate or move the bench to leave a usable seat approach.';
 node.position.set(pose.x,0,pose.z);
 node.rotation.y=rotate;
 node.userData.recipeCommit=RECIPE_COMMIT;
 return {ok:!reason,reason,node,seat,collider,meters:[size.x,size.z,size.y].map(snap)};
}

export function apply2BBench(stage,preview){
 if(!preview?.ok||stage?.unit?.id!=='2b')return false;
 stage.root.add(preview.node);
 stage.colliders.push(preview.collider);
 stage.furnitureSeats.push(preview.seat);
 return true;
}

export function remove2BBench(stage,bench){
 if(!bench?.node)return;
 bench.node.removeFromParent();
 disposeFurnitureModel(bench.node);
 for(const [list,member] of [[stage.colliders,bench.collider],[stage.furnitureSeats,bench.seat]]){
  const index=list.indexOf(member);if(index>=0)list.splice(index,1);
 }
}
