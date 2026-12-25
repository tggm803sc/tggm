import * as THREE from 'three';
import { buildChesterPassengerPlaza } from './chester-passenger-plaza.js';

// A compressed train service in the fictional TGG map, not a real itinerary.
export const RAIL_STOPS = Object.freeze([
  Object.freeze({ id:'chester', name:'Chester Depot', scene:'scene-neighborhood', x:-224,z:55, seconds:21 }),
  // Reuse the stable graded parcel on the southwest side of Fuel & Go.
  // The newer Old Town connector owns z618.2..623.8 to the north.
  Object.freeze({ id:'rock-hill', name:'Rock Hill', scene:'scene-corridor', x:-61.6,z:588, seconds:25 }),
  Object.freeze({ id:'south-end', name:'Charlotte South End', scene:'scene-district', x:-139,z:-95, seconds:14 }),
  Object.freeze({ id:'uptown', name:'Charlotte Uptown', scene:'scene-district', x:122,z:150, seconds:0 }),
]);
const DOOR_X=-1.46;
const PLATFORM_X=-3.15;
export const BOARD_SECONDS=1.4;
export const EXIT_SECONDS=1.25;
export const DWELL_SECONDS=8;

export function railStopsIn(scene, offsetZ=0) {
  const mapsToChester=scene==='scene-family-home';
  return RAIL_STOPS.filter(s=>s.scene===scene || (mapsToChester && s.id==='chester')).map(s=>{
    const z=s.z+(s.id==='chester'?offsetZ:0);
    return { ...s, scene, x:s.x,z, pad:{x:s.x+PLATFORM_X,z,heading:Math.PI/2,y:.14} };
  });
}
export function nearRailDoors(stops, player) {
  return stops.find(s=>Math.abs(s.pad.y-(player.y||0))<.55 && Math.hypot(player.x-s.pad.x,player.z-s.pad.z)<2.15) ?? null;
}
export function startRailRide(id, {reverse=false}={}) {
  const at=RAIL_STOPS.findIndex(s=>s.id===id);
  if(at<0) return null;
  return {at,to:at, direction:at===0?1:at===RAIL_STOPS.length-1?-1:reverse?-1:1,
    phase:'boarding', age:0, duration:BOARD_SECONDS, exitQueued:false, metres:0, exited:false};
}
function depart(ride) {
  let direction=ride.direction;
  if(!RAIL_STOPS[ride.at+direction]) direction=-direction;
  const to=ride.at+direction;
  return {...ride,to,direction,phase:'moving',age:0,duration:RAIL_STOPS[Math.min(ride.at,to)].seconds, exitQueued:false};
}
function exit(ride) { return {...ride,phase:'exiting',age:0,duration:EXIT_SECONDS}; }
export function requestRailExit(ride) {
  if(!ride||ride.exited||ride.phase==='exiting') return ride;
  if(ride.phase==='stopped'||ride.phase==='boarding') return exit(ride);
  return {...ride,exitQueued:true};
}
export function railSpeed(ride) {
  if(!ride||ride.phase!=='moving') return 0;
  const t=ride.age/ride.duration;
  return 17 * Math.min(1,t * 5,(1-t) * 5);
}
export function railService(ride) {
  return Math.min(ride.at,ride.to)>=2 ? 'City Lynx · in-game line' : 'Carolina Link · in-game line';
}
export function stepRailRide(ride, seconds) {
  if(!ride||ride.exited||!Number.isFinite(seconds)||seconds<=0) return ride;
  let left=Math.min(seconds,.5);
  while(left>1e-8&&!ride.exited) {
    const taken=Math.min(left, ride.duration-ride.age);
    const metres=ride.metres+railSpeed({...ride,age:ride.age+taken/2})*taken*ride.direction;
    ride={...ride,metres,age:ride.age+taken};
    left-=taken;
    if(ride.age+1e-8 < ride.duration) break;
    if(ride.phase==='boarding'||ride.phase==='stopped') ride=depart(ride);
    else if(ride.phase==='moving') {
      // Never exit into trackside scenery. An exit request becomes a door
      // sequence only once the service has stopped at a walkable platform.
      ride={...ride,at:ride.to,phase:'stopped',age:0,duration:DWELL_SECONDS};
      if(ride.exitQueued||!RAIL_STOPS[ride.at+ride.direction]) ride=exit(ride);
    } else ride={...ride,exited:true};
  }
  return ride;
}

