import {mountOldRichburgRoad} from './old-richburg-road.js';
import {mountGreatFallsSc97} from './great-falls-sc97.js';
import * as THREE from 'three';
import {box,material,readableSignMaterial} from './meshes.js';
import {makeInterstateVehicle} from './exit65-interchange.js';
import {addSignedRoadRibbon} from './exit13-i85.js';
import {SOUTHERN_MOUTH,SOUTHERN_I77_SB,SOUTHERN_I77_NB,SOUTHERN_TURN,SOUTHERN_EXITS} from '../data/i77-southern.js';

function sign(root,text,x,z,heading,steel) {
  root.add(box(.19,4.3,.19,steel,[x,2.15,z]));
  const board=box(8.2,1.9,.12,readableSignMaterial(text,{bg:'#184a32'}),[x,4.35,z]);
  board.rotation.y=heading;board.userData.tggSignText=text;board.name='i77-south-direction';root.add(board);
}
function paved(root,grounds,mat,x,z,w,d,tag) {
  const y=.091;const m=box(w,.12,d,mat,[x,y-.06,z]);m.receiveShadow=true;m.name=tag;root.add(m);
  grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top:y,y,tag});
}
export function mountSouthernMouth(root,{roadMat,grounds}) {
  const roads=[];
  addSignedRoadRibbon(root,roads,grounds,roadMat,{path:SOUTHERN_MOUTH,width:7.4,label:'I-77 South · Exit 62 / Exit 55',skipStart:12});
  sign(root,'I-77 SOUTH\nS-56 · SC-97',34.2,91,0,material('#707476'));
  return roads;
}
export function buildSouthernI77({settings={}}={}) {
  const root=new THREE.Group(),roads=[],grounds=[],colliders=[],traffic=[];
  root.name='south-carolina-i77-great-falls';
  const asphalt=material('#383c3f',{roughness:.95}), steel=material('#71797a',{metalness:.31}), concrete=material('#aaa99a');
  const white=new THREE.MeshBasicMaterial({color:'#e7e4cf'}), yellow=new THREE.MeshBasicMaterial({color:'#ddb45c'});
  root.add(box(248,.15,492,material('#46583b'),[40,-.09,210]));
  grounds.push({minX:-84,maxX:164,minZ:-36,maxZ:456,top:0,y:0,tag:'piedmont-verge'});
  for(const [x,path,label] of [[28,SOUTHERN_I77_SB,'I-77 South · Great Falls'],[5,SOUTHERN_I77_NB,'I-77 North · Chester']]){
    paved(root,grounds,asphalt,x,223,13.5,402,label);
    roads.push({from:path[0],to:path.at(-1),width:13.5,label});
    root.add(box(.12,.012,399,x===28?white:yellow,[x-6.28,.103,223]));
    root.add(box(.12,.012,399,x===28?yellow:white,[x+6.28,.103,223]));
    const dash=new THREE.InstancedMesh(new THREE.BoxGeometry(.13,.013,5),white,56);
    for(let k=0;k<56;k++)dash.setMatrixAt(k,new THREE.Matrix4().makeTranslation(x+(k%2?1:-1)*2.2,.105,29+Math.floor(k/2)*14));
    dash.computeBoundingSphere();root.add(dash);
  }
  // Preserve the local turn and add a straight signed continuation on both lanes.
  for(const x of [5,28]){
    paved(root,grounds,asphalt,x,-.5,13.5,47,'columbia-connector-deck');
    roads.push({from:{x,z:23},to:{x,z:-24},width:13.5,label:x===28?'I-77 South / Columbia':'I-77 North / Chester'});
    for(const dx of [-6.28,6.28])root.add(box(.12,.012,46,dx<0?white:yellow,[x+dx,.103,-.5]));
  }
  sign(root,'I-77 SOUTH\nCOLUMBIA CONTINUE',38,17,0,steel);
  // Short signed local turnaround rather than allowing a U-turn across the median.
  addSignedRoadRibbon(root,roads,grounds,asphalt,{path:SOUTHERN_TURN,width:8.3,label:'Great Falls local return'});
  sign(root,'LOCAL RETURN\nI-77 NORTH · CHESTER',35,26,0,steel);
  root.add(box(1.05,1.06,385,concrete,[16.5,.53,230]));
  colliders.push({minX:15.97,maxX:17.03,minZ:37.5,maxZ:422.5,maxY:1.06,tag:'south-i77-jersey'});
  root.add(box(.16,.24,393,steel,[-2.65,.65,219.5]));
  colliders.push({minX:-2.74,maxX:-2.56,minZ:23,maxZ:416,maxY:.87,tag:'south-i77-west-rail'});
  for(const [lo,hi] of [[23,38],[174,198],[329,416]]){
    root.add(box(.16,.24,hi-lo,steel,[35.3,.65,(hi+lo)/2]));
    colliders.push({minX:35.22,maxX:35.38,minZ:lo,maxZ:hi,maxY:.87,tag:'south-i77-east-rail'});
  }
  for(const e of SOUTHERN_EXITS){
    for(const [path,label,width] of [[e.leave,e.label,7.8],[e.local,e.name+' local loop',8.2],[e.rejoin,e.name+' · I-77 South',7.8]])
      addSignedRoadRibbon(root,roads,grounds,asphalt,{path,width,label,skipStart:4,skipEnd:4});
    sign(root,'EXIT '+e.number+'\n'+e.name,38,e.z+62,0,steel);
    sign(root,e.name+'\nI-77 SOUTH RETURN',102,e.local.at(-1).z-11,-Math.PI/2,steel);
    const yardMat=material(e.number===55?'#b0a185':'#a9ada0');
    const z=e.z-12;
    const building=box(17,4.7,10,yardMat,[83,2.35,z]);building.name='exit-'+e.number+'-roadside';
    root.add(building,box(18,.6,11,material('#433a32'),[83,5,z]));
    colliders.push({minX:74.5,maxX:91.5,minZ:z-5,maxZ:z+5,maxY:5.3,tag:'southern-roadside'});
  }
  const greatFalls=mountGreatFallsSc97(root,{roads,grounds,colliders,asphalt,mobile:settings.mobile||settings.detail==='low'});
  const richburg=mountOldRichburgRoad(root,{roads,grounds,colliders,asphalt,mobile:settings.mobile||settings.detail==='low'});
  sign(root,'I-77 NORTH\nEXIT 65 · CHESTER / SC-9',-6,375,Math.PI,steel);
  const treeCount=settings.mobile?52:92,trees=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,7),material('#35513b'),treeCount);
  for(let i=0;i<treeCount;i++){
    const z=10+i*37%420,h=5+i%6;
    // The original east-verge trees must not follow the extended road onto its deck.
    const x=i%2?-26-(i*17%51):142+(i*13%18);
    if(i%2===0&&((z>=72&&z<=132)||(z>=241&&z<=282))){
      trees.setMatrixAt(i,new THREE.Matrix4().makeScale(0,0,0));continue;
    }
    trees.setMatrixAt(i,new THREE.Matrix4().makeScale(1.8,h,1.8).setPosition(x,h/2,z));
  }
  trees.computeBoundingSphere();root.add(trees);
  for(const [kind,color,x,z,dir] of [
    ['semi','#c9bd9f',23.5,358,-1],['suv','#59808a',32.2,294,-1],
    ['sedan','#8d514c',.65,83,1],['semi','#cbc5a7',9.35,211,1],
  ]){
    const mesh=makeInterstateVehicle(kind,color),length=kind==='semi'?4.35:2.4;
    const box={minX:x-1.1,maxX:x+1.1,minZ:z-length,maxZ:z+length,maxY:kind==='semi'?3.85:1.8,tag:'traffic'};
    traffic.push({mesh,x,z,dir,length,box});colliders.push(box);mesh.rotation.y=dir>0?0:Math.PI;root.add(mesh);
  }
  const sync=car=>{car.mesh.position.set(car.x,.095,car.z);car.box.minZ=car.z-car.length;car.box.maxZ=car.z+car.length;};
  traffic.forEach(sync);
  return {root,roads:[asphalt],grounds,colliders,npcs:[],spawn:{x:28,z:410,heading:Math.PI},
    vanSpawn:{x:28,z:414,heading:Math.PI},bounds:{minX:-78,maxX:272,minZ:-22,maxZ:419},map:{roads,buildings:[greatFalls.building,richburg.building],
      markers:[...SOUTHERN_EXITS.map(e=>({x:106,z:e.z,label:e.label,kind:'nav',color:'#7cf6c9'})),greatFalls.marker,richburg.marker]},
    update(delta,{vehicle}={}){
      for(const car of traffic){
        const gap=vehicle&&(vehicle.z-car.z)*car.dir;
        const inLane=vehicle&&Math.abs(vehicle.x-car.x)<2.52;
        const safe=inLane&&gap>=0?Math.max(0,gap-car.length-4):Infinity;
        car.z+=car.dir*Math.min(20*delta,safe);
        const wrap=car.dir>0?30:403;
        if((car.dir>0?car.z>407:car.z<27)&&(!vehicle||Math.hypot(vehicle.x-car.x,vehicle.z-wrap)>22))car.z=wrap;
        sync(car);
      }
    }};
}
