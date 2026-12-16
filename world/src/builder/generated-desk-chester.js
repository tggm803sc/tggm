import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { animateDoor, solidDoorPanels } from '../world/game/door-system.js';
import { blockedByCapsule } from '../world/game/foot-physics.js';

export const DESK=Object.freeze({width:1.05,depth:.50,height:.74,x:-4.55,z:-1.0});
const TAG='qa-only:chester-generated-desk';
export const CHESTER_PATH=Object.freeze({fromX:-5.6,toX:-1.8,z:-3});
export const GENERATED_DESK_APPROACH=Object.freeze({x:DESK.x,z:-1.85});
export function makeChesterDesk(){
 const {width,depth,height,x,z}=DESK;
 const parts=[];
 function box(w,h,d,at,color){
  const mesh=new THREE.BoxGeometry(w,h,d);
  mesh.translate(...at);
  const count=mesh.attributes.position.count,rgb=new THREE.Color(color);
  const colors=new Float32Array(count*3);
  for(let i=0;i<count;i++)colors.set([rgb.r,rgb.g,rgb.b],i*3);
  mesh.setAttribute('color',new THREE.BufferAttribute(colors,3));parts.push(mesh);
 }
 box(width,.052,depth,[0,height-.026,0],0xb78048);
 for(const side of [-1,1])for(const end of [-1,1])
  box(.045,height-.052,.045,[side*.454,(height-.052)/2,end*.19],0x345257);
 box(.91,.074,.05,[0,height-.09,.192],0x7d573a);
 const merged=mergeGeometries(parts);
 for(const part of parts)part.dispose();
 if(!merged)throw Error('The original desk geometry could not be assembled.');
 const mesh=new THREE.Mesh(merged,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:.04}));
 mesh.position.set(x,0,z);mesh.name='qa-generated-chester-desk';
 mesh.userData={recipe:'tgg-chester-desk-v1',units:'meters',width,depth,height,triangles:merged.index.count/3};
 const collider={minX:x-width/2,maxX:x+width/2,minZ:z-depth/2,maxZ:z+depth/2,y:0,top:height,maxY:height,tag:TAG};
 return {mesh,collider};
}
export function prepChesterDeskRoom(stage){
 const door=stage.doors?.find(x=>x.id==='chester-player-bedroom');
 if(!door||stage.root?.name!=='scene-family-home')throw Error('The actual Chester bedroom doorway is not present.');
 // Gameplay opens this same door as its player approaches. Only the
 // disposable fixture opens its copy; the live room never sees this state.
 animateDoor(door,1,true,2);
 return door;
}
const overlap=(a,b,pad=.04)=>a.minX<b.maxX+pad&&a.maxX>b.minX-pad&&a.minZ<b.maxZ+pad&&a.maxZ>b.minZ-pad;
function sweep(colliders,a,b,count){
 for(let n=0;n<=count;n++){
  const f=n/count,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
  const hit=blockedByCapsule(colliders,x,z,0);if(hit)return hit.tag||'world-geometry';
 }
 return null;
}
export function checkChesterDesk(stage,desk){
 const room=stage.rooms?.find(room=>room.id==='bedroom');
 if(!room||stage.root?.name!=='scene-family-home')return {ok:false,reason:'Original Chester bedroom not present.'};
 const b=desk.collider;
 if(b.minX<room.minX||b.maxX>room.maxX||b.minZ<room.minZ||b.maxZ>room.maxZ)return {ok:false,reason:'Desk is outside Jordan’s bedroom.'};
 const actual=stage.colliders.filter(x=>x.tag!==TAG);
 const door=stage.doors.find(x=>x.id==='chester-player-bedroom');
 const solids=[...actual,...solidDoorPanels(door?[door]:[])];
 if(solids.some(x=>overlap(b,x)))return {ok:false,reason:'Desk would overlap existing furniture or the bedroom door.'};
 const start={x:CHESTER_PATH.fromX,z:CHESTER_PATH.z},hall={x:CHESTER_PATH.toX,z:CHESTER_PATH.z};
 const a=sweep(solids,start,hall,40);
 const active=[...solids,b];
 const bPath=sweep(active,start,hall,40);
 const c=sweep(active,{x:GENERATED_DESK_APPROACH.x,z:CHESTER_PATH.z},GENERATED_DESK_APPROACH,20);
 // Keep the player's near point just outside the front of the desk, within
 // ordinary arm's reach. This is clearance evidence, not a sit/use animation.
 const reach=b.minZ-GENERATED_DESK_APPROACH.z;
 return {ok:!a&&!bPath&&!c&&reach>=.40&&reach<=.75,baselineBlock:a,deskPathBlock:bPath,approachBlock:c,reachM:Math.round(reach*100)/100,
   originalFurnitureRetained:actual.some(x=>x.tag==='desk')&&actual.some(x=>x.tag==='bed')&&actual.some(x=>x.tag==='wardrobe'),
   reason:a||bPath||c?('Path blocked by '+(a||bPath||c)+'.'):null};
}
export function disposeChesterDesk(desk){
 desk.mesh.removeFromParent();desk.mesh.geometry.dispose();desk.mesh.material.dispose();
}
