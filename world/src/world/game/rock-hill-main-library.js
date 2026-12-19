import * as THREE from 'three';
import {box,material,mergeGroupByMaterial,readableSignMaterial} from './meshes.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';

// Compressed interpretation of the public Main Library at 138 East Black
// Street. Real location and public functions: https://www.yclibrary.org/hours-locations
// Original facade and art; the connection is an authored park-to-library walk.
export const ROCK_HILL_LIBRARY=Object.freeze({
  id:'rock-hill-main-library',
  label:'York County Main Library',x:-112,z:647.5,w:16.1,d:11.0,
  entry:Object.freeze({x:-112,z:642}),
  approach:Object.freeze({x:-79.5,z:630.8}),
  walkTurn:Object.freeze({x:-112,z:630.8}),
  visitor:Object.freeze({x:-112,z:650.25}),
  clearing:Object.freeze({minX:-121.6,maxX:-104.4,minZ:629.6,maxZ:655.5}),
  pathClearing:Object.freeze({minX:-113.6,maxX:-79.1,minZ:629.9,maxZ:631.7}),
});

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});

export function buildRockHillMainLibrary({mobile=false}={}){
  const site=ROCK_HILL_LIBRARY,{x,z,w,d}=site;
  const root=new THREE.Group(),batch=new THREE.Group(),grounds=[],colliders=[];
  root.name=site.id;
  const brick=material('#8d5d51',{map:chesterFinish('brick'),roughness:.92});
  const stone=material('#d8cbb2',{map:chesterFinish('limestone'),roughness:.88});
  const concrete=material('#b6ac96',{map:chesterFinish('concrete'),roughness:.94});
  const carpet=material('#607169',{roughness:1});
  const wood=material('#694732',{roughness:.86});
  const dark=material('#334a45',{roughness:.82});
  const glass=material('#6f929b',{roughness:.34,metalness:.2});
  const glow=material('#ffeab7',{emissive:'#e2ac61',emissiveIntensity:.72});
  const covers=['#4d6b75','#a36e4e','#953e31','#a08d5d'].map(c=>material(c,{roughness:.87}));
  const tag=s=>site.id+'-'+s;
  function part(n,x,y,z,w,h,d,m){
    const o=box(w,h,d,m,[x,y,z]);o.name=tag(n);
    if(m.map)projectChesterUV(o.geometry,2.2);
    batch.add(o);return o;
  }
  function solid(n,x,y,z,w,h,d,m){
    part(n,x,y,z,w,h,d,m);
    colliders.push({...rect(x,z,w,d),minY:y-h/2,maxY:y+h/2,tag:tag(n)});
  }
  function floor(n,x,z,w,d,y,m){
    part(n,x,y-.037,z,w,.074,d,m);
    grounds.push({...rect(x,z,w,d),top:y,y,tag:tag(n)});
  }
  function sign(n,text,x,y,z,w,h,yaw=0){
    const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(text,{bg:'#243b37',fg:'#fcf1d2',width:768,height:192}));
    o.name=tag(n);o.userData.tggSignText=text;o.position.set(x,y,z);o.rotation.y=yaw;root.add(o);
  }
  // Connect physically through the existing park plaza, not with a scene jump.
  // The z640 freeway overpass has a permanent western embankment ending
  // at x=-103. Follow the park's south walk BEFORE its toe, then turn behind it.
  floor('fountain-park-link',(x+site.approach.x)/2,site.approach.z,33.2,1.56,.113,concrete);
  floor('black-street-public-walk',x,635.7,3.35,10.2,.113,concrete);
  floor('black-street-entry-plaza',x,641.0,13.65,3.18,.115,stone);
  floor('lobby-and-reading-floor',x,z,w,d,.136,concrete);
  part('reading-carpet',x,.147,z+.8,4.15,.01,5.3,carpet);
  const face=site.entry.z,back=z+d/2;
  solid('back-wall',x,2.32,back,w,4.36,.28,brick);
  for(const s of [-1,1]){
    const outer=x+s*(w/2-.14);
    solid('side-wall',outer,2.32,z,.28,4.36,d,brick);
    const front=x+s*4.67;
    solid('facade-base',front,.55,face,6.78,.83,.26,brick);
    solid('window',front,1.98,face,6.78,2.06,.16,glass);
    solid('facade-band',front,3.75,face,6.78,1.46,.32,brick);
    for(const span of [1.39,3.15,5.2,7.93])part('window-mullion',x+s*span,2.04,face-.09,.13,2.28,.18,dark);
    part('stone-window-ledge',front,1.00,face-.16,6.78,.12,.4,stone);
    solid('entrance-jamb',x+s*1.35,1.63,face,.18,2.92,.35,stone);
    const shelf=x+s*6.0;
    solid('stack',shelf,1.11,z+2.18,.73,1.95,4.2,wood);
    for(let j=0;j<4;j++){
      part('shelf',shelf,.43+j*.41,z+2.18,.79,.065,4.25,wood);
      for(let i=0;i<(mobile?8:13);i++)part('book-spine',shelf-s*.40,.61+j*.41,z+.38+i*(mobile?.47:.28),.095,.24+(i%4)*.026,.17,covers[(i+j)%covers.length]);
    }
    solid('reading-table',x+s*3.37,.58,z+1.0,1.55,.87,1.55,wood);
    for(const Z of [z-.19,z+2.2])solid('reading-chair',x+s*3.37,.40,Z,.67,.53,.60,dark);
    part('ceiling-fixture',x+s*3.4,4.19,z,2.84,.07,.21,glow);
    solid('porch-planter',x+s*5.76,.39,640.04,1.16,.62,.68,brick);
    part('porch-foliage',x+s*5.76,.83,640.04,1.01,.51,.59,carpet);
  }
  part('stone-roof-band',x,4.36,face-.05,w+.2,.36,.46,stone);
  part('roof',x,4.53,z,w+.58,.26,d+.51,dark);
  part('entry-transom',x,3.60,face,2.72,1.17,.32,dark);
  part('entry-canopy',x,3.09,face-.95,4.96,.18,2.20,dark);
  part('entry-fixture',x,2.97,face-.68,2.70,.075,.19,glow);
  sign('facade-sign','YORK COUNTY LIBRARY\nMAIN LIBRARY',x,3.64,face-.19,6.90,.91,Math.PI);
  // Original shelf motif, not the real library's exterior mural artwork.
  for(let i=0;i<6;i++)part('original-book-frieze',x-4.96+i*.28,3.76,face-.24,.12,.32+(i%3)*.11,.09,covers[i%4]);
  solid('welcome-desk',x+3.9,.65,z-2.45,2.82,1.02,1.13,wood);
  part('desk-countertop',x+3.9,1.21,z-2.45,2.99,.10,1.28,stone);
  solid('visitor-board-case',x,1.17,z+3.94,2.18,2.05,.24,dark);
  sign('visitor-board','READ · STUDY · EXPLORE',x,1.53,z+3.79,1.93,.54,Math.PI);
  sign('east-black-wayfinder','EAST BLACK ST.\nMAIN LIBRARY ↑',x+2.5,1.24,633.97,2.10,.88,Math.PI);
  solid('wayfinder-post',x+2.5,.52,634.0,.105,1.0,.105,dark);
  mergeGroupByMaterial(batch);root.add(batch);
  const room={...rect(x,z,w-.55,d-.48),ceiling:4.23};
  return {root,grounds,colliders,clearings:[site.clearing,site.pathClearing],rooms:[room],
    building:{x,z,w,d,label:site.label},zone:{x,z,r:6,label:site.label},
    places:[{id:site.id,...site.visitor,radius:1.3,action:'Read the Main Library welcome board',
      text:'York County Main Library · 138 East Black Street, Rock Hill. Explore the stacks and quiet study tables.'}]};
}
