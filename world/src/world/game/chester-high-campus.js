import * as THREE from 'three';
import { box, material, readableSignMaterial, mergeGroupByMaterial } from './meshes.js';
import { sc9PointAt, SC9_WIDTH } from '../life/chester-sc9-route.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { travelRoadMaterial } from './travel-road-surface.js';

const DRIVE_X = 782;
const ROAD_EDGE = sc9PointAt(DRIVE_X).z + SC9_WIDTH / 2 - .27;
export const CHESTER_HIGH_CAMPUS = Object.freeze({
  id: 'chester-high-campus',
  label: 'Chester High School',
  x: 782, z: 95,
  approach: Object.freeze({ x: DRIVE_X, z: ROAD_EDGE + 1.5 }),
  exhibit: Object.freeze({ x: 779, z: 99.65, radius: 1.45 }),
  building: Object.freeze({ x: 781.75, z: 105.25, w: 22, d: 8.6, label: 'Chester High School' }),
  field: Object.freeze({ x: 782.5, z: 137, w: 24.6, d: 40, label: 'Cyclone Field' }),
  entry: Object.freeze({ x: 784.8, z: 116.7 }),
  road: Object.freeze({ from: Object.freeze({ x: DRIVE_X, z: ROAD_EDGE }), to: Object.freeze({ x: DRIVE_X, z: 95.5 }), width: 6, label: 'Chester High visitors' }),
});
const rect = (x,z,w,d) => ({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
export function buildChesterHighCampus(settings={}) {
  const s=CHESTER_HIGH_CAMPUS, {building:b, field:f, road}=s;
  const root=new THREE.Group(), staticGroup=new THREE.Group();
  root.name=s.id;
  const colliders=[], grounds=[], rooms=[];
  const mobile=settings.mobile||settings.detail==='low';
  const asphalt=travelRoadMaterial(settings);
  const concrete=material('#c6bfb2',{ roughness:.93 });
  const brick=material('#884936',{map:chesterFinish('brick'),roughness:.88});
  const trim=material('#ece2ca',{roughness:.75});
  const burgundy=material('#803640',{roughness:.68});
  const metal=material('#748188',{metalness:.35,roughness:.55});
  const glass=material('#4c6770',{roughness:.3,metalness:.18});
  const tire=material('#28292a',{roughness:.94});
  const field=material('#4f7940',{roughness:1}), track=material('#956653',{roughness:.96});
  const stripe=material('#f6ecd7',{roughness:.9});
  const yellow=material('#edb330',{roughness:.63});
  const dark=material('#3c4247',{roughness:.83});
  const light=material('#fff0c8',{emissive:'#fff2da',emissiveIntensity:.6,roughness:.69});
  function piece(name,x,y,z,w,h,d,m,parent=staticGroup) {
    const obj=box(w,h,d,m,[x,y,z]);obj.name=name;
    if(m.map)projectChesterUV(obj.geometry,m===asphalt?6:2.1);
    parent.add(obj);return obj;
  }
  function solid(name,x,y,z,w,h,d,m) {
    piece(name,x,y,z,w,h,d,m);
    colliders.push({...rect(x,z,w,d),minY:y-h/2,maxY:y+h/2,tag:name});
  }
  function surface(name,x,z,w,d,top,m) {
    piece(name,x,top-.021,z,w,.042,d,m);
    grounds.push({...rect(x,z,w,d),top,y:top,tag:name});
  }
  function sign(name,title,x,y,z,w,h) {
    const face=readableSignMaterial(title,{bg:'#67313a',fg:'#fff1d2'});
    piece(name,x,y,z,w,h,.07,[burgundy,burgundy,burgundy,burgundy,face,face],root);
  }
  surface('chester-high-entrance-road',s.x,(road.from.z+road.to.z)/2,road.width,road.to.z-road.from.z,.060,asphalt);
  surface('chester-high-visitor-apron',782,95.0,23.8,8.1,.066,asphalt);
  surface('chester-high-front-walk',782,99.75,24.6,1.45,.092,concrete);
  surface('chester-high-stadium-path',794.7,108.56,2.0,16.6,.091,concrete);
  surface('chester-high-stadium-gateway',789.3,116.7,12.7,2.1,.093,concrete);
  // Close only the two pavement gaps at the fictional public visitor turn.
  // Match the adjacent grades; original walks and all solid boxes remain intact.
  surface('chester-high-public-visitor-return-a',794.875,99.6425,1.15,1.235,.092,concrete);
  surface('chester-high-public-visitor-return-b',793.575,100.7375,.25,.525,.091,concrete);
  for(const x of [773.3,775.7,778.1,780.5,782.9,785.3,787.7])piece('chester-high-parking-stripe',x,.070,94.5,.06,.009,4.8,stripe);
  for(let i=0;i<5;i++)piece('chester-high-front-crosswalk',781.2+i*.41,.071,98.25,.21,.009,1.25,stripe);

  const wall=.25, height=4.05, front=b.z-b.d/2;
  surface('chester-high-public-lobby-floor',b.x,b.z,b.w,b.d,.14,concrete);
  solid('chester-high-lobby-back',b.x,2.11,b.z+b.d/2,b.w,height,wall,brick);
  for(const x of [b.x-b.w/2,b.x+b.w/2])solid('chester-high-side-wall',x,2.11,b.z,wall,height,b.d,brick);
  for(const dir of [-1,1]) {
    const half=(b.w-2.7)/2;
    solid('chester-high-front-wall',b.x+dir*(1.35+half/2),2.1,front,half,height,wall,brick);
    for(let i=1;i<=4;i++){
      const x=b.x+dir*(1.8+i*1.68);
      piece('chester-high-window-frame',x,2.20,front-.165,1.38,1.30,.095,trim);
      piece('chester-high-window',x,2.2,front-.226,1.21,1.12,.04,glass);
    }
  }
  piece('chester-high-roof',b.x,4.25,b.z,b.w+.59,.29,b.d+.60,burgundy);
  piece('chester-high-front-canopy',b.x,3.21,front-.56,5.35,.22,1.76,trim);
  sign('chester-high-school-sign','CHESTER HIGH SCHOOL',b.x,3.65,front-1.48,8.3,.65);
  solid('chester-high-lobby-case',b.x-6.9,.62,b.z+2.95,3.8,1.01,.54,metal);
  piece('chester-high-lobby-case-glass',b.x-6.9,1.39,b.z+2.95,3.8,.50,.55,glass);
  for(const off of [-1.2,0,1.2])piece('chester-high-lobby-trophy',b.x-6.9+off,1.46,b.z+2.93,.14,.35,.15,yellow);
  sign('chester-high-lobby-history','CYCLONES  •  CAMPUS & ATHLETICS',b.x,2.38,b.z+4.10,8.1,.55);
  rooms.push({ ...rect(b.x,b.z,b.w,b.d),ceiling:4.08 });

  // Depict a parked school bus without simulating a live school route.
  const busX=792.0,busZ=92;
  surface('chester-high-paved-bus-bay',busX,92.5,4.2,9.4,.068,asphalt);
  solid('chester-high-parked-bus',busX,1.43,busZ,2.16,2.24,6.15,yellow);
  piece('chester-high-bus-bonnet',busX,1,busZ+3.37,2.10,1.20,1.25,yellow);
  piece('chester-high-bus-windscreen',busX,2.10,busZ+3.11,1.94,.77,.06,glass);
  for(const dir of [-1,1]){
    const busMark=new THREE.Mesh(new THREE.PlaneGeometry(3.5,.37),readableSignMaterial('CHESTER HIGH  •  SCHOOL BUS',{bg:'#e8af32',fg:'#252623'}));
    busMark.position.set(busX+dir*1.095,1.24,busZ-.14);busMark.rotation.y=dir*Math.PI/2;root.add(busMark);
    piece('chester-high-bus-belt',busX+dir*1.10,1.55,busZ,.08,.11,6.1,dark);
    for(let i=0;i<5;i++)piece('chester-high-bus-side-window',busX+dir*1.10,2.15,busZ-2.27+i*1.10,.07,.59,.86,glass);
    for(const dz of [-1.98,2.42]){
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.22,mobile?10:16),tire);
      wheel.rotation.z=Math.PI/2;wheel.position.set(busX+dir*1.09,.43,busZ+dz);staticGroup.add(wheel);
    }
  }

  surface('chester-high-track',f.x,f.z,30.1,43.3,.07,track);
  surface('chester-high-playing-surface',f.x,f.z,f.w,f.d,.084,field);
  for(let i=0;i<=10;i++)piece('chester-high-yard-line',f.x,.090,f.z-f.d/2+i*f.d/10,f.w-.18,.008,.070,stripe);
  for(const off of [-f.w/2+.13,f.w/2-.13])piece('chester-high-sideline',f.x+off,.090,f.z,.073,.008,f.d,stripe);
  for(const end of [-1,1]) {
    const z=f.z+end*19.6;
    solid('chester-high-goal-post',f.x,1.6,z,.12,3.2,.12,yellow);
    piece('chester-high-goal-crossbar',f.x,3.16,z,3.55,.12,.12,yellow);
    for(const off of [-1.70,1.70])piece('chester-high-goal-upright',f.x+off,4.13,z,.112,2.0,.112,yellow);
  }
  // Corner access stays open from the gateway; only the bleacher support footprint is solid.
  const standX=f.x+16.55;
  for(let row=0;row<4;row++)piece('chester-high-bleacher-row',standX+row*.46,.26+row*.37,136,1.00,.18,16.6,metal);
  colliders.push({...rect(standX+.69,136,2.72,16.6),minY:0,maxY:1.48,tag:'chester-high-bleacher-support'});
  sign('chester-high-scoreboard','CYCLONE FIELD\nFRIDAY NIGHT FOOTBALL',f.x,3.1,159.35,8.6,1.76);
  for(const x of [f.x-14.3,f.x+14.3])for(const z of [119.6,154.3]){
    solid('chester-high-light-tower',x,3.2,z,.14,6.4,.14,metal);
    piece('chester-high-floodlight-bank',x,6.25,z,1.34,.26,.34,light);
  }
  for(const x of [f.x-3.8,f.x+3.8])solid('chester-high-scoreboard-foot',x,1.58,159.35,.14,3.15,.14,metal);
  mergeGroupByMaterial(staticGroup);root.add(staticGroup);
  return {root,colliders,grounds,rooms,roads:[road],
    clearings:[{minX:762.6,maxX:803.1,minZ:road.from.z+.4,maxZ:187}],
    buildings:[b,{...f,label:'Cyclone Field · Friday Night Football'}],
    places:[{id:s.id,...s.exhibit,action:'Read the Chester High campus board',
      text:'Chester High School · J.A. Cochran Bypass. The Cyclone Field walkway branches right past the school entrance. This game campus is a compressed interpretation.'}]};
}
