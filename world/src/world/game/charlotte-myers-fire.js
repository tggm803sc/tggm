import * as THREE from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

// An original compressed street frontage, not the station's working layout.
// Branch identity: https://www.charlottenc.gov/Public-Safety/Fire-Department/Contact-Us
export const CHARLOTTE_MYERS_FIRE = Object.freeze({
  id: 'charlotte-myers-fire', label: 'Charlotte Fire Station 1',
  x: 69.65, z: -70.8, w: 15.1, d: 17.8, front: 77.2,
  approach: Object.freeze({ x: 81.8, z: -70.8 }),
  visitor: Object.freeze({ x: 78.95, z: -70.8 }),
});
export const MYERS_FIRE_WALK = Object.freeze({
  id: 'myers-fire-public-apron', closed: false,
  points: [CHARLOTTE_MYERS_FIRE.approach, CHARLOTTE_MYERS_FIRE.visitor],
});
const rect = (x,z,w,d) => ({ minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2 });

export function buildCharlotteMyersFire({ mobile=false }={}) {
  const site=CHARLOTTE_MYERS_FIRE,{id,x,z,w,d,front}=site;
  const root=new THREE.Group(),batch=new THREE.Group(),grounds=[],colliders=[];
  root.name=id;
  const masonry=material('#98584b',{map:chesterFinish('brick'),roughness:.92});
  const limestone=material('#d0c5ad',{map:chesterFinish('limestone'),roughness:.89});
  const concrete=material('#b0ada5',{map:chesterFinish('concrete'),roughness:.96});
  const steel=material('#5f7079',{roughness:.58,metalness:.30});
  const asphalt=material('#3c4142',{roughness:.94});
  const red=material('#a62a31',{roughness:.45,metalness:.24});
  const cream=material('#f8e0aa',{roughness:.70});
  const glass=material('#5e8593',{roughness:.24,metalness:.28});
  const tire=material('#22272a',{roughness:.92});
  const warm=material('#fff0d1',{emissive:'#edbf72',emissiveIntensity:.64});
  function part(key,X,Y,Z,W,H,D,m) {
    const node=box(W,H,D,m,[X,Y,Z]);node.name=id+'-'+key;
    if(m.map)projectChesterUV(node.geometry,2.1);
    batch.add(node);
  }
  function block(key,X,Y,Z,W,H,D,m) {
    part(key,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:id+'-'+key});
  }
  function floor(key,X,Z,W,D,h,m) {
    part(key,X,h-.035,Z,W,.07,D,m);
    grounds.push({...rect(X,Z,W,D),top:h,y:h,kind:id,tag:id+'-'+key});
  }
  function sign(key,label,X,Y,Z,W,H,bg='#65322c') {
    const o=new THREE.Mesh(new THREE.PlaneGeometry(W,H),readableSignMaterial(label,{
      bg,fg:'#fff0ca',width:768,height:192,
    }));
    o.name=id+'-'+key;o.position.set(X,Y,Z);o.rotation.y=Math.PI/2;
    o.userData.tggSignText=label;root.add(o);
  }
  floor('walk-link',80.23,z,3.55,3.20,.224,concrete);
  floor('forecourt',79.16,z,3.30,15.36,.226,limestone);
  floor('station-slab',x,z,w,d,.247,asphalt);
  block('rear-wall',x-w/2,2.9,z,.30,5.31,d,masonry);
  for (const s of [-1,1]) {
    block('side-wall',x,2.9,z+s*(d/2-.16),w,5.31,.30,masonry);
    block('outer-front-pier',front,2.85,z+s*7.35,.52,5.23,2.72,masonry);
    part('stone-pier-base',front+.18,.67,z+s*7.35,.58,.82,2.78,limestone);
    part('high-windows',front+.23,4.62,z+s*4.29,.18,.87,4.86,glass);
    part('glazing-cap',front+.33,4.13,z+s*4.29,.27,.13,4.86,limestone);
    for (let i=0;i<3;i++)part('upper-mullion',front+.32,4.61,z+s*4.29-1.48+i*1.49,.10,.88,.08,steel);
    part('window-light',front+.095,4.02,z+s*4.29,.07,.16,4.85,warm);
    part('roof-bay-light',front-4.75,4.88,z+s*4.26,3.21,.08,.23,warm);
    part('rolled-door-panel',front-1.25,3.97,z+s*4.26,2.5,.12,4.58,steel);
    for(const zs of [-2.31,2.31])
      part('rolled-door-track',front-1.75,3.95,z+s*4.26+zs,3.82,.11,.09,steel);
  }
  block('center-front-pier',front,2.86,z,.56,5.32,3.46,masonry);
  part('head-beam',front,3.99,z,.74,.30,17.86,limestone);
  part('upper-front-band',front,4.92,z,.42,1.08,17.86,masonry);
  part('roof-cap',x,5.66,z,w+.45,.27,d+.44,steel);
  part('parapet',front,5.64,z,.68,.23,d+.43,limestone);
  sign('facade','CHARLOTTE FIRE\nSTATION 1',front+.327,4.69,z,3.23,1.16);
  part('visitor-board-pedestal',77.94,.83,z,.31,1.22,1.48,steel);
  block('board-foot',77.97,.338,z,.49,.22,1.65,limestone);
  sign('board','MYERS STREET\nPUBLIC VIEWING APRON',78.133,1.44,z,1.84,.61);
  for(const side of [-1,1]){
    // Display-only equipment: this rail separates the public apron from both bays.
    for (const y of [.49,.88])part('bay-view-rail',77.52,y,z+side*3.87,.16,.10,4.52,steel);
    colliders.push({...rect(77.52,z+side*3.87,.25,4.52),minY:.225,maxY:1.05,tag:id+'-display-boundary'});
    for(const off of [-2.18,0,2.18])part('bay-bollard',77.52,.67,z+side*3.87+off,.19,.88,.19,cream);
  }
  function truck(name,Z,ladder) {
    const X=71.97;
    block(name+'-body',X,1.53,Z,7.68,1.27,2.55,red);
    part(name+'-white-roof',X+2.16,2.64,Z,2.66,.22,2.55,cream);
    part(name+'-cab',X+2.15,2.26,Z,2.55,.58,2.50,red);
    part(name+'-windshield',X+3.44,2.33,Z,.055,.50,2.09,glass);
    part(name+'-grille',X+3.86,1.52,Z,.11,.64,1.43,steel);
    part(name+'-bumper',X+3.92,1.07,Z,.22,.26,2.54,steel);
    part(name+'-lightbar',X+2.16,2.86,Z,.38,.18,1.68,warm);
    for (const s of [-1,1]) {
      part(name+'-headlamp',X+3.93,1.68,Z+s*.93,.08,.24,.31,warm);
      part(name+'-high-visibility-stripe',X,1.39,Z+s*1.285,7.65,.105,.038,cream);
      part(name+'-locker-panel',X-1.65,1.89,Z+s*1.292,2.40,.49,.061,steel);
      for (const axle of [-2.55,-1.63,2.36]) {
        const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.46,.46,.28,mobile?9:14),tire);
        wheel.rotation.x=Math.PI/2;wheel.position.set(X+axle,.70,Z+s*1.27);batch.add(wheel);
        const hub=new THREE.Mesh(new THREE.CylinderGeometry(.20,.20,.042,mobile?8:12),steel);
        hub.rotation.x=Math.PI/2;hub.position.set(X+axle,.70,Z+s*1.425);batch.add(hub);
      }
    }
    if(ladder){
      for(const s of [-1,1])part('ladder-stringer',X-1.25,2.56,Z+s*.52,4.66,.13,.08,steel);
      for(let i=0;i<(mobile?8:11);i++)
        part('ladder-rung',X-3.32+i*(mobile?.59:.42),2.59,Z,.079,.079,1.12,steel);
    } else {
      part('hose-tray',X-1.31,2.31,Z,3.79,.14,1.27,steel);
      for(const s of [-1,1])part('rolled-hose',X-1.45,2.46,Z+s*.37,2.44,.18,.35,cream);
    }
  }
  truck('engine', z-4.34, false);
  truck('ladder', z+4.34, true);
  mergeGroupByMaterial(batch);root.add(batch);
  return {
    root,grounds,colliders,buildings:[{x,z,w,d,label:site.label}],
    zones:[{x:site.visitor.x,z,r:3.1,label:site.label}],
    places:[{id,...site.visitor,radius:1.08,action:'Read the Myers Street fire station board',
      text:'Charlotte Fire Station 1 · 221 N Myers St, Charlotte. View the engine and ladder truck from the public apron. The bays are display-only in TGG World.'}],
  };
}
