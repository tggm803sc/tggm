import * as THREE from 'three';
import { box, material } from './meshes.js';
import { roadLinksFor } from '../world-road-links.js';
import { buildSurfaceIndex, groundAt, blockedByCapsule } from './foot-physics.js';

const CORRIDOR='scene-corridor', CHARLOTTE='scene-apartments';
const RETURN_GATE=roadLinksFor(CHARLOTTE).find(link=>link.id==='apartments-i77-south');
export const ROCK_RETURN_LINE='charlotte-rock-hill-frontage';
export const ROCK_RETURN_OPENING=Object.freeze({x:-.9,fromZ:851.2,toZ:860.8});
export const ROCK_RETURN_GATE='rock-hill-coach-frontage-gate';
export const ROCK_RETURN_TRAFFIC_LINE=845.4;
export const ROCK_RETURN_DECK='rock-hill-coach-frontage-pavement';
export const ROCK_RETURN_WIDTH=8.2;
export const ROCK_RETURN_ARRIVAL=Object.freeze({
  scene:CORRIDOR,id:'rock-hill-old-town-east-main',name:'Rock Hill · Old Town',
  coach:Object.freeze({x:-72,z:622.45,heading:-Math.PI/2}),
  curb:Object.freeze({x:-74.2,z:624.45,heading:0}),
});
export const ROCK_RETURN_CHARLOTTE=Object.freeze({
  scene:CHARLOTTE,id:'721-east-west',name:'Charlotte · 721 East',
  coach:Object.freeze({x:-5.9,z:25.55,heading:-Math.PI/2}),
  curb:Object.freeze({x:-8.15,z:27.65,heading:0}),
});
const point=(x,z)=>Object.freeze({x,z});
export const ROCK_RETURN_TRANSFER_WALK=Object.freeze([
  ROCK_RETURN_ARRIVAL.curb,point(-66,624.45),point(-63,625.85),point(-44,625.85),
  point(-39,623.8),point(-34,618),point(-31.85,615),
]);
// The waiting footprint is fully within the existing paved median opening,
 // clear of both live decks and the old z860 U-turn center.
export const ROCK_RETURN_HOLD=Object.freeze({x:16,z:867,heading:Math.PI});
const CONTROLLED_PASS=Object.freeze({minX:-10,maxX:18.4,minZ:850,maxZ:864});

const HEADROOM=3.25,LENGTH=3.1,WIDTH=1.1;
const TERMINAL_PAVEMENT_Y=.081;
const len=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const lerp=(a,b,t)=>point(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const overlaps=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;

// Bend into the west frontage from the existing physical turnaround, then
// pass UNDER the z640 overpass away from its abutment and pier. Merge into
// East Main before its sidewalks start, not into the occupied Fuel & Go bay.
const newRoad=[
  point(.5,856),point(-9.2,856),point(-20.5,850),point(-25.1,835),point(-28,778),
  point(-36,714),point(-42,665),point(-42,632.2),point(-46,626.8),point(-56,622.45),point(-61,622.45),
];
function smooth(points) {
  const samples=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    const cut=Math.min(7,len(a,b)*.4,len(b,c)*.4);
    if(cut<.0001)continue;
    const before=lerp(b,a,cut/len(a,b)),after=lerp(b,c,cut/len(b,c));
    samples.push(before);
    for(let j=1;j<=14;j++){
      const t=j/14;
      samples.push(lerp(lerp(before,b,t),lerp(b,after,t),t));
    }
  }
  samples.push(points.at(-1));
  return samples;
}
const frontagePoints=smooth(newRoad);
const toPocket=smooth([RETURN_GATE.spawn,point(25.4,884),point(23.4,878.7),point(19.5,875),
  point(16.8,871.2),point(16,868.35),ROCK_RETURN_HOLD]);
const outOfPocket=smooth([ROCK_RETURN_HOLD,point(16,861.9),point(13.3,856.2),
  point(8.1,856),newRoad[0]]);
const measure=points=>points.reduce((metres,p,i)=>i?metres+len(points[i-1],p):metres,0);
export const ROCK_RETURN_HOLD_DISTANCE=measure(toPocket);
export const ROCK_RETURN_CROSSING_END=ROCK_RETURN_HOLD_DISTANCE+measure(outOfPocket)+15;
const routePoints=[
  ...toPocket,...outOfPocket.slice(1),...frontagePoints.slice(1),ROCK_RETURN_ARRIVAL.coach,
];
const segments=[];
let total=0;
for(let j=1;j<routePoints.length;j++){
  const a=routePoints[j-1],b=routePoints[j],distance=len(a,b);
  if(distance<.00001)continue;
  segments.push({a,b,distance,start:total,heading:Math.atan2(b.x-a.x,b.z-a.z)});
  total+=distance;
}
export const ROCK_RETURN_CORRIDOR_LENGTH=total;

