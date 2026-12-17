/** Static apparatus around the animated sectional door, plus a lightweight
 * town-side likeness of the same already-furnished family workshop.
 * Local to the house coordinate frame; the town caller applies the setback.
 * Never builds a second moving leaf, and never changes the panel travel.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GARAGE_OVERHEAD, fullTravel, panelTrack } from './garage-overhead.mjs';

const SURFACES = {
 rail: ['#6d7678', .35, .54], mount: ['#424847', .45, .28], timber: ['#90684a', .85, .01],
 hardboard: ['#b28561', .81, .01], red: ['#a64d33', .49, .15], blue: ['#3a6171', .63, .07],
 dark: ['#242a27', .78, .08], paper: ['#b1a084', .74, .01],
 light: ['#ffe0ae', .52, .01], plaster: ['#a69c82', .88, .0],
};
const TOWN_FOOTPRINTS = [
 {minX:10.25,maxX:12.50,minZ:-2.40,maxZ:-1.66,maxY:.94,tag:'garage-workbench'},
 {minX:13.10,maxX:14.31,minZ:-2.40,maxZ:-1.73,maxY:.97,tag:'garage-tool-chest'},
 {minX:14.0,maxX:14.65,minZ:.30,maxZ:2.75,maxY:2.16,tag:'garage-shelving'},
];
const pitch=GARAGE_OVERHEAD.height/GARAGE_OVERHEAD.sections;
// Continue the rails just beyond the farthest raised panel, not past the
// ceiling lights or down into the tire path.
const railEnd=fullTravel(GARAGE_OVERHEAD)+GARAGE_OVERHEAD.height+pitch*.25;

export function buildFamilyGarageBayDetail({town=false}={}) {
 const group=new THREE.Group();
 group.name='family-garage-bay-detail';
 const geometryBuckets=new Map();
 const rotation = new THREE.Euler(), translation = new THREE.Vector3(), scale = new THREE.Vector3(1,1,1);
 const quat = new THREE.Quaternion(), matrix=new THREE.Matrix4();
 const bucket=(name,kind)=> {
  const key=name+'-material-'+kind;
  if(!geometryBuckets.has(key))geometryBuckets.set(key,{name,kind,parts:[]});
  return geometryBuckets.get(key).parts;
 };
 function add(name,kind,geometry,x,y,z,rx=0,ry=0,rz=0){
  rotation.set(rx,ry,rz);quat.setFromEuler(rotation);translation.set(x,y,z);
  matrix.compose(translation,quat,scale);
  const actual=geometry.index?geometry.toNonIndexed():geometry;
  if(actual!==geometry)geometry.dispose();
  bucket(name,kind).push(actual.applyMatrix4(matrix));
 }
 function box(name,kind,w,h,d,x,y,z,rz=0,rx=0){
  add(name,kind,new THREE.BoxGeometry(w,h,d),x,y,z,rx,0,rz);
 }
 function bar(x,start,end) {
  const dy=end.y-start.y,dz=end.z-start.z;
  const length=Math.hypot(dy,dz);
  box('garage-track-rails','rail',.037,length+.009,.043,x,(start.y+end.y)/2,(start.z+end.z)/2,0,Math.atan2(dz,dy));
 }
 const {minX,maxX,sillZ,height,trackRadius}=GARAGE_OVERHEAD;
 const straight=height-trackRadius;
 for(const sign of [-1,1]){
  const x=(sign<0?minX:maxX)+sign*.061;
  bar(x,panelTrack(.085),panelTrack(straight));
  let previous=panelTrack(straight);
  const curveSteps=8;
  for(let i=1;i<=curveSteps;i++){
   const next=panelTrack(straight+i/curveSteps*trackRadius*Math.PI/2);
   bar(x,previous,next);
   previous=next;
  }
  bar(x,previous,panelTrack(railEnd));
  for(const y of [.44,1.16,1.91]){
   box('garage-track-mounts','mount',.096,.073,.07,x+sign*.046,y,sillZ+.008);
  }
  for(const z of [3.12,4.4]){
   box('garage-track-mounts','mount',.043,.25,.045,x+sign*.038,2.657,z);
   box('garage-track-mounts','mount',.095,.024,.13,x+sign*.045,2.548,z);
  }
 }
 if(town){
  // Place the rear liner just in front of the exterior clapboard; the open
  // bay still has the same clear driving lane and only this one door.
  box('garage-rear-liner','plaster',5.30,2.48,.045,11.925,1.245,-2.58);
  box('garage-rear-liner','mount',5.31,.095,.048,11.925,.106,-2.538);
  const bench=(k,...args)=>box('garage-tool-bench',k,...args);
  bench('timber',2.25,.085,.74,11.375,.89,-2.03);
  for(const x of [10.36,12.39])for(const z of [-2.3,-1.76])bench('mount',.06,.85,.06,x,.425,z);
  bench('timber',1.97,.05,.52,11.375,.19,-2.04);
  bench('hardboard',1.94,.66,.04,11.375,1.43,-2.395);
  for(const x of [10.75,11.35,11.92])bench('blue',.46,.25,.43,x,.337,-2.04);
  const tool=(k,w,h,x,y,a=0)=>box('garage-hanging-hand-tools',k,w,h,.04,x,y,-2.354,a);
  tool('timber',.06,.34,10.58,1.39,-.17);tool('rail',.22,.071,10.55,1.55,-.17);
  for(const [x,h] of [[10.83,.26],[11.01,.30],[11.18,.35]]){
   tool('rail',.037,h,x,1.43,-.14);tool('rail',.087,.058,x+.02,1.43+h*.49,-.14);
  }
  tool('red',.05,.22,11.43,1.36,.21);tool('rail',.036,.15,11.405,1.51,.21);
  tool('rail',.32,.08,11.85,1.36,-.26);tool('timber',.08,.104,12.012,1.32,-.26);
  tool('rail',.108,.058,12.16,1.40);tool('red',.036,.18,12.12,1.335,-.34);tool('red',.036,.18,12.19,1.335,.34);
  const chest=(k,...args)=>box('garage-rolling-tool-chest',k,...args);
  chest('red',1.21,.86,.62,13.705,.49,-2.07);
  chest('mount',1.18,.035,.64,13.705,.935,-2.07);
  for(const y of [.27,.43,.59,.75]){
   chest('dark',1.10,.019,.023,13.705,y,-1.75);
   chest('rail',.50,.029,.036,13.705,y+.064,-1.735);
  }
  for(const x of [13.23,14.17])for(const z of [-2.29,-1.85]){
   add('garage-rolling-tool-chest','dark',new THREE.CylinderGeometry(.048,.048,.042,8),x,.06,z,0,0,Math.PI/2);
  }
  const shelf=(k,...args)=>box('garage-storage-shelving',k,...args);
  for(const x of [14.075,14.496])for(const z of [.45,2.55])shelf('mount',.054,2.08,.055,x,1.04,z);
  for(let row=0;row<4;row++){
   const y=.29+row*.53;
   shelf('rail',.49,.042,2.12,14.28,y,1.5);
   for(let i=0;i<3;i++){
    const z=.71+i*.68;
    if((row+i)%4===1){
     add('garage-shelf-belongings','rail',new THREE.CylinderGeometry(.096,.096,.24,10),14.28,y+.141,z);
    }else{
     const kind=(row+i)%3?'blue':'paper';
     box('garage-shelf-belongings',kind,.313,.20,.43,14.28,y+.125,z);
     box('garage-shelf-belongings',kind,.343,.038,.456,14.28,y+.219,z);
     box('garage-shelf-belongings','paper',.006,.047,.17,14.116,y+.15,z);
    }
   }
  }
  for(const [x,y,z,w,depth] of [[11.375,1.85,-2.27,1.95,.115],[11.9,2.711,.18,2.49,.15],[11.9,2.711,3.62,2.49,.15]]){
   box('garage-warm-fixture','mount',w+.11,.054,depth,x,y,z);
   box('garage-warm-fixture','light',w,.025,.065,x,y-.037,z);
  }
 }
 const materials=new Map();
 for(const {name,kind,parts} of geometryBuckets.values()){
  if(!materials.has(kind)){
   const [color,roughness,metalness]=SURFACES[kind];
   materials.set(kind,new THREE.MeshStandardMaterial({color,roughness,metalness,
    ...(kind==='light'?{emissive:'#ffc97d',emissiveIntensity:1.20}:{}),
   }));
  }
  const mesh=new THREE.Mesh(mergeGeometries(parts),materials.get(kind));
  mesh.name=name+'-'+kind;
  // Town dressing receives the same scene illumination as the building.
  // Don't spend a shadow pass on tool silhouettes or spawn dynamic lights.
  mesh.receiveShadow=town&&kind!=='light';
  group.add(mesh);
  for(const part of parts)part.dispose();
 }
 return {root:group,colliders:town?TOWN_FOOTPRINTS.map(c=>({...c})):[]};
}
