
import * as THREE from 'three';
import { box, material, objectiveRing, roadMarking, signBoard } from './meshes.js';
import { createCoverArtLayer } from './act2-cover-art.js';
import { CLT_SCENE, HUB_SCENE, TOUR_HUBS, TOUR_SPOTS } from '../world-tour.js';
import { STADIUM_LIGHTS, stadiumVisualPolicy } from '../stadium-tour.js';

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
  board('Charlotte Douglas','CLT · TGG terminal',0,4.15,7.55,11);
  board('Check-in','Round trip desk',-5,2.45,-.65,4.0);
  board('Arrivals','Baggage & landside pickup',5,2.45,-.65,4.0);
  board('Gate A1','Commercial departures',-5,2.85,-10.1,5.3);
  board('Gate C2','Private charter',5,2.85,-10.1,5.3);
  board('International departures','London LHR · Lagos LOS',0,3.05,-9.8,6.1);
  board('Pickup','Landside · Lane 2',6,2.2,14.3,4.1);
  block(-5,.50,-.85,3.6,1.0,1.0,colors.railing,{solid:true});
  block(5,.36,-.95,3.6,.72,.96,colors.railing,{solid:true});
  seat(-10,-7);seat(10,-7);seat(-10,3);seat(10,3);
  for (const x of [-9,-6,-3,0,3,6,9]) stripe(x,9.8,1.5,.11);
  for (const x of [-15,-10,10,15]) stripe(x,13,.15,1.9);
  block(8.3,.72,13.2,2.4,1.2,1.1,colors.taxi,{solid:true});
  block(8.3,1.39,13.2,1.4,.35,.92,colors.glass);
  // Parked local transit coach stays outside the tour path and curb approach.
  block(-11,.95,14.7,6.4,1.75,1.95,'#d0d9db',{solid:true});
  block(-11,1.65,13.70,5.96,.47,.06,colors.glass);
  block(-11,1.65,15.70,5.96,.47,.06,colors.glass);
  for (const x of [-13,-9]) for (const z of [13.78,15.62]) block(x,.29,z,.58,.56,.30,colors.wall);
  board('Charlotte transit','TGG airport shuttle',-10,2.14,13.78,3.4);
  block(-9,4,16.38,5.32,2.05,.13,colors.railing);
  block(-9,1.58,16.43,.23,3.16,.23,colors.railing);
  const scene = result(TOUR_SPOTS.cltCurb,[{x:0,z:-4,w:25,d:21,label:'CLT · Terminal'}],'Charlotte Douglas · CLT');
  scene.setChartCover = createCoverArtLayer([
    { parent:scene.root, name:'clt-chart-cover-billboard', at:[-9,4,16.3], yaw:Math.PI, width:5.1, height:1.9 },
    { parent:scene.root, name:'clt-transit-chart-cover-north', at:[-11,1.03,13.692], yaw:Math.PI, width:3.65, height:.76 },
    { parent:scene.root, name:'clt-transit-chart-cover-south', at:[-11,1.03,15.708], yaw:0, width:3.65, height:.76 },
  ]);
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
  if (hub.id === 'london') {
    // One low-segment canopy over the exterior stage outline; leave the
    // existing player lane, barrier and audience policy intact.
    block(0,3.91,-10.0,14.6,.20,1.8,'#c9dfe9');
    for (const side of [-1,1]) {
      for (const offset of [0,1,2]) {
        const mast = block(side*(5.1+offset*.7),4.8-offset*.24,-10.3,.14,2.55-offset*.23,.17,'#ffcb72');
        mast.rotation.z = -side*(.18+offset*.06);
      }
      block(side*6.55,2.35,-9.5,.92,.38,.11,'#5e9bfc',{lit:true});
    }
    board('London Arena','LHR · Arena doors',0,4.2,-9.15,5.4);
  } else if (hub.id === 'lagos') {
    // Open-air festival header, side towers and textile-color strips are
    // authored geometry; decorative pieces do not block the common lane.
    for (const side of [-1,1]) {
      block(side*7.02,2.2,-9.34,.60,4.4,.54,'#28343c');
      for (let i=0;i<4;i++) block(side*6.25,3.7-i*.31,-9.22,.88,.17,.12,['#fcb968','#23b596','#f58156','#ffd877'][i],{lit:i===0});
    }
    block(0,4.47,-9.52,14.3,.19,.29,'#293745');
    for (let i=0;i<6;i++) block(-5.8+i*2.32,4.1,-9.38,1.5,.33,.11,i%2?'#23b596':'#ffb45e',{lit:true});
    board('Eko waterfront','Outdoor festival · Lagos LOS',0,4.55,-9.16,6.3);
  }
  board(hub.venue,'TGG Stadium Stage · Soundcheck',0,2.8,-10.8,8);
  board(hub.city,`Local arrivals · ${hub.code}`,0,3.1,13.2,7.5);
  board('Venue check-in','Continue on your TGG Phone',0,2.65,-2.85,6.3);
  board('Return gate','Board for CLT',8,2.15,1.2,4.7);
  for (const x of [-5,-2,1,4]) stripe(x,9.4,.11,2.0);
  const scene=result(TOUR_SPOTS.hubCurb,[{x:0,z:-6,w:15,d:10,label:hub.venue}],`${hub.city} · ${hub.venue}`);
  attachStadiumStage(scene);
  return scene;
}