export function rockHillReturnPose(distance) {
  if(!Number.isFinite(distance))return null;
  const progress=clamp(distance,0,total);
  const leg=segments.find(s=>s.start+s.distance>progress)||segments.at(-1);
  return {...lerp(leg.a,leg.b,clamp((progress-leg.start)/leg.distance,0,1)),heading:leg.heading};
}
export function rockReturnFootprint(pose){
  const a=Math.sin(pose.heading),b=Math.cos(pose.heading);
  const corners=[-LENGTH,0,LENGTH].flatMap(f=>[-WIDTH,0,WIDTH].map(w=>point(pose.x+a*f+b*w,pose.z+b*f-a*w)));
  return {corners,minX:Math.min(...corners.map(c=>c.x)),maxX:Math.max(...corners.map(c=>c.x)),
    minZ:Math.min(...corners.map(c=>c.z)),maxZ:Math.max(...corners.map(c=>c.z)),minY:0,maxY:HEADROOM};
}

export function crossedWestbound721ForRockHill(previous,current) {
  if(!Number.isFinite(previous?.x)||!Number.isFinite(current?.x)||!Number.isFinite(current?.heading))return false;
  return previous.x>=RETURN_GATE.edge&&current.x<RETURN_GATE.edge&&Math.sin(current.heading)<-.95&&
    current.z>=RETURN_GATE.crossMin&&current.z<=RETURN_GATE.crossMax;
}

function lineLease(lease) {
  return lease?.line===ROCK_RETURN_LINE&&lease.destination===ROCK_RETURN_ARRIVAL.id&&
    lease.held===true&&typeof lease.token==='string'&&lease.token.length>0;
}
export function canUseRockHillFrontage({pose,lease}={}) {
  return !!pose&&Number.isFinite(pose.x)&&Number.isFinite(pose.z)&&Number.isFinite(pose.heading)&&lineLease(lease);
}
export function authorizeRockHillCrossover({pose,lease,crossoverClear}={}) {
  if(!canUseRockHillFrontage({pose,lease})||len(pose,ROCK_RETURN_HOLD)>.13||
    Math.cos(pose.heading)>-.98||crossoverClear?.({area:CONTROLLED_PASS,minimumGapSeconds:10})!==true)return null;
  return Object.freeze({line:ROCK_RETURN_LINE,token:lease.token});
}
export function canAdvanceRockHillReturn({from,to,lease,permit,clear}={}) {
  if(!lineLease(lease)||!Number.isFinite(from)||!Number.isFinite(to)||from<0||to<from||
     to>total||to-from>1.6||typeof clear!=='function')return false;
  if(to>ROCK_RETURN_HOLD_DISTANCE&&from<ROCK_RETURN_CROSSING_END&&
    (permit?.line!==ROCK_RETURN_LINE||permit.token!==lease.token))return false;
  return clear(rockReturnFootprint(rockHillReturnPose(to)),rockReturnFootprint(rockHillReturnPose(from)))===true;
}

export function avoidsRockHillReturnTrees(x,z) {
  if(x>-4||x<-70||z<614||z>869)return false;
  return newRoad.some((a,i)=>{
    const b=newRoad[i+1];
    if(!b)return false;
    const dx=b.x-a.x,dz=b.z-a.z;
    const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
    return Math.hypot(x-a.x-dx*t,z-a.z-dz*t)<ROCK_RETURN_WIDTH/2+3.2;
  });
}

export function prepareRockHillReturnHandoff({previous,current,ride,lease,destination,obstacles=[]}={}) {
  if(ride?.role!=='passenger'||ride.line!==ROCK_RETURN_LINE||ride.scene!==CHARLOTTE||
     !crossedWestbound721ForRockHill(previous,current))return null;
  const pose=rockHillReturnPose(0);
  if(!canUseRockHillFrontage({pose,lease})||!rockReturnStandableCurb(destination,{obstacles}))return null;
  const body=rockReturnFootprint(pose);
  if([...(destination.colliders||[]),...obstacles].some(o=>overlaps(body,o)&&
      (o.minY??o.y??0)<HEADROOM&&(o.maxY??o.top??10)>0))return null;
  return {from:CHARLOTTE,to:CORRIDOR,pose,role:ride.role,seat:ride.seat,look:ride.look,
    checkpoint:ride.checkpoint,speed:Number.isFinite(ride.speed)?clamp(ride.speed,0,5):0};
}

