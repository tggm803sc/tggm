import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { readableSignMaterial } from './meshes.js';
import { roofVolume } from './weather-exclusion.js';
import { PALMETTO_DETAIL_PRICE } from '../garage.js';
import { SC9_ENTRY_X, sc9PointAt } from '../life/chester-sc9-route.js';

// Lancaster Highway, shortly east of the Palmetto market. The service lane
// and through traffic are physically separated, with room to drive through the
// wash, turn behind the bay and return via the signed exit.
const entry = Object.freeze(sc9PointAt(SC9_ENTRY_X + 650));
const x = entry.x, z = entry.z + 22;
export const PALMETTO_CAR_WASH = Object.freeze({
  id:'palmetto-car-wash', label:'Palmetto Car Wash & Detailing Bay',
  x,z,radius:2.1, entrance:Object.freeze({x,z:entry.z+5.8}),
  exit:Object.freeze({x:x+10,z:sc9PointAt(x+10).z+5.8}),
});

export function canUsePalmettoWash(wash, vehicle, { driving = false, parked = true } = {}) {
  if (!wash || !vehicle || !driving) return false;
  if (!Number.isFinite(vehicle.x) || !Number.isFinite(vehicle.z)) return false;
  return (!parked || (Number.isFinite(vehicle.speed) && Math.abs(vehicle.speed) <= .62))
    && Math.abs(vehicle.x-wash.x) <= 1.10 && Math.abs(vehicle.z-wash.z) <= wash.radius;
}

