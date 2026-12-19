import * as THREE from 'three';
import {box,material,mergeGroupByMaterial,readableSignMaterial} from './meshes.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';
import {addSignedRoadRibbon,exit13Points} from './exit13-i85.js';

// Compressed game approach, not a surveyed alignment. SCDOT traces SC-72
// from J.A. Cochran Bypass onto Saluda Road toward the York County line.
// https://www.scdot.org/content/dam/scdot-legacy/travel/pdf/trafficcounts/2024/CHESTER.pdf#page=2
const line=(...pairs)=>Object.freeze(pairs.map(([x,z])=>Object.freeze({x,z})));
export const SC72_SPINE=line([874,36],[874,22],[874,1],[876,-18],[883,-40],[893,-62],
  [900,-83],[902,-106],[905,-120],[908,-132]);
export const SC72_TURN=line([908,-132],[913,-147],[923,-154],[933,-153],[940,-146],
  [941,-133],[937,-122],[929,-117],[919,-115],[910,-110],[904,-102],[901,-92],[900,-83]);
export const SC72_LIMITS=Object.freeze({minX:858,maxX:965,minZ:-177,maxZ:30});
export const SC72_LABEL='SC-72 · Saluda Road';
export const SC72_TURN_LABEL='Saluda Road local turnaround';