export function rockReturnStandableCurb(info,{obstacles=[]}={}) {
  if(info?.root?.name!==CORRIDOR||!info?.rockHillReturnFrontage||!Array.isArray(info.grounds))return null;
  const {x,z,heading}=ROCK_RETURN_ARRIVAL.curb;
  const support=groundAt(buildSurfaceIndex(info.grounds),x,z,{feetY:.35});
  if(support?.surface?.tag!=='old-town-fountain-sidewalk'||
     blockedByCapsule([...(info.colliders||[]),...obstacles,rockReturnFootprint(ROCK_RETURN_ARRIVAL.coach)],x,z,support.top))return null;
  return {x,y:support.top,z,heading};
}

/**
 * Terrain-only authoring: no actor, public navigation link, or scene
 * switching. The only public-lane change is an aligned gap in the
 * decorative west shoulder rail, filled by a normally closed coach gate.
 */
export function mountRockHillReturnFrontage(parent,grounds,colliders,{roadMat}) {
  const root=new THREE.Group();
  root.name='rock-hill-southbound-frontage';
  parent.add(root);
  const positions=[],uvs=[],indices=[];
  let v=0;
  for(let i=0;i<frontagePoints.length;i++){
    const p=frontagePoints[i],older=frontagePoints[Math.max(0,i-1)],later=frontagePoints[Math.min(i+1,frontagePoints.length-1)];
    const t=len(older,later)||1;
    const nx=(later.z-older.z)/t,nz=(older.x-later.x)/t;
    if(i>0)v+=len(older,p);
    const half=i===frontagePoints.length-1?2.3:ROCK_RETURN_WIDTH/2;
    positions.push(p.x+nx*half,TERMINAL_PAVEMENT_Y,p.z+nz*half,
      p.x-nx*half,TERMINAL_PAVEMENT_Y,p.z-nz*half);
    uvs.push(0,v/4,1,v/4);
    if(i<frontagePoints.length-1){
      const a=i*2;
      indices.push(a,a+1,a+2,a+1,a+3,a+2);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const deck=new THREE.Mesh(geometry,roadMat);
  deck.name=ROCK_RETURN_DECK;
  deck.receiveShadow=true;
  root.add(deck);
  // Foot/vehicle vertical lookup for the thin finished road surface. The
  // visible deck remains the strip above; sampling below checks its polygon.
  for(let i=0;i<frontagePoints.length-1;i++){
    const a=frontagePoints[i],b=frontagePoints[i+1],n=Math.ceil(len(a,b)/2);
    for(let j=0;j<=n;j++){
      const p=lerp(a,b,j/n);
      grounds.push({minX:p.x-4.1,maxX:p.x+4.1,minZ:p.z-4.1,maxZ:p.z+4.1,
        top:TERMINAL_PAVEMENT_Y,y:TERMINAL_PAVEMENT_Y,tag:ROCK_RETURN_DECK});
    }
  }
  const g=ROCK_RETURN_OPENING;
  const barrier=box(.12,.25,g.toZ-g.fromZ,material('#ca923a'),[g.x,.76,(g.fromZ+g.toZ)/2]);
  barrier.name=ROCK_RETURN_GATE;
  root.add(barrier);
  const gateCollider={minX:g.x-.12,maxX:g.x+.12,minZ:g.fromZ,maxZ:g.toZ,maxY:1.4,tag:ROCK_RETURN_GATE};
  colliders.push(gateCollider);
  for(const z of [g.fromZ+.18,g.toZ-.18])root.add(box(.19,4.06,.19,material('#483c2e'),[g.x,2.03,z]));
  const red=material('#641c16',{emissive:'#46130f',emissiveIntensity:.35});
  const marker=box(.25,.24,.14,red,[-1.1,2.65,ROCK_RETURN_TRAFFIC_LINE]);
  marker.name='rock-hill-coach-crossing-signal';
  root.add(marker);
  let signalLease=null;
  return {
    root,gateCollider,
    stopLine:ROCK_RETURN_TRAFFIC_LINE,
    get holdTraffic(){return signalLease!==null;},
    setTrafficHold(lease){
      signalLease=lineLease(lease)?lease.token:null;
      red.emissive.set(signalLease?'#ff3426':'#46130f');
      red.emissiveIntensity=signalLease?1.6:.35;
    },
    // Future runtime must prove the same live reservation and priority before
    // moving the visual and excluding ONLY this tagged collider for the
    // authorized coach. The public collision box is never removed.
    setGateFor(context) {
      const granted=canUseRockHillFrontage(context)&&context.permit?.line===ROCK_RETURN_LINE&&
        context.permit.token===context.lease.token&&context.distance>=ROCK_RETURN_HOLD_DISTANCE&&
        context.distance<ROCK_RETURN_CROSSING_END;
      barrier.position.y=granted?3.7:.76;
      return granted;
    },
  };
}
