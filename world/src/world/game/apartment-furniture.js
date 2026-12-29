import { readLivingStructure } from '../life/family-living-structure.js';
import {createPortableStudioRearLoveseat} from './portable-studio-loveseat.js';
import {STUDIO_REAR_LOVESEAT} from './studio-808-seating.js';
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { ownsStorefront, storefrontIdFromUnit } from '../storefront-empire.js';
import { createTggCatalogVisual } from './tgg-build-objects.js';
import { createTggProceduralProp } from './tgg-procedural-props.js';
import { createTggNightVisual } from './tgg-night-props.js';
import {bindBuiltObjectVisual,activateBuiltObjectVisual,stepBuiltObjectVisuals} from './tgg-built-object-visuals.js';
import { readBuiltObjectPower,builtObjectUseKind } from './tgg-built-object-use.js';
import { finishBuildRoom } from './tgg-room-surfaces.js';
import { CHESTER_HOUSE_SETBACK } from '../life/chester-property-layout.js';
const FAMILY_STREET_SHIFT_Z=-CHESTER_HOUSE_SETBACK;
import { generateTggFridge } from './tgg-appliance-generator.js';
import { FAMILY_BUILD_UNIT, FAMILY_YARD_UNIT, catalogFurniture, furnitureFinish, furnitureBaseHeight, furnitureIsSolid, footprint, furnitureSlots, readRoom, ownsBuildZone, validateRoom } from '../life/furniture-room.js';

