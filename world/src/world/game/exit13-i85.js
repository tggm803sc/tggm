import * as THREE from 'three';
import {box,material,readableSignMaterial} from './meshes.js';
import {makeInterstateVehicle} from './exit65-interchange.js';
import {EXIT13_CORRIDOR_OUT,EXIT13_CORRIDOR_IN,I85_WEST,I85_EAST,I85_TURN} from '../data/exit13-i85.js';

export function exit13Points(path,step=1.3) {
  const curve=new THREE.CatmullRomCurve3(path.map(({x,z})=>new THREE.Vector3(x,0,z)),false,'centripetal');
  return curve.getSpacedPoints(Math.ceil(curve.getLength()/step));
}
const grass='#49583e', concrete='#96958a';
function ribbon(group,points,offset,width,y,mat,label) {
  const pos=[],uv=[],idx=[];let station=0;
  points.forEach((p,i)=>{
    if(i)station+=p.distanceTo(points[i-1]);
    const a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)];
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
    for(const side of [-1,1]){
      const d=offset+side*width/2;
      pos.push(p.x-d*dz/len,y,p.z+d*dx/len);
      uv.push(d/6,station/6);
    }
    if(i<points.length-1){const k=i*2;idx.push(k,k+1,k+2,k+2,k+1,k+3);}
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,mat);mesh.name=label;mesh.receiveShadow=true;group.add(mesh);
}
export function addSignedRoadRibbon(group,roads,grounds,asphalt,{path,width,label,lanes=1,skipStart=0,skipEnd=0}) {
  const p=exit13Points(path),y=.092;
  const white=new THREE.MeshBasicMaterial({color:'#e8e4d2'}),yellow=new THREE.MeshBasicMaterial({color:'#dbb456'});
  ribbon(group,p,0,width,y,asphalt,label);
  const end=p.length-skipEnd;
  const paint=p.slice(skipStart,end);
  for(const side of [-1,1])ribbon(group,paint,side*(width/2-.26),.12,y+.009,side<0&&lanes===2?yellow:white,label+' edge');
  if(lanes===2)for(let i=8;i<end-10;i+=12)ribbon(group,p.slice(i,i+5),0,.13,y+.01,white,label+' divider');
  for(let i=0;i<p.length-1;i++){
    const a=p[i],b=p[i+1],h=width/2;
    grounds.push({minX:a.x-h,maxX:a.x+h,minZ:a.z-h,maxZ:a.z+h,y,top:y,tag:label});
    if(i%4===0){const q=p[Math.min(i+4,p.length-1)];roads.push({from:{x:a.x,z:a.z},to:{x:q.x,z:q.z},width,label});}
  }
  const last=p.at(-1),h=width/2;
  grounds.push({minX:last.x-h,maxX:last.x+h,minZ:last.z-h,maxZ:last.z+h,y,top:y,tag:label});
}
function sign(group,label,x,z,heading,metal) {
  group.add(box(.15,3.5,.15,metal,[x,1.75,z]));
  const panel=box(7,1.8,.13,readableSignMaterial(label,{bg:'#1b5437'}),[x,3.75,z]);
  panel.rotation.y=heading;panel.name='i85-direction-sign';panel.userData.tggSignText=label;group.add(panel);
}
export function addExit13Mouths(root,{roadMat,grounds}) {
  const rootPart=new THREE.Group(),roads=[];rootPart.name='exit13-i85-approaches';root.add(rootPart);
  const steel=material('#6f7a7e');
  addSignedRoadRibbon(rootPart,roads,grounds,roadMat,{path:EXIT13_CORRIDOR_OUT,width:7.6,label:'Exit 13 · I-85 South',skipStart:8});
  addSignedRoadRibbon(rootPart,roads,grounds,roadMat,{path:EXIT13_CORRIDOR_IN,width:7.6,label:'Exit 38 · I-77 South',skipEnd:13});
  sign(rootPart,'EXIT 13\nI-85 SOUTH · GASTONIA',-6.8,846,Math.PI,steel);
  sign(rootPart,'I-77 SOUTH\nROCK HILL',57,887,Math.PI/2,steel);
  return roads;
}
export function buildI85Exit13({settings={}}={}) {
  const root=new THREE.Group(),roads=[],grounds=[],colliders=[],traffic=[];
  root.name='i85-exit13';
  const asphalt=material('#34383d',{roughness:.94}),steel=material('#667078',{metalness:.35}),cement=material(concrete);
  root.add(box(305,.2,155,material(grass),[-96,-.11,1]));
  grounds.push({minX:-248,maxX:56,minZ:-75,maxZ:76,y:0,top:0,tag:'i85-verge'});
  for(const [path,width,label,lanes] of [[I85_WEST,11,'I-85 South · Gastonia',2],[I85_EAST,11,'I-85 North · Charlotte',2],[I85_TURN,7,'Local turnaround',1]]){
    addSignedRoadRibbon(root,roads,grounds,asphalt,{path,width,label,lanes});
  }
  root.add(box(229,1.02,.75,cement,[-91,.51,2]));
  colliders.push({minX:-205.5,maxX:23.5,minZ:1.625,maxZ:2.375,maxY:1.02,tag:'i85-median'});
  for(const z of [-16.2,20.2]){
    root.add(box(229,.28,.18,steel,[-91,.68,z]));
    colliders.push({minX:-205.5,maxX:23.5,minZ:z-.1,maxZ:z+.1,maxY:.92,tag:'i85-outer-rail'});
    const railPosts=new THREE.InstancedMesh(new THREE.BoxGeometry(.11,.68,.11),steel,20);
    for(let i=0;i<20;i++)railPosts.setMatrixAt(i,new THREE.Matrix4().makeTranslation(-203+i*11.8,.34,z));
    railPosts.computeBoundingSphere();root.add(railPosts);
  }
  // I-77 passes above the I-85 carriageways. Keep the center span open and
  // place its support bents in the verges, never in a playable lane.
  root.add(box(20,1.05,87,cement,[-28,6.25,2]));
  root.add(box(19,.17,87,asphalt,[-28,6.84,2]));
  for(const x of [-37.5,-18.5])root.add(box(.45,.7,87,cement,[x,7.15,2]));
  for(const z of [-26,30])for(const x of [-34,-22]){
    root.add(box(1.5,5.85,1.5,cement,[x,2.925,z]));
    colliders.push({minX:x-.75,maxX:x+.75,minZ:z-.75,maxZ:z+.75,maxY:5.85,tag:'i77-overpass-pier'});
  }
  sign(root,'I-85 SOUTH\nGASTONIA',8,23,Math.PI/2,steel);
  sign(root,'EXIT 38\nI-77 SOUTH · ROCK HILL',-3,-20,-Math.PI/2,steel);
  sign(root,'LOCAL TURNAROUND\nI-85 NORTH',-208,22,Math.PI/2,steel);
  const trees=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,6),material('#314a33'),settings.mobile?34:68);
  for(let i=0;i<trees.count;i++){
    const x=-243+(i*31%289), z=(i%2?1:-1)*(31+(i*17%44));
    const height=4+(i%5);
    if(Math.abs(x+28)<14){trees.setMatrixAt(i,new THREE.Matrix4().makeScale(0,0,0));continue;}
    trees.setMatrixAt(i,new THREE.Matrix4().makeScale(1.5,height,1.5).setPosition(x,height*.5,z));
  }
  trees.computeBoundingSphere();root.add(trees);
  for(const [kind,color,x,z,d] of [
    ['semi','#d6cbb6',-67,10.45,-1],['suv','#395a6c',14,10.45,-1],['sedan','#874346',-172,-6.55,1],
  ]){
    const mesh=makeInterstateVehicle(kind,color);mesh.rotation.y=d*Math.PI/2;root.add(mesh);
    const l=kind==='semi'?4.2:2.45;
    traffic.push({mesh,x,z,d,l,collider:{minX:x-l,maxX:x+l,minZ:z-1.08,maxZ:z+1.08,maxY:kind==='semi'?3.85:1.7,tag:'traffic'}});
  }
  const position=(car)=>{
    car.mesh.position.set(car.x,.095,car.z);car.collider.minX=car.x-car.l;car.collider.maxX=car.x+car.l;
  };
  traffic.forEach(car=>{position(car);colliders.push(car.collider);});
  return {root,roads:[asphalt],grounds,colliders,npcs:[],spawn:{x:23,z:18,heading:-Math.PI/2},
    vanSpawn:{x:27,z:15.35,heading:-Math.PI/2},bounds:{minX:-245,maxX:32,minZ:-48,maxZ:50},
    map:{roads,buildings:[]},
    update(dt,{vehicle}={}){
      for(const car of traffic){
        const gap=vehicle?(vehicle.x-car.x)*car.d:Infinity;
        const sameLane=vehicle&&Math.abs(vehicle.z-car.z)<2.55;
        const ahead=traffic.filter(other=>other!==car&&other.d===car.d)
          .map(other=>(other.x-car.x)*car.d-other.l-car.l).filter(gap=>gap>0);
        const safe=Math.min(sameLane&&gap>=0?Math.max(0,gap-car.l-4):Infinity,...ahead.map(gap=>Math.max(0,gap-4)));
        car.x+=car.d*Math.min(18*dt,safe);
        const wrap=car.d>0?-196:30;
        if((car.d>0?car.x>32:car.x< -205)
           &&(!vehicle||Math.hypot(vehicle.x-wrap,vehicle.z-car.z)>19)
           &&!traffic.some(other=>other!==car&&other.d===car.d&&Math.abs(other.x-wrap)<22))car.x=wrap;
        position(car);
      }
    }};
}
