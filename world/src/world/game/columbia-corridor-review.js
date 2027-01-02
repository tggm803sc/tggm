import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { COLUMBIA_APPROACH, COLUMBIA_ARRIVAL } from '../data/columbia-corridor-review.js';

function surface(info,mat,x,z,w,d,top,tag){
 const mesh=box(w,.12,d,mat,[x,top-.06,z]);mesh.name=tag;mesh.receiveShadow=true;info.root.add(mesh);
 info.grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top,y:top,tag});
}
function road(info,x,z0,z1,w,label){
 surface(info,info.asphalt,x,(z0+z1)/2,w,Math.abs(z1-z0),.091,label);
 info.map.roads.push({from:{x,z:z0},to:{x,z:z1},width:w,label});
}
function wall(info,mat,x,z,w,d,height,tag){
 const mesh=box(w,height,d,mat,[x,height/2,z]);mesh.name=tag;mesh.castShadow=true;info.root.add(mesh);
 info.colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,maxY:height,tag});
}
function sign(info,text,x,z,heading,tag){
 const post=box(.18,4.4,.18,info.steel,[x,2.2,z]);info.root.add(post);
 const board=box(7.8,1.8,.13,readableSignMaterial(text,{bg:'#184a32'}),[x,4.4,z]);
 board.rotation.y=heading;board.name=tag;board.userData.tggSignText=text;info.root.add(board);
}
function paint(info,x,z0,z1,color,dashed=false){
 const mat=new THREE.MeshBasicMaterial({color});const len=Math.abs(z1-z0);
 if(!dashed){info.root.add(box(.13,.012,len,mat,[x,.105,(z0+z1)/2]));return}
 const n=Math.floor(len/13),mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.13,.012,4.8),mat,n);
 for(let i=0;i<n;i++)mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,.105,Math.min(z0,z1)+6+i*13));
 mesh.computeBoundingSphere();info.root.add(mesh);
}
function create(id,bounds,spawn,vanSpawn){
 const root=new THREE.Group();root.name=id;
 const asphalt=material('#383d42',{roughness:.92}),steel=material('#787d80',{metalness:.35}),concrete=material('#b3b0a0');
 return {root,asphalt,steel,concrete,roads:[asphalt],grounds:[],colliders:[],npcs:[],bounds,spawn,vanSpawn,map:{roads:[],buildings:[],markers:[]}};
}
function conifers(info,zStart,zLength,settings){
 const n=settings.mobile||settings.detail==='low'?36:72;
 const trees=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,8),material('#3c5940'),n);
 const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.25,1,6),material('#675746'),n);
 for(let i=0;i<n;i++){const z=zStart+(i*47%zLength),x=i%2?-21-(i*17%22):53+(i*13%23),ht=4.5+i%5;
  trees.setMatrixAt(i,new THREE.Matrix4().makeScale(1.8,ht,1.8).setPosition(x,ht/2+1.5,z));
  trunks.setMatrixAt(i,new THREE.Matrix4().makeScale(1,3,1).setPosition(x,1.5,z));}
 trees.computeBoundingSphere();trunks.computeBoundingSphere();info.root.add(trees,trunks);
}
export function buildColumbiaApproach({settings={}}={}){
 const info=create(COLUMBIA_APPROACH,{minX:-47,maxX:80,minZ:-8,maxZ:520},{x:28,z:499,heading:Math.PI},{x:28,z:506,heading:Math.PI});
 surface(info,material('#485e3e'),16.5,255,136,554,0,'midlands-verge');
 road(info,28,-12,526,13.5,'I-77 South / Columbia');road(info,5,-12,526,13.5,'I-77 North / Chester');
 for(const [x,dir] of [[28,-1],[5,1]]){
  paint(info,x,-12,526,'#ece8de',true);
  paint(info,x-6.25,-12,526,dir===-1?'#ede8d6':'#d7b667');
  paint(info,x+6.25,-12,526,dir===-1?'#d7b667':'#ede8d6');
 }
 wall(info,info.concrete,16.5,255,1.05,530,.85,'midlands-median');
 wall(info,info.steel,-2.2,255,.18,522,.8,'midlands-west-rail');
 wall(info,info.steel,35.2,255,.18,522,.8,'midlands-east-rail');
 sign(info,'I-77 SOUTH\nCOLUMBIA',39,470,0,'columbia-route-welcome');
 sign(info,'EXIT 32\nPEACH ROAD',39,355,0,'columbia-sign-peach-road');
 sign(info,'EXIT 24\nUS-21',39,230,0,'columbia-sign-us21');
 sign(info,'EXIT 16\nI-20 / COLUMBIA',39,105,0,'columbia-sign-i20');
 sign(info,'COLUMBIA\nCONTINUE SOUTH',39,26,0,'columbia-sign-arrival');
 sign(info,'I-77 NORTH\nCHESTER / SC-9',-6,477,Math.PI,'columbia-sign-north-return');
 // The numbered junction landmarks are signs along this compressed through
 // road; ramps beyond the route remain scenery, not falsely selectable exits.
 info.map.markers.push({x:28,z:355,label:'Exit 32 / Peach Road (through route)',kind:'nav'},
 {x:28,z:230,label:'Exit 24 / US-21 (through route)',kind:'nav'},
 {x:28,z:105,label:'Exit 16 / I-20 (through route)',kind:'nav'});
 conifers(info,-5,515,settings);
 return info;
}
function block(info,x,z,w,d,height,color,label){
 const facade=material(color),roof=material('#4b4e50');
 wall(info,facade,x,z,w,d,height,'columbia-building:'+label);
 const cap=box(w+.35,.24,d+.35,roof,[x,height+.12,z]);cap.castShadow=true;info.root.add(cap);
 const glass=material('#344e5d',{roughness:.35,metalness:.15});
 const levels=Math.max(1,Math.floor(height/3.2)),rows=Math.max(2,Math.floor(d/3));
 for(let k=0;k<levels;k++)for(let j=0;j<rows;j++){
  const pane=box(.08,1.28,1.5,glass,[x+(x>0?-1:1)*(w/2+.045),1.95+k*3,z-d/2+(j+.5)*d/rows]);info.root.add(pane);
 }
 info.map.buildings.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,label});
}
export function buildColumbiaArrival({settings={}}={}){
 const info=create(COLUMBIA_ARRIVAL,{minX:-53,maxX:53,minZ:-62,maxZ:91},{x:11,z:63,heading:Math.PI},{x:4,z:75,heading:Math.PI});
 surface(info,material('#576244'),0,15,110,164,0,'columbia-ground');
 road(info,0,-56,94,16,'Columbia arrival avenue');
 surface(info,info.asphalt,20,0,24,32,.091,'columbia-parking-plaza');
 info.map.roads.push({from:{x:0,z:0},to:{x:31,z:0},width:9,label:'Arrival parking'});
 // Two curbed walkways and a public pedestrian forecourt, with a clear access
 // break to the parking lot. They are surfaces rather than imaginary rooms.
 surface(info,info.concrete,-10.2,15,4,150,.145,'columbia-west-sidewalk');
 for(const [z,d] of [[-39,35],[50,73]])surface(info,info.concrete,10.2,z,4,d,.145,'columbia-east-sidewalk');
 surface(info,info.concrete,23,-21,28,9,.145,'columbia-welcome-plaza');
 paint(info,0,-54,92,'#dbc17d',true);
 for(let z=-12;z<=12;z+=5){info.root.add(box(5,.012,.12,material('#e4e4d9'),[25,.105,z]));}
 block(info,-28,32,21,28,11.4,'#a49788','Midlands office frontage');
 block(info,-29,-12,23,23,8.5,'#9b6b55','Columbia brick frontage');
 block(info,36,40,24,28,14,'#a8a39a','Arrival office frontage');
 block(info,36,-36,22,24,7.2,'#b49e76','Midlands welcome frontage');
 sign(info,'WELCOME TO\nCOLUMBIA',14,68,0,'columbia-arrival-sign');
 sign(info,'PARKING / PLAZA\nLOCAL STREET',15,14,0,'columbia-parking-sign');
 sign(info,'I-77 NORTH\nCHESTER',-14,73,Math.PI,'columbia-return-sign');
 wall(info,info.concrete,0,-58,16,.35,.8,'columbia-road-end');
 info.map.markers.push({x:14,z:68,label:'Columbia arrival',kind:'nav'},{x:24,z:0,label:'Public parking',kind:'nav'},{x:23,z:-21,label:'Welcome plaza',kind:'location'});
 return info;
}
