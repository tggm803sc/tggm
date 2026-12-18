import * as THREE from 'three';
import { box, material, mergeGroupByMaterial, objectiveRing, signBoard } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { ARENA_LIFT, ROOF_LIFT, ROOF_VIEW, ROOF_HEIGHT, UPTOWN_PLAZA, plazaOpen, uptownLighting } from '../life/uptown-plaza.js';
import { concertLook } from './concert-staging.js';
import { UPTOWN_ARENA, UPTOWN_PROMOTER_DESK } from '../uptown-club-catalog.js';

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
const floor=(x,z,w,d,top,tag)=>({...rect(x,z,w,d),top,kind:'venue-floor',tag});
function signed(group,title,subtitle,x,y,z,width=4) {
  const face=typeof document==='undefined'
    ? new THREE.Mesh(new THREE.PlaneGeometry(width,width*.29),new THREE.MeshBasicMaterial({color:'#192136'}))
    : signBoard(title,subtitle,{width,height:width*.29,color:'#d1fff6',background:'#192136'});
  face.position.set(x,y,z); group.add(face);
}
function ring(group,x,z,y,name) {
  const marker=objectiveRing(.68); marker.position.set(x,y+.018,z); marker.name=name;group.add(marker);
  return marker;
}
function lit() {
  return material('#81c9cb',{emissive:'#b5f5e9',emissiveIntensity:.12,roughness:.46});
}
function lightController(materials) {
  let value=null;
  return hour=>{
    const next=uptownLighting(hour);
    if(next.phase!==value?.phase) materials.forEach(mat=>{
      mat.emissive.set(next.tint);mat.emissiveIntensity=next.glow;
    });
    value=next;
    return value;
  };
}

/** Fixed plaza footprint; only a few batched opaque meshes and two limb pivots. */
export function buildUptownPlaza({ settings={},hour=12 }={}) {
  const group=new THREE.Group(); group.name='uptown-arena-plaza';
  const structure=new THREE.Group();group.add(structure);
  const colliders=[], markers=[], animated=[];
  const frame=material('#212c36',{roughness:.82});
  const canopy=material('#644760',{roughness:.91});
  const neon=lit(), skin=material('#9a654b'), jacket=material('#43788b');
  const matte=material('#546075'), pave=material('#5a6064');
  const add=(w,h,d,mat,x,y,z)=>structure.add(box(w,h,d,mat,[x,y,z]));
  // Bounded forecourt between both businesses and the north side of Studio Row.
  add(19.9,.08,11.65,pave,70,.035,-114.07);
  add(17.6,.13,.12,neon,70,.20,-122.82);
  signed(group,'UPTOWN ARENA','PLAZA · LIVE SHOWS · ROOFTOP',70,5.9,-122.82,9.4);
  for(const p of UPTOWN_PLAZA) {
    const marker=ring(group,p.x,p.z,.10,p.id+'-interact');
    markers.push([p,marker]);
    if(p.kind==='vendor') {
      const z=p.z-2;
      add(2.6,1.04,.94,frame,p.x,.63,z);
      add(2.7,.09,1.06,matte,p.x,1.19,z);
      add(2.8,.09,1.65,canopy,p.x,2.35,z+.15);
      add(2.78,.06,.1,neon,p.x,2.32,z+.99);
      for(const offset of [-1.15,1.15]) add(.08,2.2,.08,frame,p.x+offset,1.21,z-.35);
      for(const offset of [-.65,0,.65]) add(.15,.22,.13,neon,p.x+offset,1.35,z+.02);
      colliders.push({...rect(p.x,z,2.65,1.10),minY:0,maxY:2.4,tag:p.id+'-cart'});
      signed(group,p.name,p.id==='night-market'?'WRAPS':'PEACH ICED TEA',p.x,2.60,z+.98,2.5);
      add(.29,.42,.24,skin,p.x,1.73,z-.36);
      add(.41,.54,.28,jacket,p.x,1.32,z-.36);
    } else {
      const z=p.z-1.28;
      // Small static artist proxy with a shoulder pivot; no rigs or dynamic lights.
      add(.36,.52,.26,jacket,p.x,1.12,z);
      add(.27,.31,.24,skin,p.x,1.56,z);
      for(const side of [-1,1]) add(.12,.58,.14,frame,p.x+side*.10,.51,z);
      const arm=new THREE.Group();arm.position.set(p.x+.20,1.26,z+.19);group.add(arm);
      arm.add(box(.11,.37,.11,jacket,[.02,-.11,0]),box(.31,.14,.08,matte,[-.08,-.28,.14]));
      animated.push([p,arm]);
      add(.54,.16,.41,matte,p.x-.54,.17,z+.34);
      colliders.push({...rect(p.x,z,.64,.52),minY:0,maxY:1.74,tag:p.id+'-performer'});
    }
  }
  mergeGroupByMaterial(structure);
  const setLights=lightController([neon]);
  let hourKey,lastTick=-1;
  let lighting;
  function update(time,{hour=12,reducedMotion=false}={}) {
    const key=Math.floor(hour*4);
    if(key!==hourKey){
      hourKey=key;lighting=setLights(hour);
      for(const [point,marker] of markers) marker.visible=plazaOpen(point,hour);
    }
    // 10Hz poses on mobile, no geometry or light allocations per frame.
    const now=Math.floor(time*(settings.mobile?10:20));
    if(lastTick===now)return;
    lastTick=now;
    animated.forEach(([point,arm],i)=>{arm.rotation.x=reducedMotion||!plazaOpen(point,hour)?0:Math.sin(time*4.2+i)*.21;});
  }
  update(0,{hour});
  return {group,colliders,update,snapshot:()=>({phase:lighting.phase,glow:neon.emissiveIntensity})};
}

