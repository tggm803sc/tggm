import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { DINER_DRIVE_LANE, PALMETTO_SNACK, PALMETTO_DRINK, PALMETTO_GROCERIES } from '../life/roadside-food.js';

const concrete=material('#8e8b7e',{roughness:.94});
const paving=material('#444346',{roughness:.95});
const enamel=material('#63332f',{roughness:.56});
const trim=material('#d1cab6',{roughness:.63});
const glow=new THREE.MeshBasicMaterial({color:'#ffe5ae'});
const paint=new THREE.MeshBasicMaterial({color:'#f5cc6b'});

function part(root,name,mat,size,position) {
  const mesh=box(...size,mat,position); mesh.name=name; mesh.receiveShadow=true; root.add(mesh); return mesh;
}
function plaque(root,name,title,line,{x,y,z,yaw=0,w=3.2,h=.65}) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(title+'\n'+line,{fg:'#ffe7af',bg:'#492824',width:768,height:176}));
  mesh.name=name; mesh.position.set(x,y,z); mesh.rotation.y=yaw; root.add(mesh);
}
function slab(root,grounds,name,x,z,w,d,mat,y=.09) {
  part(root,name,mat,[w,.08,d],[x,y-.04,z]);
  grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top:y,y,tag:name});
}
function solid(root,colliders,name,mat,w,h,d,x,y,z) {
  part(root,name,mat,[w,h,d],[x,y,z]);
  colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:y-h/2,maxY:y+h/2,tag:name});
}

export function buildMeridianDriveThru(parent) {
  const root=new THREE.Group(), grounds=[], colliders=[];
  root.name='meridian-drive-thru'; parent.add(root);
  const {entry,exit,pickup}=DINER_DRIVE_LANE;
  // The lane passes the *west* wall, away from the retail door and court.
  // The two aprons meet the ends of 8th and 9th Streets inside the map bounds.
  slab(root,grounds,'diner-drive-thru-lane',pickup.x,23,5.4,72,paving,.16);
  slab(root,grounds,'diner-drive-thru-entry',-142,entry.z,15.2,6.4,paving,.158);
  slab(root,grounds,'diner-drive-thru-exit',-142,exit.z,15.2,6.4,paving,.158);
  for(const z of [5,44]) {
    part(root,'diner-arrow-shaft',paint,[.14,.015,1.75],[pickup.x,.167,z]);
    for(const side of [-1,1]) {
      const stroke=part(root,'diner-arrow-tip',paint,[.14,.015,.88],[pickup.x+side*.26,.167,z-1.13]);
      stroke.rotation.y=side*Math.PI/4;
    }
  }
  part(root,'diner-stop-line',paint,[3.55,.016,.14],[pickup.x,.168,pickup.z-1.85]);
  part(root,'diner-drive-thru-frame',enamel,[.16,1.32,2.65],[-142.16,1.83,pickup.z]);
  part(root,'diner-drive-thru-lit-window',glow,[.06,1.01,2.32],[-142.26,1.86,pickup.z]);
  part(root,'diner-drive-thru-window-divider',enamel,[.13,1.06,.09],[-142.32,1.84,pickup.z]);
  part(root,'diner-drive-thru-counter',trim,[.62,.12,2.82],[-142.29,1.12,pickup.z]);
  plaque(root,'diner-drive-thru-sign','MERIDIAN DRIVE-THRU','SANDWICH & COFFEE · $9',
    {x:-142.26,y:3.10,z:pickup.z,yaw:-Math.PI/2});
  for(const face of [0,Math.PI])plaque(root,'diner-drive-thru-entry-sign','DRIVE-THRU','ENTER OFF 9TH STREET',
    {x:-148.75,y:1.46,z:55.5,w:1.55,h:.38,yaw:face});
  return {points:[pickup],grounds,colliders};
}

export function buildPalmettoMarket(parent,{x,z,side=1}) {
  const root=new THREE.Group(), grounds=[], colliders=[];
  root.name='palmetto-walk-in-market';parent.add(root);
  const w=15,d=8, floor=.095, front=z-side*d/2, rear=z+side*d/2;
  slab(root,grounds,'palmetto-market-floor',x,z,w,d,concrete,floor);
  slab(root,grounds,'palmetto-market-threshold',x,front-side*.46,2.2,1,trim,floor);
  const wallHeight=3.7;
  const wall=(name,size,at)=>solid(root,colliders,name,trim,...size,...at);
  wall('market-rear-wall',[w,wallHeight,.22],[x,wallHeight/2,rear]);
  for(const t of [-1,1]){
    wall('market-side-wall',[.22,wallHeight,d],[x+t*w/2,wallHeight/2,z]);
    // Break the facade around a 2.0 m walk-in doorway.
    wall('market-front-wall',[(w-2)/2,wallHeight,.22],[x+t*(w+2)/4,wallHeight/2,front]);
    part(root,'market-door-frame',enamel,[.12,2.58,.27],[x+t*.99,1.29,front]);
  }
  part(root,'market-door-lintel',trim,[2.06,1.16,.27],[x,3.12,front]);
  part(root,'market-ceiling-light',glow,[5.5,.05,.30],[x,3.55,z+side*1.3]);
  const points=[];
  for(const [dx,offer,hue] of [[-2,PALMETTO_SNACK,'#c46b3b'],[2,PALMETTO_DRINK,'#3f7174'],[4.9,PALMETTO_GROCERIES,'#4a6954']]){
    const counterZ=z+side*1.9;
    solid(root,colliders,'palmetto-'+offer.id,material(hue,{roughness:.62}),2.20,1.02,.81,x+dx,.61,counterZ);
    part(root,'market-countertop',trim,[2.28,.09,.9],[x+dx,1.15,counterZ]);
    for(const offset of [-.45,-.15,.15,.45]){
      part(root,'market-counter-stock',material(offset>0?'#f7c666':hue),
        [.15,.22,.16],[x+dx+offset,1.31,counterZ]);
    }
    plaque(root,'market-menu-'+offer.id,offer.label.toUpperCase(),`${offer.inventoryId?'TAKE HOME':'TO GO'} · $${offer.price}`,
      {x:x+dx,y:2.28,z:counterZ-side*.5,yaw:side>0?Math.PI:0,w:1.9,h:.48});
    points.push({offerId:offer.id,x:x+dx,z:z+side*.63,radius:1.02});
  }
  for(const dx of [-5.6,-3.9]){
    solid(root,colliders,'market-produce-rack',enamel,1.40,.89,1.15,x+dx,.54,z-side*.75);
    for(const ox of [-.38,0,.38])for(const oz of [-.30,.25])
      part(root,'market-produce-bin',trim,[.29,.14,.32],[x+dx+ox,1.05,z-side*.75+oz]);
  }
  const light=new THREE.PointLight('#ffe7bd',17,9,2);
  light.position.set(x,3.34,z); root.add(light);
  return {points,grounds,colliders};
}
