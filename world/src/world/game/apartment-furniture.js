import * as THREE from 'three';
import { box, material } from './meshes.js';
import { ownsStorefront, storefrontIdFromUnit } from '../storefront-empire.js';
import { ESTATE_INTERIOR, ESTATE_POOLSIDE, estateZoneForUnit, readHollywoodEstate } from '../hollywood-estate.js';
import { generateTggFridge } from './tgg-appliance-generator.js';
import { BUILD_SWATCHES, FURNITURE_CATALOG, footprint, furnitureSlots, readRoom, ownsBuildZone, validateRoom } from '../life/furniture-room.js';

function makeFurnitureVisual(item){
  const c=FURNITURE_CATALOG.find(x=>x.id===item.catalogId);
  if(!c)return null;
  const node=new THREE.Group();node.name='bought:'+item.id;
  node.position.set(item.x,0,item.z);node.rotation.y=item.rotation*Math.PI/180;
  const swatch=BUILD_SWATCHES.find(v=>v.id===item.swatch);
  const finish=swatch?.color||c.color;
  const fabric=material(finish,{roughness:swatch?.roughness??0.78,metalness:swatch?.metalness??0});
  const legs=material('#30363c',{roughness:0.55,metalness:0.28});
  const wood=material(finish,{roughness:swatch?.roughness??0.62,metalness:swatch?.metalness??0.03});
  const linen=material('#e2ddd4',{roughness:0.95});
  const shape=c.shape||({'two-seat-sofa':'sofa','lounge-chair':'chair','studio-stool':'stool','side-table':'table'}[c.id]);
  const part=(w,h,d,mat,x,y,z)=>node.add(box(w,h,d,mat,[x,y,z]));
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

export function createApartmentFurnitureGhost(item,valid){
 if(!item||!Number.isFinite(item.x)||!Number.isFinite(item.z)||!Number.isFinite(item.rotation)||item.rotation<0||item.rotation>=360)return null;
 const node=makeFurnitureVisual(item);
 if(!node)return null;
 node.name='2b-furniture-preview';node.userData.placementValid=!!valid;
 const tint=new THREE.Color(valid?0x67efac:0xff6c70);
 node.traverse(mesh=>{
  if(!mesh.isMesh)return;
  mesh.castShadow=false;mesh.receiveShadow=false;
  for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   m.color?.lerp(tint,.68);m.emissive?.copy(tint);
   if(m.emissive)m.emissiveIntensity=.22;
   m.transparent=true;m.opacity=.55;m.depthWrite=false;m.needsUpdate=true;
  }
 });
 const bounds=footprint(item);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ),
  new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.55,depthWrite:false,side:THREE.DoubleSide}));
 floor.name='doorway-clearance-footprint';floor.position.y=.022;
 floor.rotation.x=-Math.PI/2;
 const levelFootprint=new THREE.Group();
 levelFootprint.rotation.y=-node.rotation.y;
 levelFootprint.add(floor);node.add(levelFootprint);
 return node;
}
/** Mount only owned, validated catalog furniture. The scene owns the mesh
 * lifetime and the walking solver reads the same generated footprints. */
export function refreshApartmentFurniture(scene,save,dispose,unit='2b'){
 if(!scene?.root)return;
 const old=scene.playerFurniture;
 const base=scene.colliders.filter(b=>!b.tag?.startsWith('bought:'));
 const estate=estateZoneForUnit(unit);
 const units=estate?[ESTATE_INTERIOR,ESTATE_POOLSIDE]:[unit];
 const items=units.flatMap(area=>{
  const room=readRoom(save,area);
  const checked=validateRoom(room,{unit:area,colliders:base});
  const storefront=storefrontIdFromUnit(area);
  const allowed=estate?Boolean(readHollywoodEstate(save)):storefront?ownsStorefront(save,storefront):area==='808'||ownsBuildZone(save);
  return checked.ok&&allowed?checked.room.items.map(item=>estate?{...item,id:area+':'+item.id}:item):[];
 });
 const key=JSON.stringify(items);
 if(old?.key===key)return;
 if(old){scene.root.remove(old.group);dispose?.(old.group);}
 const group=new THREE.Group();group.name='player-furniture-'+unit;
 for(const item of items){
  const node=makeFurnitureVisual(item);
  if(node)group.add(node);
 }
 scene.root.add(group);
 scene.colliders.splice(0,scene.colliders.length,...base,...items.map(footprint));
 const fixed=(scene.furnitureSeats||[]).filter(s=>!s.id.startsWith('bought:'));
 scene.furnitureSeats=[...fixed,...furnitureSlots({items})];
 scene.playerFurniture={key,group};
}
