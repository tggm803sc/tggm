import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';

export const UNDERTOW_SCENE='scene-undertow';
export const UNDERTOW_PROFILE=Object.freeze({reverbSend:.85,occlusion:.75});
export const UNDERTOW_EXITS=Object.freeze([
  Object.freeze({id:'harbor-row',label:'Harbor Row',surface:{x:39,z:135.4,heading:Math.PI/2},below:{x:0,z:22,heading:Math.PI}}),
  Object.freeze({id:'808-avenue',label:'808 Avenue',surface:{x:-124,z:-106.4,heading:0},below:{x:0,z:-24,heading:0}}),
  Object.freeze({id:'cypher-plaza',label:'Cypher Plaza',surface:{x:-81.7,z:29.4,heading:0},below:{x:-24,z:0,heading:Math.PI/2}}),
  Object.freeze({id:'motors-yard',label:'TGG Motors Yard',surface:{x:107,z:74.2,heading:Math.PI/2},below:{x:24,z:0,heading:-Math.PI/2}}),
]);
export function undertowClosed(save){
  const flags=save?.world?.story?.flags;
  return flags?.undertowBlackout===true&&flags?.undertowRestored!==true;
}
function sign(root,text,x,y,z,heading){
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.1,0.7), readableSignMaterial(text,{bg:'#20383f',width:384,height:100}));
  board.position.set(x,y,z);board.rotation.y=heading;root.add(board);
}
export function addUndertowEntrances(info){
  const rim = material('#37464b',{metalness:.7,roughness:.48});
  const stripe = material('#a6c590',{roughness:1});
  for(const exit of UNDERTOW_EXITS){
    const {x,z}=exit.surface;
    const groundTop=Math.max(.025,...(info.grounds||[]).filter(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ&&b.top<.9).map(b=>b.top));
    const pad=new THREE.Mesh(new THREE.CircleGeometry(.51,12),rim);
    pad.name='undertow-hatch-'+exit.id;pad.rotation.x=-Math.PI/2;pad.position.set(x,groundTop+.025,z);
    info.root.add(pad);
    for(const offset of [-.24,0,.24])info.root.add(box(.64,.012,.036,stripe,[x,groundTop+.035,z+offset]));
  }
}
export function buildUndertow({mobile=false}={}){
  const root=new THREE.Group();root.name='undertow-service-tunnels';
  const concrete=material('#4d5658',{roughness:.65,metalness:.07});
  const wet=material('#283537',{roughness:.31,metalness:.31});
  const steel=material('#69777a',{roughness:.5,metalness:.5});
  const lights=new THREE.MeshBasicMaterial({color:'#91c3af'});
  const endDoor=material('#334746',{roughness:.56,metalness:.4});
  const grounds=[],colliders=[];
  const floor=(x,z,w,d)=>{
    root.add(box(w,.18,d,wet,[x,-.09,z]));
    grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,tag:'undertow-walkway',top:0,y:0});
  };
  const wall=(x,z,w,d)=>{
    root.add(box(w,3.5,d,concrete,[x,1.75,z]));
    colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:0,maxY:3.5,tag:'undertow-wall'});
  };
  floor(0,0,56,5.8);floor(0,-15.55,5.8,25.3);floor(0,15.55,5.8,25.3);
  wall(15.55,3.12,25.3,.45);wall(15.55,-3.12,25.3,.45);
  wall(-15.55,3.12,25.3,.45);wall(-15.55,-3.12,25.3,.45);
  wall(3.12,15.55,.45,25.3);wall(-3.12,15.55,.45,25.3);
  wall(3.12,-15.55,.45,25.3);wall(-3.12,-15.55,.45,25.3);
  wall(0,28,5.8,.45);wall(0,-28,5.8,.45);wall(28,0,.45,5.8);wall(-28,0,.45,5.8);
  root.add(box(56,.17,5.8,concrete,[0,3.58,0]),
    box(5.8,.17,25.1,concrete,[0,3.58,-15.45]),box(5.8,.17,25.1,concrete,[0,3.58,15.45]));
  // Static conduit and inset floor channels, no particles or dynamic lights on low.
  root.add(box(52,.09,.14,steel,[0,2.98,2.55]),box(.14,.09,52,steel,[2.55,2.98,0]));
  for(const i of [-21,-9,9,21]){
    root.add(box(.46,.08,.17,lights,[i,3.12,-1.8]),box(.17,.08,.46,lights,[-1.8,3.12,i]));
    root.add(box(3.7,.012,.18,steel,[i,.012,0]),box(.18,.012,3.7,steel,[0,.012,i]));
  }
  for(const exit of UNDERTOW_EXITS){
    const {x,z,heading}=exit.below;
    const dx=Math.sin(-heading), dz=-Math.cos(heading);
    const dx2=-Math.sin(heading),dz2=-Math.cos(heading);
    const doorway=box(1.7,2.42,.14,endDoor,[x+dx2*2.55,1.22,z+dz2*2.55]);
    doorway.rotation.y=heading;root.add(doorway);
    sign(root,exit.label,x+dx*2.38,2.2,z+dz*2.38,heading);
  }
  if(!mobile){
    for(const [x,z] of [[0,0],[14,0],[-14,0],[0,14],[0,-14]]){
      const lamp=new THREE.PointLight('#b4ebda',12,14,1.45);lamp.position.set(x,2.95,z);root.add(lamp);
    }
  }
  return {
    root,grounds,colliders,bounds:{minX:-27.55,maxX:27.55,minZ:-27.55,maxZ:27.55},
    spawn:{x:0,z:19,heading:Math.PI},map:{name:'The Undertow',roads:[],buildings:[]},
    cameraRooms:[{minX:-28,maxX:28,minZ:-28,maxZ:28,ceiling:3.4}],
  };
}
