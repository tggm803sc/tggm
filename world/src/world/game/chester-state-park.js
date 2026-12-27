import * as THREE from 'three';
import { createNearHumanVisual, NEAR_HUMAN_RANGE } from './near-human-reservation.js';
import { loadCourthouseVisitor, createCourthouseVisitor } from './courthouse-visitor.js';

export const CHESTER_STATE_PARK_SCENE_ID = 'scene-chester-state-park';
export const CHESTER_STATE_PARK_SPAWN = Object.freeze({x:0,z:12,heading:0});
const BOUNDS=Object.freeze({minX:-198,maxX:198,minZ:-192,maxZ:163});
const NODES=Object.freeze([[0,12],[-45,12],[-109,18],[-158,-10],[-175,-68],[-151,-120],[-104,-158],[-46,-174],[16,-172],[75,-154],[117,-116],[148,-68],[155,-13],[133,36],[89,69],[41,96],[-15,111],[-68,105],[-99,76],[-74,45],[-33,32],[0,12]].map(([x,z])=>Object.freeze({x,z})));
export const CHESTER_STATE_PARK_TRAIL=NODES;
const SEGS=NODES.slice(1).map((b,i)=>{
  const a=NODES[i], dx=b.x-a.x,dz=b.z-a.z;
  return {a,b,dx,dz,length:Math.hypot(dx,dz)};
});
export const CHESTER_STATE_PARK_TRAIL_METERS=SEGS.reduce((n,s)=>n+s.length,0);
export const CHESTER_STATE_PARK_TARGETS=Object.freeze({fiveK:5000,marathon:42195});
export function sampleChesterParkTrail(distance) {
  if(!Number.isFinite(distance))return {...CHESTER_STATE_PARK_SPAWN};
  let remaining=((distance%CHESTER_STATE_PARK_TRAIL_METERS)+CHESTER_STATE_PARK_TRAIL_METERS)%CHESTER_STATE_PARK_TRAIL_METERS;
  for(const {a,dx,dz,length} of SEGS){
    if(remaining<=length)return {x:a.x+dx*remaining/length,z:a.z+dz*remaining/length,heading:Math.atan2(-dx,-dz)};
    remaining-=length;
  }
  return {...CHESTER_STATE_PARK_SPAWN};
}
const LAKE={minX:-89,maxX:88,minZ:-133,maxZ:-24};
const DOCK={minX:-5,maxX:5,minZ:-51,maxZ:-19};
const SHORE_OPEN={minX:DOCK.minX+.32,maxX:DOCK.maxX-.32};
const rect=(minX,maxX,minZ,maxZ,top,tag)=>({minX,maxX,minZ,maxZ,top,y:top,tag});
const rand=(i,k)=>{const x=Math.sin(i*127.1+k*311.7)*43758.5453;return x-Math.floor(x);};
const hit=(x,z,r,pad=0)=>x>r.minX-pad&&x<r.maxX+pad&&z>r.minZ-pad&&z<r.maxZ+pad;
const sqTrail=(x,z)=>Math.min(...SEGS.map(({a,dx,dz,length})=>{
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(length*length)));
  return (x-a.x-t*dx)**2+(z-a.z-t*dz)**2;
}));

function signMaterial(title,subtitle){
  if(typeof document==='undefined')return new THREE.MeshStandardMaterial({color:0x274f3c,roughness:1});
  const cvs=document.createElement('canvas');cvs.width=512;cvs.height=192;
  const ctx=cvs.getContext('2d');
  if(!ctx)return new THREE.MeshStandardMaterial({color:0x274f3c,roughness:1});
  ctx.fillStyle='#224733';ctx.fillRect(0,0,512,192);
  ctx.strokeStyle='#eec886';ctx.lineWidth=6;ctx.strokeRect(12,12,488,168);
  ctx.textAlign='center';ctx.fillStyle='#fff1d0';ctx.font='bold 42px sans-serif';ctx.fillText(title,256,78,462);
  ctx.font='bold 27px sans-serif';ctx.fillText(subtitle,256,138,450);
  const map=new THREE.CanvasTexture(cvs);map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({map,roughness:1,side:THREE.DoubleSide});
}

