/** Two original game-map pedestrian crossings and the short public link.
 * Existing compressed Chester OSM streets are never relocated or widened.
 * The flat downtown deck remains the ground solver's support; no new
 * collider/raised foot-surface or invented traffic-yield behaviour. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planChesterDowntown } from '../geo/chester-downtown.js';
import { chesterFinish } from './chester-residential-materials.js';
import { churchEastContour } from './chester-church-east-walk.js';

export const CHURCH_GADSDEN_WIDTH=1.5;
const close=(p,x,z)=> Math.hypot(p.x-x,p.z-z)<.01;
const specs=[
 {id:'church',label:'Church Street',from:[-103.56,-126.81],to:[-107.13,-146.87],along:10},
 {id:'gadsden',label:'Gadsden Street',from:[-107.13,-146.87],to:[-156.60,-148.23],along:7.35},
];
const R=CHURCH_GADSDEN_WIDTH/2;
function crossing(spec,roads){
 const road=roads.find(r=>r.label===spec.label&&close(r.from,...spec.from)&&close(r.to,...spec.to));
 if(!road||road.width!==8)throw Error('Original Chester crossing arm not found: '+spec.id);
 const l=Math.hypot(road.to.x-road.from.x,road.to.z-road.from.z),d={x:(road.to.x-road.from.x)/l,z:(road.to.z-road.from.z)/l},n={x:-d.z,z:d.x};
 const at=(a,b)=>({x:road.from.x+d.x*a+n.x*b,z:road.from.z+d.z*a+n.z*b});
 const center=at(spec.along,0),half=road.width/2,landing=half+1.10;
 const landings=[at(spec.along,-landing),at(spec.along,landing)];
 const roadEdges=[at(spec.along,-half),at(spec.along,half)];
 const stripes=[];
 // 2.22m longitudinal mark is the same width as existing downtown zebras.
 // Every stripe ends inside the original asphalt, before its edge.
 for(let offset=-half+.30;offset<half-.35;offset+=.68){
  stripes.push({center:at(spec.along,offset),halfLong:1.11,halfLat:.19});
 }
 return {id:spec.id,road,center,d,n,half,landings,roadEdges,stripes};
}
export function planChesterChurchGadsdenCrossings(roads=planChesterDowntown()){
 const [church,gadsden]=specs.map(s=>crossing(s,roads));
 const walk=[church.landings[0],gadsden.landings[0]];
 const approaches=[church,gadsden].flatMap(c=>c.landings.map((p,i)=>[p,c.roadEdges[i]]));
 const route=[church.landings[1],church.landings[0],gadsden.landings[0],gadsden.landings[1]];
 const paths=[
  [church.roadEdges[1],church.landings[1]],
  [church.roadEdges[0],...walk,gadsden.roadEdges[0]],
  [gadsden.roadEdges[1],gadsden.landings[1]],
 ];
 return {church,gadsden,walk,approaches,route,paths};
}
export function buildChesterChurchGadsdenCrossings({southExtension=[]}={}){
 const plan=planChesterChurchGadsdenCrossings(),root=new THREE.Group();
 if(southExtension.length)plan.paths[2]=[...plan.paths[2],...southExtension];
 root.name='chester-church-gadsden-public-crossings';
 const positions=[],uvs=[];
 const push=p=>{positions.push(p.x,.012,p.z);uvs.push(p.x/2.4,p.z/2.4);};
 const tri=(a,b,c)=>{const cross=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);push(a);if(cross<0){push(b);push(c);}else{push(c);push(b);}};
 // Flush ribbon/landing approaches exactly to the road edges, never over
 // asphalt. The only pavement at the deck is visual; ground stays y=0.
 for(const points of plan.paths){
  const contour=churchEastContour(points);
  for(const ids of THREE.ShapeUtils.triangulateShape(contour.map(p=>new THREE.Vector2(p.x,p.z)),[]))
   tri(...ids.map(i=>contour[i]));
 }
 // Two outward semicircle caps meet existing path/stop. The continuous
 // west path already uses rounded joins; no overlapping coplanar ribbons.
 for(const [edge,p] of [plan.paths[0],...(southExtension.length?[]:[plan.paths[2]])]){
  const heading=Math.atan2(p.z-edge.z,p.x-edge.x);
  for(let i=0;i<12;i++){
   const a=heading-Math.PI/2+i*Math.PI/12,b=a+Math.PI/12;
   tri(p,{x:p.x+R*Math.cos(a),z:p.z+R*Math.sin(a)},{x:p.x+R*Math.cos(b),z:p.z+R*Math.sin(b)});
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.computeVertexNormals();
 const surface=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:chesterFinish('concrete'),color:0xd0c5b2,roughness:.94}));
 surface.name='chester-church-gadsden-flush-footway';surface.receiveShadow=true;root.add(surface);
 const paint=new THREE.MeshStandardMaterial({color:0xe8e2cd,roughness:.95});
 for(const c of [plan.church,plan.gadsden]){
  const parts=[];
  for(const {center,halfLong,halfLat} of c.stripes){
   const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({
    x:center.x+c.d.x*a*halfLong+c.n.x*b*halfLat,z:center.z+c.d.z*a*halfLong+c.n.z*b*halfLat}));
   for(const i of [0,2,1,0,3,2])parts.push(points[i].x,.072,points[i].z);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(parts,3));
  const uv=[];for(let i=0;i<parts.length;i+=3)uv.push(parts[i]/2.4,parts[i+2]/2.4);
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,paint);mesh.name='chester-'+c.id+'-zebra-existing-asphalt';mesh.receiveShadow=true;root.add(mesh);
 }
 return {root};
}

/** Preserve the incumbent mobile render budget. Both existing target meshes
 * already use the same concrete texture or the same untextured zebra material.
 * Their coordinates are world-local, so no placement/ground/collider changes
 * or visible-geometry removal is necessary. Recompute bounds for normal culling. */
export function mountChesterChurchGadsdenCrossings({churchEastRoot,downtownRoot,southExtension=[]}){
 const {root}=buildChesterChurchGadsdenCrossings({southExtension});
 const targets=[
  [churchEastRoot.getObjectByName('chester-church-east-pavement'),
   [root.getObjectByName('chester-church-gadsden-flush-footway')]],
  [downtownRoot.getObjectByName('chester-downtown-zebra-crosswalks'),
   [root.getObjectByName('chester-church-zebra-existing-asphalt'),root.getObjectByName('chester-gadsden-zebra-existing-asphalt')]],
 ];
 for(const [target,extras] of targets){
  if(!target||extras.some(m=>!m||m.material.color.getHex()!==target.material.color.getHex()||
     m.material.map!==target.material.map||m.material.roughness!==target.material.roughness))
     throw Error('Chester crossing same-material batch target missing or changed');
  const sources=[target,...extras].map(m=>m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone());
  const merged=mergeGeometries(sources);
  if(!merged)throw Error('Could not batch Chester crossing geometry');
  target.geometry.dispose();target.geometry=merged;merged.computeBoundingBox();merged.computeBoundingSphere();
  for(const g of sources)g.dispose();
  for(const m of extras){m.geometry.dispose();m.material.dispose();}
 }
}