/**
 * A stage kit in the existing scene: no additional renderer, lights, textures or
 * particle loop. Keep the audience behind the edge of the walkable stage lane.
 */
function attachStadiumStage(scene) {
  const wash=new THREE.MeshStandardMaterial({color:'#70ccff',emissive:'#70ccff',emissiveIntensity:.19,roughness:.74});
  const rig=new THREE.MeshStandardMaterial({color:'#273952',roughness:.79,metalness:.14});
  const rail=box(13.1,.14,.25,rig,[0,3.53,-9.4]);
  const trim=box(10.2,.095,.21,wash,[0,.14,-9.18]);
  const screens=new THREE.InstancedMesh(new THREE.BoxGeometry(1.85,.89,.1),wash,4);
  screens.name='stadium-stage-wash';
  const pose=new THREE.Object3D();
  const place=(mesh,index,x,y,z,sx=1,sy=1,sz=1,rot=0)=>{
    pose.position.set(x,y,z);pose.scale.set(sx,sy,sz);pose.rotation.set(0,0,rot);
    pose.updateMatrix();mesh.setMatrixAt(index,pose.matrix);
  };
  for(let i=0;i<4;i++) place(screens,i,(i-1.5)*2.65,3.15,-10.76);
  const seating=new THREE.InstancedMesh(new THREE.BoxGeometry(1.2,.32,1),rig,4);
  for(let i=0;i<4;i++) place(seating,i,i%2===0?-6.1:6.1,.09,-4.45+Math.floor(i/2)*2.3,1.15,1,1.35);

  const peopleMat=new THREE.MeshStandardMaterial({color:'#99accc',emissive:'#244566',emissiveIntensity:.12,roughness:1});
  const crowd=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.105,.21,2,5),peopleMat,40);
  crowd.name='stadium-audience';
  for(let i=0;i<40;i++) {
    const column=Math.floor(i/2)%4;
    const row=Math.floor(i/8);
    const side=i%2===0?-1:1;
    const strength=1+((i*7)%5)*.07;
    place(crowd,i,side*(5.47+column*.37),.31+(row%2)*.13,-5.22+row*.76,1,strength,1);
    crowd.setColorAt(i,new THREE.Color(i%3===0?'#ae8fb4':i%3===1?'#6a96b4':'#c3c6dc'));
  }
  crowd.count=16;
  const effects=new THREE.InstancedMesh(new THREE.BoxGeometry(.04,.8,.045),
    new THREE.MeshBasicMaterial({color:'#ffce8f',transparent:true,opacity:.60,depthWrite:false}),8);
  effects.name='stadium-simulated-effects';
  for(let i=0;i<8;i++) {
    const side=i<4?-1:1;
    const spread=(i%4-1.5)*.18;
    place(effects,i,side*4.7+spread,.66+((i%4)%2)*.24,-9.35,1,1.2+Math.abs(spread),1,spread);
  }
  effects.visible=false;
  scene.root.add(rail,trim,screens,seating,crowd,effects);

  scene.setStadiumVisual=(state,profile,settings)=>{
    const policy=stadiumVisualPolicy(profile,settings,
      globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    const color=STADIUM_LIGHTS.find(row=>row.id===state?.config?.light)?.color || STADIUM_LIGHTS[0].color;
    wash.color.set(color);
    wash.emissive.set(color);
    wash.emissiveIntensity=policy.simulatedPyro && state?.cue==='lights' ? .30 : .19;
    crowd.count=policy.audience;
    peopleMat.emissiveIntensity=policy.simulatedPyro && state?.cue==='crowd' ? .22 : .12;
    const effect=state?.config?.pyro;
    effects.visible=Boolean(policy.simulatedPyro && state?.cue==='finale' && ['fountain','comet'].includes(effect));
    if (effects.visible) effects.material.color.set(effect==='comet'?'#d8afff':'#ffce8f');
  };
}
