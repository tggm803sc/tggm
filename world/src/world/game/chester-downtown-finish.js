// Dressed approaches on the game's compressed Chester road graph, not a claim
// that these are the surveyed locations of crosswalks, lamps or parking bays.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { STORES } from '../life/neighborhood.js';
import { planChesterDowntown } from '../geo/chester-downtown.js';

const CURB_STRIP_CLEARANCE=1.05;
const LABELS = new Map([['Main Street','MAIN ST'],['Gadsden Street','GADSDEN ST'],['Saluda Street','SALUDA ST'],
  ['Pinckney Street','PINCKNEY ST'],['Center Street','CENTER ST'],['Columbia Street','COLUMBIA ST']]);
const SITES = [
  {key:'main-gadsden', names:['Main Street','Gadsden Street']},
  {key:'main-saluda', names:['Main Street','Saluda Street']},
  {key:'main-center', names:['Main Street','Center Street']},
  {key:'pinckney-center', names:['Pinckney Street','Center Street']},
];
const same=(a,b)=>Math.abs(a.x-b.x)<1e-6&&Math.abs(a.z-b.z)<1e-6;
const hypot=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const onAxis=(a,b,t)=>({x:a.x+b.x*t,z:a.z+b.z*t});
const orth=d=>({x:-d.z,z:d.x});
const dot=(a,b)=>a.x*b.x+a.z*b.z;
const overlap=(p,b,pad=0)=>p.x>b.minX-pad&&p.x<b.maxX+pad&&p.z>b.minZ-pad&&p.z<b.maxZ+pad;
function project(road,p){
  const length=hypot(road.to,road.from);
  if(length<.01)return {along:0,across:0,length,radius:hypot(p,road.from)};
  const d={x:(road.to.x-road.from.x)/length,z:(road.to.z-road.from.z)/length};
  const rel={x:p.x-road.from.x,z:p.z-road.from.z},along=dot(rel,d),across=dot(rel,orth(d));
  return {along,across,length,radius:Math.hypot(across,along<0?along:Math.max(0,along-length))};
}
function roadway(road,p,pad=0){return project(road,p).radius<=road.width/2+pad;}
function arm(road,p) {
  const to=same(p,road.from)?road.to:road.from;
  const length=hypot(p,to);
  return {road,length,d:{x:(to.x-p.x)/length,z:(to.z-p.z)/length}};
}
function sharedPoint(roads,a,b){
  for(const first of roads.filter(road=>road.label===a)){
    for(const second of roads.filter(road=>road.label===b)){
      for(const p of [first.from,first.to]) if(same(p,second.from)||same(p,second.to))return p;
    }
  }
  return null;
}

/** Returns geometry placement as plain coordinates for route and collision tests. */
export function planChesterDowntownFinish({roads=planChesterDowntown(),colliders=[]}={}) {
  const sites=[];
  const clear=(pt,pad)=>!roads.some(r=>roadway(r,pt,pad))&&!colliders.some(b=>overlap(pt,b,pad));
  for(const {key,names} of SITES){
    const p=sharedPoint(roads,...names);
    if(!p)continue;
    const arms=roads.filter(r=>same(p,r.from)||same(p,r.to)).map(r=>arm(r,p)).filter(a=>a.length>=.01);
    const crossings=[];
    for(const name of names){
      for(const {road,d,length} of arms.filter(a=>a.road.label===name).sort((a,b)=>b.length-a.length)){
        const half=road.width/2-.23;
        if(length<14||half<2.9)continue;
        const n=orth(d),center=onAxis(p,d,7.35);
        const margin=1.13;
        const corners=[-margin,margin].flatMap(t=>[-half,half].map(side=>onAxis(onAxis(center,d,t),n,side)));
        const samples=corners.concat(onAxis(center,n,-half),onAxis(center,n,half),center);
        if(samples.some(v=>colliders.some(b=>overlap(v,b,.22))||
          roads.some(other=>other!==road&&roadway(other,v,.16))))continue;
        const landings=[-1,1].map(sign=>onAxis(center,n,sign*(half+.91)));
        if(!landings.every(landing=>clear(landing,.38)))continue;
        const walks=[];
        for(const [i,landing] of landings.entries()){
          const offset=i===0?-1:1;
          const mid=onAxis(landing,n,offset*.48);
          // Both sidewalks are measured from the same paved arm as the zebra
          // stripes. Trim at any neighbouring lane, driveway or solid.
          const tileClear=(v)=>[-.505,.505].every(t=>[-.62,.62].every(l=>
            clear(onAxis(onAxis(v,d,t),n,l),.075)));
          if(!tileClear(mid))continue;
          walks.push(mid);
          for(const sign of [-1,1]){
            for(let step=1;step<=4;step++){
              const tile=onAxis(mid,d,step*sign*1.01);
              if(!tileClear(tile))break;
              walks.push(tile);
            }
          }
        }
        crossings.push({center,d,n,half,road,landings,walks});
        break;
      }
    }
    // Place a two-name street blade on a verified verge, not in the junction
    // circle, accessible from the sidewalk but clear of crossing landings.
    const clearSign=(spot)=>clear(spot,CURB_STRIP_CLEARANCE)&&
      crossings.every(c=>c.landings.every(l=>hypot(spot,l)>1.9)&&c.walks.every(w=>hypot(spot,w)>1.05));
    let sign=null;
    for(const radius of [6.75,7.75,8.85,10.0]){
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8, pos=onAxis(p,{x:Math.sin(a),z:Math.cos(a)},radius);
        if(clearSign(pos)){sign=pos;break;}
      }
      if(sign)break;
    }
    const yaw=arms.length?Math.atan2(arms[0].d.x,arms[0].d.z):0;
    if(sign||crossings.length)sites.push({key,p,names,crossings,sign,yaw});
  }
  return sites;
}

