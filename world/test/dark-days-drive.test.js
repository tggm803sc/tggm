import assert from 'node:assert/strict';
import test from 'node:test';
import {Box3} from 'three';
import {buildCorridor} from '../src/world/game/corridor-scene.js';
import {RICHBURG_NORTH_SERVICE_LANE} from '../src/world/game/corridor-service-layout.js';
import {resolveVehicleFootprint} from '../src/world/driving.js';
import {mountDarkDaysUndertow} from '../src/world/game/dark-days-undertow.js';
import {beginDarkDaysDrive,darkDaysDriveCue,stepDarkDaysDrive,DARK_DAYS_DRIVE_ROUTES,DARK_DAYS_UNDERTOW_SPAN} from '../src/world/story/dark-days-drive.js';

const CASE_FRAME={sceneId:'scene-corridor',mode:'vehicle',hour:23,condition:87,hits:2,fines:1,vehicleId:'starter',dt:.05};
const sample=(run,x,z,frame={})=>stepDarkDaysDrive(run,{...CASE_FRAME,...frame,position:{x,z}});
const START={x:6.6,z:145};
const TUNNEL=[
  START,{x:6.6,z:156},...RICHBURG_NORTH_SERVICE_LANE.slice(0,5),
  ...RICHBURG_NORTH_SERVICE_LANE.slice(5),{x:2.6,z:451},
];
const MAIN=[START,{x:6.6,z:709}];
function seek(route,points){
  let s=beginDarkDaysDrive(route);
  s=sample(s,points[0].x,points[0].z);
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/4);
    for(let j=1;j<=steps;j++)s=sample(s,a.x+(b.x-a.x)*j/steps,a.z+(b.z-a.z)*j/steps);
  }
  return s;
}

test('both routes clear only the actual northbound route choice and its ordered gates',()=>{
  assert.equal(beginDarkDaysDrive('missing'),null);
  for(const [route,points] of [['i77-north',MAIN],['undertow',TUNNEL]]){
    const result=seek(route,points);
    assert.equal(result.status,'complete',JSON.stringify(result));
    assert.equal(result.next,DARK_DAYS_DRIVE_ROUTES[route].gates.length);
    assert.equal(darkDaysDriveCue(result),null);
  }
  assert.equal(seek('undertow',MAIN).reason,'missed-checkpoint');
  assert.equal(seek('i77-north',TUNNEL).reason,'missed-checkpoint');
  let reverse=beginDarkDaysDrive('undertow');
  reverse=sample(reverse,6.6,158);
  reverse=sample(reverse,6.6,145);
  assert.equal(reverse.next,0);
});

test('night, clean evidence, driver travel and timeout fail closed',()=>{
  const approach=sample(beginDarkDaysDrive('i77-north'),6.6,145);
  const start=sample(approach,6.6,155);
  assert.equal(start.status,'running');
  assert.equal(darkDaysDriveCue(start).checkpoint,2);
  assert.equal(sample(approach,6.6,155,{hour:16}).reason,'daylight');
  assert.equal(sample(approach,6.6,155,{fines:undefined}).reason,'missing-driving-evidence');
  assert.equal(sample(approach,6.6,155,{mode:'foot'}).next,0);
  assert.equal(sample(start,6.6,156,{mode:'foot'}).next,1);
  assert.equal(sample(start,6.6,180).reason,'position-gap');
  assert.equal(sample(start,6.6,157,{condition:86.9}).reason,'not-clean');
  assert.equal(sample(start,6.6,157,{hits:3}).reason,'not-clean');
  assert.equal(sample(start,6.6,157,{fines:2}).reason,'not-clean');
  assert.equal(sample(start,6.6,157,{vehicleId:'other'}).reason,'changed-vehicle');
  assert.equal(sample(start,6.6,157,{hour:5.8}).status,'running');
  assert.equal(sample(start,6.6,157,{hour:6.1}).reason,'daylight');
  assert.equal(sample(start,6.6,157,{sceneId:'scene-apartments'}).reason,'left-route');
  assert.equal(sample({...start,elapsed:104.9},6.6,155,{dt:.15}).reason,'timeout');
});

const scene=buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}});
const overlaps=(g,{x,z})=>x>=g.minX&&x<=g.maxX&&z>=g.minZ&&z<=g.maxZ;
const safe=(probe,tag)=>{
  assert.ok(scene.grounds.some(ground=>ground.tag===tag&&overlaps(ground,probe)),JSON.stringify(probe));
  const result=resolveVehicleFootprint({...probe,heading:probe.heading??0,speed:6},scene.colliders,{radius:1.15,halfLength:1.3});
  assert.ok(Math.hypot(result.x-probe.x,result.z-probe.z)<1e-4,'vehicle clearance at '+JSON.stringify(probe));
};

test('quantitative checkpoints match the real drivable northbound carriageway and shared service lane',()=>{
  const roads=scene.map.roads.filter(road=>road.label==='Richburg Rest Area');
  assert.deepEqual([roads[0].from,...roads.map(road=>road.to)],RICHBURG_NORTH_SERVICE_LANE);
  for(const gate of DARK_DAYS_DRIVE_ROUTES['i77-north'].gates)safe(gate,'i77-north');
  for(const [i,gate] of DARK_DAYS_DRIVE_ROUTES.undertow.gates.entries()){
    const tag=i===0||i===DARK_DAYS_DRIVE_ROUTES.undertow.gates.length-1?'i77-north':'richburg-ramp';
    safe(gate,tag);
  }
  // Every 0.5m through the whole tunnel shell is on actual lane pavement.
  const {x,fromZ,toZ}=DARK_DAYS_UNDERTOW_SPAN;
  for(let z=fromZ;z<=toZ;z+=.5)safe({x,z},'richburg-ramp');
});

test('fictional tunnel mounts only as disposable visual dressing and keeps the lane physically clear',()=>{
  const prior=scene.root.children.length,colliders=scene.colliders.slice(),grounds=scene.grounds.slice();
  assert.equal(scene.root.getObjectByName('dark-days-fictional-undertow'),undefined);
  const set=mountDarkDaysUndertow(scene.root,{mobile:true});
  assert.equal(set.group.userData.fictionalSet,true);
  assert.equal(scene.root.children.length,prior+1);
  assert.deepEqual(scene.colliders,colliders);
  assert.deepEqual(scene.grounds,grounds);
  assert.ok(set.group.children.length<22);
  assert.ok(new Box3().setFromObject(set.group.getObjectByName('undertow-covered-span')).min.y>5.5);
  const walls=set.group.children.filter(node=>node.name==='undertow-wall').map(node=>new Box3().setFromObject(node));
  assert.ok(walls[0].max.x < -40 && walls[1].min.x > -32);
  set.dispose();
  set.dispose();
  assert.equal(scene.root.children.length,prior);
});