export function makeFurnitureVisual(item,unit){
  const c=catalogFurniture(item.catalogId);
  if(!c)return null;
  const node=new THREE.Group();node.name='bought:'+item.id;
  node.position.set(item.x,furnitureBaseHeight(unit,item.z),item.z);node.rotation.y=item.rotation*Math.PI/180;
  if(c.id===STUDIO_REAR_LOVESEAT.id){node.add(createPortableStudioRearLoveseat());return node;}
  const swatch=furnitureFinish(c,item.swatch);
  const finish=swatch?.color||c.color;
  const fabric=material(finish,{roughness:swatch?.roughness??0.78,metalness:swatch?.metalness??0});
  const legs=material('#30363c',{roughness:0.55,metalness:0.28});
  const wood=material(finish,{roughness:swatch?.roughness??0.62,metalness:swatch?.metalness??0.03});
  const linen=material('#e2ddd4',{roughness:0.95});
  const palette={fabric,legs,wood,linen,finish};
  const authored=createTggNightVisual(c,palette)||createTggProceduralProp(c,{color:finish,roughness:swatch?.roughness,metalness:swatch?.metalness})||createTggCatalogVisual(c,palette);
  if(authored){node.add(authored);return node;}
  const shape=c.shape||({'two-seat-sofa':'sofa','lounge-chair':'chair','studio-stool':'stool','side-table':'table'}[c.id]);
  const part=(w,h,d,mat,x,y,z)=>{const mesh=box(w,h,d,mat,[x,y,z]);node.add(mesh);return mesh;};
  const supports=(height,depth=c.d)=>{
   for(const x of [-c.w*0.38,c.w*0.38])for(const z of [-depth*0.38,depth*0.38])
    part(0.065,height,0.065,legs,x,height/2,z);
  };
  if(shape==='fridge'){
   const fridge=generateTggFridge({w:c.w,d:c.d,h:c.h});
   if(swatch?.color){
    const shell=fridge.getObjectByName('cabinet')?.material;
    shell?.color.set(swatch.color);
    if(shell){shell.roughness=swatch.roughness;shell.metalness=swatch.metalness;}
   }
   node.add(fridge);
  }else if(shape==='rug'){
   part(c.w,c.h,c.d,fabric,0,c.h/2,0);
   for(const z of [-c.d*.40,c.d*.40])part(c.w*.93,.005,.035,linen,0,c.h,z);
  }else if(shape==='lamp'){
   part(c.w,.04,c.d,legs,0,.02,0);
   part(.047,c.h-.27,.047,legs,0,(c.h-.27)/2,0);
   fabric.emissive.set('#ffb67a');fabric.emissiveIntensity=.08;
   const shade=new THREE.Mesh(new THREE.CylinderGeometry(.13,.19,.27,12),fabric);
   shade.position.y=c.h-.135;shade.userData.nightEmitter=true;node.add(shade);
  }else if(shape==='tv'||shape==='monitor'||shape==='art'){
   const width=c.w*.94, height=shape==='tv'?.46:shape==='monitor'?.32:.60;
   const y=c.h-height/2;
   part(c.w,.065,c.d,wood,0,.0325,0);
   part(c.w*.12,y,.065,legs,0,y/2,0);
   part(width,height,.08,wood,0,y,-.02);
   const face=shape==='art'?material('#637e80',{roughness:.88}):material('#1b3040',{roughness:.25,emissive:'#508cca',emissiveIntensity:.10});
   const display=part(width*.86,height*.83,.018,face,0,y,.025);
   if(shape!=='art')display.name='build-power-display';
   if(shape==='art')part(width*.20,height*.20,.025,linen,width*.17,y+height*.17,.041);
   if(shape==='monitor')part(width*.18,height*.18,.02,legs,0,y-height*.27,.043);
  }else if(shape==='bed'){
   part(c.w,.24,c.d,wood,0,.19,0);
   part(c.w*.96,.20,c.d*.92,linen,0,.41,0);
   part(c.w,.70,.09,wood,0,.35,-c.d/2+.045);
   part(c.w*.92,.08,c.d*.62,fabric,0,.55,c.d*.13);
   part(c.w*.70,.10,.31,linen,0,.56,-c.d*.30);
   supports(.07);
  }else if(shape==='shelf'){
   part(.06,c.h,c.d,wood,-c.w/2+.03,c.h/2,0);
   part(.06,c.h,c.d,wood,c.w/2-.03,c.h/2,0);
   part(c.w,c.h,.035,wood,0,c.h/2,-c.d/2+.0175);
   for(let n=0;n<5;n++)part(c.w,.045,c.d,wood,0,.035+n*(c.h-.07)/4,0);
   for(let n=0;n<3;n++)part(.09,.22,c.d*.65,n%2?linen:fabric,-c.w*.27+n*.12,.40,.025);
  }else if(shape==='dresser'){
   part(c.w,c.h-.08,c.d,wood,0,(c.h-.08)/2+.08,0);
   for(let n=0;n<3;n++){
    const y=.20+n*.24;
    part(c.w*.91,.20,.028,fabric,0,y,c.d/2+.012);
    part(.16,.025,.035,legs,0,y,c.d/2+.04);
   }
  }else if(shape==='plant'){
   const pot=new THREE.Mesh(new THREE.CylinderGeometry(c.w*.46,c.w*.35,.24,12),wood);
   pot.position.y=.12;node.add(pot);
   const leaf=material('#51774f',{roughness:.92});
   for(let n=0;n<5;n++){
    const angle=n*2.39996;
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(.15,8,6),leaf);
    mesh.scale.set(.75,1.6,.48);mesh.position.set(Math.cos(angle)*.09,.40+n*.07,Math.sin(angle)*.09);
    mesh.rotation.z=Math.cos(angle)*.5;node.add(mesh);
   }
  }else{
   const top=c.seatY||c.h,thick=c.seatY ? .12 : .055;
   part(c.w,thick,c.d,c.seatY?fabric:wood,0,top-thick/2,0);
   supports(top-thick);
   if(shape==='chair'||shape==='sofa'){
    part(c.w,c.h-top,.13,fabric,0,(c.h+top)/2,-c.d/2+.065);
    if(shape==='sofa'){
     for(const x of [-c.w*.43,c.w*.43])part(.16,.17,c.d*.92,fabric,x,top+.045,0);
    }
   }
  }
  return node;
}

