import * as THREE from 'three';
import {box,material,mergeGroupByMaterial,readableSignMaterial} from './meshes.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';

// Original compressed map pocket inspired by Downtown Charlotte's branch:
// https://tools.usps.com/locations/home.htm?location=1361177
// The address identifies the reference, not a surveyed orientation or plan.
export const CHARLOTTE_MCDOWELL_POST=Object.freeze({
  id:'charlotte-mcdowell-post',label:'Downtown Charlotte Post Office',
  x:71.7,z:-51,w:13.8,d:15.2,
  approach:Object.freeze({x:81.8,z:-51}),
  entry:Object.freeze({x:78.6,z:-51}),
  visitor:Object.freeze({x:69.6,z:-51}),
});
export const MCDOWELL_POST_WALK=Object.freeze({id:'mcdowell-post-frontage',closed:false,
  points:[CHARLOTTE_MCDOWELL_POST.approach,CHARLOTTE_MCDOWELL_POST.visitor]});
const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});

export function buildCharlotteMcDowellPost({mobile=false}={}){
  const site=CHARLOTTE_MCDOWELL_POST,{id,z,w,d}=site;
  // The room recedes west from the East End sidewalk. Model X as depth
  // measured inward from the exterior, then share the same transform with physics.
  const x=w/2, front=0, back=w, worldX=depth=>site.entry.x-depth;
  const root=new THREE.Group(),batch=new THREE.Group(),grounds=[],colliders=[];
  root.name=id;
  const limestone=material('#d5c7b6',{map:chesterFinish('limestone'),roughness:.91});
  const brick=material('#a77c6c',{map:chesterFinish('brick'),roughness:.90});
  const concrete=material('#b9b6ae',{map:chesterFinish('concrete'),roughness:.96});
  const blue=material('#284864',{roughness:.72});
  const deep=material('#303942',{roughness:.85});
  const aluminum=material('#aebcbe',{roughness:.45,metalness:.34});
  const glass=material('#8dabb1',{roughness:.35,metalness:.23});
  const rubber=material('#515e60',{roughness:1});
  const kraft=material('#a78758',{roughness:.96});
  const light=material('#fff2d1',{emissive:'#ffe2ae',emissiveIntensity:.48});
  function part(n,X,Y,Z,W,H,D,m){
    const o=box(W,H,D,m,[worldX(X),Y,Z]);o.name=id+'-'+n;
    if(m.map)projectChesterUV(o.geometry,2.25);
    batch.add(o);
  }
  function solid(n,X,Y,Z,W,H,D,m){
    part(n,X,Y,Z,W,H,D,m);
    colliders.push({...rect(worldX(X),Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:id+'-'+n});
  }
  function floor(n,X,Z,W,D,h,m){
    part(n,X,h-.036,Z,W,.072,D,m);
    grounds.push({...rect(worldX(X),Z,W,D),top:h,y:h,kind:id,tag:id+'-'+n});
  }
  function sign(n,label,X,Y,Z,W,H){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(W,H),readableSignMaterial(label,{
      bg:'#284864',fg:'#fff0d4',width:768,height:192}));
    mesh.name=id+'-'+n;mesh.position.set(worldX(X),Y,Z);mesh.rotation.y=Math.PI/2;
    mesh.userData.tggSignText=label;root.add(mesh);
  }
  floor('east-end-paved-link',-2.34,z,5.63,3.30,.224,concrete);
  floor('entry-apron',-.58,z,1.85,12.8,.228,limestone);
  floor('public-counter-floor',x,z,w,d,.247,rubber);
  solid('rear-wall',back,2.50,z,.30,4.50,d,brick);
  for(const side of [-1,1]){
    const Z=z+side*4.55;
    solid('side-wall',x,2.50,z+side*(d/2-.14),w,4.50,.28,brick);
    solid('front-plinth',front,.60,Z,.29,.71,6.1,limestone);
    solid('front-glass',front,2.11,Z,.24,2.30,6.1,glass);
    solid('front-band',front,3.97,Z,.32,1.48,6.1,brick);
    for(let i=0;i<3;i++)
      part('glazing-frame',front-.16,2.11,z+side*(1.55+i*2.42),.16,2.31,.095,blue);
    part('entry-jamb',front-.06,1.78,z+side*1.45,.34,3.05,.15,blue);
    solid('canopy-column',front-1.35,1.75,z+side*3.71,.27,3.03,.27,limestone);
    part('porch-luminaire',front-.78,3.18,z+side*2.48,.56,.08,.52,light);
    solid('wall-bench',x-.95,.57,z+side*6.64,2.36,.62,.66,blue);
    for(let i=0;i<(mobile?2:3);i++)
      part('counter-light',1.8+i*3.5,4.53,z+side*3.52,.50,.09,1.57,light);
  }
  part('front-transom',front,3.91,z,.37,1.64,3.10,blue);
  part('covered-entry-canopy',front-.70,3.32,z,2.34,.21,8.55,blue);
  part('canopy-fascia',front-1.89,3.34,z,.10,.22,8.59,aluminum);
  part('roof',x,4.82,z,w+.49,.30,d+.49,deep);
  part('parapet',front-.12,4.76,z,.58,.22,d+.33,limestone);

  solid('counter',10.95,.77,z,1.10,1.04,6.75,blue);
  part('countertop',10.95,1.34,z,1.28,.096,6.93,aluminum);
  for(const Z of [z-2.09,z+1.85]){
    part('parcel-scale',10.98,1.431,Z,.52,.092,.60,deep);
    part('sample-carton',11.00,1.61,Z,.37,.30,.43,kraft);
    part('sample-carton-label',10.805,1.64,Z,.006,.084,.11,limestone);
  }
  solid('locker-bank',5.81,1.43,z-6.50,5.20,2.37,.67,blue);
  for(let row=0;row<4;row++){
    for(let i=0;i<(mobile?7:10);i++){
      const X=3.53+i*(mobile?.68:.48),Y=.67+row*.47;
      part('locker-face',X,Y,z-6.14,.43,.37,.067,aluminum);
      part('locker-number-plate',X-.075,Y+.02,z-6.092,.11,.046,.02,deep);
    }
  }
  solid('packing-bench',5.92,.72,z+6.04,2.75,.95,1.22,limestone);
  part('mailer-stack',5.60,1.233,z+6.02,.57,.07,.41,kraft);
  part('counter-board-backing',back-.26,2.48,z,.16,1.57,7.14,blue);
  sign('street-sign','DOWNTOWN CHARLOTTE\nPOST OFFICE',front-.216,3.97,z,8.62,.92);
  sign('public-counter-board','PUBLIC COUNTER\nPARCELS · MAILBOXES',back-.36,2.52,z,5.40,.94);
  mergeGroupByMaterial(batch);root.add(batch);
  return {root,grounds,colliders,rooms:[{...rect(site.x,z,w-.48,d-.52),ceiling:4.59}],
    buildings:[{x:site.x,z,w,d,label:site.label}],zones:[{x:site.x,z,r:5.3,label:site.label}],
    places:[{id,...site.visitor,radius:1.25,action:'Read the McDowell postal board',
      text:'Downtown Charlotte Post Office · 201 N McDowell St, Charlotte. Explore the public counter and mailbox lobby in TGG World.'}]};
}
