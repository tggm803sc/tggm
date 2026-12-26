/** Local traffic in the authored Chester block. Car bodies and the signals
 * share one simulation; all state is disposable, never in Jordan's save. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { buildChesterNpcVehicle, syncChesterNpcLamps } from './chester-traffic-fleet.js';
import { BUS_STOP, CHESTER_BLOCK, STREETS, TOWN_EXIT } from '../life/neighborhood.js';

import { crossingBrakeGap, stopSignReady } from './street-right-of-way.js';
import { CHESTER_BUS_TURN_RESERVATIONS } from './chester-bus-service.js';

const START = CHESTER_BLOCK.west - 10, END = TOWN_EXIT.to.x + 12, PAD = 0.45;
const WEST_LANE = 14.35, EAST_LANE = 9.55;
const branch=STREETS.find(street=>street.id==='school');
export const CHESTER_SIGNAL = Object.freeze({
  id:'chester-school-road-signal', x:branch.from.x, z:branch.from.z,
  halfWidth:branch.width/2, period:24,
});
const schoolTurn=Object.freeze({
  startX:CHESTER_SIGNAL.x+1.48, r:7.8, entryZ:WEST_LANE+7.8,
  spawnZ:branch.to.z+9, endZ:WEST_LANE,
});
const pine=STREETS.find(street=>street.id==='pine');
const pineTurn=Object.freeze({...schoolTurn,startX:pine.from.x+1.48,spawnZ:pine.to.z,stop:true});
const route = [
  { id:'chester-eastbound-estate',x:33,z:EAST_LANE,dir:1,cruise:13.5,kind:'estate',color:'#7f3e31',halfLength:2.14,halfWidth:.94,height:1.59 },
  { id:'chester-westbound-saloon',x:-22,z:WEST_LANE,dir:-1,cruise:9.5,kind:'saloon',color:'#406d91',halfLength:2.07,halfWidth:.95,height:1.45 },
  { id:'chester-77x',x:44,z:WEST_LANE,dir:-1,cruise:8.8,kind:'bus',color:'#d5d6cc',halfLength:4.45,halfWidth:1.17,height:3.04 },
  { id:'chester-county-patrol',x:-138,z:EAST_LANE,dir:1,cruise:10.6,kind:'patrol',color:'#e4e8df',halfLength:2.35,halfWidth:1.02,height:1.52 },
  { id:'chester-westbound-delivery',x:152,z:WEST_LANE,dir:-1,cruise:9.1,kind:'van',color:'#c4bd97',halfLength:2.58,halfWidth:1.05,height:2.15 },
  { id:'chester-school-road-pickup',x:schoolTurn.startX,z:57,dir:-1,cruise:8,kind:'pickup',color:'#867e56',halfLength:2.55,halfWidth:1.00,height:1.83,phase:'approach',heading:Math.PI },
  { id:'chester-pine-stop-sedan',x:pineTurn.startX,z:72,dir:-1,cruise:7.8,kind:'saloon',color:'#595f56',halfLength:2.04,halfWidth:.91,height:1.48,
    phase:'approach',heading:Math.PI,junction:pineTurn },
];
const clocks=new WeakMap();

export function chesterSignalPhase(seconds=0) {
  const t=((seconds%CHESTER_SIGNAL.period)+CHESTER_SIGNAL.period)%CHESTER_SIGNAL.period;
  if(t<13)return {main:'green',side:'red'};
  if(t<15)return {main:'yellow',side:'red'};
  if(t<16)return {main:'red',side:'red'};
  if(t<21)return {main:'red',side:'green'};
  if(t<23)return {main:'red',side:'yellow'};
  return {main:'red',side:'red'};
}

function getTrafficClock(actors){
  if(!clocks.has(actors))clocks.set(actors,{elapsed:0,nextHorn:0,lastHornDown:false,signal:chesterSignalPhase()});
  return clocks.get(actors);
}

function footprint(x,z,heading,halfLength,halfWidth,tag,height){
  const sin=Math.abs(Math.sin(heading||0)), cos=Math.abs(Math.cos(heading||0));
  const xPad=sin*halfLength+cos*halfWidth,zPad=cos*halfLength+sin*halfWidth;
  return {minX:x-xPad,maxX:x+xPad,minZ:z-zPad,maxZ:z+zPad,minY:0,maxY:height,tag};
}
function volume(actor,x=actor.x) {
  return footprint(x,actor.z,actor.heading??actor.dir*Math.PI/2,actor.halfLength,actor.halfWidth,actor.id,actor.height);
}
const active=actor=>actor.x>=CHESTER_BLOCK.west&&actor.x<=TOWN_EXIT.to.x&&actor.z<=branch.to.z;
export const chesterTrafficObstacleBoxes=actors=>actors.filter(active).map(actor=>volume(actor));
export { volume as chesterTrafficBody };
function vehicleVolume(v) {
  return footprint(v.x,v.z,v.heading,v.halfLength||2.45,v.halfWidth||1.15,'player-car',v.height||1.75);
}
function playerVolume(p) {
  return footprint(p.x,p.z,0,.42,.42,'player-foot',1.7);
}
const validPosition=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);

function swept(v,previous,build) {
  const box=build(v);
  // Sample both poses of a real frame, without treating scene loads/debug
  // jumps as a vehicle spanning the whole street.
  if(!validPosition(previous)||Math.hypot(v.x-previous.x,v.z-previous.z)>5) return box;
  const old=build(previous);
  return {...box,minX:Math.min(old.minX,box.minX),maxX:Math.max(old.maxX,box.maxX),
    minZ:Math.min(old.minZ,box.minZ),maxZ:Math.max(old.maxZ,box.maxZ)};
}

function overlaps(a,b,margin=0) {
  return a.minX<b.maxX+margin && a.maxX>b.minX-margin && a.minZ<b.maxZ+margin && a.maxZ>b.minZ-margin;
}

function freeDistance(actor,blockers) {
  const own=volume(actor);
  let clearance=Infinity,blockedBy=null;
  for(const other of blockers){
    if(other.tag===actor.id || own.maxZ+.12<=other.minZ || own.minZ-.12>=other.maxZ) continue;
    // A perpendicular departure may be stopped exactly at the flank of a
    // passing car. The player solver already holds the nose outside the
    // lane. Treat the lateral sensing pad as a warning, not a reason to
    // freeze an NPC already alongside an otherwise clear lane. Keep the
    // swept envelope for any real intersection and for cars approaching it.
    const alongside=other.maxX>own.minX && other.minX<own.maxX;
    const lateralGap=Math.max(other.minZ-own.maxZ,own.minZ-other.maxZ);
    if(other.tag==='player-car'&&alongside&&lateralGap>=-1e-7)continue;
    if(actor.dir>0 ? other.maxX<=own.minX : other.minX>=own.maxX) continue;
    // A driver can approach a lane from the driveway after the nose of the
    // bus has passed. If that car is wholly aft of our centre, stopping traps
    // both bodies at the bus's tail. Forward motion only clears the overlap.
    if(other.tag==='player-car'&&(actor.dir>0?other.maxX<=actor.x:other.minX>=actor.x))continue;
    const gap=actor.dir>0?other.minX-own.maxX:own.minX-other.maxX;
    if(gap<clearance){clearance=gap;blockedBy=other.tag;}
  }
  return {clearance,blockedBy};
}

function mainSignalGap(actor,state) {
  if(state==='green')return Infinity;
  const stop=CHESTER_SIGNAL.x-actor.dir*(CHESTER_SIGNAL.halfWidth+1.9);
  const gap=(stop-actor.x)*actor.dir-actor.halfLength;
  // Once the nose passed the stop stripe, let that car clear the box.
  if(gap < -0.045) return Infinity;
  if(state==='yellow' && gap < actor.speed*actor.speed/(2*4.5)) return Infinity;
  return Math.max(0,gap);
}

function nextSpeed(actor,space,dt,limit=actor.cruise) {
  const earlier=actor.speed;
  const target=Math.min(limit,Math.sqrt(2*3.4*Math.max(0,space)));
  const accel=target>earlier?2.4:7.5;
  actor.speed=earlier+Math.max(-accel*dt,Math.min(accel*dt,target-earlier));
  const travel=Math.min(space,actor.speed*dt);
  if(space<.06 && travel<1e-5) actor.speed=0;
  actor.braking=target<earlier-.1 || (target<.25 && space<.1);
  return travel;
}

function stepMain(actor,blockers,dt,sig,crossing,mergeEnvelope) {
  const stop=actor.kind==='bus'&&!actor.served? BUS_STOP.x:null;
  let stopGap=stop===null?Infinity:Math.max(0,actor.x-stop);
  if(stopGap<.06&&actor.speed<.25){
    actor.dwell=(actor.dwell??4.5)-dt;
    if(actor.dwell<=0){actor.served=true;stopGap=Infinity;}
  }
  const {clearance,blockedBy}=freeDistance(actor,blockers);
  const free=Math.max(0,clearance-PAD);
  const lightGap=mainSignalGap(actor,sig.main);
  const crossGap=crossing?crossingBrakeGap(actor):Infinity;
  const allowed=Math.min(stopGap,free,lightGap,crossGap);
  actor.reason=allowed<9?(free===allowed?blockedBy:lightGap===allowed?'signal':crossGap===allowed?'crosswalk':'bus-stop'):null;
  const mergeGap=mergeEnvelope?freeDistance(actor,[mergeEnvelope]).clearance:Infinity;
  const yieldLimit=mergeGap>0&&mergeGap<18?Math.max(2.4,mergeGap*.57):actor.cruise;
  if(!actor.reason&&yieldLimit<actor.cruise)actor.reason='driveway-yield';
  actor.x+=actor.dir*nextSpeed(actor,allowed,dt,Math.min(actor.cruise,yieldLimit));
  if((actor.dir>0&&actor.x<=END)||(actor.dir<0&&actor.x>=START))return;
  if(actor.fromSchool) {
    const turn=actor.junction??schoolTurn;
    const parked={...actor,x:turn.startX,z:turn.spawnZ,heading:Math.PI};
    const box=volume(parked);
    if(blockers.some(other=>other.tag!==actor.id&&overlaps(box,other,PAD))){
      actor.speed=0;actor.reason='spawn-wait';return;
    }
    Object.assign(actor,{x:parked.x,z:parked.z,heading:Math.PI,phase:'approach',speed:0,progress:0});
  } else {
    const spawnX=actor.dir>0?START:END;
    const envelope=volume(actor,spawnX);
    const front=freeDistance({...actor,x:spawnX},blockers).clearance;
    if(front<=PAD||blockers.some(other=>other.tag!==actor.id&&overlaps(envelope,other,PAD))){
      actor.speed=0;actor.reason='spawn-wait';return;
    }
    actor.x=spawnX;actor.served=false;actor.dwell=null;
  }
}

function approachGap(actor,blockers) {
  const own=volume(actor);
  let gap=Infinity,tag=null;
  for(const b of blockers){
    if(b.tag===actor.id||b.maxX<=own.minX-PAD||b.minX>=own.maxX+PAD||b.minZ>=own.maxZ)continue;
    // Sensing padding is not a solid car. A local bus directly alongside
    // the Pine sedan can block its turn if the sedan stops for pad alone.
    // Permit forward clearance ONLY when the actual bodies are disjoint.
    if(b.tag==='chester-local-bus'&&b.maxZ>own.minZ&&b.minZ<own.maxZ&&
      (b.maxX<=own.minX+1e-7||b.minX>=own.maxX-1e-7))continue;
    const dist=own.minZ-b.maxZ-PAD;
    if(dist<gap){gap=dist;tag=b.tag;}
  }
  return {gap:Math.max(0,gap),tag};
}

function stepSchool(actor,blockers,dt,sig) {
  const turn=actor.junction??schoolTurn;
  if(actor.phase==='approach'){
    const {gap,tag}=approachGap(actor,blockers);
    const ahead=actor.z-turn.entryZ;
    const conflict={minX:turn.startX-turn.r-5,maxX:turn.startX+3,minZ:8.5,maxZ:turn.entryZ+.1};
    const busy=blockers.some(other=>other.tag!==actor.id&&overlaps(turn.stop?{...conflict,minX:conflict.minX-12,maxX:conflict.maxX+12}:conflict,other,.2));
    const atLine=ahead<=.045&&actor.speed<.16;
    const stopReady=turn.stop&&stopSignReady(actor,atLine,busy,dt);
    const wait=turn.stop?!stopReady:sig.side!=='green'||busy;
    const allowed=Math.min(gap,Math.max(0,ahead));
    actor.reason=gap<Math.min(ahead,9)?tag:wait&&ahead<6?(busy?'intersection-yield':turn.stop?'stop-sign':'signal'):null;
    actor.indicator=ahead<14?'right':null;
    actor.z-=nextSpeed(actor,allowed,dt,6.9);
    if(actor.z<=turn.entryZ+.02&&!wait&&gap>1){
      actor.phase='turn';actor.progress=0;actor.z=turn.entryZ;actor.speed=0;
    }
    return;
  }
  const end=Math.PI*turn.r*.5;
  const trial=Math.min(end,actor.progress + Math.max(.16,actor.speed*dt));
  const onArc=(s)=>{
    const a=s/turn.r;
    return {x:turn.startX-turn.r*(1-Math.cos(a)),z:turn.entryZ-turn.r*Math.sin(a),heading:Math.PI+a};
  };
  const next={...actor,...onArc(trial)};
  // The entire oriented chassis, not just its centre or one ray, must clear
  // Jordan's footprint and traffic entering the conflict box after us.
  const blocked=blockers.find(b=>b.tag!==actor.id&&overlaps(volume(next),b,PAD*.7));
  actor.reason=blocked?.tag??null;
  if(blocked){actor.speed=0;actor.braking=true;return;}
  actor.progress+=nextSpeed(actor,end-actor.progress,dt,4.15);
  Object.assign(actor,onArc(Math.min(actor.progress,end)));
  if(actor.progress>=end-.004){
    actor.phase='main';actor.z=WEST_LANE;actor.heading=-Math.PI/2;actor.indicator=null;
  }
}

export function createChesterTrafficState() {
  return route.map(spec=>({...spec,speed:spec.cruise*.8,dwell:null,served:false,reason:null,braking:false,
    indicator:null,lightsOn:false,blinkOn:false,hornCount:0,blockedSeconds:0,nextHorn:0,fromSchool:spec.phase==='approach',
    phase:spec.phase??'main',heading:spec.heading??spec.dir*Math.PI/2}));
}

export function advanceChesterTraffic(actors, seconds, {vehicle,player,previousVehicle,previousPlayer,raceRival,localBus,night=false,horn=false,onHorn,signalState,pedestrians=[],crossing=false}={}) {
  const dt=Math.min(.1,Math.max(0,seconds||0));
  if(!dt)return;
  const clock=getTrafficClock(actors);
  clock.elapsed+=dt;
  clock.signal=signalState??chesterSignalPhase(clock.elapsed);
  if(clock.signal.main==='green'&&actors.some(actor=>actor.phase==='turn'&&!actor.junction?.stop)){
    // If an occupied crosswalk held a committed turn, keep both approaches
    // red until its chassis clears rather than release traffic into it.
    clock.signal={main:'red',side:'red'};
  }
  const blockers=[];
  for (const box of [raceRival, localBus]) if (box && Number.isFinite(box.minX) && Number.isFinite(box.minZ)) blockers.push(box);
  if(validPosition(vehicle))blockers.push(swept(vehicle,previousVehicle,vehicleVolume));
  // Preview only a genuine moving pullout. This gently slows traffic before
  // the nose reaches its lane; only the real swept body can cap travel.
  const mergeEnvelope=validPosition(vehicle)&&Math.abs(vehicle.speed)>0.3&&Math.abs(Math.cos(vehicle.heading))>.6
    ?vehicleVolume({...vehicle,x:vehicle.x+Math.sin(vehicle.heading)*vehicle.speed*.85,
      z:vehicle.z+Math.cos(vehicle.heading)*vehicle.speed*.85}):null;
  if(validPosition(player))blockers.push(swept(player,previousPlayer,playerVolume));
  for(const person of pedestrians)if(validPosition(person))blockers.push({...playerVolume(person),tag:'crosswalk-pedestrian'});
  for(const actor of actors){
    const occupied=[...blockers,...actors.map(other=>volume(other))];
    const turnZone=localBus?.tag==='chester-local-bus'
      ?CHESTER_BUS_TURN_RESERVATIONS[localBus.turnReservation]:null;
    if(turnZone&&actor.phase==='main'){
      const own=volume(actor);
      // Only hold entrants. A car already inside may finish so a committed
      // bus never traps it in the very intersection we are reserving.
      if((actor.dir>0&&own.maxX<=turnZone.minX)||(actor.dir<0&&own.minX>=turnZone.maxX))
        occupied.push(turnZone);
    }
    if(actor.phase==='main')stepMain(actor,occupied,dt,clock.signal,crossing,mergeEnvelope);
    else stepSchool(actor,occupied,dt,clock.signal);
    actor.lightsOn=Boolean(night);
    actor.blinkOn=Math.floor(clock.elapsed/.48)%2===0;
    actor.blockedSeconds=(actor.reason==='player-car'&&actor.speed<.4&&actor.kind!=='bus')?actor.blockedSeconds+dt:0;
  }
  const hornPress=Boolean(horn)&&!clock.lastHornDown;
  clock.lastHornDown=Boolean(horn);
  if(clock.elapsed>=clock.nextHorn&&validPosition(vehicle)){
    const nearest=actors
      .filter(actor=>clock.elapsed>=actor.nextHorn && actor.kind!=='bus')
      .map(actor=>({actor,gap:Math.hypot(actor.x-vehicle.x,actor.z-vehicle.z)}))
      .filter(({actor,gap})=>gap<17 && (hornPress || actor.blockedSeconds>3.1))
      .sort((a,b)=>a.gap-b.gap)[0];
    if(nearest){
      const {actor}=nearest;
      actor.hornCount++;
      actor.nextHorn=clock.elapsed+17;
      clock.nextHorn=clock.elapsed+8;
      onHorn?.({id:actor.id,x:actor.x,z:actor.z,kind:hornPress?'answer':'blocked'});
    }
  }
}

function busMesh(spec) {
  const group = new THREE.Group();
  group.name = spec.id;
  const paint = material(spec.color, { roughness: 0.52, metalness: 0.18 });
  const charcoal = material('#202a34', { roughness: 0.68, metalness: 0.07 });
  const rubber = material('#15191b', { roughness: 0.94 });
  const alloy = material('#707b81', { roughness: 0.53, metalness: 0.4 });
  const glass = material('#3d5966', { roughness: 0.25, metalness: 0.22 });
  const lamp = new THREE.MeshBasicMaterial({ color: '#ffedd4' });
  const tail = new THREE.MeshBasicMaterial({ color: '#c03932' });
  const w = spec.halfWidth * 2, l = spec.halfLength * 2;
  const rounded = (width, height, length, radius, mat, y, z = 0) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(width, height, length, 2, radius), mat);
    m.position.set(0, y, z);
    group.add(m);
  };
  {
    rounded(w, 2.63, l, 0.15, paint, 1.68);
    rounded(w + 0.014, 0.32, l - 0.10, 0.08, material('#2c6453'), 0.90);
    group.add(box(w - 0.30, 0.92, 0.055, glass, [0, 2.14, spec.halfLength + 0.008]));
    group.add(box(w - 0.27, 0.24, 0.054, charcoal, [0, 0.55, spec.halfLength + 0.012]));
    group.add(box(w - 0.38, 0.18, 0.045, charcoal, [0, 0.58, -spec.halfLength - 0.006]));
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i += 1) group.add(box(0.025, 0.89, 1.22, glass,
        [sign * (spec.halfWidth + 0.004), 2.04, -3.34 + i * 1.42]));
      group.add(box(0.028, 1.65, 0.95, charcoal, [sign * (spec.halfWidth + 0.012), 1.56, 3.11]));
      group.add(box(0.032, 0.93, 0.38, glass, [sign * (spec.halfWidth + 0.033), 1.91, 3.10]));
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.46, 0.27), readableSignMaterial('77X CHARLOTTE', { bg:'#1f2821', fg:'#ffcf7d', width:512, height:86 }));
    label.position.set(0, 2.72, spec.halfLength + 0.013);
    group.add(label);
  }
  const wheel = new THREE.CylinderGeometry(0.47, 0.47, 0.25, 10);
  const hub = new THREE.CylinderGeometry(0.26, 0.26, 0.028, 10);
  for (const side of [-1, 1]) {
    for (const z of [-(2.58), 2.73]) {
      const tire = new THREE.Mesh(wheel, rubber);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(side * (spec.halfWidth - 0.095), 0.47, z);
      group.add(tire);
      const cap = new THREE.Mesh(hub, alloy);
      cap.rotation.z = Math.PI / 2;
      cap.position.copy(tire.position);
      cap.position.x += side * (0.132);
      group.add(cap);
    }
    group.add(box(0.32, 0.15, 0.04, lamp, [side * (spec.halfWidth - 0.26), 0.77, spec.halfLength + 0.018]));
    group.add(box(0.28, 0.14, 0.04, tail, [side * (spec.halfWidth - 0.22), 0.85, -spec.halfLength - 0.018]));
  }
  mergeGroupByMaterial(group);
  return group;
}

function makeLightPool(actor) {
  const road=new THREE.BufferGeometry();
  const positions=[],colors=[];
  for(const side of [-1,1]){
    const z=actor.halfLength,w=actor.halfWidth;
    const head=[side*w*.64,.072,z+.08];
    const reach=[side*w*.80,.072,z+7.25];
    const mid=[side*w*.74,.072,z+3.25];
    // Two gentle widening beams with vertex-alpha, no shadow lights or
    // screen-space effect. The group rotates with the actual turning body.
    const fringe=[mid[0]+side*1.4,mid[1],mid[2]];
    const inner=[mid[0]-side*.84,mid[1],mid[2]];
    const p=[head,fringe,mid,head,mid,inner,mid,fringe,reach,mid,reach,inner];
    for(const v of p){
      const strength=v===mid?.13:v===head?.25:0;
      positions.push(...v);colors.push(1,.83,.54,strength);
    }
  }
  road.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  road.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  const mesh=new THREE.Mesh(road,new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  }));
  mesh.name='chester-headlight-road-pool';
  mesh.visible=false;
  return mesh;
}

function buildTrafficSignal(root) {
  const group=new THREE.Group();
  group.name=CHESTER_SIGNAL.id;
  root.add(group);
  const signalPoles=material('#414845',{metalness:.27,roughness:.63});
  const housing=material('#20232a',{roughness:.87});
  const off={'red':'#4a1b1e','yellow':'#4c3922','green':'#193624'};
  const on={'red':'#ff453c','yellow':'#ffb641','green':'#35ed6a'};
  const colors=Object.keys(off);
  const faces=[];
  const paint=new THREE.MeshBasicMaterial({color:'#ded6b8'});
  const {x,z,halfWidth}=CHESTER_SIGNAL;
  const turn=schoolTurn;
  for(const a of [
    {x:x-halfWidth-2.5,z:z-5.9,yaw:-Math.PI/2,route:'main'},
    {x:x+halfWidth+2.5,z:z+5.99,yaw:Math.PI/2,route:'main'},
    {x:x+4,z:turn.entryZ+.25,yaw:0,route:'side'},
  ]){
    const pole=new THREE.Group();
    pole.position.set(a.x,0,a.z);
    pole.rotation.y=a.yaw;
    group.add(pole);
    pole.add(box(.13,3.52,.13,signalPoles,[0,1.76,0]));
    pole.add(box(.39,1.09,.31,housing,[0,3.32,.13]));
    const lamps={};
    for(const [i,color] of colors.entries()){
      const lens=new THREE.Mesh(new THREE.CircleGeometry(.105,14),new THREE.MeshBasicMaterial({
        color:off[color],toneMapped:false,
      }));
      lens.position.set(0,3.64-i*.322,.29);lens.name='chester-'+a.route+'-signal-'+color;
      pole.add(lens);lamps[color]=lens.material;
    }
    faces.push({route:a.route,lamps});
  }
  for(const direction of [-1,1]){
    group.add(box(.24,.013,3.18,paint,[x-direction*(halfWidth+1.9),.072,direction>0?EAST_LANE:WEST_LANE]));
  }
  group.add(box(2.79,.013,.24,paint,[turn.startX,.071,turn.entryZ-2.55]));
  // Pine is deliberately unsignalized; the minor leg stops and yields to Main.
  group.add(box(.09,2.48,.09,signalPoles,[pineTurn.startX+2.58,1.24,pineTurn.entryZ]));
  const sign=new THREE.Mesh(new THREE.CircleGeometry(.37,8,Math.PI/8),
    new THREE.MeshStandardMaterial({color:'#ad2529',roughness:.8}));
  sign.name='chester-pine-stop-sign';
  sign.position.set(pineTurn.startX+2.58,2.42,pineTurn.entryZ+.055);
  group.add(sign);
  const text=new THREE.Mesh(new THREE.PlaneGeometry(.53,.22),
    readableSignMaterial('STOP',{bg:'#ad2529',fg:'#fff7ed',width:160,height:64}));
  text.position.z=.003;
  sign.add(text);
  group.add(box(2.8,.013,.24,paint,[pineTurn.startX,.072,pineTurn.entryZ-2.04]));
  let prior=null;
  return (phase)=>{
    if(prior?.main===phase.main&&prior?.side===phase.side)return;
    for(const {route,lamps} of faces)for(const c of colors)lamps[c].color.set(phase[route]===c?on[c]:off[c]);
    group.userData.signal={...phase};
    prior=phase;
  };
}

export function buildChesterTraffic(root) {
  const actors=createChesterTrafficState().map(actor=>{
    const mesh=actor.kind==='bus'?busMesh(actor):buildChesterNpcVehicle(actor);
    const beam=makeLightPool(actor);
    const lenses={
      head:mesh.children.find(part=>part.material?.color?.getHexString()==='ffedd4'),
      tail:mesh.children.find(part=>part.material?.color?.getHexString()==='c03932'),
    };
    // A single nested beam draw leaves the bus's established top-level
    // mesh budget and chart-cover fixture layout unchanged.
    (lenses.head??mesh).add(beam);
    return {...actor,mesh,beam,lenses};
  });
  for(const actor of actors)root.add(actor.mesh);
  const showSignal=buildTrafficSignal(root);
  let previousVehicle,previousPlayer;
  function sync(){
    const phase=getTrafficClock(actors).signal;
    showSignal(phase);
    for(const actor of actors){
      actor.mesh.visible=active(actor);
      actor.mesh.position.set(actor.x,0,actor.z);
      actor.mesh.rotation.y=actor.heading;
      actor.beam.visible=actor.lightsOn;
      actor.lenses.head?.material.color.set(actor.lightsOn?'#ffedd4':'#afa98d');
      actor.lenses.tail?.material.color.set(actor.braking?'#ff2c26':actor.lightsOn?'#b92b27':'#672123');
      if(actor.kind!=='bus')syncChesterNpcLamps(actor.mesh,{
        night:actor.lightsOn,brake:actor.braking,signal:actor.indicator,blinkOn:actor.blinkOn,
      });
    }
  }
  sync();
  return {
    bus:actors.find(actor=>actor.kind==='bus')?.mesh,
    obstacleBoxes:()=>chesterTrafficObstacleBoxes(actors),
    signal:()=>({...getTrafficClock(actors).signal}),
    snapshot:()=>actors.filter(active).map(({
      id,kind,x,z,speed,reason,served,braking,lightsOn,indicator,blinkOn,heading,hornCount,phase,
    })=>({id,kind,x,z,speed,reason,served,braking,lightsOn,indicator,lampPhase:blinkOn,heading,hornCount,phase,
      yielding:Boolean(reason)&&!['bus-stop','spawn-wait'].includes(reason)})),
    update(delta,context={}){
      advanceChesterTraffic(actors,delta,{...context,previousVehicle,previousPlayer});
      previousVehicle=validPosition(context.vehicle)?{...context.vehicle}:null;
      previousPlayer=validPosition(context.player)?{...context.player}:null;
      sync();
    },
  };
}
