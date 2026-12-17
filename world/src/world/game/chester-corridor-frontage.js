import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { batchStaticScene } from './static-batch.js';

// Authored TGG set dressing, not actual businesses or surveyed building plans.
export const CHESTER_CORRIDOR_FRONTAGES=Object.freeze([
  Object.freeze({id:'fuel-and-go',kind:'fuel',label:'FUEL & GO',x:118,z:32,heading:Math.PI}),
  Object.freeze({id:'piedmont-tire',kind:'repair',label:'PIEDMONT TIRE & AUTO',x:148,z:37,heading:Math.PI}),
  Object.freeze({id:'carolina-table',kind:'diner',label:'CAROLINA TABLE',x:-143,z:32,heading:Math.PI}),
  Object.freeze({id:'chester-church',kind:'church',label:'HILL STREET CHAPEL',x:-125,z:36,heading:Math.PI}),
]);

function frontage(anchor) {
  const root=new THREE.Group();root.name='chester-corridor-'+anchor.id;
  root.position.set(anchor.x,0,anchor.z);root.rotation.y=anchor.heading;
  const colliders=[];
  const width=anchor.kind==='church'?12:anchor.kind==='repair'?14:12;
  const depth=anchor.kind==='diner'?7.5:9;
  const height=anchor.kind==='church'?6.5:4;
  const finish=material('#ffffff',{map:chesterFinish('brick'),roughness:.89});
  const roof=material('#333839',{roughness:.90});
  const light=material('#d8c8ad',{roughness:.87});
  const frames=material('#302824',{roughness:.58,metalness:.1});
  const glass=material('#355160',{roughness:.27,metalness:.13});
  const rough=material('#dedbd2',{map:chesterFinish('concrete'),roughness:.91});
  const pipe=material('#5b6064',{roughness:.55,metalness:.32});
  const stripe=material('#dfd0aa',{roughness:.9});
  function part(w,h,d,m,x,y,z,name=null){
    const node=box(w,h,d,m,[x,y,z]);
    if(m===finish||m===rough)projectChesterUV(node.geometry,w,Math.max(h,d));
    if(name)node.name=name;
    root.add(node);return node;
  }
  function solid(w,h,d,x,z,tag){
    // Frontages are orthogonal to the authored block, so signed coordinates
    // remain exact in the walking and driving solvers.
    const turn=Math.cos(anchor.heading)<0?-1:1;
    const wx=anchor.x+turn*x,wz=anchor.z+turn*z;
    colliders.push({minX:wx-w/2,maxX:wx+w/2,minZ:wz-d/2,maxZ:wz+d/2,minY:0,maxY:h,tag});
  }
  function sign(text,w,h,x,y,z,id){
    const face=readableSignMaterial(text,{width:768,height:128});
    part(w,h,.095,face,x,y,z,id);
  }
  part(width,height,depth,finish,0,height/2,-depth/2);
  solid(width,height,depth,0,-depth/2,'chester-commercial:'+anchor.id);
  part(width+.55,.32,depth+.75,roof,0,height+.12,-depth/2);
  part(width+.1,.20,.26,light,0,height-.28,.07);
  part(width+1.4,.08,3.3,rough,0,.04,1.65);
  const reach=anchor.heading===Math.PI?anchor.z-16.48:0;
  if(reach>3.6){
    const mat=material('#c3c2bd',{map:chesterFinish('concrete'),roughness:.96});
    const driveway=part(anchor.kind==='fuel'?width+1:5.3,.045,reach,mat,0,.025,reach/2,'access-'+anchor.id);
    projectChesterUV(driveway.geometry,anchor.kind==='fuel'?width+1:5.3,reach);
  }
  const doorX=anchor.kind==='repair'?width*.32:0;
  for(const x of [-width*.30,width*.30]){
    part(2.38,1.39,.12,frames,x,1.72,.064);
    part(2.18,1.19,.032,glass,x,1.72,.135);
    for(const dx of [-.72,0,.72])part(.033,1.19,.028,frames,x+dx,1.72,.157);
    part(2.48,.10,.20,light,x,1.05,.12);
  }
  part(1.23,2.23,.12,frames,doorX,1.115,.08);
  part(1.02,1.58,.035,glass,doorX,1.27,.158);
  part(.038,.33,.07,light,doorX+.36,.98,.19);
  // Stand the plaque and letter plane proud of the front wall, below fascia.
  sign(anchor.label,width*.68,.53,0,height-.94,.37,'sign-'+anchor.id);
  if(anchor.kind==='fuel'){
    const canopyZ=6.65;
    part(width+1.0,.20,5.4,roof,0,3.83,canopyZ);
    part(width+1.04,.24,.09,light,0,3.66,canopyZ+2.74);
    for(const x of [-4.7,4.7])for(const z of [4.8,8.6]){
      part(.24,3.55,.24,pipe,x,1.77,z);
      solid(.24,3.55,.24,x,z,'chester-canopy-post');
    }
    for(const x of [-2.3,2.3]){
      part(.98,.13,.64,rough,x,.065,6.8);
      part(.62,1.5,.45,pipe,x,.82,6.8);
      part(.51,.36,.05,glass,x,1.15,7.06);
      part(.041,.52,.046,frames,x+.342,.72,7.03);
      solid(.62,1.5,.45,x,6.8,'chester-pump');
    }
    part(width+2,.04,9.8,rough,0,.021,6.6);
  } else if(anchor.kind==='repair'){
    for(const x of [-4.4,-.35]){
      part(3.36,2.85,.14,frames,x,1.42,.18);
      part(3.13,2.67,.10,pipe,x,1.36,.282);
      for(let n=0;n<7;n++) part(3.1,.022,.018,frames,x,.32+n*.335,.35);
    }
    for(const [x,y,z] of [[5.4,.35,2.0],[5.4,.35,2.55],[5.4,.65,2.28]]){
      const tyre=new THREE.Mesh(new THREE.TorusGeometry(.26,.075,7,14),frames);
      tyre.position.set(x,y,z);root.add(tyre);
    }
  } else if(anchor.kind==='church'){
    const gable=new THREE.ConeGeometry(8.18,3.0,4);
    gable.rotateY(Math.PI/4);
    const cap=new THREE.Mesh(gable,roof);cap.position.set(0,height+1.47,-depth/2);root.add(cap);
    part(2.75,2.7,2.6,finish,0,height+2.69,-1.9);
    for(const dx of [-.68,0,.68])part(.13,.80,.12,frames,dx,height+2.91,-.545);
    const tower=new THREE.Mesh(new THREE.ConeGeometry(2.13,4.2,4),roof);
    tower.rotation.y=Math.PI/4;tower.position.set(0,height+6.0,-1.9);root.add(tower);
    part(.07,.67,.07,pipe,0,height+8.31,-1.9);
    part(.43,.064,.07,pipe,0,height+8.40,-1.9);
    for(let i=1;i<=3;i++)part(2.34-i*.18,.12*i,1.0-i*.19,light,0,.06*i,.52-i*.10);
  } else {
    part(width+.6,.14,1.3,roof,0,2.74,.75);
    for(let i=0;i<8;i++)part(.26,.09,1.19,i%2?light:stripe,(i-3.5)*1.52,2.67,.77);
  }
  if(anchor.kind!=='church'){
    for(let i=-2;i<=2;i++){
      if(anchor.kind==='fuel')break;
      const marker=part(.07,.015,3.1,stripe,i*2.25,.042,3.99);
      marker.rotation.y=.23;
    }
  }
  batchStaticScene(root);
  return {root,colliders};
}

export function buildChesterCorridorFrontages(anchors=CHESTER_CORRIDOR_FRONTAGES) {
  const root=new THREE.Group();root.name='chester-commercial-corridor';
  const colliders=[];
  for(const anchor of anchors){
    if(!['fuel','repair','diner','church'].includes(anchor.kind)||![anchor.x,anchor.z,anchor.heading].every(Number.isFinite))continue;
    const asset=frontage(anchor);
    root.add(asset.root);colliders.push(...asset.colliders);
  }
  return {root,colliders};
}
