/** A narrow authored public exterior path in the existing compressed
 * Chester scene. No new building, door, interior, access authority or route
 * graph. The path is a flush visual surface over existing downtown ground. */
import * as THREE from 'three';
import { readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { CHESTER_OPERA_HOUSE } from './chester-civic-landmarks.js';
import { CHESTER_DOWNTOWN_BOUNDS } from '../geo/chester-downtown.js';

export const OPERA_EXTERIOR_ID='chester-city-hall-exterior-marker';
export const OPERA_HISTORY_SOURCE='https://www.nationalregister.sc.gov/chester/S10817712007/index.htm';
const halfWidth=.9, clearPad=1.16;
const p=(x,z)=>({x,z});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const on=(a,d,t)=>p(a.x+d.x*t,a.z+d.z*t);
const distanceRoad=(r,v)=>{
 const dx=r.to.x-r.from.x,dz=r.to.z-r.from.z,length=Math.hypot(dx,dz);
 if(length<.001)return dist(r.from,v);
 const t=Math.max(0,Math.min(1,((v.x-r.from.x)*dx+(v.z-r.from.z)*dz)/length**2));
 return dist(v,p(r.from.x+t*dx,r.from.z+t*dz));
};
const inside=(v,b,pad=0)=>v.x>b.minX-pad&&v.x<b.maxX+pad&&v.z>b.minZ-pad&&v.z<b.maxZ+pad;
export const clearCivicPathPoint=(v,roads,colliders)=>!roads.some(r=>distanceRoad(r,v)<r.width/2+clearPad)&&
 !colliders.some(b=>inside(v,b,clearPad))&&v.x>CHESTER_DOWNTOWN_BOUNDS.minX+clearPad&&v.x<CHESTER_DOWNTOWN_BOUNDS.maxX-clearPad&&
 v.z>CHESTER_DOWNTOWN_BOUNDS.minZ+clearPad&&v.z<CHESTER_DOWNTOWN_BOUNDS.maxZ-clearPad;
export function planOperaExteriorApproach({roads=[],colliders=[]}={}){
 const opera=p(CHESTER_OPERA_HOUSE.x,CHESTER_OPERA_HOUSE.z);
 // Existing mapped Columbia way; only add paving within its public verge in
 // game coordinates, never a guessed real property or relocated road.
 const eligible=roads.filter(r=>r.sourceWay==='w129916664'&&r.label==='Columbia Street')
  .sort((a,b)=>distanceRoad(a,opera)-distanceRoad(b,opera));
 const candidates=[];
 for(const r of eligible.slice(0,1)){
  const length=dist(r.from,r.to);if(length<12)continue;
  const d=p((r.to.x-r.from.x)/length,(r.to.z-r.from.z)/length);
  let n=p(-d.z,d.x);if((opera.x-r.from.x)*n.x+(opera.z-r.from.z)*n.z<0)n=p(-n.x,-n.z);
  for(const offset of [r.width/2+1.65,r.width/2+2.10,r.width/2+2.55]){
   let run=[];
   const flush=()=>{
    if(run.length&&dist(run[0],run.at(-1))>=7.5){
     if(dist(run.at(-1),opera)>dist(run[0],opera))run.reverse();
     const start=run[0],view=run.at(-1),length=dist(start,view);
     candidates.push({start,view,length,samples:[...run],sourceWay:r.sourceWay,offset,score:dist(view,opera)-.08*length});
    }
    run=[];
   };
   for(let along=2.25;along<=length-2.25;along+=.5){
    const v=on(on(r.from,d,along),n,offset);
    // Dense samples plus a 1.16 m road/collider margin protect the full
    // 1.8 m strip (not merely the player capsule center).
    if(clearCivicPathPoint(v,roads,colliders))run.push(v);else flush();
   }
   flush();
  }
 }
 candidates.sort((a,b)=>a.score-b.score||b.length-a.length||a.offset-b.offset);
 return candidates[0]??null;
}
export function buildOperaExteriorApproach(options={}){
 const root=new THREE.Group();root.name='chester-opera-exterior-approach';
 const plan=planOperaExteriorApproach(options);
 if(!plan)return {root,places:[],zones:[],plan:null,colliders:[],grounds:[]};
 const {start,view,length}=plan, yaw=Math.atan2(view.x-start.x,view.z-start.z);
 const paving=new THREE.MeshStandardMaterial({map:chesterFinish('brick'),color:'#c0aa8f',roughness:.92});
 const border=new THREE.MeshStandardMaterial({color:'#bab6a5',roughness:.95});
 const slab=(name,w,d,x,z,material,height)=>{
  const g=new THREE.BoxGeometry(w,.018,d);if(material.map)projectChesterUV(g,1.3);
  const mesh=new THREE.Mesh(g,material);mesh.name=name;mesh.position.set(x,height,z);mesh.rotation.y=yaw;mesh.receiveShadow=true;root.add(mesh);
 };
 // Broad existing downtown ground remains the walkable support; this is a
 // visibly continuous painted/paved route with no added obstacles.
 const mid=p((start.x+view.x)/2,(start.z+view.z)/2);
 slab('chester-opera-path-border',halfWidth*2,length+.6,mid.x,mid.z,border,.016);
 slab('chester-opera-brick-path',halfWidth*2-.20,length+.40,mid.x,mid.z,paving,.030);
 const plaqueMaterial=readableSignMaterial('CITY HALL / OPERA HOUSE · EXTERIOR VIEW',{bg:'#51402e',fg:'#fff0cd',width:768,height:128});
 const plaque=new THREE.Mesh(new THREE.PlaneGeometry(1.45,.34),plaqueMaterial);
 plaque.name='chester-opera-exterior-floor-marker';plaque.rotation.set(-Math.PI/2,0,-yaw);plaque.position.set(view.x,.046,view.z);root.add(plaque);
 root.userData.provenance={source:OPERA_HISTORY_SOURCE,role:'authored public exterior viewpoint on compressed road; not surveyed pavement'};
 root.userData.plan={start:{...start},view:{...view},length,sourceWay:plan.sourceWay};
 const place={id:OPERA_EXTERIOR_ID,x:view.x,z:view.z,radius:1.25,action:'Read City Hall exterior marker',
  text:'City Hall / Opera House · Built in 1890–91 in the Romanesque Revival style. This is an exterior viewpoint in TGG World; no interior access.'};
 return {root,places:[place],zones:[{x:view.x,z:view.z,r:1.25,label:'City Hall / Opera House · exterior view'}],plan,colliders:[],grounds:[]};
}
