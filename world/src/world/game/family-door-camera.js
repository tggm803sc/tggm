/** Camera-only leaf occlusion for the two measured Chester doorway defects.
 * Open passage leaves intentionally aren't foot colliders; their visible wood
 * still cannot contain a follow-camera lens. No door physics or save writes.
 */
import {normaliseDoorOpen} from './door-collision.js';
import {resolveCameraCollision} from './vehicle-camera.js';
const finite = p => p && [p.x,p.y,p.z].every(Number.isFinite);
const ZONES=Object.freeze([
 Object.freeze({id:'bathroom',doorId:'chester-family-bathroom',roomIds:['bathroom','hall'],
   minX:-6.35,maxX:-1.2,minZ:.45,maxZ:3.35}),
 Object.freeze({id:'sister',doorId:'chester-sister-bedroom',roomIds:['sister-bedroom','hall'],
   minX:-4.65,maxX:-.90,minZ:-11.15,maxZ:-5.80}),
]);

/** Subdivide the visible oriented leaf into tiny AABBs. This is narrower than
 * its diagonal broad-phase rectangle and uses the current actual hinge/swing.
 * The generic ray solver already accounts for lens padding.
 */
export function familyVisualDoorBoxes(door){
 if(!door||![door.hingeX,door.hingeZ,door.width,door.heading].every(Number.isFinite)||door.width<=0)return [];
 const open=normaliseDoorOpen(door.open);
 const angle=door.heading+open*(Number(door.swing)||Math.PI*.55)*(door.hingeSide<0?-1:1);
 const dx=Math.cos(angle),dz=Math.sin(angle),n=Math.max(1,Math.ceil(door.width/.18));
 const pad=Math.max(.027,Number(door.thickness||.055)/2);
 const height=Number(door.group?.userData?.height)||2.10;
 const y=Number(door.group?.position?.y)||0;
 const boxes=[];
 for(let i=0;i<n;i++){
  const a=door.width*i/n,b=door.width*(i+1)/n;
  const x0=door.hingeX+dx*a,x1=door.hingeX+dx*b,z0=door.hingeZ+dz*a,z1=door.hingeZ+dz*b;
  boxes.push({minX:Math.min(x0,x1)-pad,maxX:Math.max(x0,x1)+pad,
    minZ:Math.min(z0,z1)-pad,maxZ:Math.max(z0,z1)+pad,minY:y,maxY:y+height+.06,
    tag:'camera-only-family-leaf:'+door.id});
 }
 return boxes;
}

export function familyDoorView({player,homeOffset=0,roomId,doors=[]}={}){
 if(!finite(player))return null;
 const localZ=player.z-homeOffset;
 const zone=ZONES.find(q=>q.roomIds.includes(roomId)&&player.x>=q.minX&&player.x<=q.maxX&&localZ>=q.minZ&&localZ<=q.maxZ);
 const door=zone&&doors.find(d=>d.id===zone.doorId);
 const boxes=familyVisualDoorBoxes(door);
 if(!zone||!boxes.length)return null;
 // Apply the same below-header framing already used for Jordan's doorway
 // before occlusion is solved, not after an over-door ray is lowered.
 return {id:zone.id,doorId:zone.doorId,ceiling:2.35,capFollow:true,boxes};
}

const insideLeaf=(p,boxes)=>boxes.some(b=>p.x>=b.minX-.08&&p.x<=b.maxX+.08&&
 p.z>=b.minZ-.08&&p.z<=b.maxZ+.08&&p.y>=b.minY-.04&&p.y<=b.maxY+.04);
const crossesLeaf=(target,lens,boxes)=>insideLeaf(lens,boxes)||resolveCameraCollision(target,lens,boxes).collided;

/** Existing camera smoothing can interpolate through an open wooden leaf even
 * when the newly solved goal is clear. Only correct that specific visible
 * leaf intersection, never ordinary easing or the physical player pose.
 */
export function familyDoorEasedGuard({view,target,interpolated,solved,aim,hideBody=false}={}){
 if(!view?.boxes?.length||![target,interpolated,solved,aim].every(finite))return null;
 if(!crossesLeaf(target,interpolated,view.boxes))return null;
 if(!crossesLeaf(target,solved,view.boxes)||(hideBody&&!insideLeaf(solved,view.boxes))){
  return {position:{x:solved.x,y:solved.y,z:solved.z},aim:{x:aim.x,y:aim.y,z:aim.z},reason:'eased-open-leaf',hideBody};
 }
 // Keep the camera on the player's side of a moving leaf where the exact
 // target-to-goal segment really intersects. Do not force it beyond a hit.
 const safe=resolveCameraCollision(target,solved,view.boxes);
 if(!insideLeaf(safe,view.boxes)){
  const separation=Math.hypot(safe.x-target.x,safe.z-target.z);
  return {position:{x:safe.x,y:safe.y,z:safe.z},aim:{x:aim.x,y:aim.y,z:aim.z},reason:'shortened-open-leaf',hideBody:hideBody||separation<.42};
 }
 return null;
}