export function buildChesterStatePark({settings,nearHumanReservation,loadJogger=loadCourthouseVisitor,createJogger=resource=>createCourthouseVisitor(resource,{name:'park-jogger-licensed-mobile',outfit:{top:'#386987',bottom:'#293e52',shoes:'#e6d9bc'},movingRole:'jog'})}={}) {
  const root=new THREE.Group();root.name='chester-state-park';
  const mobile=settings?.mobile===true||settings?.detail==='low'||
    /mobile|low/i.test(String(settings?.quality??settings?.qualityProfile??settings?.profile??''));
  const material=(color,extras={})=>new THREE.MeshStandardMaterial({color,roughness:.96,...extras});
  const box=new THREE.BoxGeometry(), cylinder=new THREE.CylinderGeometry(.72,1,1,6), cone=new THREE.ConeGeometry(1,1,7), tile=new THREE.CircleGeometry(1,14);
  const grass=material(0x536344),turf=material(0x677853),gravel=material(0xbb9d70),bank=material(0x576b49),wood=material(0x66513a),roof=material(0x485447),water=material(0x2a5965,{roughness:.38,metalness:.13}),forest=material(0x3c6944),forest2=material(0x50734b);
  const grounds=[],colliders=[];
  function mesh(geo,mat,x,y,z,sx,sy,sz,name,angle=0){
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.y=angle;m.name=name??'';root.add(m);return m;
  }
  function surface(g, mat, thickness=.15){
    mesh(box,mat,(g.minX+g.maxX)/2,g.top-thickness/2,(g.minZ+g.maxZ)/2,g.maxX-g.minX,thickness,g.maxZ-g.minZ,g.tag);grounds.push(g);
  }
  function bar(ax,az,bx,bz,y,w,h,mat,name){
    return mesh(box,mat,(ax+bx)/2,y,(az+bz)/2,Math.hypot(bx-ax,bz-az),h,w,name,-Math.atan2(bz-az,bx-ax));
  }
  function obstacle(minX,maxX,minZ,maxZ,maxY,tag){
    colliders.push({minX,maxX,minZ,maxZ,minY:0,maxY,tag});
  }
  surface(rect(BOUNDS.minX,LAKE.minX,BOUNDS.minZ,BOUNDS.maxZ,0,'park-west-ground'),grass);
  surface(rect(LAKE.maxX,BOUNDS.maxX,BOUNDS.minZ,BOUNDS.maxZ,0,'park-east-ground'),grass);
  surface(rect(LAKE.minX,LAKE.maxX,BOUNDS.minZ,LAKE.minZ,0,'park-north-ground'),grass);
  surface(rect(LAKE.minX,LAKE.maxX,LAKE.maxZ,BOUNDS.maxZ,0,'park-south-ground'),turf);
  mesh(box,water,0,-.42,(LAKE.minZ+LAKE.maxZ)/2,LAKE.maxX-LAKE.minX,.08,LAKE.maxZ-LAKE.minZ,'park-lake-water');
  const shoreline=[[-89,-133,88,-133],[88,-133,88,-24],[-89,-133,-89,-24],[-89,-24,SHORE_OPEN.minX,-24],[SHORE_OPEN.maxX,-24,88,-24]];
  for(const [ax,az,bx,bz] of shoreline){
    bar(ax,az,bx,bz,-.1,2.1,.25,bank,'park-shore-edge');
    // Low timber barriers keep walking routes away from deep water.
    bar(ax,az,bx,bz,.65,.18,.2,wood,'park-shore-rail');
    obstacle(Math.min(ax,bx)-.17,Math.max(ax,bx)+.17,Math.min(az,bz)-.17,Math.max(az,bz)+.17,1.08,'park-shore-rail');
  }
  for(const {a,b} of SEGS){
    bar(a.x,a.z,b.x,b.z,.015,3.7,.028,gravel,'park-loop-trail');
    const join=mesh(tile,gravel,a.x,.026,a.z,1.85,1.85,1,'park-trail-junction');join.rotation.x=-Math.PI/2;
  }
  // Branch from the loop to the dock.
  bar(0,12,0,-21,.016,3.7,.029,gravel,'park-dock-trail');
  surface(rect(DOCK.minX,DOCK.maxX,DOCK.minZ,DOCK.maxZ,.082,'park-fishing-dock'),wood);
  const plankCount=53;
  const plankJoints=new THREE.InstancedMesh(box,wood,plankCount);
  const plankMatrix=new THREE.Matrix4();
  for(let i=0;i<plankCount;i++){
    plankMatrix.makeScale(10,.008,.026).setPosition(0,.086,-50.8+i*.6);
    plankJoints.setMatrixAt(i,plankMatrix);
    plankJoints.setColorAt(i,new THREE.Color(0xb0a288));
  }
  plankJoints.name='park-dock-plank-joints';plankJoints.instanceMatrix.needsUpdate=true;root.add(plankJoints);
  for(const x of [DOCK.minX+.16,DOCK.maxX-.16]){
    bar(x,DOCK.minZ,x,-25,.76,.16,.15,wood,'park-dock-rail');
    obstacle(x-.11,x+.11,DOCK.minZ,-25,1.08,'park-dock-rail');
    for(const z of [-50.5,-44,-37,-30])mesh(box,wood,x,.29,z,.24,1.48,.24,'park-dock-post');
  }
  bar(-5,DOCK.minZ,5,DOCK.minZ,.76,.16,.15,wood,'park-dock-rail');
  obstacle(-5,5,DOCK.minZ-.12,DOCK.minZ+.18,1.08,'park-dock-rail');
  // Picnic shelter with step-free entrances and a walk-through aisle.
  surface(rect(15,31,-10,1,.035,'park-picnic-pad'),gravel);
  for(const x of [15.6,30.4])for(const z of [-9.5,.5]){
    mesh(box,wood,x,1.66,z,.32,3.32,.32,'park-picnic-post');
    obstacle(x-.2,x+.2,z-.2,z+.2,3.32,'park-picnic-post');
  }
  for(const [z,angle] of [[-7.48,-.25],[-1.52,.25]]){
    const panel=mesh(box,roof,23,3.87,z,17,.16,6.3,'park-shelter-roof'); panel.rotation.x=angle;
  }
  for(const x of [19,26]){
    mesh(box,wood,x,.77,-4.5,2.8,.14,1.05,'park-picnic-table');
    for(const dx of [-.92,.92])mesh(box,wood,x+dx,.36,-4.5,.16,.71,1.18,'park-table-legs');
    for(const z of [-5.6,-3.4])mesh(box,wood,x,.45,z,2.75,.1,.4,'park-picnic-bench');
    obstacle(x-1.42,x+1.42,-5.81,-3.19,.87,'park-picnic-table');
  }
  let signCount=0;
  function sign(x,z,title,caption,angle=0){
    const w=4.1;
    mesh(box,wood,x,1,z,.17,2,.2,'park-sign-post');
    const sign=mesh(new THREE.PlaneGeometry(w,1.55),signMaterial(title,caption),x,1.83,z,1,1,1,'park-wayfinding',angle);
    sign.userData.signText=[title,caption];signCount++;
    obstacle(x-.12,x+.12,z-.12,z+.12,2.4,'park-sign-post');
  }
  sign(5,9,'CHESTER STATE PARK','WOODS FERRY ROAD • LAKE TRAIL');
  sign(-7,-17,'FISHING DOCK','LAKE ACCESS');
  sign(-5,17,'TGG TRAINING LOOP','SIMULATED 5K / MARATHON LAPS');
  sign(16,3,'PICNIC SHELTER','DAY USE • KEEP THE PARK CLEAN');
  for(const n of [3,7,11,15,18]){
    const {x,z}=sampleChesterParkTrail(SEGS.slice(0,n).reduce((a,s)=>a+s.length,0));
    sign(x+(x<0?-5:5),z,'PINE LOOP',`${Math.round(SEGS.slice(0,n).reduce((a,s)=>a+s.length,0))} M FROM TRAILHEAD`,x<0?Math.PI/2:-Math.PI/2);
  }
  // Runners are ambient and never block the trail; each uses shared geometry.
  const runners=[];
  const runnerGeometry=new THREE.CapsuleGeometry(.17,.32,3,6);
  const headGeometry=new THREE.SphereGeometry(.126,8,6);
  const runnerMaterials=[material(0x325f83),material(0xa85439)], shoes=material(0xe6d9bc);
  for(let i=0;i<(mobile?1:2);i++){
    const body=new THREE.Group();body.name=`park-jogger-${i+1}`;root.add(body);
    function part(geo,mat,x,y,z,sx,sy,sz,parent=body){
      const p=new THREE.Mesh(geo,mat);p.position.set(x,y,z);p.scale.set(sx,sy,sz);parent.add(p);return p;
    }
    const complexion=material(i===0?0x926048:0x694337), hair=material(0x261d19);
    part(runnerGeometry,runnerMaterials[i],0,1.03,0,1.26,1.04,.68);
    part(headGeometry,complexion,0,1.51,0,1,1.13,.96);
    part(headGeometry,hair,0,1.6,.014,1.02,.58,1);
    const arms=[],legs=[];
    for(const side of [-1,1]){
      const arm=new THREE.Group();arm.position.set(side*.224,1.18,0);body.add(arm);arms.push(arm);
      part(runnerGeometry,runnerMaterials[i],0,-.076,0,.38,.45,.43,arm);
      const forearm=part(runnerGeometry,complexion,0,-.16,-.06,.29,.4,.34,arm);forearm.rotation.x=.8;
      const leg=new THREE.Group();leg.position.set(side*.092,.77,0);body.add(leg);legs.push(leg);
      part(runnerGeometry,forest2,0,-.19,0,.53,.72,.58,leg);
      part(runnerGeometry,forest2,0,-.53,0,.41,.58,.47,leg);
      part(runnerGeometry,shoes,0,-.708,-.051,.49,.17,.92,leg);
    }
    runners.push({body,arms,legs,distance:275+i*355,phase:i*2.4,speed:2.28+i*.28});
  }
  // Only the first existing jogger may acquire the single session detail slot.
  // The original near-hide radius, old path, other runner, and collision stay unchanged.
  let primarySafeVisible=true,disposed=false;
  const primary=runners[0];
  const detail=createNearHumanVisual({root,id:'park-jogger-1',reservation:nearHumanReservation,load:loadJogger,create:createJogger,
    onRevoke:()=>{if(primary)primary.body.visible=primarySafeVisible;}});
  const parkJoggerDetail={dispose(){if(disposed)return;disposed=true;detail.dispose();},snapshot:()=>({
    visible:!!primary?.body.visible,position:primary?.body.position.toArray(),distance:primary?.distance,phase:primary?.phase,
    ...detail.snapshot()})};
  root.addEventListener('removed',parkJoggerDetail.dispose);
  function update(delta=0,{player}={}){
    if(disposed)return;
    const dt=Number.isFinite(delta)?Math.min(.1,Math.max(0,delta)):0;
    for(const runner of runners){
      runner.distance=(runner.distance+dt*runner.speed)%CHESTER_STATE_PARK_TRAIL_METERS;
      runner.phase=(runner.phase+dt*9.4)%(2*Math.PI);
      const {x,z,heading}=sampleChesterParkTrail(runner.distance);
      runner.body.position.set(x+Math.cos(heading)*.82,.035+Math.abs(Math.sin(runner.phase))*.04,z-Math.sin(heading)*.82);
      runner.body.rotation.y=heading;
      const near=player&&Number.isFinite(player.x)&&Number.isFinite(player.z)&&
        (player.x-x)**2+(player.z-z)**2<(mobile?2.1:1.5)**2;
      runner.body.visible=!near;
      if(runner===primary){
        primarySafeVisible=!near;
        const position=runner.body.position;
        const range=player&&Number.isFinite(player.x)&&Number.isFinite(player.z)?Math.hypot(player.x-position.x,player.z-position.z):Infinity;
        const active=detail.update(dt,{x:position.x,z:position.z,heading:heading+Math.PI,moving:true},.035,range,!near&&range<=NEAR_HUMAN_RANGE);
        runner.body.visible=primarySafeVisible&&!active;
      }
      for(let i=0;i<2;i++){
        const swing=Math.sin(runner.phase+i*Math.PI);
        runner.arms[i].rotation.x=swing*.51-.23;
        runner.legs[i].rotation.x=-swing*.61;
      }
    }
  }
  update();
  const entries=[];
  for(let i=1;i<=1800&&entries.length<(mobile?96:205);i++){
    const x=BOUNDS.minX+4+rand(i,1)*(BOUNDS.maxX-BOUNDS.minX-8);
    const z=BOUNDS.minZ+4+rand(i,2)*(BOUNDS.maxZ-BOUNDS.minZ-8);
    if(hit(x,z,LAKE,4)||sqTrail(x,z)<44||hit(x,z,{minX:-15,maxX:36,minZ:-24,maxZ:20})||entries.some(p=>(p.x-x)**2+(p.z-z)**2<24))continue;
    const h=4.9+rand(i,3)*5.5;
    entries.push({x,z,h,r:1.12+rand(i,4)*.98,angle:rand(i,5)*Math.PI*2});
    obstacle(x-.37,x+.37,z-.37,z+.37,h,'park-pine-trunk');
  }
  const mat=new THREE.Matrix4(), dummy=new THREE.Object3D();
  function instance(pieces,geo,material,build,name){
    const group=new THREE.InstancedMesh(geo,material,entries.length*pieces);
    for(const [i,p] of entries.entries())for(let j=0;j<pieces;j++){
      const [x,y,z,sx,sy,sz,angle]=build(p,j);
      dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.y=angle;dummy.updateMatrix();mat.copy(dummy.matrix);
      group.setMatrixAt(i*pieces+j,mat);
    }
    group.instanceMatrix.needsUpdate=true;group.computeBoundingSphere();group.name=name;root.add(group);
  }
  instance(1,cylinder,wood,({x,z,h,angle})=>[x,h*.41,z,.29,h*.83,.29,angle],'park-pine-trunks');
  instance(mobile?2:3,cone,forest,({x,z,h,r,angle},j)=>[x,h*(.53+.16*j),z,r*(1-.19*j),h*.41,r*(1-.19*j),angle+j*.9],'park-pine-needles');
  if(!mobile) instance(1,cone,forest2,({x,z,h,r,angle})=>[x+.25,h*.88,z-.15,r*.51,h*.26,r*.52,angle],'park-pine-tips');
  return {root,grounds,colliders,bounds:{...BOUNDS},spawn:{...CHESTER_STATE_PARK_SPAWN},freeRoamSpawn:{...CHESTER_STATE_PARK_SPAWN},
    roads:[],npcs:[],parkJoggerDetail,trail:NODES,trailPoints:NODES,trailTargets:CHESTER_STATE_PARK_TARGETS,trailLength:CHESTER_STATE_PARK_TRAIL_METERS,update,stats:{pines:entries.length,signs:signCount,joggers:runners.length}};
}
