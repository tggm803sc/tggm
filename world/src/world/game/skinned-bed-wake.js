/**
 * Render-only family wake. The approved rig is posed from measured world-space
 * joint lengths, not a translated feet-origin standing pose. No capsule, camera
 * or game state is touched here. +z is toward the foot of the family bed.
 */
import * as THREE from 'three';
import { FAMILY_BED_EXIT } from './bed-exit-rig.js';

const between = (v,a,b) => { const t=Math.max(0,Math.min(1,(v-a)/(b-a))); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;
const v=(...p)=>new THREE.Vector3(...p);
const q=()=>new THREE.Quaternion();
const axis=(angle) => v(0,-Math.cos(angle),Math.sin(angle));
const canonical = name => name.toLowerCase().replace(/^mixamorig[:_]?/,'');
const isFinitePosition = p => [p.x,p.y,p.z].every(Number.isFinite);

/** Capture an already contact-fitted lying avatar once for this shot. */
export function createSkinnedBedWake(root, model, originalRotations) {
  const names=new Map();
  model.traverse(node=>{if(node.isBone)names.set(canonical(node.name),node);});
  const part=(...ids)=>ids.map(id=>names.get(id)).find(Boolean);
  const pelvis=part('hips','pelvis');
  const legs=['left','right'].map(side=>[
    part(side+'upleg','upperleg'+side[0]),
    part(side+'leg','lowerleg'+side[0]),
    part(side+'foot','foot'+side[0]), part(side+'toebase','toe'+side[0])
  ]);
  const arms=['left','right'].map(side=>[
    part(side+'arm','upperarm'+side[0]),
    part(side+'forearm','lowerarm'+side[0]),
    part(side+'hand','hand'+side[0])
  ]);
  if(!pelvis||legs.some(leg=>!leg[0]||!leg[1]||!leg[2]))return null;
  root.updateMatrixWorld(true);
  const from=pelvis.getWorldPosition(v());
  if(!isFinitePosition(from))return null;
  const bonePositions=legs[0].map(b=>b?.getWorldPosition(v()));
  const thigh=bonePositions[0].distanceTo(bonePositions[1]);
  const shin=bonePositions[1].distanceTo(bonePositions[2]);
  if(thigh<0.2||thigh>0.7||shin<0.2||shin>0.7)return null;
  const lyingRoot=root.position.clone();
  const lyingAngles=root.quaternion.clone();
  const controls=[...legs.flat(),...arms.flat()].filter(Boolean);
  const lying=new Map(controls.map(b=>[b,b.quaternion.clone()]));
  const rest=new Map(controls.map(b=>[b,originalRotations?.get(b)?.clone()??b.quaternion.clone()]));
  const boneOrigin=v(), end=v(), motion=q(), basis=q(), parent=q();
  const aim=(bone,child,direction,weight=1)=>{
    if(!bone||!child||!bone.parent||weight<=0)return;
    bone.getWorldPosition(boneOrigin);child.getWorldPosition(end).sub(boneOrigin);
    if(end.lengthSq()<1e-9)return;
    motion.setFromUnitVectors(end.normalize(),direction.normalize());
    bone.getWorldQuaternion(basis);
    bone.parent.getWorldQuaternion(parent).invert().multiply(motion).multiply(basis);
    bone.quaternion.slerp(parent,weight);
    bone.updateWorldMatrix(false,true);
  };

  return {
    pose(progress, reduced=false) {
      const t=reduced?1:Math.min(1,Math.max(0,Number(progress)||0));
      if(t===0) {
        root.position.copy(lyingRoot);root.quaternion.copy(lyingAngles);
        for(const [bone,value] of lying) bone.quaternion.copy(value);
        root.updateMatrixWorld(true);
        return;
      }
      const upright=between(t,0.05,0.45);
      const toSeat=between(t,0.12,0.48);
      const offBed=between(t,0.55,0.76);
      const stand=between(t,0.62,0.89);
      const finish=between(t,0.88,1);
      const angle=Math.PI/2;
      // Clear the knee before swinging the shin down around the foot edge.
      const seatZ=FAMILY_BED_EXIT.footEdge-Math.min(0.18,thigh*0.43);
      const hipZ=mix(mix(mix(from.z,seatZ,toSeat),-3.62,offBed),-3.0,finish);
      const sweepRoom=between(hipZ+thigh,FAMILY_BED_EXIT.footEdge+0.08,FAMILY_BED_EXIT.footEdge+0.25);
      const fold=between(t,0.36,0.55)*sweepRoom;
      const thighAngle=mix(angle,0,stand);
      const shinAngle=mix(angle,0,Math.max(fold,stand));
      const yaw=Math.PI/2*finish;
      const facing=v(0,1,0);
      const turn=(d)=>d.applyAxisAngle(facing,yaw);
      const fade=between(t,0,0.075)*(1-between(t,0.93,1));
      root.position.set(0,0,0);
      root.rotation.set(-angle*(1-upright),yaw,0,'YXZ');
      for(const [bone,value] of lying){
        bone.quaternion.copy(value);
        bone.quaternion.slerp(rest.get(bone),Math.max(upright,finish));
      }
      root.updateMatrixWorld(true);
      for(const leg of legs){
        aim(leg[0],leg[1],turn(axis(thighAngle)),fade);
        aim(leg[1],leg[2],turn(axis(shinAngle)),fade);
        // Feet lead while lying; after the knee folds the shoes stay level.
        aim(leg[2],leg[3],turn(v(0,mix(0.70,0,fold),1)),fade);
      }
      for(const [i,[arm,forearm,hand]] of arms.entries()){
        const spread=i===0?-0.20:0.20;
        const brace=between(t,0.15,0.42)*(1-between(t,0.56,0.79));
        aim(arm,forearm,turn(v(spread,-upright,1-upright-0.25*brace)),fade);
        aim(forearm,hand,turn(v(spread*0.4,-upright+1.08*brace,1-upright+0.90*brace)),fade);
      }

      const current=pelvis.getWorldPosition(v());
      // Hip centre is only one small layer above the mattress at the seated
      // hold; the floor-height guard begins when the player leaves the edge.
      const seatY=FAMILY_BED_EXIT.mattressTop+0.16;
      const finalHip = thigh+shin+0.15;
      let height=mix(from.y,seatY,upright);
      // The authored coat/thigh surface needs a small, eased clearance while
      // weight transfers across the bedding; the torso still contacts the
      // duvet at the initial hold instead of being lifted as one rigid body.
      height+=0.023*between(t,0.17,0.34)*(1-between(t,0.58,0.68));
      height=mix(height,finalHip,stand);
      height=mix(height,current.y,finish);
      const toeReach=Math.min(...legs.map(leg=>leg[3]?.getWorldPosition(v()).y ?? leg[2].getWorldPosition(v()).y));
      // The toe joint sits forward/above the measured boot sole, not on
      // the floor; fit the longest free shoe while rising, then return
      // smoothly to the asset's exact standing transform.
      const shoeGuard=0.145*(1-between(t,0.96,1));
      if(t>=0.64 && t<1)height=Math.max(height,current.y-toeReach+shoeGuard);
      root.position.set(mix(from.x,-5.6+current.x,finish)-current.x,height-current.y,hipZ+current.z*finish-current.z);
      root.updateMatrixWorld(true);
    },
    restore() { for(const [bone,value] of rest)bone.quaternion.copy(value);root.updateMatrixWorld(true); },
  };
}
