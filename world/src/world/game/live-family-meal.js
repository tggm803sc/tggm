// Presentation only: gameplay pays for/records the meal through the existing
// action callback. A cut scene, movement or scene unload can end it safely.
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { AUTHORED_GROUPS, boneFor, solveTwoBoneReach } from './driving-animation.js';

const BITE_SECONDS = 1.25;
const BITES = 3;
const SIP_SECONDS = 1.2;
const TOTAL_SECONDS = BITES * BITE_SECONDS + .38;
const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => { const t = clamp(n); return t*t*(3-2*t); };

// Physics is capped separately. Use measured render time for this short
// performance so a low render rate doesn't strand Jordan at the table.
// Bound one step to keep the phases visible and ignore suspended-tab gaps.
export function mealPresentationDelta(simDelta, frameMs) {
  const dt = Number.isFinite(frameMs) && frameMs > 0 && frameMs < 3000 ? frameMs / 1000 : simDelta;
  return Math.max(0,Math.min(.25,Number(dt)||0));
}

export const isChesterDiningChair = seat => seat?.id?.startsWith('home-dining-') === true;

export function familyMealFrame(elapsed, reduced = false, withDrink = false) {
  const seconds = Math.max(0, Number(elapsed) || 0);
  const time = seconds % BITE_SECONDS;
  const bite = Math.min(BITES, Math.floor(seconds / BITE_SECONDS));
  const sipTime = seconds - BITES * BITE_SECONDS;
  const drinking = withDrink && sipTime >= 0 && sipTime < SIP_SECONDS;
  const clearTime = sipTime - (withDrink ? SIP_SECONDS : 0);
  const clearing = clearTime >= 0;
  const sip = drinking ? ease((sipTime - .08) / .30) * (1 - ease((sipTime - .70) / .32)) : 0;
  const eating = bite < BITES;
  return {
    bite, done: reduced || seconds >= TOTAL_SECONDS + (withDrink ? SIP_SECONDS : 0), clearing, drinking, sip,
    contact: eating && time >= .44 && time < .62,
    lift: eating ? ease((time-.19)/.25)*(1-ease((time-.61)/.34)) : 0,
    weight: drinking ? ease(sipTime/.18)*(1-ease((sipTime-1.00)/.18)) : eating ? ease(time/.18)*(1-ease((time-.96)/.20)) : 0,
    chew: eating&&time>=.61 ? (.5+.5*Math.cos((time-.61)*24))*Math.sin(Math.PI*clamp((time-.61)/.64)) : 0,
    pull: ease(seconds/.23)*(1-ease(clearTime/.38)),
    plateScale: 1-ease(clearTime/.38),
  };
}

const mesh = (geometry, material, x=0, y=0, z=0) => {
  const node = new Mesh(geometry, material);
  node.position.set(x,y,z);
  return node;
};

function armRig(actor, authored) {
  const rig = actor?.userData?.rig;
  if (authored) {
    const upper = boneFor(authored, AUTHORED_GROUPS.upperArm[1]);
    const lower = boneFor(authored, AUTHORED_GROUPS.lowerArm[1]);
    const hand = boneFor(authored, AUTHORED_GROUPS.contact[1]) || boneFor(authored, AUTHORED_GROUPS.hand[1]);
    const head = boneFor(authored, AUTHORED_GROUPS.head);
    if (upper && lower && hand && head) return {upper,lower,hand,head, authored:true};
  }
  const upper=rig?.arms?.[1],lower=rig?.elbows?.[1],hand=rig?.palms?.[1]||rig?.wrists?.[1];
  const head=rig?.headGroup;
  return upper&&lower&&hand&&head ? {upper,lower,hand,head, jaw:head.getObjectByName('studio-jaw'),
    mouth:rig.studio?.mouth?.upperLip || head.getObjectByName('studio-upper-lip')} : null;
}

