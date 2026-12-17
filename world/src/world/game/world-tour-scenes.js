
import * as THREE from 'three';
import { box, material, objectiveRing, roadMarking, signBoard } from './meshes.js';
import { CLT_SCENE, HUB_SCENE, TOUR_HUBS, TOUR_SPOTS } from '../world-tour.js';

/**
 * Authored TGG district slices, not airport wayfinding or third-party map tiles.
 * Shared geometry grammar keeps each hub small enough to open fully offline.
 */
const bounds = {minX:-20,maxX:20,minZ:-19,maxZ:19};
const colors = {
  asphalt:'#323b49', terrazzo:'#818d9b', ceiling:'#ccd1d4', wall:'#394859',
  glass:'#7294ad', railing:'#2a3543', taxi:'#f4bc59',
};
function kit(id, accent) {
  const root=new THREE.Group();
  root.name=id;
  const colliders=[];
  const mats=new Map();
  const painted=(color,lit)=> {
    const key=color+String(lit);
    if (!mats.has(key)) mats.set(key,material(color,{roughness:0.78,metalness:0.06,emissive:color,emissiveIntensity:lit?0.30:0.11}));
    return mats.get(key);
  };
  function block(x,y,z,w,h,d,color,{solid=false,lit=false}={}) {
    const m=box(w,h,d,painted(color,lit),[x,y,z]);root.add(m);
    if (solid) colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:0,maxY:y+h/2,tag:'tour-fixture'});
    return m;
  }
  function board(title,subtitle,x,y,z,width=6) {
    const sign=signBoard(title,subtitle,{width,height:width*0.30,color:accent});
    sign.position.set(x,y,z);root.add(sign);
  }
  function stripe(x,z,w,d,turn=0) {
    root.add(roadMarking(w,d,[x,0,z],turn));
  }
  function seat(x,z) {
    block(x,.49,z,2.1,.19,.65,colors.wall,{solid:true});
    block(x,.73,z-.25,2.1,.52,.13,colors.glass);
    block(x-.78,.20,z,.15,.4,.54,colors.railing);
    block(x+.78,.20,z,.15,.4,.54,colors.railing);
  }
  function marker() {
    const m=objectiveRing(1.0);
    m.name='tour-next-stop';m.visible=false;root.add(m);return m;
  }
  function result(spawn, buildings, name) {
    block(0,-.18,0,40,.34,38,colors.asphalt);
    return {
      root,colliders,bounds,npcs:[],map:{roads:[{x:0,z:12,w:39,d:5}],buildings},
      grounds:[{...bounds,top:0,y:0,tag:'tour-floor'}],
      spawn,freeRoamSpawn:spawn,tourMarker:marker(),tourPlace:name,
    };
  }
  return {block,board,stripe,seat,result};
}

export function buildCltTerminal() {
  const {block,board,stripe,seat,result}=kit(CLT_SCENE,'#8ce6ff');
  block(0,-.07,-3.7,25,.13,21.5,colors.terrazzo);
  block(0,3.8,-3.7,25,.36,21.7,colors.ceiling);
  block(0,3.2,8.1,26,.34,3.4,colors.wall);
  block(-12.4,1.8,-3.7,.30,3.6,21.4,colors.glass,{solid:true});
  block(12.4,1.8,-3.7,.30,3.6,21.4,colors.glass,{solid:true});
  block(0,1.8,-14.3,25,3.6,.45,colors.wall,{solid:true});
  for (const x of [-8,8]) {
    block(x,1.55,7.0,8.35,3.1,.30,colors.glass,{solid:true});
    for(let i=-1;i<=1;i++) block(x+i*2.75,1.55,7.18,.15,3.1,.15,colors.railing);
  }
  for (const x of [-9.7,9.7,-4.5,4.5]) {
    block(x,3.52,-2.75,.19,.15,17.3,'#ecf7ff',{lit:true});
  }
  board('Charlotte Douglas','CLT · TGG terminal',0,5.10,7.55,11);
  board('Check-in','Round trip desk',-5,2.45,-.65,4.0);
  board('Arrivals','Baggage & landside pickup',5,2.45,-.65,4.0);
  board('Gate A1','Commercial departures',-5,2.85,-10.1,5.3);
  board('Gate C2','Private charter',5,2.85,-10.1,5.3);
  board('Pickup','Landside · Lane 2',6,2.2,14.3,4.1);
  block(-5,.50,-.85,3.6,1.0,1.0,colors.railing,{solid:true});
  block(5,.36,-.95,3.6,.72,.96,colors.railing,{solid:true});
  seat(-10,-7);seat(10,-7);seat(-10,3);seat(10,3);
  for (const x of [-9,-6,-3,0,3,6,9]) stripe(x,9.8,1.5,.11);
  for (const x of [-15,-10,10,15]) stripe(x,13,.15,1.9);
  block(8.3,.72,13.2,2.4,1.2,1.1,colors.taxi,{solid:true});
  block(8.3,1.39,13.2,1.4,.35,.92,colors.glass);
  const scene=result(TOUR_SPOTS.cltCurb,[{x:0,z:-4,w:25,d:21,label:'CLT · Terminal'}],'Charlotte Douglas · CLT');
  scene.cameraRooms=[{minX:-12.3,maxX:12.3,minZ:-14.1,maxZ:7.0,ceiling:3.62}];
  return scene;
}
export function buildTourHub(hubId) {
  const hub=TOUR_HUBS.find(h=>h.id===hubId)||TOUR_HUBS[0];
  const {block,board,stripe,seat,result}=kit(HUB_SCENE,hub.color);
  // Each city has an authored skyline, a distinct palette and its own venue.
  hub.skyline.forEach((h,i)=>{
    const x=-16+i*6.3;
    block(x,h/2,-17.2,4.9,h,2.25,i%2===0?'#35475f':'#47546a',{solid:true});
    for(let floor=1;floor<h-1;floor+=2) block(x,floor,-16.03,3.5,.36,.10,hub.color,{lit:true});
  });
  block(0,-.055,-2.4,16,.10,23,colors.terrazzo);
  block(0,2,-11.2,15.2,4,.42,colors.wall,{solid:true});
  block(-7.5,1.6,-6,.40,3.2,10.0,colors.wall,{solid:true});
  block(7.5,1.6,-6,.40,3.2,10.0,colors.wall,{solid:true});
  block(0,.12,-9.6,10,.24,.84,hub.color,{lit:true});
  block(0,3.85,-7.7,12,.17,.28,hub.color,{lit:true});
  seat(-5.1,-6);seat(5.1,-6);seat(-5.1,-2.0);seat(5.1,-2.0);
  board(hub.venue,'TGG World Tour · Soundcheck',0,2.8,-10.8,8);
  board(hub.city,`Local arrivals · ${hub.code}`,0,3.1,13.2,7.5);
  board('Venue check-in','Continue on your TGG Phone',0,2.65,-2.85,6.3);
  board('Return gate','Board for CLT',8,2.15,1.2,4.7);
  for (const x of [-5,-2,1,4]) stripe(x,9.4,.11,2.0);
  return result(TOUR_SPOTS.hubCurb,[{x:0,z:-6,w:15,d:10,label:hub.venue}],`${hub.city} · ${hub.venue}`);
}
