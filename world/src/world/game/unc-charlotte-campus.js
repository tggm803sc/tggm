import * as THREE from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';

export const UNC_CHARLOTTE_CAMPUS=Object.freeze({
  approach:Object.freeze({x:81.25,z:101.1,y:.22}),
  plaza:Object.freeze({x:70.4,z:98.85,r:5,label:'UNC Charlotte · Belk Plaza'}),
  arts:Object.freeze({x:69.9,z:88.4,w:12.1,d:9,label:'UNC Charlotte · Rowe Arts'}),
  field:Object.freeze({x:70.35,z:116.2,w:15.8,d:18.8,r:9,label:'UNC Charlotte · practice field'}),
});
const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
export function buildUncCharlotteCampus({low=false}={}) {
  const root=new THREE.Group(), scenery=new THREE.Group();
  root.name='unc-charlotte-campus-plaza';
  const grounds=[],colliders=[];
  const concrete=material('#c8c2ae',{roughness:.93});
  const brick=material('#85584c',{roughness:.91});
  const green=material('#255247',{roughness:.72});
  const dark=material('#374e55',{roughness:.83});
  const glazing=material('#6a8e9b',{roughness:.28,metalness:.19});
  const grass=material('#638444',{roughness:1});
  const track=material('#976657',{roughness:.93});
  const markings=material('#f4efdf',{roughness:.88});
  const water=material('#569398',{roughness:.22,metalness:.12});
  const bark=material('#604f42',{roughness:1});
  const leaf=material('#557b56',{roughness:1});
  const brass=material('#c3aa74',{metalness:.37,roughness:.52});
  function prop(name,x,y,z,w,h,d,m,parent=scenery) {
    const node=box(w,h,d,m,[x,y,z]);node.name=name;parent.add(node);return node;
  }
  function solid(name,x,y,z,w,h,d,m) {
    prop(name,x,y,z,w,h,d,m);colliders.push({...rect(x,z,w,d),minY:y-h/2,maxY:y+h/2,tag:name});
  }
  function ground(name,x,z,w,d,top,m) {
    prop(name,x,top-.028,z,w,.056,d,m);grounds.push({...rect(x,z,w,d),top,y:top,kind:'unc-charlotte-campus',tag:name});
  }
  function plate(name,text,x,y,z,w,h) {
    const sign=readableSignMaterial(text,{bg:'#225148',fg:'#fff0cb'});
    prop(name,x,y,z,w,h,.06,[green,green,green,green,sign,sign],root);
  }
  const {arts,plaza,field}=UNC_CHARLOTTE_CAMPUS;
  // East End's existing public footway is x=79.5 to x=84 at the same elevation.
  ground('unc-charlotte-sidewalk-link',76.95,101.1,5.1,3.4,.22,concrete);
  ground('unc-charlotte-belk-plaza',70.4,98.85,8.0,10.7,.22,concrete);
  ground('unc-charlotte-arts-entry',69.9,93.22,3.8,.72,.22,concrete);
  ground('unc-charlotte-track-link',75.54,105.64,2.1,7.55,.22,concrete);
  ground('unc-charlotte-running-oval',field.x,field.z,field.w,field.d,.14,track);
  ground('unc-charlotte-athletic-green',field.x,field.z,field.w-2.3,field.d-2.45,.155,grass);
  for(const side of [-1,1]) {
    prop('unc-charlotte-practice-field-long-line',field.x+side*5.75,.162,field.z,.07,.009,14.4,markings);
    prop('unc-charlotte-practice-field-short-line',field.x,.162,field.z+side*7.2,11.5,.009,.07,markings);
    for(const x of [field.x-1.41,field.x+1.41])
      solid('unc-charlotte-practice-goal-post',x,1.18,field.z+side*6.95,.083,2.0,.083,markings);
    prop('unc-charlotte-practice-goal-crossbar',field.x,2.18,field.z+side*6.95,2.91,.083,.083,markings);
  }
  prop('unc-charlotte-practice-midfield',field.x,.162,field.z,11.5,.009,.08,markings);
  const ring=new THREE.Mesh(new THREE.RingGeometry(1.07,1.15,low?16:28),markings);
  ring.rotation.x=-Math.PI/2;ring.position.set(field.x,.165,field.z);scenery.add(ring);

  const face=arts.z+arts.d/2, back=arts.z-arts.d/2;
  ground('unc-charlotte-public-arts-lobby',arts.x,arts.z,arts.w,arts.d,.244,concrete);
  solid('unc-charlotte-arts-back-wall',arts.x,2.46,back,arts.w,4.61,.23,brick);
  for(const side of [-1,1]){
    solid('unc-charlotte-arts-side-wall',arts.x+side*(arts.w/2),2.46,arts.z,.22,4.61,arts.d,brick);
    const half=(arts.w-2.55)/2;
    solid('unc-charlotte-arts-front-wall',arts.x+side*(1.275+half/2),2.46,face,half,4.61,.23,brick);
    for(let i=0;i<2;i++){
      prop('unc-charlotte-arts-window-border',arts.x+side*(2.03+i*1.8),2.25,face+.152,1.36,1.65,.092,green);
      prop('unc-charlotte-arts-window-pane',arts.x+side*(2.03+i*1.8),2.25,face+.212,1.20,1.47,.051,glazing);
    }
  }
  prop('unc-charlotte-arts-cornice',arts.x,4.78,arts.z,arts.w+.42,.24,arts.d+.49,dark);
  prop('unc-charlotte-arts-canopy',arts.x,3.12,face+.76,4.73,.20,1.76,green);
  plate('unc-charlotte-arts-display','UNC CHARLOTTE\nROWE ARTS',arts.x,3.69,face+1.53,7.9,.68);
  prop('unc-charlotte-lobby-art-wall',arts.x,2.01,back+.16,5,.36,.11,brass);
  plate('unc-charlotte-lobby-directory','PUBLIC ARTS LOBBY\nBELK PLAZA →',arts.x,2.14,back+.25,5.2,.67);
  const basin=new THREE.Mesh(new THREE.CylinderGeometry(1.19,1.30,.36,low?16:24),concrete);
  basin.name='unc-charlotte-belk-fountain';basin.position.set(plaza.x,.40,plaza.z-.15);scenery.add(basin);
  const pool=new THREE.Mesh(new THREE.CylinderGeometry(1,1,.03,low?16:24),water);
  pool.position.set(plaza.x,.593,plaza.z-.15);scenery.add(pool);
  colliders.push({...rect(plaza.x,plaza.z-.15,2.6,2.6),minY:.22,maxY:.60,tag:'unc-charlotte-belk-fountain'});
  plate('unc-charlotte-campus-wayfinder','BELK PLAZA\nPUBLIC CAMPUS WALK',77.5,1.20,99.1,2.3,.60);
  prop('unc-charlotte-wayfinder-post',77.5,.62,99.1,.08,1.18,.08,dark);
  for(const z of [96,101.9]){
    const x=64.4;
    prop('unc-charlotte-planted-verge',x,.068,z,2.4,.098,2.8,grass);
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.09,.15,2.45,7),bark);
    trunk.position.set(x,1.25,z);scenery.add(trunk);
    const canopy=new THREE.Mesh(new THREE.IcosahedronGeometry(1,low?1:2),leaf);
    canopy.scale.set(1.25,1.19,1.3);canopy.position.set(x,2.72,z);scenery.add(canopy);
    colliders.push({...rect(x,z,.32,.32),minY:0,maxY:2.48,tag:'unc-charlotte-tree'});
  }
  mergeGroupByMaterial(scenery);root.add(scenery);
  return {root,grounds,colliders,rooms:[{...rect(arts.x,arts.z,arts.w,arts.d),ceiling:4.60}],
    buildings:[arts],zones:[plaza,field]};
}
