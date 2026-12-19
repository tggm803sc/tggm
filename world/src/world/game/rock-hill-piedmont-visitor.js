import * as THREE from 'three';
import {box, material, mergeGroupByMaterial, readableSignMaterial} from './meshes.js';
import {chesterFinish, projectChesterUV} from './chester-residential-materials.js';

// Address reference: https://www.piedmontmedicalnetwork.com/locations/detail/piedmont-medical-center
// Original game-scale shell and pedestrian connection; not a survey, floor
// plan or representation of the real hospital's clinical operations.
export const ROCK_HILL_PIEDMONT_VISITOR=Object.freeze({
  id:'rock-hill-piedmont-visitor',label:'Piedmont Medical Center',
  x:-158,z:617.25,w:21.4,d:13.1,
  entry:Object.freeze({x:-158,z:623.8}),
  approach:Object.freeze({x:-131,z:630.8}),
  walkTurn:Object.freeze({x:-158,z:630.8}),
  visitor:Object.freeze({x:-158,z:615.9}),
});

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});

export function buildRockHillPiedmontVisitor({mobile=false}={}){
  const site=ROCK_HILL_PIEDMONT_VISITOR,{id,x,z,w,d}=site,face=site.entry.z;
  const root=new THREE.Group(),batch=new THREE.Group(),grounds=[],colliders=[];
  root.name=id;
  const brick=material('#b3816d',{map:chesterFinish('brick'),roughness:.91});
  const limestone=material('#e1d7be',{map:chesterFinish('limestone'),roughness:.88});
  const paver=material('#c9c4b8',{map:chesterFinish('concrete'),roughness:.96});
  const teal=material('#2c565d',{roughness:.68});
  const glass=material('#879fa3',{roughness:.31,metalness:.28});
  const tile=material('#c5c9bb',{roughness:.76});
  const wood=material('#996f50',{roughness:.84});
  const green=material('#476e56',{roughness:.94});
  const light=material('#ffedc9',{emissive:'#f9cc83',emissiveIntensity:.62});
  function part(n,X,Y,Z,W,H,D,m){
    const mesh=box(W,H,D,m,[X,Y,Z]);mesh.name=id+'-'+n;
    if(m.map)projectChesterUV(mesh.geometry,2.4);
    batch.add(mesh);
  }
  function solid(n,X,Y,Z,W,H,D,m){
    part(n,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:id+'-'+n});
  }
  function floor(n,X,Z,W,D,top,m){
    part(n,X,top-.037,Z,W,.074,D,m);
    grounds.push({...rect(X,Z,W,D),y:top,top,tag:id+'-'+n});
  }
  function sign(n,label,X,Y,Z,W,H,yaw=0){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(W,H),readableSignMaterial(label,{
      bg:'#23484f',fg:'#fff5db',width:768,height:192}));
    mesh.name=id+'-'+n;mesh.position.set(X,Y,Z);mesh.rotation.y=yaw;mesh.userData.tggSignText=label;root.add(mesh);
  }

  floor('old-town-link',-144.58,630.8,27.45,2.65,.115,paver);
  floor('entry-walk',x,628.3,3.2,5.6,.117,paver);
  floor('covered-entry',x,625.05,13.7,3.1,.119,limestone);
  floor('visitor-lobby',x,z,w,d,.137,tile);
  for(let i=0;i<9;i++)part('tile-joint',x,.139,z-5.6+i*1.4,w-.45,.004,.024,limestone);
  for(let i=0;i<10;i++)part('tile-joint',x-9.0+i*2,.139,z,.024,.004,d-.4,limestone);

  solid('rear-wall',x,2.65,z-d/2,w,5.03,.32,brick);
  for(const s of [-1,1]){
    const X=x+s*6.36;
    solid('side-wall',x+s*(w/2-.17),2.65,z,.32,5.03,d,brick);
    solid('front-knee-wall',X,.51,face,8.66,.79,.31,limestone);
    solid('front-glass',X,1.98,face,8.66,2.18,.22,glass);
    solid('front-upper-wall',X,4.12,face,8.66,2.11,.34,brick);
    for(let i=0;i<5;i++)part('mullion',x+s*(2.12+i*2.11),1.98,face+.18,.13,2.2,.29,teal);
    solid('canopy-column',x+s*4.20,1.70,face+1.85,.31,3.16,.36,limestone);
    part('canopy-light',x+s*2.48,3.28,face+1.47,1.34,.08,.29,light);
    part('entry-frame',x+s*2.05,1.62,face+.08,.18,2.95,.34,teal);
    solid('entry-planter',x+s*6.05,.37,face+2.03,1.86,.47,.73,limestone);
    part('entry-greenery',x+s*6.05,.72,face+2.03,1.67,.27,.60,green);
    solid('waiting-bench',x+s*7.37,.43,619.84,2.81,.58,.77,wood);
    part('bench-cushion',x+s*7.37,.76,619.84,2.83,.12,.78,teal);
    for(let i=0;i<(mobile?2:4);i++)part('lobby-luminaire',x+s*4.93,4.91,611.92+i*2.70,1.9,.09,.38,light);
  }
  part('flat-roof',x,5.26,z,w+.37,.32,d+.45,teal);
  part('front-coping',x,5.05,face+.22,w+.36,.22,.70,limestone);
  part('entry-transom',x,4.06,face,4.64,1.98,.39,teal);
  part('covered-canopy',x,3.46,face+.92,10.1,.27,3.46,teal);
  part('low-tower',x+4.72,6.17,z-2.34,10.7,1.76,7.84,brick);
  part('tower-coping',x+4.72,7.16,z-2.34,11.03,.23,8.1,limestone);
  for(let i=0;i<4;i++)part('upper-glazing',x+.83+i*2.60,6.16,z+1.605,1.79,1.04,.087,glass);
  solid('visitor-counter',x,.61,614.42,7.92,.93,1.16,teal);
  part('countertop',x,1.12,614.42,8.08,.115,1.30,limestone);
  part('counter-display',x-2.26,1.40,614.15,.54,.41,.12,teal);
  part('reception-backdrop',x,2.72,611.62,8.26,3.8,.27,teal);
  sign('front-title','PIEDMONT MEDICAL CENTER\nVISITOR ENTRANCE',x,4.36,face+.255,8.02,1.00);
  sign('walk-direction','←  VISITOR LOBBY',-144.5,1.42,629.21,2.62,.67);
  sign('visitor-directory','VISITOR INFORMATION\nRECEPTION · WAITING AREA',x,2.58,611.79,5.92,1.02);
  mergeGroupByMaterial(batch);root.add(batch);
  return {root,grounds,colliders,
    clearings:[rect(x,z,23.1,15.2),rect(x,627.2,14.4,8.1),rect(-144.58,630.8,28.1,3.15)],
    room:{...rect(x,z,w-.6,d-.46),ceiling:4.99},
    building:{x,z,w,d,label:site.label},zone:{x,z,r:7.9,label:site.label},
    places:[{id,...site.visitor,radius:1.28,action:'Read the visitor directory',
      text:'Piedmont Medical Center · 222 South Herlong Avenue, Rock Hill. Visitor reception and seating. This is a public lobby in TGG World.'}]};
}