const ghostMaterials=new WeakMap();
const ghostGreen=new THREE.Color(0x67efac),ghostRed=new THREE.Color(0xff6c70);
export function setApartmentFurnitureGhostValidity(node,valid){
 const state=ghostMaterials.get(node),value=!!valid;
 if(!state||state.valid===value)return;
 const tint=value?ghostGreen:ghostRed;
 state.valid=value;node.userData.placementValid=value;
 for(const {material,original} of state.materials){
  if(original)material.color.copy(original).lerp(tint,.68);
  if(material.emissive)material.emissive.copy(tint);
 }
 state.floorMaterial.color.copy(tint);
}
export function createApartmentFurnitureGhost(item,valid,unit){
 if(!item||!Number.isFinite(item.x)||!Number.isFinite(item.z)||!Number.isFinite(item.rotation)||item.rotation<0||item.rotation>=360)return null;
 const node=makeFurnitureVisual(item,unit);
 if(!node)return null;
 node.name='2b-furniture-preview';
 const materials=[],seen=new Set();
 node.traverse(mesh=>{
  if(!mesh.isMesh)return;
  mesh.castShadow=false;mesh.receiveShadow=false;
  for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   if(!material||seen.has(material))continue;
   seen.add(material);
   materials.push({material,original:material.color?.clone()});
   if(material.emissive)material.emissiveIntensity=.22;
   material.transparent=true;material.opacity=.55;material.depthWrite=false;material.needsUpdate=true;
  }
 });
 const bounds=footprint(item);
 const floorMaterial=new THREE.MeshBasicMaterial({transparent:true,opacity:.55,depthWrite:false,side:THREE.DoubleSide});
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ),floorMaterial);
 floor.name='doorway-clearance-footprint';floor.position.y=.022;
 floor.rotation.x=-Math.PI/2;
 const levelFootprint=new THREE.Group();
 levelFootprint.name='build-footprint-counter-rotation';
 levelFootprint.rotation.y=-node.rotation.y;
 levelFootprint.add(floor);node.add(levelFootprint);
 ghostMaterials.set(node,{floorMaterial,materials,valid:null});
 setApartmentFurnitureGhostValidity(node,valid);
 return node;
}
const permanentActions=new Set(['lights','store','fiber']);
const outdoors=unit=>unit===FAMILY_YARD_UNIT;
function storedOrPowered(c){
 return permanentActions.has(builtObjectUseKind(c?.id));
}
/** Sculpted interactive parts are openable visuals. They never change the
 * validated static footprint or become dynamic capsule blockers. */
export function displayBuiltObjectState(model,on,{preserveEmitters=false}={}){
 if(!model)return;
 model.traverse(mesh=>{
  if(!preserveEmitters&&mesh.userData.nightEmitter&&mesh.material){
   for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
    if(!m)continue;
    if(m.emissive){
     const tint=m.emissive.getHex()||m.color?.getHex()||0xf4ce89;
     m.emissive.setHex(tint);m.emissiveIntensity=on?1.05:0;
    }else if(m.color){
     if(m.userData.tggPowerTint==null)m.userData.tggPowerTint=m.color.getHex();
     m.color.setHex(m.userData.tggPowerTint);
     if(!on)m.color.multiplyScalar(.31);
    }
   }
  }
  const move=mesh.userData.nightMotion;
  if(typeof move==='string'&&move!=='basketball'){
   if(!mesh.userData.tggClosedPose)mesh.userData.tggClosedPose={x:mesh.rotation.x,y:mesh.rotation.y,z:mesh.position.z};
   const p=mesh.userData.tggClosedPose;
   if(move.includes('drawer'))mesh.position.z=p.z+(on ? .13 : 0);
   else if(move.includes('lid'))mesh.rotation.x=p.x+(on?-.72:0);
   else mesh.rotation.y=p.y+(on?(move.includes('right') ? .68 : -.68):0);
  }
 });
}
export function noteBuiltObjectUse(scene,selected,{power,now=0}={}){
 const layout=scene?.playerFurnitureByUnit?.[selected?.unit];
 if(!layout||layout.group.parent!==scene.root||!layout.room.items.some(item=>item.id===selected.itemId&&item.catalogId===selected.catalogId))return false;
 const model=layout?.group.children.find(n=>n.name==='bought:'+selected.itemId);
 if(!model)return false;
 if(typeof power==='boolean'){
  const bound=activateBuiltObjectVisual(model,false,power);
  displayBuiltObjectState(model,power,{preserveEmitters:bound});
  return true;
 }
 const bound=activateBuiltObjectVisual(model,true);
 displayBuiltObjectState(model,true,{preserveEmitters:bound});
 const motion=[];
 model.traverse(mesh=>{
  if(mesh.userData.nightMotion==='basketball'){
   if(!mesh.userData.tggRest)mesh.userData.tggRest=mesh.position.clone();
   motion.push(mesh);
  }
 });
 if(motion.length||!bound)model.userData.nightPulse={until:now+1.85,start:now,motion,preserveEmitters:bound};
 return true;
}
export function updatePlacedObjects(scene,now,delta=0,lowMotion=false){
 stepBuiltObjectVisuals(scene,delta,lowMotion);
 for(const l of scene?.playerFurnitureVisualLayouts||[])for(const model of l.group.children){
  const pulse=model.userData.nightPulse;
  if(!pulse)continue;
  const t=Math.max(0,Math.min(1,(now-pulse.start)/(pulse.until-pulse.start)));
  for(const ball of pulse.motion){
   const rest=ball.userData.tggRest;
   ball.position.copy(rest);
   if(!lowMotion){ball.position.y+=Math.sin(Math.PI*t)*2.22;ball.position.z-=Math.sin(Math.PI*t)*.52;}
  }
  if(t>=1){displayBuiltObjectState(model,false,{preserveEmitters:pulse.preserveEmitters});delete model.userData.nightPulse;}
 }
}
/** Every unit has one immutable draft-owned layout and independent live
 * colliders. Refreshing the yard must not remove the indoor seat or purchase. */
