/** Camera-only leaf occlusion for the two measured Chester doorway defects.
 * Open passage leaves intentionally aren't foot colliders; their visible wood
 * still cannot contain a follow-camera lens. No door physics or save writes.
 */
import {occupiesShowerTray} from './family-bathroom-routines.js';
import {normaliseDoorOpen} from './door-collision.js';
import {resolveCameraCollision} from './vehicle-camera.js';
const finite = p => p && [p.x,p.y,p.z].every(Number.isFinite);
const ZONES=Object.freeze([
 Object.freeze({id:'bathroom',doorId:'chester-family-bathroom',roomIds:['bathroom','hall'],
   minX:-6.35,maxX:-1.2,minZ:.45,maxZ:3.35}),
 Object.freeze({id:'sister',doorId:'chester-sister-bedroom',roomIds:['sister-bedroom','hall'],
   minX:-4.65,maxX:-.90,minZ:-11.15,maxZ:-5.80}),
 Object.freeze({id:'ensuite',doorId:'chester-parents-ensuite',roomIds:['parents-bedroom','parents-ensuite'],
   minX:4.25,maxX:8.30,minZ:-10.15,maxZ:-6.25}),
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

/** The observed ensuite quarter-view crossed the opened wooden door;
 * adding that true leaf to the regular solver exposes the existing eye-only
 * fallback in this compact room. During the two private clothed routines,
 * offer a checked, modest in-room side view only when the ordinary rig cannot
 * see the person or the fixture. Other rooms, ordinary movement and orbit
 * remain entirely owned by the existing camera. */
const ENSUITE_PRIVATE_LENSES=Object.freeze([
 Object.freeze({x:6.50,y:1.85,z:-8.72}),
 Object.freeze({x:6.35,y:1.90,z:-8.58}),
 Object.freeze({x:6.55,y:1.90,z:-8.62}),
 Object.freeze({x:6.30,y:1.90,z:-8.78}),
 Object.freeze({x:6.65,y:1.85,z:-8.52}),
]);
function safePrivateRay(aim,lens,solids){
 return finite(aim)&&finite(lens)&&!resolveCameraCollision(aim,lens,solids).collided;
}
export function familyEnsuitePrivateFrame({roomId,player,homeOffset=0,seated,flush,shower,baseRig,solids=[]}={}){
 if(roomId!=='parents-ensuite'||!finite(player)||!baseRig?.position||!Number.isFinite(homeOffset))return null;
 const toilet=seated?.seat?.id==='home-ensuite-toilet'&&['sitting-down','seated','standing-up'].includes(seated.phase);
 const flushing=flush?.id==='home-ensuite-toilet';
 const onTray=occupiesShowerTray({id:'chester-ensuite-shower'},player,homeOffset);
 if(!toilet&&!flushing&&!onTray)return null;
 // The seated rendered body is at the seat rather than the saved standing
 // capsule. Its torso aim is ABOVE the ceramic, so only this target's own
 // broad-phase toilet box may be omitted from a visual ray; the actual
 // furniture collision, bowl and all other solid geometry remain unchanged.
 const t=toilet?Math.max(0,Math.min(1,seated.amount??1)):0,w=t*t*(3-2*t);
 const origin=seated?.origin??player;
 const aim=toilet?{x:origin.x+(seated.seat.x-origin.x)*w,y:origin.y+1.15+(seated.seat.y+.61-origin.y-1.15)*w,z:origin.z+(seated.seat.z-origin.z)*w}:
  flushing?{x:(player.x+7.55)/2,y:.97,z:player.z}:{x:player.x,y:player.y+1.10,z:player.z};
 const cameraSolids=toilet||flushing?solids.filter(box=>box.tag!=='ensuite-toilet'):solids;
 const oldDistance=Math.hypot(baseRig.position.x-player.x,baseRig.position.z-player.z);
 if(!baseRig.hideBody&&oldDistance>=.65&&safePrivateRay(aim,baseRig.position,cameraSolids))return null;
 for(const raw of ENSUITE_PRIVATE_LENSES){
  const position={...raw,z:raw.z+homeOffset};
  const boom=Math.hypot(position.x-aim.x,position.z-aim.z),fromPlayer=Math.hypot(position.x-player.x,position.z-player.z);
  if(boom<.92||fromPlayer<.65||!safePrivateRay(aim,position,cameraSolids))continue;
  const reason=toilet?'private-seat-open-leaf':flushing?'private-flush-open-leaf':shower?.entered?'private-wash-eye-fallback':'private-tray-eye-fallback';
  return {position,aim,solids:cameraSolids,reason,rig:{position,aim,shoulder:true,side:0,
    tier:'ensuite-private-side',fov:75,hideBody:false,
    collision:{...baseRig.collision,collided:true,fallback:'ensuite-private-side',boom:Number(boom.toFixed(2)),localGuard:{site:'family-ensuite',reason}}}};
 }
 return null;
}
export function familyEnsuitePrivateEasedGuard({frame,player,lens}={}){
 if(!frame||!finite(player)||!finite(lens))return null;
 if(Math.hypot(lens.x-player.x,lens.z-player.z)>=.65&&safePrivateRay(frame.aim,lens,frame.solids))return null;
 return {position:frame.position,aim:frame.aim,reason:'unsafe-eased-private-bathroom'};
}