const clamp=(n)=>Math.min(1,Math.max(0,n));
const smooth=n=>{ const t=clamp(n); return t*t*(3-2*t); };
function shapes() {
  const boxes=new Map();
  const materials=new Map();
  const material=(color)=> {
    if(!materials.has(color)) materials.set(color,new THREE.MeshLambertMaterial({color}));
    return materials.get(color);
  };
  return { box(parent,color,x,y,z,w,h,d) {
    const key=`${w}:${h}:${d}`;
    if(!boxes.has(key)) boxes.set(key,new THREE.BoxGeometry(w,h,d));
    const made=new THREE.Mesh(boxes.get(key),material(color));
    made.position.set(x,y,z);
    parent.add(made);
    return made;
  } };
}

function train(parent,{ box },{low=false,city=false}={}) {
  const root=new THREE.Group();
  root.name='passenger-rail-car';
  parent.add(root);
  const metal='#b7c9cd', blue=city?'#326ea6':'#195865', casework='#e0ded5';
  box(root,'#262c31',0,.08,0,2.8,.18,12.9);
  box(root,'#584f47',0,.17,0,2.89,.11,13.7);
  box(root,'#263e46',0,2.98,0,2.9,.31,13.7);
  box(root,casework,0,2.79,0,2.75,.09,13.44);
  for(const side of [-1,1]) {
    for(const z of [-5.25,-2.75,2.75,5.25]) {
      box(root,blue,side*1.47,.58,z,.14,.75,2.52);
      box(root,metal,side*1.47,2.61,z,.14,.46,2.52);
      box(root,casework,side*1.37,1.06,z,.095,.16,2.52);
      box(root,metal,side*1.47,1.75,z-1.23,.16,1.56,.15);
      if (!low) box(root,'#647b7e',side*1.445,2.33,z,.14,.09,2.34);
    }
  }
  for(const side of [-1,1]) {
    box(root,metal,0,1.49,side*6.8,2.95,2.56,.25);
    box(root,blue,0,1.12,side*6.95,2.3,.69,.15);
    box(root,'#264450',0,2.02,side*6.95,1.58,.73,.12);
    box(root,side>0?'#f5ddae':'#c13e34',-1.08,1.04,side*7.04,.3,.22,.05);
    box(root,side>0?'#f5ddae':'#c13e34',1.08,1.04,side*7.04,.3,.22,.05);
    for(const x of [-1.1,1.1]) {
      box(root,'#24282b',x,.02,side*4.9,.43,.44,.65);
      box(root,'#24282b',x,.02,side*3.8,.43,.44,.65);
    }
  }
  const doors=[];
  for(const side of [-1,1]) {
    for(const leaf of [-1,1]) {
      const door=new THREE.Group();
      door.position.x=side*1.46;
      root.add(door);
      box(door,metal,0,.7,0,.14,1.04,.99);
      box(door,metal,0,2.52,0,.14,.57,.99);
      box(door,metal,0,1.59,.46,.14,1.12,.08);
      box(door,metal,0,1.59,-.46,.14,1.12,.08);
      box(door,'#c9a151',0,1.24,leaf*-.28,.2,.055,.24);
      doors.push({door,side,leaf});
    }
  }
  const seating = new THREE.Group();
  seating.name='passenger-rail-seats';
  root.add(seating);
  for(const x of [-.98,.98]) for(const z of [-5.4,-3.9,-2.4,2.1,3.6,5.1]) {
    box(seating,'#30474e',x,.44,z,.74,.52,.67);
    box(seating,'#2c6a75',x,.76,z,.76,.2,.68);
    box(seating,'#23454e',x,1.13,z-.29,.76,.62,.19);
    if(!low) box(seating,'#dfdad0',x+.42*Math.sign(-x),.98,z,.05,.07,.45);
  }
  for(const z of [-4.9,4.9]) box(root,'#fee9bc',0,2.71,z,.23,.05,3.5);
  return {root,setDoors(progress=0) {
    for(const {door,side,leaf} of doors) door.position.z=leaf*(.52+(side===-1?progress*.99:0));
  }};
}