export function refreshApartmentFurniture(scene,save,dispose,unit='2b'){
 if(!scene?.root)return;
 const byUnit=scene.playerFurnitureByUnit??(scene.playerFurnitureByUnit=Object.create(null));
 const old=byUnit[unit];
 const base=scene.colliders.filter(b=>!old?.colliders.includes(b));
 const offset=(outdoors(unit)||unit===FAMILY_BUILD_UNIT)?scene.familyPlotOffsetZ??(
  scene.root.name==='scene-neighborhood'||scene.sceneId==='scene-neighborhood'?FAMILY_STREET_SHIFT_Z:0):0;
 const localColliders=offset?base.map(b=>({...b,minZ:b.minZ-offset,maxZ:b.maxZ-offset})):base;
 const room=readRoom(save,unit);
 const livingMinX=readLivingStructure(scene).wing.minX;
 const checked=validateRoom(room,{unit,colliders:localColliders,livingMinX});
 const storefront=storefrontIdFromUnit(unit);
 const permitted=storefront?ownsStorefront(save,storefront):
  unit===FAMILY_BUILD_UNIT||outdoors(unit)||unit==='808'||ownsBuildZone(save);
 const items=!permitted?[]:checked.ok?checked.room.items:offset?
  room.items.filter(item=>validateRoom({...room,items:[item]},{unit,colliders:localColliders,livingMinX}).ok):[];
 const finishes=checked.ok&&permitted?checked.room.finishes:undefined;
 if(!outdoors(unit))finishBuildRoom(scene,finishes);
 const key=JSON.stringify([offset,items]);
 if(old?.key===key)return;
 if(old){scene.root.remove(old.group);dispose?.(old.group);}
 const group=new THREE.Group();group.name='player-furniture-'+unit;
 const visuals=[];
 group.position.z=offset;
 for(const item of items){
  const node=makeFurnitureVisual(item,unit);
  if(!node)continue;
  const c=catalogFurniture(item.catalogId);
  const binding=bindBuiltObjectVisual(node,c);
  if(binding)visuals.push(binding);
  if(storedOrPowered(c)){
   const on=readBuiltObjectPower(save,unit,item);
   activateBuiltObjectVisual(node,false,on,true);
   displayBuiltObjectState(node,on,{preserveEmitters:!!binding});
  }
  group.add(node);
 }
 scene.root.add(group);
 const colliders=items.filter(furnitureIsSolid).map(item=>{
  const b=footprint(item);
  return offset?{...b,minZ:b.minZ+offset,maxZ:b.maxZ+offset}:b;
 });
 scene.colliders.splice(0,scene.colliders.length,...base,...colliders);
 const fixed=(scene.furnitureSeats||[]).filter(s=>!old?.seats.includes(s));
 const seats=furnitureSlots({items,unit}).map(seat=>offset?
  {...seat,z:seat.z+offset,approachZ:seat.approachZ+offset,
   approaches:seat.approaches?.map(a=>({...a,z:a.z+offset}))}:seat);
 scene.furnitureSeats=[...fixed,...seats];
 byUnit[unit]={key,group,visuals,colliders,seats,room:{...room,items}};
 scene.playerFurnitureVisualLayouts=Object.values(byUnit);
 if(!outdoors(unit)||!scene.playerFurniture)scene.playerFurniture=byUnit[unit];
}
