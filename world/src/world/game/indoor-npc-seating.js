import * as THREE from 'three';
import {blockedByCapsule} from './foot-physics.js';
import {availableFurnitureSeat,beginFurnitureSeat,advanceFurnitureSeat,furnitureSeatPose,requestFurnitureStand} from './furniture-seating.js';
import {animateAvatar} from './meshes.js';
import {updateStudioFace} from './character-2026.js';
import {HUMANOID_SLOTS} from './character-pipeline.js';

const FAMILY='scene-family-home',APT='scene-apartments';
const NPC_CAPSULE={radius:.31,height:1.76};
const ROUTE_CAPSULE={radius:.35,height:1.76};
const SPEED=.96,STEP=.35;
const policies=Object.freeze({
 'denise-stackhouse':{scene:FAMILY,roomIds:['kitchen'],prefixes:['home-dining-'],purchased:false,wait:1.4},
 'ray-stackhouse':{scene:FAMILY,roomIds:['living'],prefixes:['home-sofa-'],purchased:true,wait:2.2},
 'nia-stackhouse':{scene:FAMILY,roomIds:['hall','living'],prefixes:['home-sofa-'],purchased:true,wait:3.8},
 'mr-henderson':{scene:APT,roomIds:['lobby'],prefixes:['lobby-bench-'],purchased:false,wait:2.3},
 'marcus-vance':{scene:APT,roomIds:['laundry'],prefixes:['laundry-bench-'],purchased:false,wait:3.7},
});
const offsets=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
const warp=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const pointIn=(r,x,z)=>x>=r.minX+.035&&x<=r.maxX-.035&&z>=r.minZ-.015&&z<=r.maxZ+.015;
const blocked=(colliders,x,z,capsule=ROUTE_CAPSULE)=>blockedByCapsule(colliders,x,z,0,capsule);
const within=(rooms,x,z)=>rooms.some(r=>pointIn(r,x,z));
const getRooms=(scene,policy)=>(scene.rooms||scene.apartmentRooms||[]).filter(r=>policy.roomIds.includes(r.id));
function clearSegment(a,b,rooms,colliders,spacing=.065,capsule=ROUTE_CAPSULE){
 if(!Number.isFinite(a.x+a.z+b.x+b.z))return false;
 const distance=Math.hypot(b.x-a.x,b.z-a.z),n=Math.max(1,Math.ceil(distance/spacing));
 for(let i=0;i<=n;i++){
  const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
  if(!within(rooms,x,z)||blocked(colliders,x,z,capsule))return false;
 }
 return true;
}

/** Small bounded route search only when the straight room path is blocked.
 * Every returned edge was swept against the exact supplied prop/door list.
 * No moving into hallways/private rooms outside the actor's authored policy.
 */
