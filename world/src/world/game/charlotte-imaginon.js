import * as THREE from 'three';
import {box,material,mergeGroupByMaterial,readableSignMaterial} from './meshes.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';

// Original, compressed Uptown reading room, not the real floor plan.
// https://www.cmlibrary.org/locations/imaginon-joe-joan-martin-center
export const CHARLOTTE_IMAGINON=Object.freeze({
  id:'charlotte-imaginon',label:'ImaginOn · Public Reading Room',
  x:70.1,z:3.18,w:15.5,d:14.0,
  entry:Object.freeze({x:70.1,z:-3.82}),
  approach:Object.freeze({x:81.8,z:-7.8}),
  turn:Object.freeze({x:70.1,z:-7.8}),
  visitor:Object.freeze({x:70.1,z:5.15}),
});
export const IMAGINON_WALK=Object.freeze({id:'imaginon-frontage',closed:false,
  points:[{x:70.1,z:-7.8},{x:70.1,z:5.15}]});

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});

export function buildCharlotteImaginOn({mobile=false}={}){
  const site=CHARLOTTE_IMAGINON,{id,x,z,w,d}=site,front=site.entry.z,rear=z+d/2;
  const root=new THREE.Group(),batch=new THREE.Group(),grounds=[],colliders=[];
  root.name=id;
  const brick=material('#a46755',{map:chesterFinish('brick'),roughness:.89});
  const stone=material('#d8cbbb',{map:chesterFinish('limestone'),roughness:.90});
  const teal=material('#294f59',{roughness:.66});
  const glass=material('#789eaa',{roughness:.32,metalness:.24});
  const amber=material('#dda847',{roughness:.69});
  const carpet=material('#566c6a',{roughness:1});
  const oak=material('#ac8358',{roughness:.84});
  const paper=material('#e0d4bb',{roughness:.87});
  const light=material('#fff0c9',{emissive:'#ffe2a2',emissiveIntensity:.59});
  const palette=[teal,amber,brick,paper];
  function part(n,X,Y,Z,W,H,D,m){
    const o=box(W,H,D,m,[X,Y,Z]);o.name=id+'-'+n;
    if(m.map)projectChesterUV(o.geometry,2.2);
    batch.add(o);
  }
  function solid(n,X,Y,Z,W,H,D,m){
    part(n,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:id+'-'+n});
  }
  function floor(n,X,Z,W,D,h,m){
    part(n,X,h-.036,Z,W,.072,D,m);
    grounds.push({...rect(X,Z,W,D),top:h,y:h,kind:id,tag:id+'-'+n});
  }
  function sign(n,label,X,Y,Z,W,H,facesNorth=false){
    const o=new THREE.Mesh(new THREE.PlaneGeometry(W,H),readableSignMaterial(label,{
      bg:'#294f59',fg:'#fff1ce',width:768,height:192}));
    o.name=id+'-'+n;o.position.set(X,Y,Z);o.rotation.y=facesNorth?Math.PI:0;
    o.userData.tggSignText=label;root.add(o);
  }

  floor('sidewalk-link',x,-5.23,3.6,3.6,.223,stone);
  floor('forecourt',x,-4.22,11.8,1.70,.226,stone);
  floor('reading-room',x,z,w,d,.247,carpet);
  solid('rear-wall',x,2.61,rear,w,4.72,.27,brick);
  for(const s of [-1,1]){
    const X=x+s*4.68;
    solid('side-wall',x+s*(w/2-.14),2.61,z,.26,4.72,d,brick);
    solid('sill-base',X,.61,front,6.15,.73,.28,stone);
    solid('front-glass',X,2.13,front,6.15,2.31,.25,glass);
    solid('front-architrave',X,4.14,front,6.15,1.70,.30,brick);
    for(let i=0;i<3;i++)
      part('copper-mullion',x+s*(1.65+i*2.08),2.13,front-.16,.12,2.38,.15,teal);
    part('entry-frame',x+s*1.54,1.79,front-.10,.18,3.06,.38,teal);
    part('glazing-sill',X,.99,front-.17,6.20,.10,.30,stone);
    part('lights-under-canopy',x+s*1.9,3.27,front-.67,.91,.06,.28,light);
    solid('bookshelf',x+s*6.42,1.29,z+.30,.66,2.05,4.65,oak);
    for(let shelf=0;shelf<3;shelf++){
      const Y=.62+shelf*.61;
      part('shelf-edge',x+s*6.03,Y,z+.30,.18,.065,4.6,oak);
      for(let i=0;i<(mobile?8:13);i++)
        part('spine',x+s*5.96,Y+.20,z-1.70+i*(mobile?.51:.31),.27,.28+(i%3)*.05,.16,palette[(i+shelf+4)%4]);
    }
    solid('reading-table',x+s*3.36,.76,1.38,1.49,1.04,1.34,oak);
    part('open-book',x+s*3.36,1.31,1.38,.49,.045,.30,paper);
    solid('reading-seat',x+s*3.36,.53,2.55,.66,.58,.61,teal);
    part('backrest',x+s*3.36,.95,2.81,.66,.39,.10,teal);
    for(let i=0;i<(mobile?2:3);i++)
      part('ceiling-light',x+s*3.51,4.76,-1.55+i*3.75,1.71,.08,.24,light);
  }
  part('roof',x,4.99,z,w+.47,.30,d+.45,teal);
  part('entrance-transom',x,4.02,front,3.34,1.83,.35,teal);
  part('suspended-canopy',x,3.43,front-.75,8.08,.23,2.12,teal);
  part('canopy-edge',x,3.42,front-1.83,8.12,.11,.12,amber);
  part('lit-clerestory',x,5.40,z+.8,10.94,.72,4.70,glass);
  part('roof-monitor-cap',x,5.82,z+.8,11.24,.17,4.96,teal);
  solid('welcome-counter',x,.77,7.11,5.72,1.05,1.12,teal);
  part('countertop',x,1.33,7.11,5.89,.10,1.25,oak);
  part('reading-board-back',x,2.51,rear-.23,6.9,1.62,.16,teal);
  sign('street-sign','IMAGINON\nPUBLIC READING ROOM',x,4.05,front-.201,7.2,.86,true);
  sign('reading-board','PUBLIC READING ROOM\nBROWSE · READ · DISCOVER',x,2.49,rear-.33,5.67,.92,true);
  mergeGroupByMaterial(batch);root.add(batch);
  return {root,grounds,colliders,rooms:[{...rect(x,z,w-.53,d-.44),ceiling:4.84}],
    buildings:[{x,z,w,d,label:site.label}],zones:[{x,z,r:5,label:site.label}],
    places:[{id,...site.visitor,radius:1.33,action:'Read the ImaginOn welcome board',
      text:'ImaginOn · 300 East Seventh Street, Charlotte. Explore the reading tables and book displays in this TGG World public lobby.'}]};
}
