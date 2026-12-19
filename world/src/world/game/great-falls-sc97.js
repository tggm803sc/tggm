import * as THREE from 'three';
import {box,material,mergeGroupByMaterial,readableSignMaterial} from './meshes.js';
import {addSignedRoadRibbon} from './exit13-i85.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';

// Compressed, original Great Falls approach; no copied map or survey geometry.
// The SCDOT identifies the Rocky Creek crossing on Great Falls Road (SC-97):
// https://info2.scdot.org/SCDOTPress/Lists/Posts/Post.aspx?ID=1806
const path=(...pairs)=>Object.freeze(pairs.map(([x,z])=>Object.freeze({x,z})));
export const GREAT_FALLS_SC97=Object.freeze({
  route:path([124,122],[138,121],[160,121],[196,121],[217,118],[231,112],[244,111],
    [256,107],[264,100],[266,93],[263,86],[254,81],[240,79],[222,80],[204,83],
    [192,84],[157,84],[139,87],[121,90]),
  creek:Object.freeze({minX:170,maxX:188,minZ:56,maxZ:154}),
  arrival:Object.freeze({x:241,z:111}),width:8.8,label:'SC-97 · Great Falls via Rocky Creek',
});

export function mountGreatFallsSc97(root,{roads,grounds,colliders,asphalt,mobile=false}){
  const site=GREAT_FALLS_SC97,feature=new THREE.Group(),batch=new THREE.Group();
  feature.name='great-falls-sc97';
  const grass=material('#46603b',{roughness:1}), stone=material('#ada69b',{roughness:.89});
  const concrete=material('#afaba0',{roughness:.91,map:chesterFinish('concrete')});
  const brick=material('#a06d55',{roughness:.91,map:chesterFinish('brick')});
  const siding=material('#c0aa86',{roughness:.84,map:chesterFinish('clapboard')});
  const glass=material('#506c72',{roughness:.37,metalness:.18});
  const roof=material('#3e4644',{roughness:.87}),steel=material('#818783',{metalness:.38});
  const creek=material('#345b58',{roughness:.34,metalness:.06});
  const paint=new THREE.MeshBasicMaterial({color:'#ddcdab'});
  function part(n,x,y,z,w,h,d,mat){
    const m=box(w,h,d,mat,[x,y,z]);m.name='great-falls-'+n;
    if(mat.map)projectChesterUV(m.geometry,2.1);
    batch.add(m);
  }
  function solid(n,x,y,z,w,h,d,mat){
    part(n,x,y,z,w,h,d,mat);
    colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,
      minY:y-h/2,maxY:y+h/2,tag:'great-falls-'+n});
  }
  function floor(n,x,z,w,d,y,mat){
    part(n,x,y-.065,z,w,.13,d,mat);
    grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,y,top:y,tag:'great-falls-'+n});
  }
  function sign(n,text,x,z,yaw,w=5.6){
    part(n+'-post',x,1.42,z,.13,2.86,.13,steel);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,1.12),readableSignMaterial(text,{
      bg:'#1b523a',fg:'#fff3d8',width:768,height:192}));
    m.rotation.y=yaw;m.position.set(x,2.90,z);m.userData.tggSignText=text;
    m.name='great-falls-'+n;feature.add(m);
  }

  // Separate capped creek banks keep surrounding terrain below the bridge decks.
  floor('southern-verge',220.5,10,113,92,0,grass);
  floor('northern-verge',220.5,305,113,302,0,grass);
  floor('west-bank-verge',167,105,6,98,0,grass);
  floor('east-bank-verge',232.5,105,89,98,0,grass);
  // Exterior scenery beyond the drive limit gives the turnaround an actual horizon.
  part('wooded-backdrop',304,-.071,104,54,.13,158,grass);
  floor('creek-bed',179,105,18,98,-.48,stone);
  part('creek-water',179,-.24,105,17.85,.026,97.8,creek);
  for(const Z of [84,121]){
    part('bridge-deck',179,-.095,Z,19.3,.37,9.0,concrete);
    for(const X of [170.9,187.10]){
      part('bridge-abutment',X,-.285,Z,1.07,.55,9.2,stone);
      for(const s of [-1,1])part('deck-wingwall',X,0,Z+s*4.65,.97,.51,1.0,stone);
    }
    for(const s of [-1,1]){
      const zz=Z+s*4.36;
      solid('bridge-rail',179,.53,zz,20.2,.26,.14,steel);
      for(let i=0;i<7;i++)part('rail-post',170.16+i*2.94,.31,zz,.14,.62,.13,steel);
      part('bridge-edge',179,.103,Z+s*3.84,19,.013,.09,paint);
    }
  }
  // Offset this separate ribbon a few millimeters above the existing junction
  // only to prevent z-fighting at the two merges. Keep both road mouths open.
  const ribbons=new THREE.Group(),first=grounds.length;
  addSignedRoadRibbon(ribbons,roads,grounds,asphalt,{path:site.route,width:site.width,label:site.label,skipStart:6,skipEnd:8});
  ribbons.position.y=.004;
  for(let i=first;i<grounds.length;i++){grounds[i].y+=.004;grounds[i].top+=.004;}
  feature.add(ribbons);

  floor('town-walk',237,103.8,23.0,4.29,.141,concrete);
  floor('public-pullout',227.5,109.45,11.7,5.23,.096,asphalt);
  for(const x of [223.5,226.1,228.7,231.3])
    part('pullout-bay-line',x,.104,109.1,.08,.012,2.85,paint);
  for(const [index,x,w,mat] of [[0,225.3,8.4,brick],[1,235.1,9.7,siding],[2,246.1,10.6,brick]]){
    solid('storefront-'+index,x,2.48,100,w,4.66,5.7,mat);
    part('cornice',x,4.78,102.91,w+.31,.28,.43,concrete);
    part('roof',x,4.91,100,w+.38,.24,6.06,roof);
    for(const s of [-1,1]){
      part('display-window',x+s*w*.25,1.92,102.879,w*.27,1.78,.045,glass);
      part('window-sill',x+s*w*.25,1.00,102.989,w*.31,.14,.23,concrete);
    }
    part('door',x,1.24,102.895,.91,2.13,.065,roof);
    part('door-glass',x,1.48,102.935,.58,1.33,.035,glass);
  }
  sign('welcome','GREAT FALLS\nCHESTER COUNTY',242.7,106.18,0,5.9);
  sign('arrival-guide','GREAT FALLS / SC-97',145.2,127.15,-Math.PI/2,6.4);
  sign('return-guide','I-77 SOUTH\nEXIT 55 RAMP',144.5,77.55,Math.PI/2,5.7);
  sign('rocky-creek','ROCKY CREEK',166.3,115.0,-Math.PI/2,4.7);

  const firstRow=mobile?42:76,count=firstRow+(mobile?18:30);
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.14,.23,1,6),material('#62503a'),count);
  const pines=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,mobile?6:8),material('#35563c'),count);
  const matrix=new THREE.Matrix4();
  for(let i=0;i<count;i++){
    const beyond=i>=firstRow;
    const x=beyond?278+(i*13%44):194+(i*37%75);
    const z=beyond?77+(i*17%68):i%2?128+(i*13%21):64+(i*11%9);
    const h=(beyond?8.6:5.7)+(i%6)*.58;
    trunks.setMatrixAt(i,matrix.makeScale(1,h*.75,1).setPosition(x,h*.375,z));
    pines.setMatrixAt(i,matrix.makeScale(1.27+(i%4)*.19,h*.84,1.38).setPosition(x,h*.70,z));
  }
  trunks.computeBoundingSphere();pines.computeBoundingSphere();
  feature.add(trunks,pines);
  mergeGroupByMaterial(batch);feature.add(batch);
  root.add(feature);
  return {building:{x:236,z:100,w:32,d:5.7,label:'Great Falls roadside block'},
    marker:{...site.arrival,label:'Great Falls · SC-97',kind:'nav',color:'#7cf6c9'}};
}
