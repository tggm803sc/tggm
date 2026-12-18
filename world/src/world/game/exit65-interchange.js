import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { createCorridorForestStream } from '../geo/corridor-forest-stream.js';
import { batchStaticScene } from './static-batch.js';
import { buildChesterNpcVehicle, syncChesterNpcLamps } from './chester-traffic-fleet.js';
import { CHESTER_SC9_POINTS, SC9_EXIT_X, SC9_Z } from '../life/chester-sc9-route.js';

export const EXIT65_NORTH = Object.freeze({minX:.4,maxX:13.6});
export const EXIT65_SOUTH = Object.freeze({minX:18.4,maxX:31.6});
export const EXIT65_LANES = Object.freeze([[2.6,6.6,10.6],[21.4,25.4,29.4]].map(Object.freeze));
// Two through lanes each way at the interchange. The third paved lane in
// each direction is the acceleration/exit lane, not a through lane here.
// Beyond the interchange the existing six-lane corridor is unchanged.
export const EXIT65_THROUGH_LANES = Object.freeze([[6.6,10.6],[25.4,29.4]].map(Object.freeze));
export const EXIT65_BRIDGE_Z = 112;
export const EXIT65_HANDOFF_Z = 9;
export const EXIT65_SIGN_Z = 50;
const medianX = 16;
const concrete = material('#aea99c',{roughness:.9});
const steel = material('#7c878f',{roughness:.59,metalness:.35});
const bearing = material('#484e54',{roughness:.86});
const light = new THREE.MeshBasicMaterial({color:'#fff0bf'});
const grass = material('#69754e',{roughness:1});
const white = material('#ded9cc');
const yellow = material('#d6b453');

export const exit65PreviewPosition = (x,z) => ({x:SC9_EXIT_X+z-EXIT65_HANDOFF_Z,z:SC9_Z-x});

export function exit65PreviewClearing() {
  const a=exit65PreviewPosition(55,-1),b=exit65PreviewPosition(-52,220);
  return {minX:a.x,maxX:b.x,minZ:a.z,maxZ:b.z};
}

/** Shared in both scenes. Nothing here narrows an existing drive/return lane. */
export function addExit65Structures(root,{colliders,roadMat}) {
  const bridge = new THREE.Group(); bridge.name='exit65-overpass'; root.add(bridge);
  const z = EXIT65_BRIDGE_Z;
  const span=box(74,.70,9.6,concrete,[16,6.35,z]);span.name='exit65-bridge-span';bridge.add(span);
  bridge.add(box(74,.10,8.8,roadMat,[16,6.75,z]));
  for(const dz of [-4.65,4.65]){
    bridge.add(box(74,.82,.28,concrete,[16,7.08,z+dz]));
    bridge.add(box(74,.24,.30,bearing,[16,6.10,z+dz]));
  }
  for(const x of [-9,41]){
    bridge.add(box(5.6,.54,2.9,bearing,[x,5.86,z]));
    for(const dz of [-2.4,2.4]){
      bridge.add(box(1.04,5.81,1.30,concrete,[x,2.90,z+dz]));
      colliders?.push({minX:x-.52,maxX:x+.52,minZ:z+dz-.65,maxZ:z+dz+.65,maxY:5.81,tag:'exit65-overpass-pier'});
    }
  }
  // The bridge connects to embankments beyond both shoulders, not to the
  // player ramp. The normal handoff and off-ramp retain their own profiles.
  for(const x of [-27,59]){
    const approach=box(12.2,6.63,12,grass,[x,3.24,z]);
    bridge.add(approach);
  }
  const gantry=new THREE.Group();gantry.name='exit65-gantry';root.add(gantry);
  for(const x of [-10.2,15.2])gantry.add(box(.23,6.6,.23,steel,[x,3.3,EXIT65_SIGN_Z]));
  gantry.add(box(25.65,.33,.26,steel,[2.5,6.42,EXIT65_SIGN_Z]));
  const label='I-77 NORTH · EXIT 65 — CHESTER\nROCK HILL 18 MI · CHARLOTTE 42 MI ↑';
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(10.5,2.12),
    readableSignMaterial(label,{bg:'#214e35',width:1024,height:256}));
  sign.name='i77-exit-65-north-gantry';sign.userData.tggSignText=label;
  sign.position.set(1.7,5.35,EXIT65_SIGN_Z-.17);sign.rotation.y=Math.PI;gantry.add(sign);
  for(const [x,dir,z] of [[-10,1,53],[-4,1,144],[34.5,-1,96],[34.5,-1,158]]){
    root.add(box(.18,8.8,.18,steel,[x,4.4,z]),box(3,.15,.18,steel,[x+1.5*dir,8.76,z]),
      box(.7,.11,.32,light,[x+2.74*dir,8.65,z]));
  }
  for(const [label,x,z,yaw] of [['MERGE',2.6,87,Math.PI],['EXIT',21.4,132,0]]){
    const m=readableSignMaterial(label,{bg:'#343a40',fg:'#f0ece2',width:256,height:96});
    const word=new THREE.Mesh(new THREE.PlaneGeometry(2.4,5),m);
    word.name='exit65-pavement-'+label.toLowerCase();word.position.set(x,.094,z);
    word.rotation.set(-Math.PI/2,0,yaw);root.add(word);
  }
  const marker=new THREE.Mesh(new THREE.PlaneGeometry(.70,1.17),
    readableSignMaterial('I-77\nMILE\n65',{bg:'#285a3b',width:192,height:288}));
  marker.name='i77-mile-marker-65';marker.position.set(-2.7,1.32,144);marker.rotation.y=Math.PI;
  root.add(marker,box(.075,1.70,.09,steel,[-2.7,.85,144.03]));
}

