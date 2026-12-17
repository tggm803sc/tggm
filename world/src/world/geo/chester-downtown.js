/** Bounded playable excerpt of the existing Chester OSM extract.
 * One documented game seam links the fixed Stackhouse block to the real
 * Columbia/Church junction. Uniform compression keeps every shared OSM
 * vertex, angle and turn in the portion that the game has room to represent.
 */
import * as THREE from 'three';
import { box, material } from '../game/meshes.js';
import { chesterFinish, projectChesterUV } from '../game/chester-residential-materials.js';
import { CHESTER_DOWNTOWN_WAYS } from './chester-downtown-source.js';

export const CHESTER_DOWNTOWN_SOURCE = Object.freeze({
 dataset:'public/geo/chester.json',
 license:'ODbL-1.0',
 attribution:'© OpenStreetMap contributors',
 version:'2026-12-07',
});
export const CHESTER_DOWNTOWN_BOUNDS=Object.freeze({minX:-347,maxX:-22,minZ:-346,maxZ:-49});
export const CHESTER_DOWNTOWN_ANCHOR=Object.freeze({x:-160,z:-60});
export function projectChesterDowntown([x,z]) {
 return {x:CHESTER_DOWNTOWN_ANCHOR.x+(x-179.5)*.34,z:CHESTER_DOWNTOWN_ANCHOR.z+(z-221.5)*.34};
}
const widthFor={primary:9,primary_link:6.5,secondary:8,tertiary:7.4,residential:6.3,unclassified:6.3};
export function planChesterDowntown(){
 const segments=[];
 for(const w of CHESTER_DOWNTOWN_WAYS){
  const points=w.points.map(projectChesterDowntown), width=widthFor[w.kind]||6.3;
  for(let i=1;i<points.length;i++)segments.push({
   from:points[i-1],to:points[i],width,label:w.name||'Center–Pinckney junction connector',
   sourceWay:w.id,ref:w.ref,oneway:w.oneway,
  });
 }
 // This is a gameplay adapter and not an OSM assertion. No existing road,
 // authored driveway or eastern SC-9 gate moves to make room for it.
 segments.push({from:{x:-160,z:7.55},to:CHESTER_DOWNTOWN_ANCHOR,width:8,label:'Historic downtown connector (game seam)',sourceWay:null});
 return segments;
}
const ROAD_Y=.061;
export function buildChesterDowntown(roadMaterial) {
 const root=new THREE.Group();root.name='chester-historic-downtown';
 root.userData.provenance=CHESTER_DOWNTOWN_SOURCE;
 const b=CHESTER_DOWNTOWN_BOUNDS;
 const grass=material('#adb494',{map:chesterFinish('grass'),roughness:1});
 const deck=box(b.maxX-b.minX,.12,b.maxZ-b.minZ,grass,[(b.minX+b.maxX)/2,-.06,(b.minZ+b.maxZ)/2]);
 deck.name='chester-downtown-ground';projectChesterUV(deck.geometry,5.4);root.add(deck);
 // Keep the connector grounded between the authored turf and the new deck.
 const connector=box(10,.12,56,grass,[-160,-.06,-23]);connector.name='chester-downtown-connector-verge';projectChesterUV(connector.geometry,4.2);root.add(connector);
 const positions=[],uv=[],indices=[];
 const vertex=(x,z)=>{const i=positions.length/3;positions.push(x,ROAD_Y,z);uv.push(x/4,z/4);return i;};
 const segments=planChesterDowntown(),joints=new Map();
 for(const s of segments){
  const {from:a,to:b,width}=s;
  const ll=Math.hypot(b.x-a.x,b.z-a.z), ox=-(b.z-a.z)*width/(2*ll), oz=(b.x-a.x)*width/(2*ll);
  const i=vertex(a.x+ox,a.z+oz);
  vertex(a.x-ox,a.z-oz);vertex(b.x+ox,b.z+oz);vertex(b.x-ox,b.z-oz);
  indices.push(i,i+2,i+1,i+1,i+2,i+3);
  for(const v of [a,b]){
   const key=v.x+':'+v.z, old=joints.get(key);
   if(!old||old.r<width/2)joints.set(key,{...v,r:width/2});
  }
 }
 for(const {x,z,r} of joints.values()){
  const center=vertex(x,z);
  for(let i=0;i<10;i++){const a=-i*Math.PI/5;vertex(x+Math.cos(a)*r,z+Math.sin(a)*r);}
  for(let i=0;i<10;i++)indices.push(center,center+1+i,center+1+(i+1)%10);
 }
 // One paint draw for all meaningful named two-way collectors. Leave the
 // first/last few metres blank so markings don't run through crossing lanes.
 const paintPositions=[], paintIndices=[];
 function paintQuad(a,b,along,length,lateral,width){
  const run=Math.hypot(b.x-a.x,b.z-a.z);
  if(run<.01)return;
  const dx=(b.x-a.x)/run,dz=(b.z-a.z)/run;
  const base=paintPositions.length/3;
  for(const [offset,side] of [[0,1],[0,-1],[length,1],[length,-1]]){
   const t=along+offset,l=lateral+side*width/2;
   paintPositions.push(a.x+t*dx-l*dz,ROAD_Y+.005,a.z+t*dz+l*dx);
  }
  paintIndices.push(base,base+2,base+1,base+1,base+2,base+3);
 }
 for(const segment of segments){
  if(segment.oneway||segment.width<7.4||!segment.sourceWay)continue;
  const {from,to}=segment;
  const length=Math.hypot(to.x-from.x,to.z-from.z);
  if(length<11.5)continue;
  for(const offset of [-.09,.09])paintQuad(from,to,4,length-8,offset,.065);
 }
 if(paintPositions.length){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(paintPositions,3));g.setIndex(paintIndices);
  const markers=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:'#d7ae57',toneMapped:false}));
  markers.name='chester-downtown-road-paint';root.add(markers);
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const roads=new THREE.Mesh(geometry,roadMaterial);roads.name='chester-downtown-osm-road-surface';roads.receiveShadow=true;root.add(roads);
 const grounds=[
  {...b,y:0,top:0,tag:'chester-downtown-floor'},
  {minX:-165,maxX:-155,minZ:-61,maxZ:8,y:0,top:0,tag:'chester-downtown-connector-floor'},
 ];
 return {root,grounds,roads:segments};
}