function bake(parent,name,parts,mat){
  if(!parts.length)return;
  const shape=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());
  const mesh=new THREE.Mesh(shape,mat);
  mesh.name=name;parent.add(mesh);
  return mesh;
}
const boxPart=(w,h,d,{x,z},y,yaw=0)=>new THREE.BoxGeometry(w,h,d).rotateY(yaw).translate(x,y,z);
function blade(host,name,label,pos,y,yaw,w,h,color){
  const map=readableSignMaterial(label,{bg:color,width:384,height:104});
  const backing=new THREE.Mesh(new THREE.BoxGeometry(w+.045,h+.045,.034),new THREE.MeshStandardMaterial({color:0x363e33,roughness:.72}));
  backing.position.set(pos.x,y,pos.z);
  backing.rotation.y=yaw;
  backing.name=name;
  const faceGeometry=new THREE.PlaneGeometry(w,h);
  for(const s of [-1,1]){
    const face=new THREE.Mesh(faceGeometry,map);
    face.position.z=s*.020;face.rotation.y=s>0?0:Math.PI;
    face.userData.tggSignText=label;
    backing.add(face);
  }
  host.add(backing);
}
function buildSecondSpin(root) {
  const shop=STORES.find(row=>row.id==='second-spin');
  if(!shop)return;
  const frontage=new THREE.Group();
  frontage.name='chester-second-spin-vinyl-window'; root.add(frontage);
  const face=shop.z-shop.d/2;
  // All solids are wall-mounted within the existing awning envelope and
  // left of the original door. Its prompt, unlock and effective hours stay.
  const pane={x:shop.x-1.45,z:face-.095};
  const wood=new THREE.MeshStandardMaterial({color:0x664934,roughness:.82});
  const wall=new THREE.MeshStandardMaterial({color:0x302335,roughness:.71});
  bake(frontage,'chester-records-vinyl-backing',[boxPart(4.65,1.16,.045,pane,1.69)],wall);
  const woodParts=[];
  for(const y of [1.10,1.69,2.27])woodParts.push(boxPart(4.73,.065,.14,{...pane,z:pane.z-.047},y));
  for(const x of [pane.x-2.33,pane.x+2.33])woodParts.push(boxPart(.075,1.22,.14,{x,z:pane.z-.047},1.69));
  bake(frontage,'chester-records-vinyl-shelves',woodParts,wood);
  const ranges=[0x9c4635,0xc39457,0x497c70,0x82709a,0x516d83,0xd4c6a2];
  const covers=bake(frontage,'chester-records-vinyl-sleeves',Array.from({length:12},(_,i)=>{
    const g=boxPart(.34,.35,.035,{x:pane.x+((i%6)-2.5)*.69,z:pane.z-.081},1.304+Math.floor(i/6)*.59,(i%3-1)*.13);
    const a=g.attributes.position, colors=new Float32Array(a.count*3);
    const tone=new THREE.Color(ranges[(i*5+Math.floor(i/6))%ranges.length]);
    for(let j=0;j<a.count;j++)tone.toArray(colors,j*3);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    return g;
  }),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.77}));
  covers.userData.albumDisplayCount=12;
  const vinylMount={x:shop.x+1.69,z:face-.13};
  const recordParts=[new THREE.CylinderGeometry(.50,.50,.027,24).rotateX(Math.PI/2).translate(vinylMount.x,1.78,vinylMount.z)];
  bake(frontage,'chester-records-wall-vinyl',recordParts,new THREE.MeshStandardMaterial({color:0x232127,roughness:.53}));
  bake(frontage,'chester-records-vinyl-center',[new THREE.CylinderGeometry(.14,.14,.010,12).rotateX(Math.PI/2).translate(vinylMount.x,1.78,vinylMount.z-.017)],
    new THREE.MeshStandardMaterial({color:0xb67f54,roughness:.75}));
  blade(frontage,'chester-second-spin-hours','VINYL · OPEN 11–8',{x:shop.door.x,z:face-.113},1.62,Math.PI,1.06,.245,'#493153');
}

