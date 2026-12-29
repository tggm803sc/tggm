/** Seated fit of the authored Studio 808 rear loveseat only. The generated
 * cargo sit clip is not enough for this deep upholstered cushion. Reuse the
 * existing two-bone solver and the actual standing ankle/foot orientation;
 * no skeleton scaling, source asset changes, collider or player teleport. */
import * as THREE from 'three';
import {AUTHORED_GROUPS,boneFor,solveTwoBoneReach} from './driving-animation.js';
export const STUDIO_LOVESEAT_CONTEXT='studio-loveseat';
export const standOwnsFurnitureUse=seat=>seat?.context===STUDIO_LOVESEAT_CONTEXT;
export function createLoveseatFit({figure,root,seat,floorY,privateToilet=false}={}){
 const toilet=privateToilet&&seat?.context==='bathroom-toilet';
 if(!root||!figure?.model||figure.identity!=='casual-man-cc0'||(!standOwnsFurnitureUse(seat)&&!toilet)||!Number.isFinite(floorY))return null;
 root.updateMatrixWorld(true);
 const pelvis=boneFor(figure.model,AUTHORED_GROUPS.hips);
 if(!pelvis)return null;
 const world=node=>node.getWorldPosition(new THREE.Vector3());
 const pelvisY=world(pelvis).y,rootInv=root.getWorldQuaternion(new THREE.Quaternion()).invert();
 const legs=AUTHORED_GROUPS.upperLeg.map((names,i)=>{
  const upper=boneFor(figure.model,names),lower=boneFor(figure.model,AUTHORED_GROUPS.lowerLeg[i]),foot=boneFor(figure.model,AUTHORED_GROUPS.foot[i]);
  if(!upper||!lower||!foot)return null;
  const hip=world(upper),ankle=world(foot),knee=world(lower);
  const length=hip.distanceTo(knee)+knee.distanceTo(ankle);
  if(!Number.isFinite(length)||length<.3)return null;
  return {upper,lower,foot,length,hipDrop:pelvisY-hip.y,ankleHeight:ankle.y-floorY,
    onGround:rootInv.clone().multiply(foot.getWorldQuaternion(new THREE.Quaternion()))};
 });
 if(legs.some(leg=>!leg||leg.ankleHeight<.025||leg.ankleHeight>.26||leg.hipDrop<0||leg.hipDrop>.24))return null;
 // The clothed authored body has a drop from pelvis to leg root. Preserve
 // actual butt contact at the .56m seat top while keeping projected thigh
 // volume out of the rounded cushion; checked on both shipped meshes.
 const hipClearance=Math.max(...legs.map(leg=>leg.hipDrop))+.17;
 // The actual loveseat is deeper than the stock sit clip. Edge-sitting
 // places the rendered pelvis toward the front, leaving thighs supported
 // while the knees and shoes clear the upholstery; capsule stays put.
 const forwardOffset=toilet?.025:.24;
 const arms=AUTHORED_GROUPS.upperArm.map((names,i)=>{
  const upper=boneFor(figure.model,names),lower=boneFor(figure.model,AUTHORED_GROUPS.lowerArm[i]),hand=boneFor(figure.model,AUTHORED_GROUPS.hand[i]);
  return upper&&lower&&hand?{upper,lower,hand,side:i===0?1:-1}:null;
 }).filter(Boolean);
 const joints=[...new Set([...legs.flatMap(leg=>[leg.upper,leg.lower,leg.foot]),...arms.flatMap(arm=>[arm.upper,arm.lower,arm.hand])])];
 let base=null,last=[];
 function restore(){
  if(!base)return;
  for(const [joint,rotation] of base)joint.quaternion.copy(rotation);
  root.updateMatrixWorld(true);base=null;
 }
 function apply(pose){
  const weight=Math.max(0,Math.min(1,pose.weight||0));
  if(weight<=0)return [];
  // Restore before each mixer sample; this owned layer never accumulates.
  base=joints.map(joint=>[joint,joint.quaternion.clone()]);
  const forward=new THREE.Vector3(Math.sin(pose.heading),0,Math.cos(pose.heading));
  const targetRight=new THREE.Vector3(Math.cos(pose.heading),0,-Math.sin(pose.heading));
  const seatCenter=new THREE.Vector3(pose.x,0,pose.z);
  last=legs.map(leg=>{
   const hip=world(leg.upper);
   const lateral=hip.clone().sub(seatCenter).dot(targetRight);
   // Seat is +.08m off centre in a 1m deep couch: front is +.42m
   // from the anchor. Put ankles a further .20m ahead of that edge.
   const target=seatCenter.clone().addScaledVector(targetRight,lateral).addScaledVector(forward,toilet?.35:.62);
   target.y=floorY+leg.ankleHeight;
   const reach=solveTwoBoneReach({upper:leg.upper,lower:leg.lower,effector:leg.foot,target,weight,pole:forward});
   // Restore standing foot world orientation in the seated heading; knee
   // rotations alone otherwise tip shoes into the floor or fabric.
   const desired=root.getWorldQuaternion(new THREE.Quaternion()).multiply(leg.onGround);
   const parent=leg.foot.parent?.getWorldQuaternion(new THREE.Quaternion())||new THREE.Quaternion();
   leg.foot.quaternion.slerp(parent.invert().multiply(desired),weight);
   root.updateMatrixWorld(true);
   const ankle=world(leg.foot),knee=world(leg.lower);
   return {target:target.toArray(),ankle:ankle.toArray(),knee:knee.toArray(),hip:world(leg.upper).toArray(),gap:ankle.distanceTo(target),reach:reach?.gap??null};
  });
  // The old cargo clip leaves one arm buried in the outer sofa arm. Rest
  // both wrists above the thighs with a down/inward elbow pole instead.
  for(const arm of arms){
   const target=seatCenter.clone().addScaledVector(targetRight,arm.side*.12).addScaledVector(forward,toilet?.32:.44);
   target.y=seat.y+.17;
   const pole=new THREE.Vector3(0,-1,0).addScaledVector(forward,.35).addScaledVector(targetRight,-arm.side*.35);
   solveTwoBoneReach({upper:arm.upper,lower:arm.lower,effector:arm.hand,target,weight,pole});
  }
  root.updateMatrixWorld(true);
  return last;
 }
 return {hipClearance,forwardOffset,restore,apply,snapshot:()=>last.map(row=>({...row}))};
}

