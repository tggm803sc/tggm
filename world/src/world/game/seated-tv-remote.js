/** Family sofa remote: original authored prop and reversible hand presentation.
 * Gameplay remains with the existing TV/seat controllers. No inventory or save writes. */
import { BoxGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AUTHORED_GROUPS, boneFor, solveTwoBoneReach } from './driving-animation.js';
export const FAMILY_TV_REMOTE='family-tv-remote';
export const FAMILY_TV_REMOTE_SEAT='home-sofa-right';
export const isFamilyTvRemoteSeat=seat=>seat?.id===FAMILY_TV_REMOTE_SEAT;
export function buildFamilyTvRemote(){
 const pieces=[];
 const add=(w,h,d,color,x,y,z)=>{
  const shape=new BoxGeometry(w,h,d);shape.translate(x,y,z);
  const rgb=new Color(color),colors=[];
  for(let i=0;i<shape.attributes.position.count;i++)colors.push(rgb.r,rgb.g,rgb.b);
  shape.setAttribute('color',new Float32BufferAttribute(colors,3));pieces.push(shape);
 };
 add(.053,.022,.151,'#15181d',0,0,0);
 add(.018,.005,.018,'#be4a45',0,.013,.051);
 for(const z of [-.043,-.018,.008])add(.030,.004,.013,'#c5c4bb',0,.013,z);
 const geometry=mergeGeometries(pieces,false);pieces.forEach(g=>g.dispose());
 const node=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.72}));node.name=FAMILY_TV_REMOTE;
 // Right arm of the authored sectional, just above its upholstery.
 node.position.set(-4.77,.715,4.83);
 return node;
}

function armRig(actor,figure){
 const rig=actor?.userData?.rig;
 if(figure){
  const upper=boneFor(figure,AUTHORED_GROUPS.upperArm[1]),lower=boneFor(figure,AUTHORED_GROUPS.lowerArm[1]);
  const hand=boneFor(figure,AUTHORED_GROUPS.contact[1])||boneFor(figure,AUTHORED_GROUPS.hand[1]);
  if(upper&&lower&&hand)return {upper,lower,hand};
 }
 const upper=rig?.arms?.[1],lower=rig?.elbows?.[1],hand=rig?.palms?.[1]||rig?.wrists?.[1];
 return upper&&lower&&hand?{upper,lower,hand}:null;
}
const clamp=v=>Math.max(0,Math.min(1,v)),ease=v=>{const t=clamp(v);return t*t*(3-2*t);};
export function createSeatedTvRemote(){
 let take=null,saved=[],last={phase:'idle',held:false,gripGap:null};
 const palm=new Vector3(),target=new Vector3(),pole=new Vector3(),forward=new Vector3(),yaw=new Quaternion();
 function restorePose(){for(const [node,q] of saved)node.quaternion.copy(q);saved=[];}
 function release(){
  restorePose();
  if(take){take.node.position.copy(take.rest);take.node.quaternion.copy(take.rotation);take.node.updateMatrixWorld(true);
    last={phase:'idle',held:false,gripGap:null,restored:take.node.position.equals(take.rest)&&take.node.quaternion.equals(take.rotation),remote:take.node.getWorldPosition(new Vector3()).toArray()};}
  else if(last.phase!=='idle')last={phase:'idle',held:false,gripGap:null};
  take=null;
 }
 function begin({root,actor,figure,seat,reduced=false}={}){
  if(take||!isFamilyTvRemoteSeat(seat)||!actor?.parent)return false;
  const node=root?.getObjectByName(FAMILY_TV_REMOTE),arm=armRig(actor,figure);
  if(!node?.parent||!arm)return false;
  take={node,actor,arm,seat,root,parent:node.parent,rest:node.position.clone(),rotation:node.quaternion.clone(),seconds:0,press:0,reduced};
  last={phase:'reaching',held:false,gripGap:null};return true;
 }
 function press(){if(last.held&&take)take.press=.38;}
 function update(dt,actor){
  restorePose();if(!take)return false;
  if(actor!==take.actor||!actor?.parent||take.node.parent!==take.parent){release();return false;}
  const {node,arm:{upper,lower,hand},seat,parent}=take;
  take.seconds+=Math.max(0,Math.min(.25,Number(dt)||0));
  take.press=Math.max(0,take.press-Math.max(0,Math.min(.25,Number(dt)||0)));
  actor.updateMatrixWorld(true);
  saved=[[upper,upper.quaternion.clone()],[lower,lower.quaternion.clone()]];
  yaw.setFromAxisAngle(new Vector3(0,1,0),seat.heading);
  pole.set(.7,-.3,.12).applyQuaternion(yaw);
  if(!last.held){
   node.getWorldPosition(target);
   let gap=0;
   if(!take.reduced)gap=solveTwoBoneReach({upper,lower,effector:hand,target,weight:ease(take.seconds/.48),pole})?.gap??Infinity;
   if(!take.reduced&&take.seconds<.52){last={phase:'reaching',held:false,gripGap:Number.isFinite(gap)?gap:null};return true;}
   // Never claim a physical grab if the normal local arm cannot reach its prop.
   if(!take.reduced&&gap>.18){release();last={phase:'unreachable',held:false,gripGap:gap};return false;}
  }
  if(take.press>0&&!take.reduced){
   hand.getWorldPosition(target);forward.set(.015,.08,.12).applyQuaternion(yaw);
   target.addScaledVector(forward,Math.sin(Math.PI*take.press/.38));
   solveTwoBoneReach({upper,lower,effector:hand,target,weight:.7,pole});
  }
  hand.getWorldPosition(palm);
  node.position.copy(parent.worldToLocal(palm.clone()));
  node.rotation.set(-.20,seat.heading,0,'YXZ');
  node.updateMatrixWorld(true);
  const gap=node.getWorldPosition(target).distanceTo(palm);
  last={phase:'held',held:true,gripGap:gap,hand:palm.toArray(),remote:node.getWorldPosition(target).toArray(),buttonPulse:take.press>0};
  return true;
 }
 return {begin,press,update,restorePose,release,get active(){return !!take;},get held(){return last.held;},snapshot:()=>({...last})};
}
