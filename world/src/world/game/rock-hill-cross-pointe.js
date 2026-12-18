import * as THREE from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { CROSS_POINTE_FUEL_BAY } from '../life/chester-fuel-bay.js';
import { PALMETTO_GROCERIES } from '../life/roadside-food.js';

// Original roadside plaza inspired by the Cross Pointe retail corridor off
// Dave Lyle Blvd. Not the surveyed entrances or branding of the real stores.
// https://www.samsclub.com/club/6236-rock-hill-sc/fuel-center
export const ROCK_HILL_CROSS_POINTE = Object.freeze({
  id:'rock-hill-cross-pointe', label:'Cross Pointe Market & Fuel',
  from:Object.freeze({x:-87,z:435}), parking:Object.freeze({x:-101,z:435}),
  door:Object.freeze({x:-101,z:426.8}), counter:Object.freeze({x:-101,z:420.7}),
  x:-101,z:421.8,w:15.8,d:10,bay:CROSS_POINTE_FUEL_BAY,
});

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});

export function buildRockHillCrossPointe(){
  const p=ROCK_HILL_CROSS_POINTE,{id,x,z,w,d,bay}=p;
  const face=p.door.z;
  const root=new THREE.Group(),batch=new THREE.Group(),grounds=[],colliders=[];
  root.name=id;
  const surface=material('#49494a',{roughness:.99});
  const concrete=material('#c4bca4',{roughness:.97,map:chesterFinish('concrete')});
  const brick=material('#9f6a54',{roughness:.95,map:chesterFinish('brick')});
  const cream=material('#e0ce9a',{roughness:.82});
  const green=material('#285c55',{roughness:.70});
  const glass=material('#6a929b',{roughness:.27,metalness:.28});
  const metal=material('#a8b4b0',{roughness:.56,metalness:.36});
  const light=material('#fff3c4',{emissive:'#e8be76',emissiveIntensity:.82});
  const black=material('#2c3739',{roughness:.83});
  const gold=material('#dca44e',{roughness:.74});
  const produce=['#b5433c','#ca8e3d','#639658','#dfc878'].map(c=>material(c));
  function mesh(n,X,Y,Z,W,H,D,m){
    const o=box(W,H,D,m,[X,Y,Z]);o.name=id+'-'+n;
    if(m.map) projectChesterUV(o.geometry,2.1);
    batch.add(o);return o;
  }
  function solid(n,X,Y,Z,W,H,D,m){
    mesh(n,X,Y,Z,W,H,D,m);colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:id+'-'+n});
  }
  function floor(n,X,Z,W,D,top,m){
    mesh(n,X,top-.035,Z,W,.07,D,m);
    grounds.push({...rect(X,Z,W,D),y:top,top,tag:id+'-'+n});
  }
  function sign(n,label,X,Y,Z,W,H,m,yaw=0){
    const o=new THREE.Mesh(new THREE.PlaneGeometry(W,H),readableSignMaterial(label,{bg:m,fg:'#fff3d6',width:768,height:192}));
    o.name=id+'-'+n;o.userData.tggSignText=label;
    o.position.set(X,Y,Z);o.rotation.y=yaw;root.add(o);
  }
  // Join flush with the inside of the existing turnaround pavement. Do not
  // put shop walls, poles or pump islands on the turnaround or through lanes.
  floor('driveway',-91.35,435,9.0,6.9,.069,surface);
  floor('forecourt',-105.0,436.30,20.2,12.6,.073,surface);
  floor('public-walk',x,430.70,2.55,6.22,.101,concrete);
  floor('storefront-walk',x,427.52,16.12,2.32,.112,concrete);
  floor('shopping-floor',x,z,w,d,.13,concrete);
  for(const Z of [bay.minZ,bay.maxZ]){
    mesh('fuel-edge-line',bay.x,.079,Z,bay.maxX-bay.minX,.009,.075,gold);
  }
  for(const X of [bay.minX,bay.maxX]){
    mesh('fuel-stop-line',X,.079,bay.z,.095,.009,bay.maxZ-bay.minZ,gold);
  }
  // Walk-in grocery. Park off the main lanes, then follow the central path.
  solid('rear-wall',x,2.33,z-d/2,w,4.4,.3,brick);
  for(const s of [-1,1]){
    solid('side-wall',x+s*(w/2-.13),2.33,z,.26,4.4,d,brick);
    const X=x+s*4.63;
    solid('storefront-base',X,.55,face,6.6,.85,.29,brick);
    solid('storefront-glass',X,1.96,face,6.6,1.98,.14,glass);
    solid('storefront-top',X,3.76,face,6.6,1.62,.31,brick);
    for(const off of [1.26,3.51,5.79,7.85])mesh('window-post',x+s*off,2,face+.12,.13,2.08,.19,green);
    solid('produce-rack',x+s*4.46,.6,z+.95,2.05,.92,1.45,cream);
    solid('grocery-shelves',x+s*5.45,1.04,z-1.38,2.68,1.82,.95,green);
    for(let j=0;j<3;j++){
      mesh('shelf-board',x+s*5.45,.49+j*.46,z-1.34,2.79,.07,1.04,cream);
      for(let i=0;i<6;i++)mesh('boxed-groceries',x+s*5.45-1.08+i*.43,.68+j*.46,z-1.0,.23,.28,.19,produce[(i+j)%4]);
    }
    for(let j=0;j<3;j++)for(let k=0;k<2;k++)mesh('produce-bin',x+s*4.46-.66+j*.66,1.10,z+.64+k*.64,.49,.19,.48,produce[(j+k)%4]);
    mesh('market-light',x+s*3.0,4.34,z,2.9,.065,.22,light);
  }
  mesh('roof',x,4.56,z,w+.43,.24,d+.39,green);
  mesh('cornice',x,4.48,face+.11,w+.36,.18,.45,cream);
  mesh('transom',x,3.8,face,2.73,1.57,.32,green);
  mesh('canopy',x,3.04,face+.65,4.9,.18,1.7,green);
  mesh('canopy-light',x,2.92,face+.47,2.87,.06,.22,light);
  sign('market-name','CROSS POINTE\nMARKET',x,3.85,face+.31,5.15,1.00,'#254f47');
  solid('counter',x,.63,419.44,3.30,1.0,1.06,green);
  mesh('countertop',x,1.17,419.47,3.44,.12,1.17,cream);
  mesh('register',x+.89,1.38,419.43,.36,.27,.30,black);
  mesh('groceries',x-.74,1.36,419.45,.34,.26,.30,gold);
  sign('grocery-price','BAG OF GROCERIES\nTAKE HOME · $'+PALMETTO_GROCERIES.price,x,2.2,419.54,2.78,.62,'#254f47');

  // Staffed display geometry, with a normal transactional car-side fuel bay.
  const canopyZ=bay.z+1.18;
  mesh('fuel-canopy',bay.x,4.01,canopyZ,10.46,.28,4.30,green);
  mesh('fuel-canopy-trim',bay.x,4.03,canopyZ-2.167,10.53,.26,.09,cream);
  for(const X of [bay.x-4.85,bay.x+4.85]){
    solid('fuel-post',X,1.95,canopyZ+1.80,.29,3.80,.29,metal);
    mesh('fuel-light',X*.12+bay.x*.88,3.84,canopyZ,2.40,.05,.20,light);
    mesh('pump-island-bumper',X,.28,canopyZ+1.40,.18,.42,.18,gold);
  }
  for(const X of [bay.x-2.1,bay.x+2.1]){
    solid('pump',X,.93,bay.z+2.4,.74,1.71,.61,green);
    mesh('pump-screen',X,1.22,bay.z+2.081,.49,.37,.042,black);
    mesh('pump-reader',X+.20,.85,bay.z+2.071,.16,.22,.07,cream);
    mesh('pump-nozzle-cradle',X-.32,.79,bay.z+2.05,.11,.36,.13,black);
  }
  sign('fuel-name','CROSS POINTE FUEL',bay.x,4.10,canopyZ-2.227,6.69,.53,'#254f47',Math.PI);
  sign('driveway-sign','MARKET & FUEL',-94.2,2.15,431.0,2.69,.66,'#254f47',Math.PI/2);
  solid('driveway-sign-post',-94.23,.98,431.0,.105,1.95,.105,green);
  mergeGroupByMaterial(batch);root.add(batch);
  return {root,grounds,colliders,clearings:[rect(-103.8,429.8,23.7,28.2),rect(-91.4,435,9.2,7.2)],
    room:{...rect(x,z,w-.50,d-.47),ceiling:4.35},
    building:{x,z,w,d,label:p.label},zone:{x:-102,z:433,r:7,label:p.label},
    menu:[{offerId:PALMETTO_GROCERIES.id,...p.counter,radius:1.02}],bay};
}
