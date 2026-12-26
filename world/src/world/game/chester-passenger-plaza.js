/** Chester passenger plaza: a short in-game pedestrian link, not a real rail map.
 * Walk on the existing Springsteen/Saluda sidewalk and approach the passenger
 * platform from its west curb; never through the historic freight shed or track.
 */
import * as THREE from 'three';
import { readableSignMaterial } from './meshes.js';
import { chesterFinish } from './chester-residential-materials.js';
import { buildChesterPassengerFrontage } from './chester-passenger-frontage.js';
export const CHESTER_PASSENGER_WALK=Object.freeze({
  id:'chester-passenger-plaza',
  station:Object.freeze({x:-224,z:55}),
  start:Object.freeze({x:-230.50,z:74.4,y:.07}),
  westApproach:Object.freeze({x:-230.5,z:55,y:.07}),
  board:Object.freeze({x:-227.15,z:55,y:.14}),
  minX:-231.70,maxX:-229.30,minZ:54.6,maxZ:75.0,top:.07,
});
const W=CHESTER_PASSENGER_WALK;
export function passengerWalkPoints(offsetZ=0){
  return [W.start,W.westApproach,W.board].map((p,i)=>({...p,z:p.z+offsetZ,id:['springsteen-sidewalk','passenger-west-plaza','chester-boarding-pad'][i]}));
}
export function buildChesterPassengerPlaza({offsetZ=0,low=false}={}){
  const root=new THREE.Group();root.name=W.id;root.position.z=offsetZ;
  const grounds=[{minX:W.minX,maxX:W.maxX,minZ:W.minZ+offsetZ,maxZ:W.maxZ+offsetZ,top:W.top,y:W.top,tag:'chester-passenger-walk'}];
  const colliders=[];
  const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.91,...extra});
  const texture=chesterFinish('concrete').clone();texture.repeat.set(1,8);texture.needsUpdate=true;
  const concrete=mat('#c0b5a3',{map:texture}),edge=mat('#d6bd82'),steel=mat('#4e5755'),asphalt=mat('#62645e');
  function box(name,x,y,z,w,h,d,m){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.name=name;mesh.position.set(x,y,z);root.add(mesh);return mesh;
  }
  const center=(W.minZ+W.maxZ)/2;
  box('chester-passenger-paved-link',(W.minX+W.maxX)/2,W.top-.0375,center,W.maxX-W.minX,.075,W.maxZ-W.minZ,concrete);
  for(const x of [W.minX+.065,W.maxX-.065])box('chester-passenger-path-edge',x,W.top+.0045,center,.09,.007,W.maxZ-W.minZ,edge);
  // Original in-world plaza markers outside the usable floor. No rail signals,
  // no fabricated real-world timetable or crossing instruction.
  const marks=[{x:W.minX-.36,z:73.2,copy:'TGG PASSENGER RAIL\nCHESTER DEPOT ↑',yaw:0},{x:W.minX-.36,z:56.4,copy:'SPRINGSTEEN / SALUDA ↓\nPLATFORM 1 →',yaw:Math.PI}];
  for(const [i,{x,z,copy,yaw}] of marks.entries()){
    box('chester-passenger-wayfinding-pole-'+i,x,.84,z,.13,1.68,.13,steel);
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.62,.57),readableSignMaterial(copy,{width:512,height:176,bg:'#203c43',fg:'#f3e8c3'}));
    sign.name='chester-passenger-wayfinding-'+i;sign.userData.tggSignText=copy;sign.position.set(x,1.91,z);sign.rotation.y=yaw;root.add(sign);
    colliders.push({minX:x-.08,maxX:x+.08,minZ:z-.08+offsetZ,maxZ:z+.08+offsetZ,minY:0,maxY:2.2,tag:'chester-passenger-wayfinding-'+i});
  }
  // Keep the low-profile plaza clear of the travel lane and use a bounded
  // number of instanced visual joints instead of individual draw calls.
  const seams=new THREE.InstancedMesh(new THREE.BoxGeometry(2.12,.004,.035),asphalt,low?6:10);
  seams.name='chester-passenger-paving-joints';const dummy=new THREE.Object3D();
  for(let i=0;i<seams.count;i++){dummy.position.set(-230.5,W.top+.002,56+i*(17/Math.max(1,seams.count-1)));dummy.updateMatrix();seams.setMatrixAt(i,dummy.matrix);}
  seams.computeBoundingSphere();root.add(seams);
  const frontage=buildChesterPassengerFrontage({offsetZ,low});root.add(frontage.root);grounds.push(...frontage.grounds);colliders.push(...frontage.colliders);
  return {root,grounds,colliders,frontage,waypoints:passengerWalkPoints(offsetZ)};
}