/** Read only in an explicit QA measurement, never on the live render loop.
 * The signed rounded-cushion envelope is the exact original rear sofa part
 * (1.65×1.0 base and .665×.73×.20 cushions). Skin contacts are sampled from
 * the actual posed mesh, not its bind bounds. */
export function measureLoveseatOccupant(root,seat,groundY){
 if(!root||!standOwnsFurnitureUse(seat)||!Number.isFinite(groundY))return null;
 const yaw=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),-seat.heading);
 const center=new THREE.Vector3(seat.x,seat.y-.56,seat.z),p=new THREE.Vector3();
 const seatX=seat.id.endsWith(':0')?-.345:.345;
 let floor=Infinity,base=0,deep=0,maxPen=0,armDeep=0,backDeep=0,maxArmPen=0,contact=0,vertices=0;
 root.updateMatrixWorld(true);
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  mesh.skeleton.update();
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
   mesh.getVertexPosition(i,p);p.applyMatrix4(mesh.matrixWorld);floor=Math.min(floor,p.y);vertices++;
   p.sub(center).applyQuaternion(yaw);
   const couchX=p.x+seatX,couchZ=p.z+.08;
   if(couchX>-.815&&couchX<.815&&couchZ>-.49&&couchZ<.49&&p.y>.08&&p.y<.38)base++;
   const x=Math.abs(p.x)-(.3325-.065),y=Math.abs(p.y-.46)-(.1-.065),z=Math.abs(p.z)-(.365-.065);
   const dist=Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(Math.max(x,y,z),0)-.065;
   if(dist<-.025)deep++;
   maxPen=Math.max(maxPen,-dist);
   const absRounded=(cx,cy,cz,hx,hy,hz,r)=>{
    const dx=Math.abs(couchX-cx)-(hx-r),dy=Math.abs(p.y-cy)-(hy-r),dz=Math.abs(couchZ-cz)-(hz-r);
    return Math.hypot(Math.max(dx,0),Math.max(dy,0),Math.max(dz,0))+Math.min(Math.max(dx,dy,dz),0)-r;
   };
   for(const side of [-1,1]){
    const a=absRounded(side*.715,.62,.02,.11,.195,.48,.07);
    if(a<-.025)armDeep++;maxArmPen=Math.max(maxArmPen,-a);
    if(absRounded(side*.345,.75,-.36,.3325,.275,.12,.06)<-.025)backDeep++;
   }
   if(Math.abs(p.x)<.17&&couchZ>.22&&couchZ<.38&&p.y>=.54&&p.y<=.59)contact++;
  }
 });
 return {floor,groundY,base,deep,maxPen,armDeep,backDeep,maxArmPen,contact,vertices};
}
