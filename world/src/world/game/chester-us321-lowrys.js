import * as THREE from 'three';
import {box,material,readableSignMaterial} from './meshes.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';
import {addSignedRoadRibbon,exit13Points} from './exit13-i85.js';

// Compressed original approach from Chester out toward Lowrys, not a survey.
// Route names and terrain orientation: SCDOT Lowrys City map and Chester counts.
const line=(...pairs)=>Object.freeze(pairs.map(([x,z])=>Object.freeze({x,z})));
export const LOWRYS_SPINE=line([-84.01,-332.68],[-73,-351],[-58,-377],[-53,-411],
  [-48,-449],[-33,-491],[-18,-530],[-12,-560]);
export const LOWRYS_TURN=line([-12,-560],[-10,-575],[-3,-586],[10,-589],
  [23,-584],[29,-573],[27,-560],[17,-550],[3,-542],[-9,-534],[-19,-524],[-27,-511]);
export const LOWRYS_SCOPE=Object.freeze({minX:-116,maxX:62,minZ:-612,maxZ:-341});
const asphaltName='US-321 · Lowrys Highway';
const turnName='Lowrys local turnaround';
const white=new THREE.MeshBasicMaterial({color:'#ece5c9'});
const yellow=new THREE.MeshBasicMaterial({color:'#d6a443'});
const grass=material('#667651',{map:chesterFinish('grass'),roughness:1});
const foliage=material('#40583c'),trunk=material('#564330');
const cladding=material('#bba891',{map:chesterFinish('clapboard'),roughness:.92});
const roof=material('#57453e'),steel=material('#787d78');

function offset(points,i,distance){
  const a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)],p=points[i];
  const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;
  return {x:p.x-dz/n*distance,z:p.z+dx/n*distance};
}
export function lowrysDriveLane(path,distance){
  const points=exit13Points(path,1.1);
  return points.map((_,i)=>offset(points,i,distance));
}
function paintCenter(group,points){
  const p=[],idx=[];
  for(const side of [-1,1]){
    const start=p.length/3;
    for(let i=0;i<points.length;i++){
      const a=offset(points,i,side*.14-.05),b=offset(points,i,side*.14+.05);
      p.push(a.x,.104,a.z,b.x,.104,b.z);
      if(i){const k=start+(i-1)*2;idx.push(k,k+1,k+2,k+2,k+1,k+3);}
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setIndex(idx);const m=new THREE.Mesh(g,yellow);m.name='us321-double-yellow';group.add(m);
}

export function buildLowrysApproach(roadMat,{mobile=false}={}){
  const root=new THREE.Group();root.name='chester-us321-lowrys-approach';
  const roads=[],grounds=[],colliders=[],buildings=[];
  addSignedRoadRibbon(root,roads,grounds,roadMat,{path:LOWRYS_SPINE,width:9.4,label:asphaltName,skipStart:9,skipEnd:5});
  addSignedRoadRibbon(root,roads,grounds,roadMat,{path:LOWRYS_TURN,width:8.6,label:turnName,skipStart:4,skipEnd:9});
  paintCenter(root,exit13Points(LOWRYS_SPINE,1.3).slice(9,-6));
  const {minX,maxX,minZ,maxZ}=LOWRYS_SCOPE;
  const turf=box(maxX-minX,.12,maxZ-maxZ,grass,[(minX+maxX)/2,-.072,(minZ+maxZ)/2]);
  turf.name='lowrys-graded-rural-ground';projectChesterUV(turf.geometry,5.8);root.add(turf);
  grounds.push({minX,maxX,minZ,maxZ,top:-.012,y:-.012,tag:'lowrys-verge'});
  // Use a rear face only where shoulder clearance keeps both sign and post clear.
  const sign=(name,copy,x,z,yaw)=>{
    root.add(box(.14,3.02,.17,steel,[x,1.52,z]));
    const b=box(6.5,1.55,.12,readableSignMaterial(copy,{bg:'#1b5034'}),[x,3.18,z]);
    b.rotation.y=yaw;b.name=name;b.userData.tggSignText=copy;root.add(b);
    colliders.push({minX:x-.12,maxX:x+.12,minZ:z-.12,maxZ:z+.12,minY:0,maxY:3.08,tag:name});
  };
  sign('us321-northbound-sign','US 321 NORTH\nLOWRYS · YORK',-87,-353,0);
  sign('lowrys-turnaround-sign','LOWRYS\nLOCAL TURNAROUND',-22,-549,0);
  sign('us321-southbound-sign','US 321 SOUTH\nCHESTER',-28,-479,Math.PI);
  const house=(x,z)=>{
    const m=box(11,3.2,7.5,cladding,[x,1.6,z]);projectChesterUV(m.geometry,1.8);root.add(m);
    const g=new THREE.CylinderGeometry(4.9,4.9,11.7,3);g.rotateZ(Math.PI/2);g.rotateX(Math.PI/6);
    const r=new THREE.Mesh(g,roof);r.position.set(x,3.03,z);r.scale.y=.42;root.add(r);
    for(const dx of [-3.2,3.2])root.add(box(1.3,1.2,.06,white,[x+dx,1.9,z+3.78]));
    colliders.push({minX:x-5.5,maxX:x+5.5,minZ:z-3.75,maxZ:z+3.75,minY:0,maxY:4.5,tag:'lowrys-rural-house'});
    buildings.push({x,z,w:11,d:7.5,label:'Rural house · US-321'});
  };
  house(-90,-413);house(12,-477);
  const points=[...exit13Points(LOWRYS_SPINE,2),...exit13Points(LOWRYS_TURN,2)];
  const trees=[];
  for(let i=0;i<(mobile?68:144);i++){
    const x=-112+(((i+5)*0.61803398875)%1)*166,z=-605+(((i+17)*.41421356237)%1)*249;
    if(points.some(p=>Math.hypot(x-p.x,z-p.z)<12)||colliders.some(b=>x>=b.minX-4&&x<=b.maxX+4&&z>=b.minZ-4&&z<=b.maxZ+4))continue;
    trees.push({x,z,h:5.4+(i%7)*.6,angle:(i%12)*Math.PI/6});
  }
  const stem=new THREE.InstancedMesh(new THREE.CylinderGeometry(.17,.25,1,5),trunk,trees.length);
  const crown=new THREE.InstancedMesh(new THREE.ConeGeometry(1.9,1,6),foliage,trees.length*2);
  stem.name='lowrys-instanced-pine-trunks';crown.name='lowrys-instanced-pine-canopy';
  const p=new THREE.Object3D();
  function instance(mesh,i,x,y,z,w,h,d,angle){p.position.set(x,y,z);p.rotation.set(0,angle,0);p.scale.set(w,h,d);p.updateMatrix();mesh.setMatrixAt(i,p.matrix);}
  trees.forEach(({x,z,h,angle},i)=>{
    instance(stem,i,x,h*.34,z,1,h*.68,1,angle);
    instance(crown,i*2,x,h*.63,z,1,h*.59,1,angle);
    instance(crown,i*2+1,x,h*.84,z,.72,h*.49,.72,angle+.5);
  });
  stem.computeBoundingSphere();crown.computeBoundingSphere();root.add(stem,crown);
  return {root,grounds,roads,buildings,colliders,clearings:[LOWRYS_SCOPE]};
}