export function buildChesterDowntownFinish(options) {
  const root=new THREE.Group();root.name='chester-downtown-street-detail';
  const sites=planChesterDowntownFinish(options);
  const stripes=[], ramps=[], sidewalks=[], sidewalkMaterials=[], poles=[], lampGlass=[], colliders=[];
  const paint=new THREE.MeshStandardMaterial({color:'#e8e2cd',roughness:.95});
  const curb=new THREE.MeshStandardMaterial({color:'#998979',roughness:.91});
  const steel=new THREE.MeshStandardMaterial({color:'#373c39',roughness:.70,metalness:.24});
  const brick=new THREE.MeshStandardMaterial({map:chesterFinish('brick'),color:'#b09683',roughness:.93});
  for(const {key,names,crossings,sign,yaw} of sites){
    for(const {center,n,d,half,road,landings,walks} of crossings){
      // Only the ordinary Main/Saluda zebra's existing sidewalk tiles match
      // the adjoining concrete ribbon. Other historic brick remains authored.
      const concreteWalk=key==='main-saluda'&&road.label==='Main Street';
      const angle=Math.atan2(d.x,d.z);
      for(let along=-half+.30;along<half-.12;along+=.68){
        const point=onAxis(center,n,along);
        stripes.push(new THREE.PlaneGeometry(.38,2.22).rotateX(-Math.PI/2).rotateY(angle).translate(point.x,.072,point.z));
      }
      for(const point of landings)ramps.push(boxPart(.96,.05,2.29,point,.026,angle));
      for(const point of walks){
        const p=new THREE.PlaneGeometry(1.24,1.01).rotateX(-Math.PI/2).rotateY(angle).translate(point.x,.033,point.z);
        projectChesterUV(p,concreteWalk?2.4:1.28,concreteWalk?2.4:.65);
        sidewalks.push(p);
        sidewalkMaterials.push({indexCount:p.getIndex()?.count??p.getAttribute('position').count,materialIndex:concreteWalk?1:0});
      }
    }
    if(!sign)continue;
    const ids='chester-downtown-'+key;
    poles.push(boxPart(.25,.13,.25,sign,.065),boxPart(.087,3.7,.087,sign,1.85));
    lampGlass.push(new THREE.CylinderGeometry(.133,.104,.25,8).translate(sign.x,3.72,sign.z));
    poles.push(new THREE.ConeGeometry(.176,.136,8).translate(sign.x,3.91,sign.z));
    for(const [i,name] of names.entries()){
      blade(root,ids+'-blade-'+i,LABELS.get(name),sign,3.20+i*.23,yaw+i*Math.PI/2,1.36,.185,'#1d4d39');
    }
    colliders.push({minX:sign.x-.15,maxX:sign.x+.15,minZ:sign.z-.15,maxZ:sign.z+.15,minY:0,maxY:3.6,tag:ids+'-pole'});
  }
  bake(root,'chester-downtown-zebra-crosswalks',stripes,paint);
  bake(root,'chester-downtown-crosswalk-landings',ramps,curb);
  // Preserve the exact indexed geometry order and name used by the existing
  // courthouse ribbon subtraction. A contiguous material group recolors just
  // the target, without duplicating triangles or rebuilding geometry.
  const walks=bake(root,'chester-downtown-brick-sidewalks',sidewalks,brick);
  if(walks&&sidewalkMaterials.some(row=>row.materialIndex===1)){
    const concrete=new THREE.MeshStandardMaterial({map:chesterFinish('concrete'),color:0xd0c5b2,roughness:.94});
    walks.material=[brick,concrete];
    walks.geometry.clearGroups();
    let start=0,count=0,active=sidewalkMaterials[0].materialIndex;
    for(const row of sidewalkMaterials){
      if(row.materialIndex!==active){walks.geometry.addGroup(start,count,active);start+=count;count=0;active=row.materialIndex;}
      count+=row.indexCount;
    }
    if(count)walks.geometry.addGroup(start,count,active);
  }
  bake(root,'chester-downtown-lantern-posts',poles,steel);
  bake(root,'chester-downtown-lantern-glass',lampGlass,new THREE.MeshStandardMaterial({
    color:'#f8d29c', emissive:'#d6944d',emissiveIntensity:.45,roughness:.59,
  }));
  buildSecondSpin(root);
  return {root,sites,colliders};
}
