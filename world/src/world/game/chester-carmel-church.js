import * as THREE from 'three';
import { readableSignMaterial } from './meshes.js';
import { chesterFinish } from './chester-residential-materials.js';

// Compressed game placement near the Walnut crossing, not a surveyed footprint.
// State Historic Preservation Office, HC12001 pp. 26 & 41 (architecture and history).
export const CHESTER_CARMEL = Object.freeze({
  id:'carmel-presbyterian-church', label:'Carmel Presbyterian Church',
  x:-203, z:54, heading:Math.PI/2,
  entry:Object.freeze({x:-194.6,z:54,y:.12}),
  approach:Object.freeze({x:-183,z:54,y:.07}),
  exhibit:Object.freeze({x:-209.1,z:54,y:.12,radius:1.7}),
  bounds:Object.freeze({minX:-218,maxX:-174.5,minZ:43,maxZ:65}),
});
const C=CHESTER_CARMEL;
const unit=new THREE.BoxGeometry(1,1,1);
const maps=new Map();
function finish(kind,u,v){
  if(!maps.has(kind)){const map=chesterFinish(kind).clone();map.repeat.set(u,v);map.needsUpdate=true;maps.set(kind,map);}
  return maps.get(kind);
}
const std=(color,map,emissive)=>new THREE.MeshStandardMaterial({color,...(map?{map}:{}),roughness:.85,
  ...(emissive?{emissive,emissiveIntensity:.46}:{})});