function makeProps(drink) {
  const group = new Group(), plate = new Group(), fork = new Group();
  group.name='chester-active-meal'; plate.name='chester-meal-plate'; fork.name='chester-meal-fork';
  const porcelain=new MeshStandardMaterial({color:'#eee3cb',roughness:.34});
  const steel=new MeshStandardMaterial({color:'#d3d9d8',roughness:.24,metalness:.7});
  const foodMat=new MeshStandardMaterial({color:'#b06437',roughness:.76});
  const green=new MeshStandardMaterial({color:'#8fa84a',roughness:.8});
  plate.add(mesh(new CylinderGeometry(.124,.108,.014,18),porcelain));
  plate.add(mesh(new CylinderGeometry(.113,.113,.007,18),porcelain,0,.009));
  fork.add(mesh(new BoxGeometry(.013,.105,.009),steel,0,-.044));
  fork.add(mesh(new BoxGeometry(.031,.025,.009),steel,0,.018));
  for(let i=0;i<4;i++)fork.add(mesh(new BoxGeometry(.004,.022,.006),steel,(i-1.5)*.009,.038));
  const bites=[0,1,2].map((i)=>mesh(new BoxGeometry(.040,.035,.037),i===1?green:foodMat,.053-i*.046,.031,(i%2)*.029-.015));
  const serving=mesh(new BoxGeometry(.034,.027,.029),foodMat,0,.050,0);
  fork.add(serving);plate.add(...bites);
  group.add(plate,fork);
  let cup = null;
  if (drink) {
    cup = new Group();
    cup.name = 'tgg-meal-drink';
    const ceramic = new MeshStandardMaterial({color:'#709e91',roughness:.38});
    const tea = new MeshStandardMaterial({color:'#835730',roughness:.46});
    cup.add(mesh(new CylinderGeometry(.054,.037,.104,16),ceramic,0,.052));
    cup.add(mesh(new CylinderGeometry(.042,.042,.006,16),tea,0,.106));
    group.add(cup);
  }
  return {group,plate,fork,bites,serving,cup};
}

