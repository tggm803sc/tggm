import { catalogFurniture, furnitureBaseHeight, ownsBuildZone } from '../life/furniture-room.js';
import { furniturePathClear } from './furniture-seating.js';

const units=new Set(['2b','808']);

export function canEatOwnedGroceryAtTable(save,unit,{sceneName,missionId}={}){
  if(!save||missionId)return false;
  if(unit==='2b')return sceneName==='apartments'&&ownsBuildZone(save);
  // Studio 808 itself isn't a purchased property; only the career's placed
  // furniture is owned. Its existing free-roam Build/Buy nook is the scope.
  return unit==='808'&&sceneName==='venue-studio-808';
}

const inset=.16; // Room for the whole shared serving plate on the tabletop.
const clamp=(n,limit)=>Math.max(-limit,Math.min(n,limit));

/** The catalog spindle chair and drop-leaf table are original, placed meshes.
 * Convert the actual table's dimensions and rotation to a reachable world-space
 * setting. Armchairs, worktops and seats from other rooms never qualify. */
export function ownedFurnitureDiningServing(seat,room,colliders=[]){
  if(!units.has(room?.unit)||seat?.unit!==room.unit||seat.kind!=='sit'||seat.catalogId!=='tgg-build-dining-chair'||
    ![seat.x,seat.y,seat.z,seat.heading,seat.approachY].every(Number.isFinite)||
    !room.items?.some(item=>item.id===seat.itemId&&item.catalogId===seat.catalogId))return null;
  const table=catalogFurniture('tgg-build-dining-table');
  let best=null;
  for(const item of room.items){
    if(item.catalogId!==table.id||![item.x,item.z,item.rotation].every(Number.isFinite))continue;
    const yaw=item.rotation*Math.PI/180,c=Math.cos(yaw),s=Math.sin(yaw),dx=seat.x-item.x,dz=seat.z-item.z;
    // Mesh box height in tgg-build-objects.js: .954 + (.086 / 2) = .997.
    const x=clamp(dx*c-dz*s,.49*table.w-inset),z=clamp(dx*s+dz*c,.48*table.d-inset);
    const serving={x:item.x+x*c+z*s,y:furnitureBaseHeight(room.unit,item.z)+table.h*.997,
      z:item.z-x*s+z*c};
    const vx=serving.x-seat.x,vz=serving.z-seat.z,gap=Math.hypot(vx,vz);
    const forward=vx*Math.sin(seat.heading)+vz*Math.cos(seat.heading);
    if(gap>.95||gap<.22||forward<gap*.72||serving.y-seat.y<.12||serving.y-seat.y>.58||
      (best&&gap>=best.gap))continue;
    if(!furniturePathClear(seat,serving,colliders.filter(box=>box.tag!==seat.colliderTag&&box.tag!=='bought:'+item.id),
      {feetY:seat.approachY+.37,radius:.12,height:.64}))continue;
    best={fixtureId:item.id,serving,gap};
  }
  return best&&{fixtureId:best.fixtureId,serving:best.serving};
}