const archShape=(w,h)=>{
  const r=w/2;
  return new THREE.Shape().moveTo(-r,0).lineTo(r,0).lineTo(r,h-r)
    .absarc(0,h-r,r,0,Math.PI).closePath();
};
const geometry={};
const getArch=(w,h)=>geometry[w+':'+h]??=new THREE.ShapeGeometry(archShape(w,h),10);
export function buildChesterCarmelChurch() {
  const root=new THREE.Group();root.name='chester-carmel-presbyterian-church';
  root.position.set(C.x,0,C.z);root.rotation.y=C.heading;
  const colliders=[],grounds=[], batches=new Map();
  const brick=std(0xba998f,finish('brick',6,5));
  const header=std(0x774637), stone=std(0xa69380,finish('limestone',3,2));
  const roof=std(0x525659,finish('shingles',5,3));
  const plaster=std(0xcdb89a), wood=std(0x583921,finish('clapboard',4,4));
  const trim=std(0x261d18), amber=std(0xddad69,null,0xe2a648), blue=std(0x50718c,null,0x426290);
  const concrete=std(0xb3a796,finish('concrete',2,2));
  function box(m,x,y,z,w,h,d,rotation=0){
    if(!batches.has(m))batches.set(m,[]);
    batches.get(m).push([x,y,z,w,h,d,rotation]);
  }
  function bounds(x,z,w,d){return {minX:C.x+z-d/2,maxX:C.x+z+d/2,minZ:C.z-x-w/2,maxZ:C.z-x+w/2};}
  function solid(tag,x,y,z,w,h,d){colliders.push({...bounds(x,z,w,d),minY:y-h/2,maxY:y+h/2,tag:'chester-carmel-'+tag});}
  function slab(tag,m,x,z,w,d,top){
    box(m,x,top-.055,z,w,.11,d);grounds.push({...bounds(x,z,w,d),top,y:top,tag:'chester-carmel-'+tag});
  }
  function pane(w,h,x,y,z,m,angle=0){
    const panel=new THREE.Mesh(getArch(w,h),m);panel.rotation.y=angle;panel.position.set(x,y,z);root.add(panel);
  }
  function inscription(lines,x,y,z,w,h){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(lines.join('\n'),{
      width:1024,height:512,bg:'#241e18',fg:'#eeddb9',
    }));mesh.position.set(x,y,z);root.add(mesh);
  }
  // A flush approach alongside the historic-looking low stone stair wings.
  slab('approach',concrete,0,19.93,2.7,15.84,.065);
  slab('landing',stone,0,10.3,6.7,3.5,.10);
  slab('floor',wood,0,0,16.4,18.4,.12);
  for (const side of [-1,1]) {
    for(let i=0;i<3;i++)box(stone,side*2.45,.026+i*.016,11.85-i*.43,1.55,.052+i*.032,.48);
    box(stone,side*3.3,.24,10.7,.26,.48,2.6);
    solid('landing-wing',side*3.3,.24,10.7,.26,.48,2.6);
    box(brick,side*8.3,3.35,0,.46,6.7,18.3);
    solid('side-wall',side*8.3,3.35,0,.46,6.7,18.3);
    box(plaster,side*8.06,2.05,0,.046,3.9,18.0);
    box(brick,side*5.0,3.35,9.16,6.65,6.7,.47);
    solid('front-wall',side*5.0,3.35,9.16,6.65,6.7,.47);
    box(brick,side*1.8,4.8,9.16,.3,3.8,.47);
    for(const z of [-6,-2,2,6]){
      box(stone,side*8.6,2.45,z+1.63,.59,4.9,.65);
      box(header,side*8.76,4.7,z+1.63,.68,.55,.77);
      solid('buttress',side*8.6,2.45,z+1.63,.59,4.9,.65);
      pane(1.68,3.05,side*8.536,2.0,z,stone,side*Math.PI/2);
      pane(1.37,2.8,side*8.551,2.14,z,blue,side*Math.PI/2);
      pane(1.32,2.7,side*8.012,2.16,z,amber,-side*Math.PI/2);
      box(trim,side*8.575,3.02,z,.07,1.68,.065);
      box(stone,side*8.54,1.98,z,.26,.14,1.8);
    }
    box(header,side*8.51,5.59,0,.21,.26,18.4);
    box(stone,side*8.51,.46,0,.25,.82,18.4);
    for(let z=-8.7;z<9;z+=.46)box(header,side*8.68,5.72,z,.15,.14,.22);
    for(let z=-3.9;z<5;z+=2.25){
      const x=side*4.72;
      box(wood,x,.60,z,4.0,.16,.63);box(wood,x,.99,z-.31,4.0,.64,.11);
      for(const s of [-1,1])box(trim,x+s*1.72,.34,z,.15,.48,.57);
      solid('pew',x,.62,z,4.0,1.03,.82);
    }
  }
  box(brick,0,3.35,-9.18,17,6.7,.43);
  solid('rear-wall',0,3.35,-9.18,17,6.7,.43);
  box(plaster,0,2.78,-8.94,16.25,5.3,.08);
  // Lintel and stone archivolt leave the centered door genuinely open.
  box(brick,0,5.22,9.15,3.35,2.96,.46);
  for(let i=0;i<=12;i++){
    const a=Math.PI*i/12;box(stone,Math.cos(a)*1.80,2.32+Math.sin(a)*1.80,9.47,.36,.32,.24,a+Math.PI/2);
  }
  for(const side of [-1,1])box(stone,side*1.76,1.25,9.47,.24,2.5,.28);
  const gable=new THREE.Shape().moveTo(-8.58,6.56).lineTo(8.58,6.56).lineTo(0,11.6).closePath();
  for(const [z,rot] of [[9.2,0],[-9.2,Math.PI]]){
    const m=new THREE.Mesh(new THREE.ShapeGeometry(gable),brick);m.position.z=z;m.rotation.y=rot;root.add(m);
  }
  const half=8.68,rise=5.01,tilt=Math.atan(rise/half);
  for(const side of [-1,1]) box(roof,side*half/2,6.69+rise/2,0,Math.hypot(half,rise),.23,19.1,-side*tilt);
  pane(2.0,2.30,0,7.45,9.33,stone);pane(1.68,1.97,0,7.62,9.36,blue);
  box(trim,0,8.6,9.39,.075,1.7,.07);
  for(const [x,w,h] of [[-6.48,3.30,9.0],[6.18,4.16,12.35]]){
    box(brick,x,h/2,8.95,w,h,3.0);
    solid('tower',x,h/2,8.95,w,h,3.0);
    for(const y of [h-2.9,h-.19])box(stone,x,y,8.95,w+.26,.24,3.21);
    for(const s of [-1,1]){
      pane(.91,1.86,x+s*.55,h-2.45,10.47,stone);
      pane(.72,1.61,x+s*.55,h-2.33,10.49,trim);
      for(let y=h-2.20;y<h-.95;y+=.24)box(header,x+s*.55,y,10.51,.64,.085,.04);
    }
    box(roof,x,h+.15,8.95,w+.4,.33,3.37);
    for(const s of [-1,1])box(brick,x+s*(w/2-.21),h+.39,8.95,.35,.34,3.08);
  }
  // Interpretive installation, not a claim about the present-day interior.
  box(wood,0,1.78,-8.85,7.0,3.25,.18);
  for(const x of [-2.75,2.75]){
    box(wood,x,.53,-6.36,1.42,1.0,.83);
    box(stone,x,1.03,-6.36,1.5,.14,.89);
    solid('history-stand',x,.54,-6.36,1.5,1.08,.89);
  }
  inscription(['CARMEL PRESBYTERIAN','134 WALNUT STREET'],0,4.64,9.45,4.20,1.25);
  inscription(['EAST CHESTER','CARMEL & BRAINERD','THE 1924 CHURCH'],0,2.0,-8.73,5.6,2.35);
  for(const z of [-4.8,.4,5.5]){
    box(trim,0,5.2,z,.075,2.15,.075);box(amber,0,4.13,z,.36,.38,.34);
  }
  for(const [material,rows] of batches){
    const mesh=new THREE.InstancedMesh(unit,material,rows.length);
    const o=new THREE.Object3D();
    rows.forEach(([x,y,z,w,h,d,a],i)=>{
      o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=a;o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
    });
    mesh.computeBoundingSphere();root.add(mesh);
  }
  return {root,colliders,grounds,clearings:[C.bounds],room:{...bounds(0,0,16,18),ceiling:6.4},
    buildings:[{id:C.id,...bounds(0,0,17,19),height:12.7}],
    places:[{id:C.id,...C.exhibit,action:'Read the Carmel Presbyterian Church exhibit',
      text:'Carmel Presbyterian Church · This congregation worshipped alongside the Brainerd Institute community. East Chester’s Black community designed and built this brick church, completed in 1924. Its paired bell towers, buttresses, and ornamental brickwork reflect their craft.'}]};
}
