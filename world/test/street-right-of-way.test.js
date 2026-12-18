import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { MAIN_CROSSING, pedestrianDriverCue, STOP_DWELL } from '../src/world/game/street-right-of-way.js';
import { advanceChesterTraffic, buildChesterTraffic, createChesterTrafficState } from '../src/world/game/chester-traffic.js';
import { buildChesterSidewalkLife } from '../src/world/game/chester-sidewalk-life.js';
import { corridorTrafficYield } from '../src/world/game/corridor-traffic-clearance.js';

test('Pine Ave stop sign is rendered; driver halts a full stop then yields to Main before turning', () => {
  const root = new Group();
  buildChesterTraffic(root);
  assert.ok(root.getObjectByName('chester-pine-stop-sign'));
  const pine = createChesterTrafficState().find(actor => actor.id === 'chester-pine-stop-sedan');
  pine.z = pine.junction.entryZ + 2;
  const actors = [pine];
  const green = { main:'green',side:'red' };
  const vehicle = { x: pine.x+8,z:14.35,heading:-Math.PI/2 };
  let stopped = 0;
  for (let i=0;i<55;i++) {
    advanceChesterTraffic(actors,.1,{vehicle,signalState:green});
    if(pine.speed<.1)stopped+=.1;
    assert.equal(pine.phase,'approach');
  }
  assert.ok(stopped>=STOP_DWELL);
  assert.equal(pine.reason,'intersection-yield');
  advanceChesterTraffic(actors,.1,{signalState:green});
  assert.equal(pine.phase,'turn');
});

test('a Chester crossing request makes traffic brake before the real zebra, then lets it resume', () => {
  const [car] = createChesterTrafficState();
  car.x=-15;
  const light={main:'green',side:'red'};
  for(let i=0;i<180;i++)advanceChesterTraffic([car],.1,{signalState:light,crossing:true});
  assert.equal(car.reason,'crosswalk');
  assert.equal(car.speed,0);
  assert.ok(car.x+car.halfLength<=MAIN_CROSSING.x-MAIN_CROSSING.halfWidth);
  for(let i=0;i<30;i++)advanceChesterTraffic([car],.1,{signalState:light});
  assert.ok(car.speed>3);
});

test('Chester walker waits at the marked curb while occupied, looks at a horn and then crosses', () => {
  const life=buildChesterSidewalkLife({settings:{mobile:true}});
  const {x,nearZ,farZ}=MAIN_CROSSING;
  const vehicle={x:x-8,z:nearZ+1,heading:Math.PI/2,speed:0};
  life.update(.1,{vehicle,horn:true});
  assert.equal(life.snapshot().crossing.reaction,'horn');
  const trafficBoxes=[{ minX:x-4,maxX:x+4,minZ:11,maxZ:15 }];
  for(let i=0;i<70;i++) life.update(.1,{trafficBoxes});
  assert.equal(life.snapshot().crossing.z,nearZ);
  assert.equal(life.crossingTraffic().crossing,true);
  for(let i=0;i<100;i++)life.update(.1);
  assert.equal(life.snapshot().crossing.z,farZ);
  assert.equal(life.crossingTraffic().crossing,false);
});

test('driver alerts are directional and local, and a freeway merge only slows the adjacent lane', () => {
  const p={x:1,z:6}, driver={x:1,z:0,heading:0,speed:4};
  assert.equal(pedestrianDriverCue(p,driver).reason,'approaching-car');
  assert.equal(pedestrianDriverCue(p,{...driver,speed:-4}),null);
  assert.equal(pedestrianDriverCue({x:18,z:6},driver,true),null);
  const car={x:18,z:90,direction:1,halfWidth:1,halfLength:2,baseSpeed:28};
  const merging={x:14,z:105,heading:Math.PI/2,speed:5};
  assert.ok(corridorTrafficYield(car,merging,[14,18,22],[car]).speed<28);
  assert.equal(corridorTrafficYield(car,{...merging,heading:0},[14,18,22],[car]).speed,28);
});

test('Charlotte marked zebra uses the signal phase and reserves both striped lanes', async () => {
  const { createTraffic }=await import('../src/world/game/traffic.js');
  const { districtCornerCrossing }=await import('../src/world/game/street-right-of-way.js');
  const { createTrafficAI }=await import('../src/world/traffic-ai.js');
  const junction={id:'test',x:0,z:0,offset:0};
  const zone=districtCornerCrossing(junction,{z:0,d:16},{w:24},1);
  const district=createTraffic({scene:new Group(),intersections:[junction],crossings:[zone]});
  assert.equal(zone.x,15.2);
  const read=()=>district.snapshot().find(actor=>actor.routeSource==='marked-crosswalk');
  for(let i=0;i<38;i++)district.update(.1,{van:{x:zone.x,z:0,heading:0,speed:0}});
  assert.equal(read().state,'curb');
  assert.equal(read().z,zone.nearZ);
  for(let i=0;i<35;i++)district.update(.1);
  assert.equal(read().state,'crossing');
  assert.ok(read().z>zone.nearZ+3);
  assert.equal(read().x,zone.x);

  const lane={id:'cross-street',speed:12,points:[{x:70,z:3},{x:-70,z:3},{x:-70,z:-3},{x:70,z:-3}]};
  const ai=createTrafficAI({lanes:[lane],spawns:[{laneIndex:0,distance:28,speed:10}]});
  const car=ai.cars[0];
  for(let i=0;i<360;i++)ai.update(1/60,{crossings:[zone]});
  assert.equal(car.speed,0);
  assert.ok(car.x-2.15>zone.x+zone.halfWidth,'chassis stays off the painted zone');
  for(let i=0;i<180;i++)ai.update(1/60);
  assert.ok(car.x<zone.x,'clearing the crossing releases the car');
});
