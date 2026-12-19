import * as THREE from 'three';
import {box,material,mergeGroupByMaterial,readableSignMaterial} from './meshes.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';
import {TOWN_PLAZA_FUEL_BAY} from '../life/chester-fuel-bay.js';
import {PALMETTO_GROCERIES} from '../life/roadside-food.js';

// Original East End map pocket inspired by University City's market and fuel
// plaza, not a surveyed site plan or an actual business's inventory/pricing.
// https://www.harristeeter.com/stores/grocery/nc/charlotte/town-center-plaza/097/00258?cid=loc_09700258_other
export const CHARLOTTE_TOWN_PLAZA=Object.freeze({
  id:'charlotte-town-plaza',label:'Town Center Market & Fuel',
  approach:Object.freeze({x:102.4,z:163}),parking:Object.freeze({x:120,z:163}),
  entry:Object.freeze({x:120,z:169}),counter:Object.freeze({x:120,z:178.1}),
  x:120,z:175.75,w:17.8,d:13.5,bay:TOWN_PLAZA_FUEL_BAY,
});
export const TOWN_PLAZA_WALK=Object.freeze({
  id:'charlotte-town-plaza-walk',closed:false,
  points:[CHARLOTTE_TOWN_PLAZA.approach,{x:106,z:165.7},{x:109.5,z:166.38},{x:110.5,z:167.25},{x:120,z:167.25},
    CHARLOTTE_TOWN_PLAZA.entry,CHARLOTTE_TOWN_PLAZA.counter],
});
const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
export function buildCharlotteTownPlaza({mobile=false}={}){
  const p=CHARLOTTE_TOWN_PLAZA,{id,x,z,w,d,bay}=p,face=p.entry.z;
  const root=new THREE.Group(),batch=new THREE.Group(),grounds=[],colliders=[];
  root.name=id;
  const asphalt=material('#525356',{roughness:.99});
  const concrete=material('#cfc5b2',{roughness:.95,map:chesterFinish('concrete')});
  const brick=material('#be8e6c',{roughness:.91,map:chesterFinish('brick')});
  const tile=material('#a1a69e',{roughness:.89,map:chesterFinish('limestone')});
  const teal=material('#164d57',{roughness:.72});
  const ochre=material('#e3a448',{roughness:.83});
  const glass=material('#7498a8',{roughness:.31,metalness:.21});
  const metal=material('#a6ada9',{roughness:.56,metalness:.33});
  const black=material('#293638',{roughness:.82});
  const light=material('#fff1c7',{emissive:'#ffe398',emissiveIntensity:.6});
  const goods=['#8eaa4a','#cb5c37','#e0b445','#d5cba2'].map(c=>material(c));
  function part(n,X,Y,Z,W,H,D,m){
    const o=box(W,H,D,m,[X,Y,Z]);o.name=id+'-'+n;
    if(m.map)projectChesterUV(o.geometry,2);
    batch.add(o);
  }
  function solid(n,X,Y,Z,W,H,D,m){
    part(n,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:id+'-'+n});
  }
  function floor(n,X,Z,W,D,top,m){
    part(n,X,top-.035,Z,W,.07,D,m);
    grounds.push({...rect(X,Z,W,D),y:top,top,kind:id,tag:id+'-'+n});
  }
  function sign(n,label,X,Y,Z,W,H){
    const o=new THREE.Mesh(new THREE.PlaneGeometry(W,H),
      readableSignMaterial(label,{bg:'#164d57',fg:'#fff3dc',width:768,height:192}));
    o.name=id+'-'+n;o.userData.tggSignText=label;
    o.rotation.y=Math.PI;o.position.set(X,Y,Z);root.add(o);
  }

  // Shared low-speed apron meets the East End curb; no solids in the road or sidewalk.
  floor('street-connection',102.25,163,4.5,4.85,.223,concrete);
  floor('vehicle-apron',125.05,163,41.1,5.55,.106,asphalt);
  floor('protected-front-walk',121.70,167.44,25.6,3.50,.166,concrete);
  floor('store-floor',x,z,w,d,.179,tile);
  for(const dz of [-1.3,1.3])part('parking-stripe',x,.115,163+dz,5.8,.009,.07,ochre);
  for(const Z of [bay.minZ,bay.maxZ])part('fuel-bay-side',bay.x,.115,Z,bay.maxX-bay.minX,.009,.075,ochre);
  for(const X of [bay.minX,bay.maxX])part('fuel-bay-end',X,.115,bay.z,.08,.009,bay.maxZ-bay.minZ,ochre);
  for(const X of [112.3,115.0,125.5,128.7])
    solid('walk-bollard',X,.60,166.34,.17,.85,.17,ochre);

  solid('rear-brick',x,2.32,z+d/2-.12,w,4.3,.24,brick);
  for(const s of [-1,1]){
    solid('side-brick',x+s*(w/2-.13),2.32,z,.26,4.3,d,brick);
    solid('front-plinth',x+s*5.16,.53,face,7.48,.69,.28,brick);
    solid('front-glazing',x+s*5.16,1.91,face,7.48,2.08,.13,glass);
    solid('front-band',x+s*5.16,3.68,face,7.48,1.53,.31,brick);
    for(const dx of [1.45,3.97,6.38,8.87])part('window-frame',x+s*dx,1.93,face-.112,.12,2.13,.12,metal);
    solid('produce-stand',x+s*4.60,.64,173.45,2.95,.92,1.37,teal);
    solid('grocery-rack',x+s*5.30,1.10,177.37,2.82,1.84,1.13,teal);
    for(let row=0;row<3;row++){
      part('shelf',x+s*5.3,.57+row*.52,176.78,2.96,.10,.35,metal);
      for(let i=0;i<(mobile?4:6);i++)
        part('pantry-pack',x+s*5.3-1.05+i*(mobile?.70:.42),.75+row*.52,176.70,.25,.25,.20,goods[(row+i)%4]);
    }
    for(let i=0;i<4;i++)part('produce-box',x+s*4.60-1.05+i*.70,1.21,173.45,.54,.23,.58,goods[i]);
    part('pendant-bar',x+s*3.65,4.24,174.8,.14,.075,4.4,light);
  }
  part('roof',x,4.57,z,w+.42,.30,d+.43,teal);
  part('roof-trim',x,4.47,face-.12,w+.39,.23,.65,metal);
  part('entry-awning',x,3.17,face-.54,6.6,.19,1.45,teal);
  part('entry-light',x,3.058,face-.56,3.72,.055,.24,light);
  part('store-transom',x,3.82,face,2.98,1.32,.32,teal);
  sign('store-sign','TOWN CENTER\nMARKET',x,3.88,face-.177,5.25,.91);
  solid('checkout',x,.70,179.37,4.05,1.03,1.14,teal);
  part('checkout-top',x,1.24,179.37,4.24,.10,1.29,metal);
  part('register',x+1.12,1.47,179.18,.41,.37,.34,black);
  part('paper-bag',x-.82,1.47,179.21,.32,.36,.28,goods[3]);
  sign('grocery-price','TAKE-HOME GROCERIES\nGAME CASH $'+PALMETTO_GROCERIES.price,x,2.22,179.27,3.50,.76);

  // Pump island is beyond the projected driver-side chassis, not in the bay.
  floor('pump-platform',bay.x,166.15,11.55,1.46,.173,concrete);
  part('fuel-canopy',bay.x,4.67,164.12,12.44,.32,6.04,teal);
  part('canopy-fascia',bay.x,4.66,161.084,12.48,.32,.083,ochre);
  for(const X of [bay.x-4.94,bay.x+4.94]){
    solid('canopy-post',X,2.35,166.32,.31,4.40,.31,metal);
    part('pump-light',X*.44+bay.x*.56,4.48,163.39,2.9,.06,.21,light);
  }
  for(const X of [bay.x-2.12,bay.x+2.12]){
    solid('fuel-pump',X,.98,166.20,.76,1.60,.59,teal);
    part('pump-screen',X,1.33,165.89,.48,.34,.056,black);
    part('pump-nozzle',X+.28,1.0,165.86,.12,.32,.07,ochre);
    solid('pump-guard',X-.58,.49,165.98,.13,.68,.13,ochre);
  }
  sign('fuel-sign','TOWN CENTER FUEL',bay.x,4.68,161.026,7.28,.47);
  mergeGroupByMaterial(batch);root.add(batch);
  return {root,grounds,colliders,room:{...rect(x,z,w-.49,d-.40),ceiling:4.34},
    building:{x,z,w,d,label:p.label},zone:{x:127,z:167,r:13,label:p.label},
    menu:[{offerId:PALMETTO_GROCERIES.id,...p.counter,radius:1.07}],bay};
}