export function resolveIndoorSeatRoute(start,goal,rooms,colliders){
 if(!rooms.length||!within(rooms,start.x,start.z)||!within(rooms,goal.x,goal.z))return null;
 if(clearSegment(start,goal,rooms,colliders))return [{x:goal.x,z:goal.z}];
 if(Math.hypot(goal.x-start.x,goal.z-start.z)>9||blocked(colliders,start.x,start.z)||blocked(colliders,goal.x,goal.z))return null;
 const visited=new Set(['0,0']);
 const distance=(x,z)=>Math.hypot(goal.x-x,goal.z-z);
 const queue=[{x:start.x,z:start.z,i:0,j:0,from:-1,cost:0,score:distance(start.x,start.z)}];
 const open=[0];
 for(let visitedCount=0;open.length&&visitedCount<300;visitedCount++){
  let pick=0;
  for(let i=1;i<open.length;i++)if(queue[open[i]].score<queue[open[pick]].score)pick=i;
  const [at]=open.splice(pick,1),p=queue[at];
  if(Math.hypot(goal.x-p.x,goal.z-p.z)<.95&&clearSegment(p,goal,rooms,colliders)){
   const out=[{x:goal.x,z:goal.z}];
   for(let k=at;k>0;k=queue[k].from)out.push({x:queue[k].x,z:queue[k].z});
   out.reverse();
   // Retain the shortest clear skips but don't cut a blocked corner.
   for(let k=0;k<out.length-1;k++){
    const from=k>0?out[k-1]:start;
    for(let j=out.length-1;j>k;j--)if(clearSegment(from,out[j],rooms,colliders)){
     out.splice(k,j-k);break;
    }
   }
   return out;
  }
  for(const [di,dj] of offsets){
   const i=p.i+di,j=p.j+dj,id=i+','+j;
   if(visited.has(id))continue;
   const x=start.x+i*STEP,z=start.z+j*STEP;
   if(!within(rooms,x,z)||blocked(colliders,x,z)){visited.add(id);continue;}
   if(!clearSegment(p,{x,z},rooms,colliders))continue;
   const cost=p.cost+Math.hypot(x-p.x,z-p.z);
   visited.add(id);open.push(queue.length);
   queue.push({x,z,i,j,from:at,cost,score:cost+distance(x,z)});
  }
 }
 return null;
}
function ownCollider(seat,colliders){
 return colliders.find(c=>c.tag===seat.colliderTag&&seat.x>=c.minX-.02&&seat.x<=c.maxX+.02&&
   seat.z>=c.minZ-.02&&seat.z<=c.maxZ+.02);
}
function maySit(seat,colliders){
 const origin={x:seat.approachX,z:seat.approachZ};
 const own=ownCollider(seat,colliders);
 if(!own)return false;
 // A dining table has several identically tagged chairs. Ignore only the
 // exact collider under this cushion, never every chair in the kitchen.
 if(colliders.some(c=>c!==own&&c.tag===own.tag)){
  const tag='indoor-npc-seat:'+seat.id;
  return !!availableFurnitureSeat([{...seat,colliderTag:tag}],origin,colliders.map(c=>c===own?{...c,tag}:c),.01);
 }
 return !!availableFurnitureSeat([seat],origin,colliders,.01);
}
function eligibleSeat(seat,policy,rooms){
 return seat&&seat.kind!=='sleep'&&(policy.prefixes.some(p=>seat.id.startsWith(p))||
  (policy.purchased&&seat.id.startsWith('bought:')))&&within(rooms,seat.x,seat.z)&&
  within(rooms,seat.approachX,seat.approachZ);
}
function unpose(rig){
 if(rig?.kind!=='authored'||!rig.posed)return;
 for(const joint of rig.joints)joint.bone.quaternion.copy(joint.raw);
 rig.posed=false;
}
const readRig=(npc,old)=>{
 const authored=npc.visual?.status==='authored';
 const source=authored?npc.mesh:(npc.visual?.fallback||npc.mesh);
 if(old?.source===source&&old.kind===(authored?'authored':'procedural'))return old;
 if(!authored){
  const rig=source?.userData?.rig;
  if(!rig?.legs?.[0]||!rig?.knees?.[0])return null;
  return {kind:'procedural',source,hips:rig.legs[0],rig};
 }
 const bones=new Map();
 source.traverse(n=>{if(n.isBone)bones.set(n.name.toLowerCase().replace(/^mixamorig[:_]?/,'').replace(/[^a-z0-9]/g,''),n);});
 const find=(slot)=>HUMANOID_SLOTS[slot].map(alias=>bones.get(alias)).find(Boolean);
 const hips=find('hips'),joints=[],legs=[],arms=[];
 for(const side of ['L','R']){
  const upper=find('upperLeg'+side),lower=find('lowerLeg'+side),foot=find('foot'+side);
  if(!upper||!lower||!foot)return null;
  legs.push([upper,lower,foot]);
  const arm=find('upperArm'+side),fore=find('lowerArm'+side),hand=find('hand'+side);
  if(arm&&fore&&hand)arms.push([arm,fore,hand]);
 }
 if(!hips)return null;
 for(const [upper,lower] of [...legs,...arms]){
  joints.push({bone:upper,raw:new THREE.Quaternion()},{bone:lower,raw:new THREE.Quaternion()});
 }
 return {kind:'authored',source,hips,joints,legs,arms,posed:false};
};
function rigScratch(){
 return {origin:new THREE.Vector3(),end:new THREE.Vector3(),dir:new THREE.Vector3(),angle:new THREE.Quaternion(),
  world:new THREE.Quaternion(),parent:new THREE.Quaternion(),desired:new THREE.Quaternion(),p:new THREE.Vector3()};
}
function aim(joint,child,x,y,z,weight,s){
 joint.getWorldPosition(s.origin);child.getWorldPosition(s.end).sub(s.origin);
 s.dir.set(x,y,z);
 if(s.end.lengthSq()<1e-10||s.dir.lengthSq()<1e-10)return;
 s.angle.setFromUnitVectors(s.end.normalize(),s.dir.normalize());
 joint.getWorldQuaternion(s.world);joint.parent.getWorldQuaternion(s.parent);
 s.desired.copy(s.parent.invert()).multiply(s.angle).multiply(s.world);
 joint.quaternion.slerp(s.desired,weight);
}
function putAuthoredPose(npc,rig,weight,speed,time,talking,s){
 for(const joint of rig.joints)joint.raw.copy(joint.bone.quaternion);
 rig.posed=true;
 const yaw=npc.mesh.rotation.y,fx=Math.sin(yaw),fz=Math.cos(yaw),sx=Math.cos(yaw),sz=-Math.sin(yaw);
 const stride=speed>0?Math.sin(time*6)*.35:0;
 for(let i=0;i<rig.legs.length;i++){
  const [hip,knee,foot]=rig.legs[i],pace=i===0?stride:-stride;
  if(weight>0){
   aim(hip,knee,fx,-.045,fz,weight,s);aim(knee,foot,fx*.12,-1,fz*.12,weight,s);
  }else if(speed>0){
   aim(hip,knee,fx*pace,-1,fz*pace,.78,s);
   aim(knee,foot,fx*Math.min(0,pace)*.50,-1,fz*Math.min(0,pace)*.50,.73,s);
  }
 }
 if(weight>0)for(let i=0;i<rig.arms.length;i++){
  const [arm,fore,hand]=rig.arms[i],side=i===0?-1:1;
  const gesture=talking?(Math.sin(time*3.8+i)*.095):0;
  aim(arm,fore,fx*.22+sx*.18*side,-1,fz*.22+sz*.18*side,weight,s);
  aim(fore,hand,fx*.82+sx*-.17*side,-.31+gesture,fz*.82+sz*-.17*side,weight,s);
 }
}

