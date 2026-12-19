import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { EXIT65_NORTH,EXIT65_SOUTH } from '../src/world/game/exit65-interchange.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { ROCK_RETURN_DRIVEWAY_LENGTH,rockReturnDrivewayPose } from '../src/world/game/rock-hill-return-service.js';
import { dressRoadLinks } from '../src/world/game/road-link-dressing.js';
import { buildSurfaceIndex, groundAt, blockedByCapsule } from '../src/world/game/foot-physics.js';
import {
  ROCK_RETURN_ARRIVAL,ROCK_RETURN_CHARLOTTE,ROCK_RETURN_CORRIDOR_LENGTH,ROCK_RETURN_DECK,ROCK_RETURN_GATE,
  ROCK_RETURN_LINE,ROCK_RETURN_OPENING,ROCK_RETURN_TRANSFER_WALK,ROCK_RETURN_HOLD,ROCK_RETURN_HOLD_DISTANCE,
  ROCK_RETURN_CROSSING_END,avoidsRockHillReturnTrees,authorizeRockHillCrossover,canAdvanceRockHillReturn,crossedWestbound721ForRockHill,
  prepareRockHillReturnHandoff,
  rockHillReturnPose,rockReturnFootprint,rockReturnStandableCurb,
} from '../src/world/game/rock-hill-return-frontage.js';

const settings={mobile:true,detail:'low',dynamicLights:0};
const lease={line:ROCK_RETURN_LINE,destination:ROCK_RETURN_ARRIVAL.id,held:true,token:'coach-reservation-a'};
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const blocker=(x,z)=>({minX:x-.4,maxX:x+.4,minZ:z-.4,maxZ:z+.4,maxY:1.7});
const ax=(a,b,t)=>a+(b-a)*t;
const segmentDistance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('Charlotte boards the west-facing coach with right-side sidewalk access and requires the actual west gate',()=>{
  const dom=installDom();
  try {
    const info=buildApartments({settings});
    dressRoadLinks('scene-apartments',info);
    assert.ok(info.root.getObjectByName('721-east-i77-south-road'));
    const {coach,curb}=ROCK_RETURN_CHARLOTTE;
    assert.ok(curb.z>coach.z&&curb.x<coach.x,'right/front from a west-facing coach');
    const footSurface=buildSurfaceIndex(info.grounds);
    assert.ok(groundAt(footSurface,curb.x,curb.z,{feetY:.4}));
    assert.equal(blockedByCapsule(info.colliders,curb.x,curb.z,0),null);
    for(let d=0;d<=ROCK_RETURN_DRIVEWAY_LENGTH;d+=.25){
      const pose=rockReturnDrivewayPose(d),body=rockReturnFootprint(pose);
      const hit=info.colliders.find(o=>overlap(body,o)&&(o.maxY??o.top??5)>0&&(o.minY??o.y??0)<3.25);
      assert.equal(hit,undefined,JSON.stringify({d,pose,body,hit}));
      const outerTire=pose.z+Math.abs(Math.cos(pose.heading))*2.1+Math.abs(Math.sin(pose.heading))*1.115;
      assert.ok(body.minZ>=19&&body.maxZ<=27.65&&outerTire<27.2,JSON.stringify({body,outerTire}));
    }
    assert.equal(crossedWestbound721ForRockHill({x:-26},{x:-27.1,z:24,heading:-Math.PI/2}),true);
    assert.equal(crossedWestbound721ForRockHill({x:-30},{x:-31,z:24,heading:-Math.PI/2}),false);
    assert.equal(crossedWestbound721ForRockHill({x:-26},{x:-27.1,z:27,heading:Math.PI/2}),false);
    assert.equal(crossedWestbound721ForRockHill({x:-26},{x:-27.1,z:30,heading:-Math.PI/2}),false);
    assert.deepEqual(rockHillReturnPose(0),{x:25.4,z:890,heading:Math.PI});
  }finally{dom.restore();}
});