export function addJerseyDivider(root,from,to) {
  if(to<=from)return;
  const g=new THREE.Group();g.name='i77-jersey-divider';root.add(g);
  const cross=new THREE.Shape();
  [[-.46,0],[.46,0],[.46,.18],[.24,.48],[.16,.85],[-.16,.85],[-.24,.48],[-.46,.18]].forEach(([x,y],i)=>i?cross.lineTo(x,y):cross.moveTo(x,y));
  cross.closePath();
  const barrier=new THREE.Mesh(new THREE.ExtrudeGeometry(cross,{depth:to-from,bevelEnabled:false}),concrete);
  barrier.position.set(medianX,.08,from);g.add(barrier);
}

export function makeInterstateVehicle(kind,color) {
  if(kind!=='semi'){
    const car=buildChesterNpcVehicle({kind,color,id:'i77-traffic-'+kind});
    car.traverse(node=>{if(node.isMesh)node.userData.dynamic=true;});
    return car;
  }
  const group=new THREE.Group();group.name='i77-traffic-semi';
  const paint=material(color,{roughness:.43,metalness:.28}),panel=material('#d4d7d4',{roughness:.61});
  const tint=material('#263e50',{roughness:.30}), rubber=material('#232628',{roughness:.94});
  group.add(box(2.55,2.64,8.25,panel,[0,2.49,-1.54]),box(2.42,2.1,2.41,paint,[0,1.74,3.87]),
    box(2.24,1.05,1.4,paint,[0,1.20,5.25]),box(2.12,.61,.09,tint,[0,2.34,5.02]),
    box(2.55,.33,11.8,bearing,[0,.64,0]),box(1.33,.49,.1,steel,[0,1.17,5.98]));
  const tyre=new THREE.CylinderGeometry(.49,.49,.34,12).rotateZ(Math.PI/2);
  for(const [i,z] of [4.75,1.45,.15,-3.22,-4.55].entries()){
    for(const side of [-1,1])for(let n=0;n<(i===0?1:2);n++){
      const wheel=new THREE.Mesh(tyre,rubber);wheel.position.set(side*(1.1-n*.34),.49,z);group.add(wheel);
    }
  }
  const red=new THREE.MeshBasicMaterial({color:'#b42414'});
  const front=new THREE.MeshBasicMaterial({color:'#c9bba2'});
  group.userData.interstateSemiLenses={front,red};
  for(const x of [-1.02,1.02])group.add(box(.24,.18,.09,front,[x,1.14,5.99]),box(.22,.19,.09,red,[x,1.25,-5.72]));
  group.traverse(node=>{if(node.isMesh)node.userData.dynamic=true;});
  return group;
}

export function syncInterstateLamps(mesh,{night=false,brake=false}={}){
  if(syncChesterNpcLamps(mesh,{night,brake}))return;
  const lamps=mesh.userData.interstateSemiLenses;
  if(!lamps)return;
  lamps.front.color.set(night?'#fff1cf':'#c9bba2');
  lamps.red.color.set(brake?'#ff544b':night?'#ef3f32':'#912821');
}

function paint(root,from,to,color,width=.14,y=.094){
  const dx=to.x-from.x,dz=to.z-from.z;
  const mark=box(width,.008,Math.hypot(dx,dz),color,[(from.x+to.x)/2,y,(from.z+to.z)/2]);
  mark.rotation.y=Math.atan2(dx,dz);root.add(mark);
}
const p=(x,z)=>({x,z});

