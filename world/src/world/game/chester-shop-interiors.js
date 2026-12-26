/** Local walk-in facades. No transfer scene, fictitious venue clone or traffic moves. */
import * as T from 'three';
import { box,material,objectiveRing } from './meshes.js';
import { buildPassageDoor } from './door-system.js';
import { roofVolume } from './weather-exclusion.js';
import {hasStorefrontArt,masonryMaps,applyMasonryScale,addStorefrontArt} from './chester-storefront-art.js';
import { chesterShopSite } from '../life/chester-walk-in-shops.js';

export function buildChesterWalkInShop(root,colliders,row,{settings={},plaque}={}) {
  const site=chesterShopSite(row.id);
  if(!site)return null;
  const {minX,maxX,minZ:front,maxZ:back}=site;
  const records=row.id==='second-spin',hardware=row.id==='eastside-hardware';
  const polished=hasStorefrontArt(row.id);
  const wall=polished?material('#ffffff',{roughness:.90,metalness:0,...masonryMaps(row.id)}):material(row.color,{roughness:.86});
  const trim=material(records?'#403044':hardware?'#443a28':'#71412f',{roughness:.73});
  const glass=material(records?'#51485e':'#555652',{transparent:true,opacity:polished ? .18:.23,roughness:polished ? .12:.2,metalness:polished ? .15:.12});
  const display=material(records?'#ce9baa':hardware?'#dba35e':'#f3cd90',{emissive:records?'#9a416c':'#875030',emissiveIntensity:.42});
  const timber=material(records?'#745a54':'#81574a',{roughness:.76});
  const floorMat=material(records?'#53453d':'#777467',{roughness:.94});
  const cream=material('#e3d9aa',{roughness:.85});
  const opening=1.85;
  const left=site.door.x-opening/2,right=site.door.x+opening/2;
  const add=(w,h,d,mat,x,y,z,name=null,solid=false)=>{
    const piece=box(w,h,d,mat,[x,y,z]);
    if(polished&&mat===wall)applyMasonryScale(piece.geometry,w,h,d);
    if(name)piece.name=name;
    root.add(piece);
    if(solid)colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:Math.max(0,y-h/2),maxY:y+h/2,
      tag:row.id+'-'+(name||'wall')});
    return piece;
  };
  add(row.w+.30,.18,row.d+.32,trim,row.x,3.16,row.z,'roof');
  add(row.w-.15,.10,row.d-.14,floorMat,row.x,.012,row.z,row.id+'-interior-floor');
  add(opening+.18,.055,.72,floorMat,site.door.x,.024,front,'entry-step');
  for(const side of [-1,1])add(.22,3.06,row.d,wall,row.x+side*(row.w/2-.11),1.53,row.z,'side',true);
  add(row.w,3.06,.21,wall,row.x,1.53,back-.10,'back',true);
  for(const [from,to] of [[minX,left],[right,maxX]]){
    const w=to-from;
    if(w<.10)continue;
    const x=(from+to)/2;
    add(w,.79,.18,wall,x,.395,front,'sill',true);
    add(w,1.65,.11,glass,x,1.615,front,'glass',true);
  }
  add(row.w,.68,.18,wall,row.x,2.72,front,'fascia');
  add(opening,.17,.19,trim,site.door.x,2.585,front);
  for(const side of [-1,1])add(.098,2.49,.17,trim,site.door.x+side*(opening/2+.05),1.24,front);
  if(row.id==='chester-counter'){
    // Match the tested threshold fascia, forward of the old lamp sightline.
    const awning=add(row.w-.60,.12,1.50,trim,row.x,2.55,front-.80,'awning');
    awning.rotation.x=-.12;
    add(row.w-2.20,.431,.16,trim,row.x,2.726,front-1.52,'sign-fascia');
    plaque?.(root,row.id,row.label,{x:row.x,y:2.726,z:front-1.606,w:row.w-2.30,h:.364,
      rotation:Math.PI,bg:'#71412f'});
  }else {
    plaque?.(root,row.id,row.label,{x:row.x,y:2.91,z:front-.24,w:Math.min(row.w-.5,7.3),h:.58,
      rotation:Math.PI,bg:records?'#38263d':'#483923'});
  }
  // A small existing-store sign beside each real leaf carries the authored hours.
  if(!records){
    const hours=row.open.map(h=>String(h).padStart(2,'0')+':00').join('–');
    plaque?.(root,row.id+'-entry-hours',hours,{x:site.door.x+1.17,y:1.68,z:front-.14,w:.67,h:.21,rotation:Math.PI,bg:'#342c25'});
  }
  const door=buildPassageDoor({id:site.doorId,x:left,z:front,width:opening,height:2.47,
    open:0,solidLeaf:true,hingeSide:1,swing:Math.PI/2,color:records?'#695177':hardware?'#73633c':'#9c6b48'});
  root.add(door.group);
  const ring=objectiveRing(.50);
  ring.name=row.id+'-service-mark';
  ring.position.set(site.service.x,.045,site.service.z);
  root.add(ring);
  // Keep a parallel straight aisle between the crate racks and counter.
  if(records){
    for(const dx of [-2.8,2.1]){
      const rackX=row.x+dx,rackZ=row.z+1.25;
      add(1.04,.79,2.32,timber,rackX,.40,rackZ,'vinyl-crate',true);
      for(let i=0;i<4;i++)add(.83,.30,.085,i%2?cream:display,rackX,.82,rackZ-.78+i*.51);
    }
    add(3.05,.98,.71,trim,row.x, .49,back-1.72,'listening-counter',true);
  }else if(hardware){
    const supplyCounterZ=back-1.55;
    const toolOrange=material('#d48236',{roughness:.63});
    const toolOlive=material('#9a9a67',{roughness:.80});
    add(3.8,1.02,.69,trim,row.x,.51,supplyCounterZ,'supply-counter',true);
    add(3.92,.065,.82,cream,row.x,1.045,supplyCounterZ,'supply-counter-top');
    for(const side of [-1,1]){
      const shelfX=row.x+side*3.55;
      add(.76,1.78,2.9,timber,shelfX,.89,row.z+.25,'hardware-shelf',true);
      for(let i=0;i<3;i++)for(let j=0;j<2;j++){
        add(.36,.39,.61,(i+j)%2?toolOrange:toolOlive,shelfX-side*.25,.47+j*.65,row.z-.63+i*.73,'boxed-supplies');
      }
    }
  }else{
    const counterZ=back-1.62;
    add(4.1,1.06,.87,trim,row.x,.53,counterZ,'breakfast-counter',true);
    add(4.20,.07,.93,cream,row.x,1.08,counterZ);
    for(const side of [-1,1]){
      const boothX=row.x+4.05*side;
      add(1.03,.78,2.7,timber,boothX,.39,row.z+.2,'booth',true);
      add(.99,.07,2.58,cream,boothX,.81,row.z+.2);
    }
  }
  add(2.8,.08,.35,display,row.x,2.94,row.z,'shop-practical');
  if(!settings.mobile && (settings.dynamicLights??1)>0){
    const light=new T.PointLight(records?'#f5aca7':'#ffd499',42,8,2);
    light.position.set(row.x,2.75,row.z);root.add(light);
  }
  if(polished)addStorefrontArt(root,row,site);
  return {site,door:{...door,walkInShop:site.id},
    floor:{minX,maxX,minZ:front-.30,maxZ:back,top:.065,y:.065,tag:row.id+'-floor'},
    roof:roofVolume(row.id,row.x,row.z,row.w,row.d,3.12),
    room:{minX,maxX,minZ:front,maxZ:back,ceiling:3.04},
  };
}