test('coach fully clears real pavement, props and overpass from existing I-77 crossover to Old Town curb',()=>{
  const dom=installDom();
  try {
    const info=buildCorridor({settings});
    info.root.updateMatrixWorld(true);
    const mesh=info.rockHillReturnFrontage.root.getObjectByName(ROCK_RETURN_DECK);
    const span=info.root.getObjectByName('i77-overpass-640-span');
    assert.ok(mesh&&span,'inspect actual new slab and existing overhead span');
    const road=[];
    info.root.traverse(node=>{
      if(!node.isMesh)return;
      const b=new Box3().setFromObject(node);
      if(b.min.y<=.257&&b.max.y>=.028&&b.min.x<=32&&b.max.x>=-80&&b.min.z<=900&&b.max.z>=615)
        road.push({node,b});
    });
    const surfaceRay=new Raycaster();
    const clearanceRay=new Raycaster();
    for(let distance=0;distance<ROCK_RETURN_CORRIDOR_LENGTH;distance+=.6){
      const pose=rockHillReturnPose(distance),body=rockReturnFootprint(pose);
      const actualCollider=info.colliders.find(o=>!['traffic',ROCK_RETURN_GATE].includes(o.tag)&&overlap(body,o)&&
        (o.maxY??o.top??4)>0&&(o.minY??o.y??0)<3.25);
      assert.equal(actualCollider,undefined,JSON.stringify({pose,actualCollider}));
      for(const pt of body.corners){
        surfaceRay.set(new Vector3(pt.x,.26,pt.z),new Vector3(0,-1,0));
        surfaceRay.far=.232; // below the paved top but above the unpaved verge
        const support=surfaceRay.intersectObjects(road.filter(({b})=>pt.x>=b.min.x&&pt.x<=b.max.x&&
          pt.z>=b.min.z&&pt.z<=b.max.z).map(({node})=>node),false)[0];
        assert.ok(support,JSON.stringify({reason:'no rendered road support',distance,pose,pt}));
        if(Math.abs(pt.z-640)<5.5){
          clearanceRay.set(new Vector3(pt.x,.085,pt.z),new Vector3(0,1,0));
          clearanceRay.far=3.25;
          assert.equal(clearanceRay.intersectObject(span,false).length,0,JSON.stringify({reason:'overpass too low',pt}));
        }
      }
    }
    const arrived=rockHillReturnPose(ROCK_RETURN_CORRIDOR_LENGTH);
    assert.deepEqual(arrived,ROCK_RETURN_ARRIVAL.coach);
    const curb=rockReturnStandableCurb(info);
    assert.equal(curb.y,.105);
    assert.equal(rockReturnStandableCurb(info,{obstacles:[blocker(curb.x,curb.z)]}),null);
    const foot=buildSurfaceIndex(info.grounds);
    for(let i=1;i<ROCK_RETURN_TRANSFER_WALK.length;i++){
      const a=ROCK_RETURN_TRANSFER_WALK[i-1],b=ROCK_RETURN_TRANSFER_WALK[i],n=Math.ceil(segmentDistance(a,b)/.25);
      for(let j=0;j<=n;j++){
        const x=ax(a.x,b.x,j/n),z=ax(a.z,b.z,j/n);
        const support=groundAt(foot,x,z,{feetY:.34});
        assert.ok(support&&!blockedByCapsule(info.colliders.filter(o=>o.tag!=='traffic'),x,z,support.top),
          JSON.stringify({reason:'not walkable from Old Town to Fuel & Go',x,z,tag:support?.surface?.tag}));
      }
    }
  }finally{dom.restore();}
});