// Build the same swept, paved merge shoulder in both coordinate spaces.
const mergeEdge = [[-4.8,77],[-6.1,83],[-6.6,90],[-6.25,97],[-5.28,104],[-3.75,111],[-1.7,117],[.4,121]].map(([x,z])=>p(x,z));
export function addExit65Ramp(root,roadMat,grounds) {
  const xyz=[],uv=[],indices=[];
  for(const [i,left] of mergeEdge.entries()){
    for(const x of [left.x,4.25]){xyz.push(x,.073,left.z);uv.push(x/4,left.z/4);}
    if(i){const k=i*2;indices.push(k-2,k,k-1,k-1,k,k+1);}
    if(i){
      const last=mergeEdge[i-1];
      paint(root,p(last.x+.22,last.z),p(left.x+.22,left.z),white,.16);
      // Conservative ground strips: never claim the outside grass.
      grounds?.push({minX:Math.max(last.x,left.x),maxX:4.25,minZ:last.z,maxZ:left.z,
        top:.073,y:.073,tag:'exit65-swept-ramp'});
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const asphalt=new THREE.Mesh(geometry,roadMat);asphalt.receiveShadow=true;
  asphalt.name='exit65-swept-northbound-merge';root.add(asphalt);
}

// Chester and the through corridor have separate collision spaces. Render
// the same near-end landmark in Chester in the handoff coordinate frame.
// Only the corridor owns collisions and ongoing traffic beyond the handoff.
export function buildExit65Preview(roadMat,{mobile=false}={}) {
  const root=new THREE.Group();root.name='chester-exit65-visible-interchange';
  const anchor=exit65PreviewPosition(0,0);
  const slab=(name,lo,hi,a,b,y=.036)=>{
    const m=box(hi-lo,.06,b-a,roadMat,[(lo+hi)/2,y,(a+b)/2]);m.name=name;root.add(m);
  };
  root.add(box(122,.08,252,grass,[12,-.11,111]));
  slab('exit65-preview-sc9',-5.1,5.1,9,83,.032);
  slab('exit65-preview-ramp-apron',-2.6,13.8,77,118,.034);
  for(const [i,b] of [EXIT65_NORTH,EXIT65_SOUTH].entries()){
    slab(i?'exit65-preview-southbound':'exit65-preview-northbound',b.minX,b.maxX,80,234);
    const [inside,outside]=EXIT65_THROUGH_LANES[i];
    const auxiliary=EXIT65_LANES[i][0];
    for(const x of [(auxiliary+inside)/2,(inside+outside)/2]){
      for(let z=93;z<228;z+=11)paint(root,p(x,z),p(x,z+3.5),white,.16);
    }
    const outer=i?b.maxX-.27:b.minX+.27;
    const inner=i?b.minX+.26:b.maxX-.26;
    paint(root,p(outer,i?82:116),p(outer,234),white);
    paint(root,p(inner,i?151:125),p(inner,234),yellow);
  }
  const tail=CHESTER_SC9_POINTS.at(-1).x-SC9_EXIT_X+EXIT65_HANDOFF_Z;
  paint(root,p(-4.77,tail),p(-4.77,77),white,.16);
  paint(root,p(4.77,tail),p(4.77,59),white,.16);
  paint(root,p(0,tail),p(0,58),yellow,.16);
  addExit65Ramp(root,roadMat);
  // Keep the branch back toward Chester visible across the open median.
  const off=box(7.6,.047,Math.hypot(22.6,102),roadMat,[13.7,.032,99]);
  off.rotation.y=Math.atan2(22.6,102);root.add(off);
  for(const [x,a,b] of [[-8.4,37,79],[8.4,36,61],[-.9,118,232],[32.9,79,232]]){
    root.add(box(.14,.25,b-a,steel,[x,.64,(a+b)/2]));
    for(let z=a;z<=b;z+=11)root.add(box(.1,.75,.1,steel,[x,.36,z]));
  }
  addJerseyDivider(root,140,234);
  addExit65Structures(root,{roadMat});
  const fleet=[
    ['semi','#a84a38',6.6,82,1,18],['suv','#977c52',10.6,133,1,23],['sedan','#48809b',6.6,182,1,21],
    ['semi','#455f77',25.4,127,-1,17],['sedan','#bb9b74',21.4,154,-1,21],['suv','#b99c62',29.4,202,-1,24],
  ].slice(0,mobile?5:6).map(([kind,color,x,z,direction,speed])=>{
    const mesh=makeInterstateVehicle(kind,color);root.add(mesh);mesh.rotation.y=direction===1?0:Math.PI;
    mesh.position.set(x,.076,z);
    return {mesh,z,direction,speed};
  });
  // The batch bakes world matrices. Bake here in corridor-local coordinates
  // and place the assembly afterwards, or static detail is transformed twice.
  batchStaticScene(root,{protectMaterials:[roadMat]});
  // Handoff preview uses the same forest layouts and local lane frame as the
  // loaded interstate. Trees stay behind the approach, pier, and sign shields.
  const shoulderForest=createCorridorForestStream(root,{mobile,start:0,end:240,clearances:[
    {minX:-18,maxX:40,minZ:-12,maxZ:241},
    {minX:-46,maxX:68,minZ:101,maxZ:124},
  ]});
  const forest={
    update(focus){if(Number.isFinite(focus?.x)&&Number.isFinite(focus?.z))
      shoulderForest.update({x:SC9_Z-focus.z,z:focus.x-anchor.x});},
    dispose(){shoulderForest.dispose();},
  };
  root.position.set(anchor.x,0,anchor.z);root.rotation.y=Math.PI/2;
  let active=false;
  return {root,forest,update(delta,{vehicle,player,hour=12}={}){
    const x=(vehicle??player)?.x??-Infinity;
    const near=x>SC9_EXIT_X-235;
    if(!near){active=false;return;}
    if(!active){for(const car of fleet)car.mesh.position.z=car.z;active=true;}
    const night=hour>=18.75||hour<6.75;
    for(const {mesh,direction,speed} of fleet){
      syncInterstateLamps(mesh,{night});
      const z=mesh.position.z+direction*speed*delta;
      mesh.position.z=z>222?85:z<85?222:z;
    }
  }};
}