export function createFamilyMealVisual() {
  let take=null, saved=[], last=null;
  const platePoint=new Vector3(), mouthPoint=new Vector3(), reach=new Vector3(), palm=new Vector3(), pole=new Vector3();
  const up=new Vector3(0,1,0), face=new Vector3();
  const yaw=new Quaternion();
  function restorePose() {
    for(const [bone,value] of saved)bone.quaternion.copy(value);
    saved=[];
  }
  function stop(finished = false) {
    restorePose();
    if(!take)return;
    if(take.chair)take.chair.position.copy(take.chairRest);
    take.props.group.removeFromParent();
    const mats=new Set();
    take.props.group.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();if(obj.material)mats.add(obj.material);});
    mats.forEach(mat=>mat.dispose());
    last={...last,active:false,cleared:true,finished:finished===true};
    take=null;
  }
  function start({actor,authored,root,seat,serving,reduced=false,drink=false,label='Eating breakfast'}={}) {
    const explicit=serving&&[serving.x,serving.y,serving.z,seat?.x,seat?.y,seat?.z,seat?.heading].every(Number.isFinite)&&
      Math.hypot(serving.x-seat.x,serving.z-seat.z)<=.95&&serving.y-seat.y>=.12&&serving.y-seat.y<=.58;
    if(take||!root?.isObject3D||(!explicit&&!isChesterDiningChair(seat)))return false;
    const rig=armRig(actor,authored);
    if(reduced||!rig)return false;
    const props=makeProps(drink);
    root.add(props.group);
    const facingX=Math.sin(seat.heading),facingZ=Math.cos(seat.heading);
    // Seat x/z are scene-world coordinates even when the home root is translated.
    const forward=seat.heading < -1 ? .325 : .456;
    const at=explicit?new Vector3(serving.x,serving.y,serving.z):
      new Vector3(seat.x+facingX*forward,.76,seat.z+facingZ*forward);
    props.plate.position.copy(root.worldToLocal(at));
    const cupRest = props.cup ? root.worldToLocal(at.clone().add(
      new Vector3(.20*facingZ+.055*facingX,0,-.20*facingX+.055*facingZ))) : null;
    if (cupRest) props.cup.position.copy(cupRest);
    const model=root.getObjectByName(seat.id);
    const chair=model?.userData?.mealMovable?model:null;
    take={actor,root,rig,props,seat,chair,chairRest:chair?.position.clone(),seconds:0,label,drink,cupRest};
    last={active:true,cleared:false,finished:false,bite:0,chew:0,hand:null,sipped:false};
    return true;
  }
  function update(dt,actor,reduced=false,talking=false) {
    restorePose();
    if(!take)return false;
    if(actor!==take.actor||!actor.parent||reduced){stop();return false;}
    const f=familyMealFrame(take.seconds += Math.max(0,Number(dt)||0),false,take.drink);
    if(f.done){stop(true);return false;}
    if(take.chair){
      const amount=.07*f.pull;
      take.chair.position.copy(take.chairRest);
      take.chair.position.x+=Math.sin(take.seat.heading)*amount;
      take.chair.position.z+=Math.cos(take.seat.heading)*amount;
    }
    const {props,root,rig,seat}=take;
    const {upper,lower,hand,head,jaw,mouth}=rig;
    saved=[head,upper,lower,jaw].filter(Boolean).map(bone=>[bone,bone.quaternion.clone()]);
    head.rotateX(.075*f.lift-.025*f.chew-.045*f.sip);
    head.rotateY(talking?.10*f.chew:0);
    if(jaw)jaw.rotateX(.18*f.chew);
    props.plate.scale.setScalar(Math.max(.001,f.plateScale));
    props.bites.forEach((item,i)=>item.visible=i>f.bite||(i===f.bite&&f.lift<.2));
    props.serving.visible=f.lift>.2&&!f.contact&&take.seconds%BITE_SECONDS<.48;
    props.fork.visible=!f.clearing&&!f.drinking;
    props.plate.getWorldPosition(platePoint).add(new Vector3(0,.065,0));
    if(mouth)mouth.getWorldPosition(mouthPoint);
    else {
      head.getWorldPosition(mouthPoint);
      face.set(0,rig.authored?-.06:-.025,.108).applyQuaternion(yaw.setFromAxisAngle(up,seat.heading));
      mouthPoint.add(face);
    }
    // The hand stays below the tines while the fork is rotated toward the face.
    mouthPoint.y-=.09;
    if (f.drinking) {
      platePoint.copy(take.cupRest).add(new Vector3(0,.052,0));
      root.localToWorld(platePoint);
      mouthPoint.y += .022;
    }
    reach.copy(platePoint).lerp(mouthPoint,f.drinking ? f.sip : f.lift);
    pole.set(.72,-.42,.08).applyQuaternion(yaw.setFromAxisAngle(up,seat.heading));
    solveTwoBoneReach({upper,lower,effector:hand,target:reach,weight:f.weight,pole});
    hand.getWorldPosition(palm);
    props.fork.position.copy(root.worldToLocal(palm));
    props.fork.rotation.set(.9-.75*f.lift,seat.heading,0,'YXZ');
    if (props.cup) {
      const lift = f.drinking ? f.sip : 0;
      props.cup.position.copy(take.cupRest).lerp(props.fork.position,lift);
      props.cup.position.y -= .055*lift;
      props.cup.rotation.set(-.64*lift,seat.heading,0,'YXZ');
      props.cup.scale.setScalar(Math.max(.001,f.plateScale));
    }
    last={active:true,cleared:false,finished:false,bite:f.bite,chew:f.chew,hand:hand.getWorldPosition(palm).toArray(),
      sipping:f.sip>.5,sipped:last?.sipped||f.sip>.85};
    return true;
  }
  return {get active(){return !!take;},get label(){return take?.label??null;},get pull(){return take ? familyMealFrame(take.seconds,false,take.drink).pull : 0;}, start,update,restorePose,stop,snapshot:()=>last};
}