function stationLabel(parent,name,doc) {
  if(!doc?.createElement) return;
  const canvas=doc.createElement('canvas');
  canvas.width=384; canvas.height=108;
  const ctx=canvas.getContext('2d');
  if(!ctx) return;
  ctx.fillStyle='#183644'; ctx.fillRect(0,0,384,108);
  ctx.fillStyle='#deb977'; ctx.fillRect(0,101,384,7);
  ctx.textAlign='center';
  ctx.fillStyle='#f0f9f7'; ctx.font='bold 27px sans-serif';ctx.fillText(name,192,46,366);
  ctx.fillStyle='#c0dddd'; ctx.font='16px sans-serif';ctx.fillText('TGG PASSENGER RAIL  ·  PLATFORM 1',192,74);
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(4.35,1.23), new THREE.MeshBasicMaterial({map:tex, side:THREE.DoubleSide}));
  mesh.position.set(-4.3,2.85,-4.1);
  parent.add(mesh);
}
function platform(parent, parts, name, doc, {chester=false}={}) {
  const {box}=parts;
  // Low step-up lip, clear straight access opposite the rail edge.
  // The old Chester north apron and front of the track extended under the
  // historic freight shed. The passenger stop stays in place; this specific
  // platform has a short clear north end and west approach only.
  box(parent,'#8f9390',-3.6,.06,chester?.5:0,4.1,.16,chester?14.4:15.4);
  box(parent,'#a2a8a2',-6.5,.014,0,1.7,.06,3.8);
  if(!chester)box(parent,'#a2a8a2',-3.6,.014,-9.3,2.6,.06,3.2);
  box(parent,'#d4af42',-1.69,.145,chester?.5:0,.26,.023,chester?14:15);
  box(parent,'#333c42',-4.5,2.38,-4.4,2.45,.15,4.55);
  for(const z of [-6.4,-2.4]) box(parent,'#495d62',-5.4,1.28,z,.12,2.45,.12);
  box(parent,'#384f50',-4.8,.52,-4.2,.58,.1,1.65);
  box(parent,'#384f50',-5.04,.74,-4.2,.09,.49,1.65);
  stationLabel(parent,name,doc);
}
function localTracks(parent,{box},length=24) {
  box(parent,'#5b6263',0,.025,0,3.1,.052,length);
  for(const x of [-.72,.72]) box(parent,'#939896',x,.07,0,.09,.07,length);
  for(let i=-Math.floor(length/2)+1;i<length/2;i+=1.7) box(parent,'#443e38',0,.048,i,2.42,.05,.21);
}

export function mountRailPlatforms(info, scene, { offsetZ=0, low=false, doc }={}) {
  const stops=railStopsIn(scene,offsetZ);
  const parts=shapes();
  for(const stop of stops) {
    const group=new THREE.Group();
    group.name='passenger-platform-'+stop.id;
    group.position.set(stop.x,0,stop.z);
    info.root.add(group);
    const chester=stop.id==='chester';
    localTracks(group,parts,chester?14:18);
    platform(group,parts,stop.name,doc,{chester});
    if(chester){
      const plaza=buildChesterPassengerPlaza({offsetZ,low});
      info.root.add(plaza.root);info.grounds.push(...plaza.grounds);info.colliders.push(...plaza.colliders);
    }
    const coach=train(group,parts,{low,city:stop.id==='south-end'||stop.id==='uptown'});
    coach.setDoors(1);
    info.grounds.push({minX:stop.x-5.65,maxX:stop.x-1.55,minZ:stop.z-(chester?6.7:7.7),maxZ:stop.z+7.7,top:.14,y:.14,tag:'passenger-platform:'+stop.id});
    info.grounds.push({minX:stop.x-7.35,maxX:stop.x-5.65,minZ:stop.z-1.9,maxZ:stop.z+1.9,top:.044,y:.044,tag:'passenger-approach:'+stop.id});
    if(!chester)info.grounds.push({minX:stop.x-4.9,maxX:stop.x-2.3,minZ:stop.z-10.9,maxZ:stop.z-7.7,top:.044,y:.044,tag:'passenger-approach:'+stop.id});
    // Player must board from the marked platform; the standing coach is solid.
    info.colliders.push({minX:stop.x-1.5,maxX:stop.x+1.5,minZ:stop.z-6.9,maxZ:stop.z+6.9,maxY:3.1,tag:'passenger-train:'+stop.id});
  }
  return stops;
}

