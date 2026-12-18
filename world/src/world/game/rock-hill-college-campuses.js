import * as THREE from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';

// These public landmarks are original, compressed interpretations of two separate campuses.
export const ROCK_HILL_COLLEGES=Object.freeze({
  clearing:Object.freeze({minX:-89,maxX:-31,minZ:536,maxZ:579}),
  road:Object.freeze({from:Object.freeze({x:-27.67,z:560}),to:Object.freeze({x:-83.5,z:560}),width:6.2,label:'Rock Hill campus connector'}),
  winthrop:Object.freeze({x:-73,z:547.75,w:20,d:10.4,label:'Winthrop · Tillman Hall'}),
  york:Object.freeze({x:-55,z:572.3,w:20.5,d:9.6,label:'York Tech · Learning Commons'}),
  winthropDoor:Object.freeze({x:-73,z:553.1}),
  yorkDoor:Object.freeze({x:-55,z:567.35}),
});
const bounds=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
export function buildRockHillCollegeCampuses({roadMat,mobile=false}={}) {
  const root=new THREE.Group(), group=new THREE.Group();
  root.name='rock-hill-education-campus-connector';
  const map=ROCK_HILL_COLLEGES, {road,winthrop:w,york:y}=map;
  const grounds=[],colliders=[];
  const sidewalk=material('#c8bcab',{roughness:.99});
  const turf=material('#58763e',{roughness:.99});
  const brick=material('#843c32',{roughness:.86});
  const stone=material('#ebe0c9',{roughness:.92});
  const steel=material('#4b6265',{roughness:.58,metalness:.28});
  const glass=material('#496c7b',{roughness:.35,metalness:.15});
  const roofing=material('#324b50',{roughness:.9});
  const wood=material('#72543e',{roughness:.91});
  const paint=material('#f4ecd7',{roughness:.98});
  const dark=material('#343942',{roughness:.84});
  const asphalt=roadMat??material('#525356',{roughness:.96});
  function slab(name,x,yy,z,ww,h,d,m,parent=group){
    const p=box(ww,h,d,m,[x,yy,z]);p.name=name;parent.add(p);return p;
  }
  function paving(tag,x,z,ww,d,top,m){
    slab(tag,x,top-.026,z,ww,.052,d,m);
    grounds.push({...bounds(x,z,ww,d),top,y:top,tag});
  }
  function solid(tag,x,yy,z,ww,h,d,m){
    slab(tag,x,yy,z,ww,h,d,m);
    colliders.push({...bounds(x,z,ww,d),minY:yy-h/2,maxY:yy+h/2,tag});
  }
  function sign(name,text,x,yy,z,ww,h,bg='#653a42'){
    const face=readableSignMaterial(text,{bg});
    slab(name,x,yy,z,ww,h,.07,[dark,dark,dark,dark,face,face],root);
  }
  function campusSite(b, dir, { tag, wall, accent, title }) {
    const f=b.z+dir*b.d/2;
    paving(tag+'-lobby-floor',b.x,b.z,b.w,b.d,.115,sidewalk);
    solid(tag+'-back-wall',b.x,1.98,b.z-dir*b.d/2,b.w,3.95,.26,wall);
    for(const side of [-1,1]){
      solid(tag+'-side-wall',b.x+side*b.w/2,2,b.z,.28,4,b.d,wall);
      const panel=(b.w-2.9)/2;
      solid(tag+'-front-wall',b.x+side*(1.45+panel/2),1.99,f,panel,3.99,.27,wall);
      for(let j=1;j<=(mobile?3:4);j++){
        const x=b.x+side*(1.3+j*1.77);
        slab(tag+'-window-frame',x,2.02,f+dir*.16,1.34,1.49,.14,accent);
        slab(tag+'-window-glass',x,2.02,f+dir*.25,1.13,1.25,.055,glass);
        slab(tag+'-window-sill',x,1.24,f+dir*.275,1.45,.10,.18,stone);
      }
    }
    slab(tag+'-roof',b.x,4.05,b.z,b.w+.45,.26,b.d+.38,roofing);
    slab(tag+'-entry-canopy',b.x,2.97,f+dir*.65,4.15,.20,1.50,accent);
    sign(tag+'-sign',title,b.x,3.55,f+dir*.98,7.35,.64,tag.includes('york')?'#25465b':'#63313a');
    const innerZ=b.z-dir*(b.d/2-1.1);
    solid(tag+'-lobby-bench',b.x-4.55,.35,innerZ,3.1,.5,.62,wood);
    solid(tag+'-lobby-directory',b.x+5.4,.85,innerZ-1.2*dir,2.44,1.61,.29,stone);
    sign(tag+'-orientation-board','VISITOR INFORMATION',b.x,1.62,b.z-dir*(b.d/2-.23),5,.53);
  }
  // A side spur, not a third turn lane: preserve the ramp's centerline and never cross the interstate median.
  paving('rock-hill-campus-road',(road.from.x+road.to.x)/2,560,road.from.x-road.to.x,road.width,.072,asphalt);
  paving('rock-hill-campus-turnaround',-84.1,560,7,8.7,.072,asphalt);
  paving('rock-hill-colleges-north-walk',-64,555.70,47,2.50,.105,sidewalk);
  paving('rock-hill-colleges-south-walk',-64,564.35,47,2.50,.105,sidewalk);
  paving('winthrop-entrance-walk',w.x,554.4,4.3,2.85,.105,sidewalk);
  paving('york-tech-entrance-walk',y.x,566.5,4.3,2.05,.105,sidewalk);
  for(let i=0;i<6;i++)slab('campuses-marked-crosswalk',-62,.078,557.57+i*.95,1.8,.009,.34,paint);
  for(const x of [-84,-80.5,-66,-48.5]){
    const z=x % 2===0?553.65:566.65;
    slab('campus-lawn-bed',x,.052,z,2.45,.085,1.15,turf);
    solid('campus-sidewalk-bench',x,.39,z,1.6,.5,.38,wood);
  }
  campusSite(w,1,{tag:'winthrop-tillman',wall:brick,accent:stone,title:'WINTHROP UNIVERSITY\nTILLMAN HALL'});
  campusSite(y,-1,{tag:'york-tech-learning',wall:stone,accent:steel,title:'YORK TECHNICAL COLLEGE\nLEARNING COMMONS'});
  const towerZ=w.z-2.12;
  slab('tillman-clock-tower',w.x,6.51,towerZ,4.3,5.04,3.8,brick);
  for(const h of [4.25,7.68,8.67])slab('tillman-tower-stone-band',w.x,h,towerZ,4.55,.19,4.07,stone);
  const cap=new THREE.Mesh(new THREE.ConeGeometry(3.02,2.40,4),roofing);
  cap.rotation.y=Math.PI/4;cap.position.set(w.x,10.14,towerZ);group.add(cap);
  const clock=new THREE.Mesh(new THREE.CircleGeometry(.59,mobile?16:25),paint);
  clock.position.set(w.x,7.16,towerZ+1.931);group.add(clock);
  slab('tillman-clock-hour',w.x+.14,7.17,towerZ+1.945,.31,.046,.021,dark);
  slab('tillman-clock-minute',w.x,7.34,towerZ+1.945,.043,.36,.021,dark);
  slab('york-tech-covered-commons-entry',y.x,3.19,y.z-5.78,7.65,.19,3.05,steel);
  // Mobile Low sees one batch per shared material rather than dozens of primitive draw calls.
  mergeGroupByMaterial(group);root.add(group);
  return {root,grounds,colliders,roads:[road],buildings:[w,y],
    zones:[{x:w.x,z:553.6,r:3,label:w.label},{x:y.x,z:566.7,r:3,label:y.label}],
    cameraRooms:[{...bounds(w.x,w.z,w.w,w.d),ceiling:3.92},{...bounds(y.x,y.z,y.w,y.d),ceiling:3.92}]};
}