/** Arena floor plus a separate open-air, collidable roof deck in the same scene. */
export function buildUptownArenaInterior(venue,{settings={}}={}) {
  const root=new THREE.Group();root.name='venue-uptown-arena';
  const structure=new THREE.Group();root.add(structure);
  const concrete=material('#303344',{roughness:.92}), steel=material('#242b38',{metalness:.42,roughness:.58});
  const velvet=material('#594360',{roughness:.88}), timber=material('#685257',{roughness:.84});
  const glass=material('#7c9ea8',{transparent:true,opacity:.22,roughness:.31});
  const neon=lit(), roof=ROOF_HEIGHT;
  const colliders=[], cameraBlockers=[];
  function add(w,h,d,mat,x,y,z,tag=null) {
    const mesh=box(w,h,d,mat,[x,y,z]); structure.add(mesh);
    if(tag) {
      const collider={...rect(x,z,w,d),minY:y-h/2,maxY:y+h/2,tag};
      colliders.push(collider);
      if(h>2)cameraBlockers.push(collider);
    }
  }
  add(26,.30,18.6,concrete,0,-.15,0);
  for(const side of [-1,1]) {
    add(.34,5.6,18,concrete,side*13,2.8,0,'arena-side');
    add(11.55,5.6,.34,concrete,side*7.4,2.8,9,'arena-front-jamb');
    for(let i=0;i<3;i++){
      const xpos=side*(10.9+i*.47),h=.39+i*.35;
      add(.48,h,8.35,velvet,xpos,h/2,-3.21,'arena-bleachers');
    }
    add(.12,.13,13.3,neon,side*11.75,4.82,-1);
    for(const x of [side*4.6,side*6.4]){
      add(.6,2.8,.67,steel,x,1.4,-7.46,'arena-speaker-stack');
      add(.53,1.95,.03,neon,x,1.62,-7.10);
    }
  }
  add(26,5.6,.34,concrete,0,2.8,-9,'arena-stage-wall');
  add(3.23,1.55,.34,concrete,0,4.83,9);
  add(26,.23,18,steel,0,5.55,0);
  add(7.5,.44,4.25,timber,0,.22,-6.38,'arena-stage');
  add(7.54,.1,.06,neon,0,.31,-4.23);
  add(2.85,1.04,.65,timber,5.13,.52,1.2,'arena-promoter-desk');
  add(1.82,2.85,.20,steel,ARENA_LIFT.x,1.42,ARENA_LIFT.z-.95,'arena-lift-door');
  add(1.68,.06,.21,neon,ARENA_LIFT.x,2.88,ARENA_LIFT.z-.94);
  signed(root,'UPTOWN ARENA','CHARLOTTE · MAIN STAGE',0,3.85,-8.70,7.5);
  signed(root,'ARTIST ACCESS','ROOFTOP VIP LOUNGE',ARENA_LIFT.x,3.38,ARENA_LIFT.z-.80,2.7);

  add(16,.27,14,concrete,31,roof-.135,0);
  for(const side of [-1,1]) {
    add(.20,1.14,14,glass,31+side*7.94,roof+.57,0,'roof-side-rail');
    add(.25,.10,14,neon,31+side*7.94,roof+1.14,0);
    add(15.8,1.14,.20,glass,31,roof+.57,side*6.94,'roof-end-rail');
    add(16,.10,.25,neon,31,roof+1.14,side*6.94);
    add(1.08,.72,4.4,velvet,31+side*5.5,roof+.36,-.9,'roof-banquette');
    add(.86,.43,.9,timber,31+side*3.85,roof+.22,-2.5,'roof-table');
  }
  add(2.6,2.85,.22,steel,31,roof+1.42,6.79,'roof-lift-door');
  signed(root,'ROOFTOP VIP','LOUNGE · UPTOWN SKYLINE',31,roof+2.65,-6.60,3.8);
  signed(root,'ARENA FLOOR','RETURN LIFT',31,roof+3.01,6.63,2.7);

  // Beyond the parapet: a single instanced skyline silhouetted against actual sky.
  const towers=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
    material('#32384f',{emissive:'#3d2a56',emissiveIntensity:.18,roughness:.9}),settings.mobile?8:13);
  towers.name='roof-uptown-skyline';
  const matrix=new THREE.Object3D();
  for(let i=0;i<towers.count;i++){
    const h=12+((i*17)%28);
    matrix.position.set(6+i*4.2,h/2-8,-36-(i%3)*4);
    matrix.scale.set(2.6+(i%3)*.9,h,4.6);matrix.updateMatrix();towers.setMatrixAt(i,matrix.matrix);
  }
  root.add(towers);
  mergeGroupByMaterial(structure);
  const crowd=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.105,.28,2,5),
    material('#868aad',{emissive:'#452055',emissiveIntensity:.2}),settings.mobile?16:36);
  crowd.name='uptown-arena-crowd';crowd.visible=false;
  for(let i=0;i<crowd.count;i++){
    const row=Math.floor(i/6),side=i%2?1:-1;
    matrix.position.set(side*(2.2+Math.floor(i%6/2)*.63),.36,-2.65+row*.88);
    matrix.scale.set(1,.87+((i*7)%5)*.07,1);matrix.updateMatrix();crowd.setMatrixAt(i,matrix.matrix);
  }
  root.add(crowd);
  // Separate from time-of-day neon, so show cues never retint the roof/lift.
  const washMat=material('#5a98b5',{emissive:'#9fd9fa',emissiveIntensity:.20,roughness:.72});
  const wash=box(6.9,.11,.08,washMat,[0,.47,-4.24]);
  wash.name='uptown-arena-steady-show-wash';
  const chorusMat=material('#a77655',{emissive:'#ffc996',emissiveIntensity:.50,roughness:.65});
  const chorus=box(5.6,.15,.08,chorusMat,[0,2.51,-8.71]);
  chorus.name='uptown-arena-call-and-response';
  chorus.visible=false;
  root.add(wash,chorus);
  let chorusLeft=0;

  const stage=ring(root,venue.activity.x,venue.activity.z,0,'uptown-stage-ring');
  const exit=ring(root,venue.exit.x,venue.exit.z,0,'uptown-exit-ring');
  ring(root,UPTOWN_PROMOTER_DESK.x,UPTOWN_PROMOTER_DESK.z,0,'uptown-promoter-ring');
  ring(root,ARENA_LIFT.x,ARENA_LIFT.z,0,'uptown-lift-ring');
  ring(root,ROOF_LIFT.x,ROOF_LIFT.z,roof,'uptown-roof-return');
  ring(root,ROOF_VIEW.x,ROOF_VIEW.z,roof,'uptown-skyline-view');
  const setLights=lightController([neon]);
  let lighting=setLights(12);
  return {
    root,venue,ceiling:5.42,bounds:{minX:-13,maxX:39,minZ:-9,maxZ:9},
    colliders,cameraBlockers,npcs:[venue.npc],spawn:venue.spawn,exit:venue.exit,activity:venue.activity,
    grounds:[floor(0,0,26,18.6,0,'uptown-arena-floor'),floor(31,0,16,14,roof,'uptown-rooftop-floor')],
    doorExit:defineDoorExit({from:'scene-venue-uptown-arena',to:'scene-district',axis:'z',z:7.7,minX:-1.28,maxX:1.28,
      spawn:{x:venue.entrance.x,z:venue.entrance.z+2.2,heading:Math.PI},event:'venue-leave',label:'Left Uptown Arena · the plaza is yours'}),
    map:{roads:[],buildings:[{x:0,z:0,w:26,d:18,label:venue.name},{x:31,z:0,w:16,d:14,label:'Rooftop VIP Lounge'}],
      zones:[{...venue.activity,r:1.5,label:'Uptown Arena Stage'},{...ARENA_LIFT,r:1.4,label:'Rooftop Lift'},{...ROOF_VIEW,r:1.4,label:'Skyline View'}],
      district:venue.name,markers:[]},
    rings:{exit,activity:stage},lights:[],
    update(delta,{hour}={}){
      lighting=setLights(hour);
      if(chorusLeft>0 && Number.isFinite(delta) && delta>0) {
        chorusLeft=Math.max(0,chorusLeft-delta);
        if(chorusLeft===0){chorus.visible=false;crowd.position.y=0;}
      }
    },
    uptown:{ arena:true, snapshot:()=>({phase:lighting.phase,glow:neon.emissiveIntensity,roofY:roof}),
      setPerformance(phase,energy=35,options={}){
        const showLook=concertLook({phase,energy,...options});
        crowd.visible=showLook.audience;
        crowd.material.emissiveIntensity=showLook.crowd;
        washMat.emissiveIntensity=showLook.wash;
        chorusMat.emissiveIntensity=showLook.screen;
        chorus.visible=showLook.chorus;
        chorusLeft=showLook.chorus?1.45:0;
        crowd.position.y=showLook.lifted?.055:0;
      },
    },
  };
}