export function buildPalmettoCarWash(parent, { mobile = false } = {}) {
  const root = new THREE.Group();
  root.name='palmetto-car-wash-and-detailing-bay';
  parent.add(root);
  const grounds=[],colliders=[],parts=new Map();
  const pavement=new THREE.MeshStandardMaterial({color:'#464950',roughness:.92});
  const concrete=new THREE.MeshStandardMaterial({color:'#aaa9a2',roughness:.86});
  const gray=new THREE.MeshStandardMaterial({color:'#3f4d59',roughness:.74});
  const blue=new THREE.MeshStandardMaterial({color:'#176d86',roughness:.52,metalness:.14});
  const white=new THREE.MeshBasicMaterial({color:'#e6f7fa'});
  const yellow=new THREE.MeshBasicMaterial({color:'#f4d36d'});
  const part=(mat,w,h,d,px,py,pz,yaw=0)=>{
    const g=new THREE.BoxGeometry(w,h,d).rotateY(yaw).translate(px,py,pz);
    if(!parts.has(mat))parts.set(mat,[]);
    parts.get(mat).push(g);
  };
  function slab(name,mat,px,pz,w,d,y){
    part(mat,w,.08,d,px,y-.04,pz);
    grounds.push({minX:px-w/2,maxX:px+w/2,minZ:pz-d/2,maxZ:pz+d/2,top:y,y,tag:name});
  }
  function wall(name,mat,w,h,d,px,py,pz){
    part(mat,w,h,d,px,py,pz);
    colliders.push({minX:px-w/2,maxX:px+w/2,minZ:pz-d/2,maxZ:pz+d/2,minY:py-h/2,maxY:py+h/2,tag:name});
  }
  function sign(name,title,px,py,pz,w,h,yaw= Math.PI){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      readableSignMaterial(title,{fg:'#edf8ff',bg:'#173d58',width:512,height:176}));
    mesh.name=name;mesh.userData.tggSignText=title;mesh.position.set(px,py,pz);mesh.rotation.y=yaw;root.add(mesh);
  }
  slab('palmetto-wash-entry',pavement,x,entry.z+10,7.1,12,.06);
  slab('palmetto-wash-return',pavement,x+10,entry.z+18,6.6,31,.069);
  slab('palmetto-wash-slab',concrete,x,z,7.4,13,.08);
  slab('palmetto-wash-turnaround',pavement,x+4.92,z+10.2,16.7,9.2,.066);
  wall('palmetto-wash-west-wall',concrete,.28,3.8,11.4,x-3.12,1.96,z);
  wall('palmetto-wash-east-wall',concrete,.28,3.8,11.4,x+3.12,1.96,z);
  part(blue,6.52,.26,11.80,x,3.87,z);
  for(const signZ of [z-5.95,z+5.95]) {
    part(blue,6.42,.68,.24,x,3.51,signZ);
    sign(signZ < z?'palmetto-wash-banner':'palmetto-wash-exit-banner',
      signZ<z?'PALMETTO CAR WASH\nDETAILING BAY':'THANK YOU\nEXIT →',x,3.50,signZ+(signZ<z?-.14:.14),5.45,.54,signZ<z?Math.PI:0);
  }
  for(const pz of [z-3.1,z+3.1]){
    part(white,5.4,.075,.22,x,3.68,pz);
    for(const side of [-1,1])part(blue,.16,2.84,.18,x+side*2.88,1.5,pz);
  }
  for(const side of [-1,1]){
    part(yellow,.1,.014,10,x+side*1.62,.097,z);
    for(const pz of [z-5.70,z+5.7]){
      wall('palmetto-wash-bollard',yellow,.18,1.03,.18,x+side*2.74,.58,pz);
    }
  }
  part(white,3.22,.015,.17,x,.097,z-1.05);
  part(gray,4.6,.014,.13,x,.092,z+2.15);
  part(gray,.23,1.57,.18,x+2.6,.87,z+1.74);
  part(white,.26,.22,.049,x+2.6,1.28,z+1.626);
  sign('palmetto-wash-service-price','STOP IN BAY\nWASH & DETAIL $'+PALMETTO_DETAIL_PRICE,x+2.58,1.78,z-3.85,1.78,.56);
  sign('palmetto-wash-road-sign','CAR WASH ↑\nPALMETTO',x-3.7,1.97,entry.z+6.9,1.9,.64,Math.PI);
  sign('palmetto-wash-return-sign','EXIT\nSC-9',x+11.6,1.48,z+7.75,1.22,.39,0);
  for(const [mat,geometries] of parts) {
    const mesh=new THREE.Mesh(mergeGeometries(geometries),mat);
    mesh.name='palmetto-wash-architecture';
    mesh.receiveShadow=true;
    root.add(mesh);geometries.forEach(g=>g.dispose());
  }
  // Service visual is one small transparent batch close to the car, and is
  // never allocated on Mobile Low or when Reduced Motion requests no spray.
  let progress=0,spray=null;
  function makeSpray(){
    const buffer=new THREE.BufferGeometry();
    buffer.setAttribute('position',new THREE.BufferAttribute(new Float32Array(32*3),3).setUsage(THREE.DynamicDrawUsage));
    const object=new THREE.Points(buffer,new THREE.PointsMaterial({color:'#dffaff',size:.11,
      opacity:.66,transparent:true,depthWrite:false}));
    object.name='palmetto-wash-spray';
    object.frustumCulled=false;
    return object;
  }
  function pulse(reducedMotion){
    if(mobile||reducedMotion) return;
    if(!spray){spray=makeSpray();root.add(spray);}
    progress=1.8;spray.visible=true;
  }
  function update(dt){
    if(!spray||progress<=0)return;
    progress=Math.max(0,progress-dt);
    spray.visible=progress>0;
    if(!spray.visible)return;
    const attr=spray.geometry.attributes.position;
    const sweep=z-2.5+5*(1-progress/1.8);
    for(let i=0;i<attr.count;i++){
      const t=((i/attr.count)+(1.8-progress)*2.7)%1;
      attr.setXYZ(i,x+((i*17)%31/30-.5)*3.7,3.5-t*2.7,sweep+Math.sin(i*4.1)*t*.65);
    }
    attr.needsUpdate=true;
  }
  return { colliders, grounds, pulse, update, site:PALMETTO_CAR_WASH,
    roof:roofVolume('palmetto-wash-roof',x,z,6.7,11.9,3.9),
    building:{x,z,w:6.7,d:11.9,label:PALMETTO_CAR_WASH.label} };
}
