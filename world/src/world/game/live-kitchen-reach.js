import { Quaternion, Vector3 } from 'three';
import { AUTHORED_GROUPS, boneFor, solveTwoBoneReach } from './driving-animation.js';

const STATION_HANDS=Object.freeze({
  'fridge-open':[8.08,1.05,1.76], 'fridge-reach':[8.19,1.0,2.02], 'fridge-close':[8.06,1.05,1.76],
  prep:[6.80,1.05,6.39], cook:[7.15,1.09,6.26], plate:[7.08,1.04,6.35], clean:[6.35,.91,6.28],
});
const up=new Vector3(0,1,0);
const envelope=p=>Math.min(1,p*10,(1-p)*10);
function arms(actor,authored){
  const rig=actor?.userData?.rig;
  if(authored){
    const upper=boneFor(authored,AUTHORED_GROUPS.upperArm[1]);
    const lower=boneFor(authored,AUTHORED_GROUPS.lowerArm[1]);
    const hand=boneFor(authored,AUTHORED_GROUPS.contact[1])||boneFor(authored,AUTHORED_GROUPS.hand[1]);
    if(upper&&lower&&hand)return {upper,lower,hand};
  }
  const upper=rig?.arms?.[1],lower=rig?.elbows?.[1],hand=rig?.palms?.[1]||rig?.wrists?.[1];
  return upper&&lower&&hand?{upper,lower,hand}:null;
}

export function createLiveKitchenReach(){
  const goal=new Vector3(),pole=new Vector3(),position=new Vector3(),rotation=new Quaternion();
  let previous=[];
  function restore(){
    for(const [node,q] of previous)node.quaternion.copy(q);
    previous=[];
  }
  function update({actor,authored,root,phase,progress,elapsed,carrying,fast}){
    const rig=arms(actor,authored);
    if(!rig||!actor?.visible)return null;
    const anchor=STATION_HANDS[phase], held=carrying&&phase!=='sit';
    if(fast||(!anchor&&!held))return rig.hand.getWorldPosition(position);
    const yaw=actor.rotation.y;
    if(held){
      // A low, visible carrying grip, steadied against the moving rig.
      goal.set(.19,1.01,.28);
      actor.localToWorld(goal);
    }
    if(anchor){
      goal.fromArray(anchor);
      if(phase==='prep')goal.y+=.085*(.5+.5*Math.cos(elapsed*16));
      if(phase==='cook')goal.x+=.09*Math.sin(elapsed*5);
      if(phase==='clean')goal.x+=.10*Math.sin(elapsed*9);
      root.localToWorld(goal);
    }
    previous=[rig.upper,rig.lower].map(node=>[node,node.quaternion.clone()]);
    pole.set(.72,-.40,.08).applyQuaternion(rotation.setFromAxisAngle(up,yaw));
    solveTwoBoneReach({upper:rig.upper,lower:rig.lower,effector:rig.hand,target:goal,
      weight:held?.80:Math.max(0,envelope(progress)),pole});
    return rig.hand.getWorldPosition(position);
  }
  return {restore,update};
}
