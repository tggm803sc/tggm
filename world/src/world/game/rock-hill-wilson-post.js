import * as THREE from 'three';
import {box, material, mergeGroupByMaterial, readableSignMaterial} from './meshes.js';
import {chesterFinish, projectChesterUV} from './chester-residential-materials.js';

// A compressed public lobby inspired by the separate Wilson Street retail
// office (not the historic East Main post office/courthouse):
// https://tools.usps.com/locations/home.htm?location=1379612
export const ROCK_HILL_WILSON_POST=Object.freeze({
  id:'rock-hill-wilson-post',label:'Wilson Street Post Office',
  x:-131,z:619.85,w:15.8,d:11.1,
  entry:Object.freeze({x:-131,z:625.4}),
  approach:Object.freeze({x:-79.5,z:630.8}),
  walkTurn:Object.freeze({x:-131,z:630.8}),
  visitor:Object.freeze({x:-131,z:618.4}),
});

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});

export function buildRockHillWilsonPost({mobile=false}={}){
  const site=ROCK_HILL_WILSON_POST,{id,x,z,w,d}=site;
  const face=site.entry.z;
  const root=new THREE.Group(),batch=new THREE.Group(),grounds=[],colliders=[];
  root.name=id;
  const brick=material('#a07060',{map:chesterFinish('brick'),roughness:.92});
  const stone=material('#ded4bd',{map:chesterFinish('limestone'),roughness:.89});
  const paving=material('#cac1aa',{map:chesterFinish('concrete'),roughness:.97});
  const navy=material('#344961',{roughness:.77});
  const sill=material('#bacacb',{roughness:.60,metalness:.25});
  const glass=material('#91aeb6',{roughness:.36,metalness:.28});
  const tile=material('#a8aba3',{roughness:.95});
  const wood=material('#8f6e4a',{roughness:.84});
  const boxMat=material('#aa865f',{roughness:.93});
  const cream=material('#f4e3bb',{roughness:.88});
  const plant=material('#3d6048',{roughness:1});
  const light=material('#fff1cf',{emissive:'#e6bd74',emissiveIntensity:.71});
  function part(n,X,Y,Z,W,H,D,m){
    const mesh=box(W,H,D,m,[X,Y,Z]);mesh.name=id+'-'+n;
    if(m.map)projectChesterUV(mesh.geometry,2.1);
    batch.add(mesh);
  }
  function solid(n,X,Y,Z,W,H,D,m){
    part(n,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:id+'-'+n});
  }
  function floor(n,X,Z,W,D,top,m){
    part(n,X,top-.038,Z,W,.076,D,m);
    grounds.push({...rect(X,Z,W,D),y:top,top,tag:id+'-'+n});
  }
  function sign(n,label,X,Y,Z,W,H){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(W,H),readableSignMaterial(label,{
      bg:'#293f55',fg:'#fff0d3',width:768,height:192}));
    mesh.name=id+'-'+n;mesh.position.set(X,Y,Z);mesh.userData.tggSignText=label;root.add(mesh);
  }

  // Continue the existing Fountain Park walk, leaving the library branch
  // and the Fire Museum approach open at their original coordinates.
  floor('old-town-west-walk',-121.50,630.8,19.65,1.81,.114,paving);
  floor('signed-wilson-walk',x,628.12,2.85,6.03,.115,paving);
  floor('entry-plaza',x,626.06,13.9,2.81,.116,stone);
  floor('lobby',x,z,w,d,.137,tile);
  for(let i=0;i<8;i++){
    part('floor-seam',x,.138,z-4.75+i*1.34,w-.35,.003,.021,stone);
  }
  for(let i=0;i<6;i++){
    part('floor-seam',x-6.25+i*2.50,.138,z,.022,.003,d-.36,stone);
  }
  solid('rear-wall',x,2.35,z-d/2,w,4.42,.28,brick);
  for(const s of [-1,1]){
    const X=x+s*4.65;
    solid('side-wall',x+s*(w/2-.15),2.35,z,.28,4.42,d,brick);
    solid('facade-base',X,.52,face,6.5,.77,.27,brick);
    solid('facade-window',X,1.87,face,6.5,1.94,.17,glass);
    solid('facade-band',X,3.64,face,6.5,1.62,.31,brick);
    for(const i of [1.39,3.52,5.63,7.79])part('window-post',x+s*i,1.90,face+.13,.15,2.02,.23,navy);
    part('window-sill',X,.92,face+.16,6.53,.10,.36,stone);
    part('entry-post',x+s*1.34,1.56,face+.12,.15,2.84,.36,navy);
    part('wall-fixture',x+s*2.32,2.98,face+.20,.18,.35,.17,light);
    part('ceiling-fixture',x+s*3.67,4.26,z,2.64,.06,.22,light);
    solid('planter',x+s*5.69,.39,626.70,1.34,.54,.66,stone);
    part('planter-foliage',x+s*5.69,.76,626.70,1.22,.27,.55,plant);
  }
  part('roof-frieze',x,4.47,face+.12,w+.30,.29,.50,stone);
  part('roof',x,4.60,z,w+.53,.25,d+.46,navy);
  part('transom',x,3.70,face,2.78,1.46,.38,navy);
  part('canopy',x,3.03,face+.86,4.95,.18,2.15,navy);
  part('canopy-light',x,2.92,face+.64,2.83,.065,.24,light);
  sign('postal-facade','ROCK HILL POST OFFICE\nWILSON STREET',x,3.70,face+.325,6.15,.96);
  sign('wilson-walk-wayfinder','WILSON STREET\nPOST OFFICE',x+2.14,1.18,629.41,1.94,.68);
  solid('signpost',x+2.14,.55,629.37,.115,1.1,.115,navy);
  solid('service-counter',x,0.63,617.05,6.28,.99,1.13,navy);
  part('service-countertop',x,1.17,617.07,6.44,.12,1.26,stone);
  for(const s of [-1,1]){
    part('parcel-tray',x+s*1.78,1.34,617.06,.74,.25,.49,wood);
    part('parcel',x+s*2.16,1.45,616.97,.35,.41,.30,boxMat);
    part('parcel-paper-band',x+s*2.16,1.659,616.97,.09,.009,.28,cream);
    solid('lobby-bench',x+s*5.77,.56,623.04,2.02,.75,.67,wood);
  }
  solid('postal-locker-bank',x-6.59,1.23,z-1.14,.70,2.18,3.75,navy);
  for(let j=0;j<4;j++){
    for(let k=0;k<(mobile?5:8);k++){
      const Z=z-2.61+k*(mobile?.69:.43),Y=.56+j*.415;
      part('locker-door',x-6.21,Y,Z,.055,.358,.34,sill);
      part('locker-plate',x-6.175,Y+.03,Z,.024,.075,.126,navy);
    }
  }
  solid('packaging-table',x+5.82,.64,z-.22,1.29,.99,2.16,wood);
  part('packing-parcel',x+5.80,1.31,z+.20,.47,.35,.42,boxMat);
  part('paper-mailers',x+5.72,1.17,z-.62,.53,.095,.41,cream);
  sign('service-board','PUBLIC COUNTER\nPARCELS · MAILBOXES',x,2.65,616.71,4.62,.82);
  mergeGroupByMaterial(batch);root.add(batch);
  return {root,grounds,colliders,
    clearings:[rect(x,z,18.6,13.4),rect(x,628.1,14.6,6.65),rect(-121.5,630.8,20.2,2.2)],
    room:{...rect(x,z,w-.55,d-.46),ceiling:4.33},
    building:{x,z,w,d,label:site.label},zone:{x,z,r:5.4,label:site.label},
    places:[{id,...site.visitor,radius:1.24,action:'Read the postal service board',
      text:'Wilson Street Post Office · 206 Wilson St S, Rock Hill. Public counter, mailbox lockers and a parcel packing table.'}]};
}