export function createIndoorSeatingController(){
 let current=null,clock=0,planning=0,player=null,reduced=false,policyScene=null;
 const states=new Map(),holders=new Map(),scratch=rigScratch();
 function release(s){
  if(s.seat&&holders.get(s.seat.id)===s)holders.delete(s.seat.id);
  s.seat=null;s.route=null;s.pathAt=0;s.sit=null;s.phase='idle';s.speed=0;s.ready=clock+5;
 }
 function reset(){
  for(const [npc,s] of states){
   unpose(s.rig);
   const at=npc.data?.position;
   if(s.phase!=='idle'&&at&&npc.mesh.parent){
    npc.mesh.position.set(at.x,npc.baseY||0,at.z);
    npc.mesh.rotation.y=npc.data.heading||0;
   }
  }
  states.clear();holders.clear();clock=0;planning=0;
 }
 function step(sceneId,scene,npcs,dt,options={}){
  if(current!==scene||sceneId!==policyScene){reset();current=scene;policyScene=sceneId;}
  if(!options.enabled||![FAMILY,APT].includes(sceneId)||!scene?.indoor||!Number.isFinite(dt)||dt<=0){
   if(states.size)reset();
   return;
  }
  player=options.player;reduced=!!options.reduced;
  const hold=!!options.hold,delta=Math.min(.10,dt);
  if(!hold)clock+=delta;
  const colliders=options.colliders||scene.colliders||[],slots=scene.furnitureSeats||[];
  for(const [npc,s] of states)if(!npcs.includes(npc)||!npc.mesh.parent){release(s);states.delete(npc);}
  let nextPlan=!hold&&clock>=planning;
  for(const npc of npcs){
   const policy=policies[npc.data?.id];
   if(!policy||policy.scene!==sceneId||!npc.mesh?.parent||npc.data?.priorityHost||npc.data?.missionHost)continue;
   let s=states.get(npc);
   if(!s){s={phase:'idle',speed:0,ready:clock+policy.wait,seat:null,sit:null,rig:null,converse:false};states.set(npc,s);}
   if(hold){s.speed=0;continue;}
   if(s.phase==='idle'){
    if(!nextPlan||clock<s.ready||npc.visual?.status==='loading')continue;
    const start=npc.mesh.position;
    if(player&&Math.hypot(start.x-player.x,start.z-player.z)<.92){s.ready=clock+1.8;continue;}
    s.rig=readRig(npc,s.rig);
    if(!s.rig){s.ready=clock+4;continue;}
    const rooms=getRooms(scene,policy);
    const nearby=slots.filter(seat=>eligibleSeat(seat,policy,rooms)&&!holders.has(seat.id)&&seat.id!==options.reservedSeatId)
      .map(seat=>({seat,distance:Math.hypot(start.x-seat.approachX,start.z-seat.approachZ)-(seat.id.startsWith('bought:')?1.5:0)}))
      .sort((a,b)=>a.distance-b.distance);
    nextPlan=false;planning=clock+.55;
    for(const {seat} of nearby){
     if(!maySit(seat,colliders)||player&&Math.hypot(player.x-seat.approachX,player.z-seat.approachZ)<.88)continue;
     const route=resolveIndoorSeatRoute(start,{x:seat.approachX,z:seat.approachZ},rooms,colliders);
     if(!route)continue;
     s.seat=seat;s.rooms=rooms;s.route=route;s.pathAt=0;s.phase='walk';s.stall=0;holders.set(seat.id,s);break;
    }
    if(!s.seat)s.ready=clock+4;
   }else if(s.phase==='walk'||s.phase==='return'){
    const p=npc.mesh.position,t=s.route[s.pathAt],phase=s.phase;
    if(phase==='walk'&&(!slots.some(x=>x===s.seat)||options.reservedSeatId===s.seat.id)){
     unpose(s.rig);release(s);continue;
    }
    const gap=Math.hypot(t.x-p.x,t.z-p.z),dtMove=Math.min(gap,delta*SPEED);
    const x=gap<1e-7?t.x:p.x+(t.x-p.x)*dtMove/gap,z=gap<1e-7?t.z:p.z+(t.z-p.z)*dtMove/gap;
    if(!clearSegment(p,{x,z},s.rooms,colliders,.04,NPC_CAPSULE)||player&&Math.hypot(x-player.x,z-player.z)<.70||
       npcs.some(other=>other!==npc&&Math.hypot(x-other.mesh.position.x,z-other.mesh.position.z)<.52)){
     s.speed=0;s.stall=(s.stall||0)+delta;
     if(s.stall>1.15&&clock>=(s.retryAt||0)){
      s.retryAt=clock+1.2;
      const barriers=colliders.slice();
      const addActor=(x,z,r)=>barriers.push({minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r,tag:'indoor-actor'});
      for(const other of npcs)if(other!==npc)addActor(other.mesh.position.x,other.mesh.position.z,.22);
      if(player)addActor(player.x,player.z,.40);
      const target=s.route[s.route.length-1];
      const route=resolveIndoorSeatRoute(p,target,s.rooms,barriers);
      if(route){s.route=route;s.pathAt=0;s.stall=0;}
      else if(s.stall>3.7){unpose(s.rig);release(s);}
     }
     continue;
    }
    s.stall=0;
    if(gap>1e-6){
     npc.mesh.rotation.y+=warp(npc.mesh.rotation.y,Math.atan2(t.x-p.x,t.z-p.z))*Math.min(1,delta*7);
     p.x=x;p.z=z;
    }
    s.speed=gap>1e-6?SPEED:0;
    if(gap-dtMove>.001)continue;
    s.pathAt++;
    if(s.pathAt<s.route.length)continue;
    if(phase==='return'){unpose(s.rig);release(s);continue;}
    if(!maySit(s.seat,colliders)){unpose(s.rig);release(s);continue;}
    s.sit=beginFurnitureSeat(s.seat,{x:p.x,y:npc.baseY||0,z:p.z,heading:npc.mesh.rotation.y});
    s.phase='sit';s.speed=0;
   }else{
    if(s.phase!=='stand'&&(!slots.some(x=>x===s.seat)||options.reservedSeatId===s.seat.id)){
     s.phase='stand';s.sit=requestFurnitureStand(s.sit);
    }
    const prior=s.sit;
    s.sit=advanceFurnitureSeat(prior,delta,reduced);
    if(!s.sit){
     const at=prior.origin;
     npc.mesh.position.set(at.x,at.y,at.z);npc.mesh.rotation.y=at.heading;
     const route=resolveIndoorSeatRoute(at,npc.data.position,s.rooms,colliders);
     if(route){s.route=route;s.pathAt=0;s.phase='return';s.speed=0;}
     else{unpose(s.rig);release(s);}
    }else if(s.sit.phase==='seated')s.phase='seated';
   }
  }
  for(const [npc,s] of states){
   s.converse=false;
   if(s.phase!=='seated')continue;
   for(const [other,peer] of states){
    if(other===npc||peer.phase!=='seated'||Math.hypot(s.seat.x-peer.seat.x,s.seat.z-peer.seat.z)>2.6||
       !s.rooms.some(room=>pointIn(room,peer.seat.x,peer.seat.z)))continue;
    s.converse=(clock%8<2.1)===(npc.data.id<other.data.id);break;
   }
  }
 }
 function present(npc,dt,time,talking){
  const s=states.get(npc);
  if(!s||s.phase==='idle')return false;
  const m=npc.mesh;
  unpose(s.rig);
  s.rig=readRig(npc,s.rig);
  if(!s.rig)return false;
  const voice=talking||s.converse;
  const pose=s.sit?furnitureSeatPose(s.sit,0):null;
  let weight=0;
  m.position.y=npc.baseY||0;
  if(pose){
   weight=pose.weight;
   m.position.x=pose.x;m.position.z=pose.z;m.rotation.y=pose.heading;
  }
  const rig=s.rig;
  if(rig.kind==='procedural'){
   animateAvatar(rig.source,{speed:reduced?0:s.speed,time,delta:dt,pose:weight?'sit':null,poseWeight:weight,talking:voice});
   updateStudioFace(rig.source,{time,talking:voice});
   if(weight>0){
    if(voice&&!reduced&&rig.rig.elbows?.[0])rig.rig.elbows[0].rotation.x+=.11*Math.sin(time*4.3)*weight;
    const hipsY=rig.hips.getWorldPosition(scratch.p).y-m.position.y;
    m.position.y+=(s.seat.y+.08-hipsY)*weight;
   }
  }else{
   npc.visual?.update(dt,voice);
   if(weight>0||s.speed>0&&!reduced)putAuthoredPose(npc,rig,weight,reduced?0:s.speed,time,voice&&!reduced,scratch);
   if(weight>0){
    const hipsY=rig.hips.getWorldPosition(scratch.p).y-m.position.y;
    m.position.y+=(s.seat.y+.08-hipsY)*weight;
   }
  }
  return true;
 }
 return {step,present,reset,isReserved:id=>holders.has(id),snapshot:()=>[...states].flatMap(([npc,s])=>
  s.seat?[{id:npc.data.id,seat:s.seat.id,state:s.phase,talking:s.converse}]:[])};
}