export function buildChesterSc72(roadMat,{mobile=false}={}){
  const root=new THREE.Group(),batch=new THREE.Group(),roads=[],grounds=[],colliders=[],buildings=[];
  root.name='chester-sc72-saluda-approach';
  const grass=material('#586746',{map:chesterFinish('grass'),roughness:1});
  const siding=material('#bba788',{map:chesterFinish('clapboard'),roughness:.94});
  const poles=material('#74614b'),steel=material('#858986',{metalness:.28});
  const roof=material('#424743'),glass=material('#4b6869',{roughness:.4});
  const paint=new THREE.MeshBasicMaterial({color:'#d8ae55',toneMapped:false,side:THREE.DoubleSide});
  function part(name,x,y,z,w,h,d,mat){
    const m=box(w,h,d,mat,[x,y,z]);m.name=name;
    if(mat.map)projectChesterUV(m.geometry,mat===grass?5:2);
    batch.add(m);
  }
  function sign(name,text,x,z,yaw){
    part(name+'-post',x,1.29,z,.13,2.58,.13,steel);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(5.9,1.2),readableSignMaterial(text,{bg:'#19523c',width:768,height:192}));
    m.name=name;m.position.set(x,2.61,z);m.rotation.y=yaw;m.userData.tggSignText=text;root.add(m);
    colliders.push({minX:x-.085,maxX:x+.085,minZ:z-.085,maxZ:z+.085,maxY:2.62,tag:name});
  }
  const b=SC72_LIMITS;
  part('sc72-verge',(b.minX+b.maxX)/2,-.07,(b.minZ+b.maxZ)/2,b.maxX-b.minX,.12,b.maxZ-b.minZ,grass);
  grounds.push({...b,top:-.01,y:-.01,tag:'sc72-verge'});
  addSignedRoadRibbon(root,roads,grounds,roadMat,{path:SC72_SPINE,width:9.5,label:SC72_LABEL,skipStart:15,skipEnd:12});
  const turn=new THREE.Group(),first=grounds.length;
  addSignedRoadRibbon(turn,roads,grounds,roadMat,{path:SC72_TURN,width:8.8,label:SC72_TURN_LABEL,skipStart:6,skipEnd:9});
  turn.position.y=.004;root.add(turn);
  for(let i=first;i<grounds.length;i++){grounds[i].y+=.004;grounds[i].top+=.004;}
  // Paint the straight shared two-way approach, leaving junctions unmarked.
  const p=exit13Points(SC72_SPINE,1).filter(q=>q.z<18&&q.z>-97),pos=[],indices=[];
  for(const side of [-.13,.13]){
    const base=pos.length/3;
    for(let i=0;i<p.length;i++){
      const a=p[Math.max(0,i-1)],k=p[i],z=p[Math.min(p.length-1,i+1)];
      const dx=z.x-a.x,dz=z.z-a.z,n=Math.hypot(dx,dz);
      for(const e of [-.05,.05])pos.push(k.x-dz*(side+e)/n,.106,k.z+dx*(side+e)/n);
      if(i){const f=base+(i-1)*2;indices.push(f,f+1,f+2,f+1,f+3,f+2);}
    }
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geom.setIndex(indices);
  const lines=new THREE.Mesh(geom,paint);lines.name='saluda-road-double-yellow';root.add(lines);

  sign('sc72-saluda-welcome','SC 72 NORTH\nSALUDA ROAD · ROCK HILL',881.0,20,0);
  sign('sc72-saluda-turn','SALUDA ROAD\nLOCAL TURNAROUND',915,-129,0);
  sign('sc72-saluda-return','SC 72 SOUTH\nCOCHRAN BYPASS',866,-6,Math.PI);
  for(const [x,z] of [[911,-46],[927,-82]]){
    part('saluda-farmhouse',x,1.65,z,11.5,3.05,7.8,siding);
    const g=new THREE.CylinderGeometry(4.9,4.9,12.2,3);g.rotateZ(Math.PI/2);g.rotateX(Math.PI/6);
    const m=new THREE.Mesh(g,roof);m.position.set(x,3.04,z);m.scale.y=.43;batch.add(m);
    for(const dx of [-3,3])part('saluda-house-window',x+dx,1.88,z+3.93,1.59,1.21,.06,glass);
    part('saluda-house-door',x,1.29,z+3.943,1.12,2.19,.06,roof);
    colliders.push({minX:x-5.75,maxX:x+5.75,minZ:z-3.9,maxZ:z+3.9,maxY:4.4,tag:'sc72-farmhouse'});
    buildings.push({x,z,w:11.5,d:7.8,label:'Saluda Road rural house'});
  }
  for(const [x,z] of [[864,-12],[868,-34],[875,-56],[885,-78],[890,-100],[896,-121]]){
    part('saluda-utility-pole',x,3.8,z,.2,7.6,.2,poles);
    part('saluda-utility-arm',x,7.03,z,2.26,.12,.16,poles);
    colliders.push({minX:x-.13,maxX:x+.13,minZ:z-.13,maxZ:z+.13,maxY:7.6,tag:'sc72-utility'});
  }
  const samples=[...exit13Points(SC72_SPINE,1.7),...exit13Points(SC72_TURN,1.7)];
  const trees=[];
  for(let i=0;i<(mobile?67:122);i++){
    const x=858+((i*.618+.22)%1)*102,z=-169+((i*.414+.12)%1)*175;
    if(samples.some(q=>Math.hypot(q.x-x,q.z-z)<10)||
       colliders.some(q=>x>=q.minX-2.7&&x<=q.maxX+2.7&&z>=q.minZ-2.7&&z<=q.maxZ+2.7))continue;
    trees.push({x,z,h:5.8+(i%8)*.61});
  }
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.17,.25,1,6),poles,trees.length);
  const canopy=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,7),material('#3a563f'),trees.length);
  const matrix=new THREE.Matrix4();
  trees.forEach(({x,z,h},i)=>{
    trunk.setMatrixAt(i,matrix.makeScale(1,h*.74,1).setPosition(x,h*.37,z));
    canopy.setMatrixAt(i,matrix.makeScale(1.65,h*.82,1.6).setPosition(x,h*.69,z));
  });
  trunk.computeBoundingSphere();canopy.computeBoundingSphere();
  mergeGroupByMaterial(batch);root.add(batch,trunk,canopy);
  return {root,roads,grounds,colliders,buildings,clearings:[b]};
}