export function buildRailRideView({low=false, doc, from, hour=12}={}) {
  const root=new THREE.Group(), parts=shapes(), {box}=parts;
  root.name='live-passenger-rail-world';
  // Keep carriage/passing scenery separate from the drivable map and its
  // physics. Both are drawn by the existing World renderer, not another canvas.
  root.position.set(0,450,0);
  const sky=hour>=6&&hour<19?'#9abcc2':'#273a4e';
  const skyMesh=new THREE.Mesh(new THREE.BoxGeometry(160,80,180),
    new THREE.MeshBasicMaterial({color:sky,side:THREE.BackSide,fog:false}));
  skyMesh.position.y=14;
  root.add(skyMesh,new THREE.HemisphereLight('#e5f4ff','#a18a72',1.65));
  const carriage=train(root,parts,{low,city:from>=2});
  const chunks=[];
  for(let i=0;i<6;i++) {
    const row=new THREE.Group();
    chunks.push(row);root.add(row);
    box(row, i%2?'#4e613f':'#5b6a45',0,-.117,0,76,.16,14);
    localTracks(row,parts,14);
    for(const side of [-1,1]) {
      const x=side*(6.2+(i%3)*2.15);
      box(row,'#4e422f',x,1.4,2,.27,2.8,.27);
      const pine=new THREE.Mesh(new THREE.ConeGeometry(1.42,3.45,low?5:8),new THREE.MeshLambertMaterial({color:i%2?'#344f42':'#425849'}));
      pine.position.set(x,3.6,2);
      row.add(pine);
      if(!low || side===-1) {
        box(row,i%2?'#8d806c':'#b7ac8f',side*(13+i%3),1.45,-3.1,5,2.9,3.5);
        box(row,'#4d4947',side*(13+i%3),3.0,-3.1,5.4,.3,3.9);
        box(row,'#efd1a1',side*(11+i%3),1.86,-1.32,.6,.66,.045);
      }
    }
  }
  const distant=new THREE.Group();
  root.add(distant);
  for(let i=0;i<10;i++) box(distant,i%2?'#526477':'#6e8088',-29-(i%3)*8,2.7+(i%4)*1.38,-42+i*9,4,5.4+(i%4)*2.76,5.5);
  const stations=RAIL_STOPS.map(stop=>{
    const stand=new THREE.Group();
    platform(stand,parts,stop.name,doc);
    root.add(stand);
    return stand;
  });
  return {root, update(camera,ride,look=0) {
    const timing=ride.age/ride.duration;
    const opening=ride.phase==='boarding'?1-smooth((timing-.68)/.32):ride.phase==='exiting'?smooth(timing/.24):ride.phase==='stopped'?1:0;
    carriage.setDoors(opening);
    distant.visible=Math.max(ride.at,ride.to)>=2;
    chunks.forEach((part,i)=>{
      const travel=ride.metres%84;
      part.position.z=((84+i*14-travel)%84)-42;
    });
    stations.forEach((stand,i)=>{
      const moving=ride.phase==='moving';
      stand.visible=!moving?i===ride.at:i===ride.at&&timing<.28||i===ride.to&&timing>.72;
      stand.position.z=!moving?0:i===ride.at?-ride.direction*smooth(timing/.28)*22:ride.direction*smooth((1-timing)/.28)*22;
    });
    const progress=ride.phase==='boarding'?smooth(timing):ride.phase==='exiting'?1-smooth((timing-.2)/.8):1;
    const crossing=smooth(progress/.48);
    const seating=smooth((progress-.42)/.58);
    camera.position.set(-3.15+2.73*crossing,450+1.69-.36*seating,.08-2.03*seating);
    const gaze=smooth(seating);
    camera.lookAt(-.1-3.6*gaze+Math.abs(look)*1.2,450+1.48, .65+(2+look*3)*gaze);
    if(camera.fov!==69){camera.fov=69;camera.updateProjectionMatrix();}
  }};
}