test('connector is not public navigation, existing traffic lanes keep their clearance, and only the leased/yielded coach opens the view gate',()=>{
  const dom=installDom();
  try {
    const info=buildCorridor({settings});
    info.root.updateMatrixWorld(true);
    const c=info.rockHillReturnFrontage;
    const accepted={previous:{x:-26.9},current:{x:-27.05,z:23.3,heading:-Math.PI/2},lease,destination:info,
      ride:{line:ROCK_RETURN_LINE,scene:'scene-apartments',role:'passenger',seat:'window',look:.6,speed:5,checkpoint:{id:'my-curb'}}};
    assert.equal(prepareRockHillReturnHandoff({...accepted,current:{...accepted.current,x:-26.99}}),null);
    assert.equal(prepareRockHillReturnHandoff({...accepted,obstacles:[blocker(25.4,890)]}),null);
    const seam=prepareRockHillReturnHandoff(accepted);
    assert.deepEqual(seam.pose,{x:25.4,z:890,heading:Math.PI});
    assert.equal(seam.seat,accepted.ride.seat);
    assert.equal(seam.checkpoint,accepted.ride.checkpoint);
    assert.equal(avoidsRockHillReturnTrees(-42,649),true);
    assert.equal(avoidsRockHillReturnTrees(-85,649),false);
    const barrier=c.root.getObjectByName(ROCK_RETURN_GATE);
    assert.equal(barrier.position.y,.76);
    assert.ok(info.colliders.includes(c.gateCollider));
    assert.ok(c.gateCollider.maxX<.4,'gate stays outside the northbound public deck');
    assert.ok(!info.map.roads.some(r=>r.label?.includes('frontage')));
    const beamFrames=[];
    info.root.traverse(node=>{
      if(node.name==='i77-guardrail-beam'&&Math.abs(node.position.x-ROCK_RETURN_OPENING.x)<.1&&node.position.z>750)
        beamFrames.push(new Box3().setFromObject(node));
    });
    assert.ok(beamFrames.length>=2);
    assert.ok(!beamFrames.some(r=>r.min.z<ROCK_RETURN_OPENING.toZ-.001&&r.max.z>ROCK_RETURN_OPENING.fromZ+.001));
    // The previous 760–851 beam would run across both public I-277 ramps.
    assert.ok(!beamFrames.some(r=>r.min.z<850&&r.max.z>770),'I-277 joins remain unobstructed');
    assert.ok(beamFrames.some(r=>Math.abs(r.min.z-ROCK_RETURN_OPENING.toZ)<.01&&r.max.z>874),
      'the retained beam starts after the coach opening');
    assert.ok(beamFrames.some(r=>Math.abs(r.min.z-892)<.01&&r.max.z>=900),
      'the next public road gap keeps its upper barrier');
    const wait=rockHillReturnPose(ROCK_RETURN_HOLD_DISTANCE);
    assert.ok(segmentDistance(wait,ROCK_RETURN_HOLD)<.01);
    const waitBody=rockReturnFootprint(wait);
    assert.ok(waitBody.minX>EXIT65_NORTH.maxX&&waitBody.maxX<EXIT65_SOUTH.minX,
      'denied crossing can wait entirely outside both public through decks');
    assert.ok(waitBody.minZ>862,'keep the existing z860 U-turn safe while waiting');
    const from=ROCK_RETURN_HOLD_DISTANCE,to=from+.3,clear=()=>true;
    assert.equal(canAdvanceRockHillReturn({from:from-.3,to:from,lease,clear}),true);
    assert.equal(canAdvanceRockHillReturn({from,to,lease,clear}),false);
    assert.equal(authorizeRockHillCrossover({pose:wait,lease,crossoverClear:()=>false}),null);
    assert.equal(authorizeRockHillCrossover({pose:{x:25.4,z:889,heading:Math.PI},lease,crossoverClear:()=>true}),null);
    const permit=authorizeRockHillCrossover({pose:wait,lease,crossoverClear:({minimumGapSeconds})=>minimumGapSeconds===10});
    assert.ok(permit);
    const pose=rockHillReturnPose(to);
    assert.equal(canAdvanceRockHillReturn({from,to,lease,permit,clear}),true);
    assert.equal(canAdvanceRockHillReturn({from,to,lease:{...lease,token:'someone-else'},permit,clear}),false);
    assert.equal(c.setGateFor({pose,lease,distance:to}),false);
    assert.equal(c.setGateFor({pose,lease,permit,distance:ROCK_RETURN_CROSSING_END+.1}),false);
    assert.equal(c.setGateFor({pose,lease,permit,distance:to}),true);
    assert.ok(barrier.position.y>3.25);
    assert.ok(info.colliders.includes(c.gateCollider),'public traffic keeps the closed-gate collision box');
    assert.equal(c.setGateFor({pose}),false);
    assert.equal(barrier.position.y,.76);
  }finally{dom.restore();}
});

test('real lane traffic stops at the exclusive crossover signal, then moves again without teleporting',()=>{
  const dom=installDom();
  try {
    const info=buildCorridor({settings});
    const signal=info.rockHillReturnFrontage;
    const car=info.traffic.find(vehicle=>vehicle.direction>0);
    car.x=2.6;car.z=signal.stopLine-12;car.speed=17;car.baseSpeed=18;car.targetX=null;
    car.collider.minX=car.x-car.halfWidth;car.collider.maxX=car.x+car.halfWidth;
    car.collider.minZ=car.z-car.halfLength;car.collider.maxZ=car.z+car.halfLength;
    signal.setTrafficHold(lease);
    for(let frame=0;frame<100;frame++){
      const prior=car.z;
      info.update(.1);
      assert.ok(car.z>=prior&&car.z-prior<3,'no respawn or nonphysical pulse near the signal');
      assert.ok(car.z+car.halfLength<=signal.stopLine+.001);
    }
    const held=car.z;
    assert.ok(held>signal.stopLine-8);
    assert.ok(car.speed<.01);
    signal.setTrafficHold(null);
    for(let frame=0;frame<35;frame++)info.update(.1);
    assert.ok(car.z>signal.stopLine+20&&car.z>held);
  }finally{dom.restore();}
});
