/** Authored household private fixtures. Coordinates are house-local metres.
 * The normal furniture rig owns sitting/standing and the ordinary foot
 * capsule owns shower entry/exit. No nudity, waste rendering or invented
 * bladder/simulation rewards. */
import * as THREE from 'three';
import {AUTHORED_GROUPS,boneFor,solveTwoBoneReach} from './driving-animation.js';
const rows=x=>Object.freeze(x.map(Object.freeze));
export const FAMILY_TOILETS=rows([
 {id:'home-bath-toilet',label:'toilet',kind:'sit',context:'bathroom-toilet',x:-8.3,z:1.49,y:.49,heading:0,approachX:-7.53,approachZ:1.45,approachY:.03,colliderTag:'toilet',waterY:.397,waterX:.125,waterZ:.147},
 {id:'home-ensuite-toilet',label:'toilet',kind:'sit',context:'bathroom-toilet',x:7.55,z:-7.96,y:.44,heading:Math.PI,approachX:6.70,approachZ:-7.96,approachY:0,colliderTag:'ensuite-toilet',waterY:.347,waterX:.17,waterZ:.19},
]);
export const FAMILY_SHOWER_TRAYS=rows([
 {id:'chester-shower',minX:-8.65,maxX:-7.15,minZ:2.05,maxZ:3.15,top:.12,y:.12,tag:'family-bath-shower-tray',useX:-7.81,useZ:2.60},
 {id:'chester-ensuite-shower',minX:7.05,maxX:8.06,minZ:-9.97,maxZ:-8.78,top:.085,y:.085,tag:'family-ensuite-shower-tray',useX:7.52,useZ:-9.42},
]);
export const isPrivateToiletSeat=seat=>seat?.context==='bathroom-toilet'&&FAMILY_TOILETS.some(t=>t.id===seat.id);
export function occupiesShowerTray(point,player,offset=0){
 const tray=FAMILY_SHOWER_TRAYS.find(row=>row.id===point?.id);
 if(!tray||!Number.isFinite(player?.y))return false;
 // Feet must be on the actual raised tray and inside its walkable center,
 // not an interaction point beside the glass or on a neighbouring floor.
 return player.x>=tray.minX+.40&&player.x<=tray.maxX-.40&&
  player.z-offset>=tray.minZ+.40&&player.z-offset<=tray.maxZ-.40&&
  Math.abs(player.y-tray.top)<.045;
}
/** One low-poly hollow ceramic bowl and visible clean water surface, reusing
 * existing porcelain/metal material batches, under the original footprint. */
export function addOpenToiletBowl(root,seat,porcelain,waterMaterial,{radiusX,radiusZ,baseY}){
 const h=seat.y-baseY;
 const profile=[[.22,0],[.74,.10],[.99,.70],[1,.90],[.93,1],[.72,1],[.65,.78],[.12,.34]]
  .map(([r,y])=>new THREE.Vector2(r,y*h));
 const bowl=new THREE.Mesh(new THREE.LatheGeometry(profile,16),porcelain);
 bowl.name=seat.id+'-open-bowl';bowl.position.set(seat.x,baseY,seat.z);bowl.scale.set(radiusX,1,radiusZ);root.add(bowl);
 const water=new THREE.Mesh(new THREE.CircleGeometry(1,11),waterMaterial);
 water.name=seat.id+'-water';water.rotation.x=-Math.PI/2;water.position.set(seat.x,seat.waterY,seat.z);water.scale.set(seat.waterX,seat.waterZ,1);root.add(water);
 return {bowl,water};
}
const dummy=new THREE.Object3D();
export function createPrivateBathroomRoutine(){
 let use=null,flush=null,completed=0,cancelled=0;
 const clearFlush=()=>{
  if(!flush)return;
  flush.mesh.removeFromParent();flush.mesh.geometry.dispose();flush.mesh.material.dispose();flush.mesh.dispose?.();flush=null;
 };
 function begin(seat,scene){
  if(!isPrivateToiletSeat(seat)||!scene||flush||use)return false;
  use={seat,scene,seconds:0,ready:false};return true;
 }
 function tickSeat(seatState,delta,{blocked=false,reduced=false}={}){
  if(!use||blocked||seatState?.seat.id!==use.seat.id||seatState.phase!=='seated')return;
  use.seconds+=Math.max(0,Math.min(.25,Number(delta)||0));use.ready=use.seconds>=(reduced?.8:2);
 }
 function cancelSeat(){if(use){cancelled++;use=null;}}
 function finishStanding(scene,{low=false,reduced=false}={}){
  if(!use||use.scene!==scene||!use.ready){cancelSeat();return false;}
  const {seat}=use;use=null;
  const count=low||reduced?6:10;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.022,.006,.036),new THREE.MeshBasicMaterial({color:'#8dd9f0',transparent:true,opacity:.78,depthWrite:false}),count);
  mesh.name='home-toilet-flush-'+seat.id;mesh.frustumCulled=false;scene.root.add(mesh);
  flush={mesh,seat,scene,count,seconds:0,max:reduced?.9:2.1};completed++;
  paintFlush(0);return true;
 }
 function paintFlush(t){
  const {mesh,seat,count}=flush,p=Math.min(1,t/flush.max);
  for(let i=0;i<count;i++){
   const a=i/count*Math.PI*2+t*(6+2*p),r=Math.max(.12,1-p*.80);
   dummy.position.set(seat.x+Math.cos(a)*seat.waterX*.86*r,seat.waterY+.013*(1-p)+.004,seat.z+Math.sin(a)*seat.waterZ*.86*r);
   dummy.rotation.set(0,-a,0);dummy.scale.setScalar(.85+.15*(1-p));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
  }mesh.instanceMatrix.needsUpdate=true;
 }
 function tick(scene,delta,{blocked=false}={}){
  if(!flush)return;
  if(scene!==flush.scene||blocked){clearFlush();return;}
  flush.seconds+=Math.max(0,Math.min(.25,Number(delta)||0));
  if(flush.seconds>=flush.max)clearFlush();else paintFlush(flush.seconds);
 }
 function reset(){use=null;clearFlush();}
 return {begin,tickSeat,cancelSeat,finishStanding,tick,reset,
  snapshot:()=>({use:use&&{id:use.seat.id,seconds:use.seconds,ready:use.ready},flush:flush&&{id:flush.seat.id,seconds:flush.seconds,drops:flush.count},completed,cancelled})};
}

/** Fully clothed, modest upper-body washing gesture, layered on the existing
 * idle pose only while physically in water. No motion/camera/identity change. */
export function createPrivateWashPose(){
 let prior=[],active=false;
 function restore(){for(const [bone,q] of prior)bone.quaternion.copy(q);prior=[];active=false;}
 function apply(actor,authored,seconds,{reduced=false}={}){
  restore();if(!actor?.visible)return false;
  const rig=actor.userData?.rig,up=new THREE.Vector3(0,1,0);
  const yaw=actor.rotation.y,swirl=reduced?0:Math.sin(seconds*3.6);
  for(const i of [0,1]){
   const upper=authored?boneFor(authored,AUTHORED_GROUPS.upperArm[i]):rig?.arms?.[i];
   const lower=authored?boneFor(authored,AUTHORED_GROUPS.lowerArm[i]):rig?.elbows?.[i];
   const hand=authored?boneFor(authored,AUTHORED_GROUPS.hand[i]):rig?.palms?.[i]??rig?.wrists?.[i];
   if(!upper||!lower||!hand)continue;
   const side=i===0?1:-1;
   prior.push([upper,upper.quaternion.clone()],[lower,lower.quaternion.clone()]);
   const target=actor.localToWorld(new THREE.Vector3(side*(.12-.03*swirl),1.18+side*.08*swirl,.24));
   const pole=new THREE.Vector3(side*.42,-.80,.24).applyAxisAngle(up,yaw);
   solveTwoBoneReach({upper,lower,effector:hand,target,weight:.68,pole});active=true;
  }return active;
 }
 return {restore,apply,snapshot:()=>({active})};
}
