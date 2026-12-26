import assert from 'node:assert/strict';
import test from 'node:test';
import { CHESTER_BUS_STOPS, chesterBusBody, chesterBusPose, makeChesterBusService,settleChesterBus } from '../src/world/game/chester-bus-service.js';
import { BUS_STOP, STREETS, SIDEWALKS, CHESTER_BLOCK, TOWN_EXIT } from '../src/world/life/neighborhood.js';
import { createChesterTrafficState, advanceChesterTraffic, chesterTrafficBody } from '../src/world/game/chester-traffic.js';
import { MAIN_CROSSING, crossingOccupied } from '../src/world/game/street-right-of-way.js';
import { FAMILY_DRIVEWAY } from '../src/world/game/family-driveway-link.js';

function runUntil(bus, predicate, inputs = {}) {
  for (let i = 0; i < 900; i++) {
    const view = bus.step(.1, inputs);
    if (predicate(view)) return view;
  }
  assert.fail('bus did not reach expected state');
}
test('six-stop Chester loop stays on existing road pavement through Saluda and Pine Avenue',()=>{
  const offset=17,service=makeChesterBusService(offset);
  const roads=[...STREETS,{from:{x:-170,z:12},to:{x:-170,z:94},width:7.2},
    {from:{x:-170,z:94},to:{x:-99,z:94},width:7.2}];
  const paved=(x,z)=>roads.some(({from:a,to:b,width})=>{
    const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-a.x-t*dx,z-a.z-t*dz)<=width/2+.015;
  });
  for(let i=0;i<CHESTER_BUS_STOPS.length;i++){
    const stop=CHESTER_BUS_STOPS[i],at=chesterBusPose(i,0,offset);
    assert.equal(at.x,stop.x);assert.equal(at.z,stop.z+offset);
    const next=CHESTER_BUS_STOPS[(i+1)%CHESTER_BUS_STOPS.length];
    runUntil(service,view=>{
      const {x,z,heading}=view;
      for(const u of (i===2||i===3?[-3.1,0,3.1]:[0]))for(const v of (i===2||i===3?[-1.1,0,1.1]:[0]))
        assert.ok(paved(x+u*Math.sin(heading)+v*Math.cos(heading),z-offset+u*Math.cos(heading)-v*Math.sin(heading)),JSON.stringify(view));
      assert.ok(chesterBusBody(view).maxX<FAMILY_DRIVEWAY.x-FAMILY_DRIVEWAY.width/2);
      return view.atStop&&view.stop.id===next.id;
    });
  }
});
test('passenger requests a stop in motion but exits only at next curb',()=>{
  const bus=makeChesterBusService();
  assert.ok(bus.board());
  assert.equal(bus.board(),false);
  const moving=runUntil(bus,v=>v.speed>2);
  assert.ok(moving.started);
  assert.ok(bus.requestStop());
  assert.equal(bus.leave(),null);
  const next=runUntil(bus,v=>v.atStop);
  assert.equal(next.stop.id,'chester-counter');
  assert.equal(next.speed,0);
  bus.step(.1);
  assert.ok(bus.read().atStop);
  assert.deepEqual(bus.leave().curb,CHESTER_BUS_STOPS[1].curb);
  assert.equal(bus.leave(),null);
});
test('dwell prevents curb launch, analog controls drive guided service, and the stop is counted once',()=>{
  const bus=makeChesterBusService();
  assert.ok(bus.board('driver'));
  for (let i=0;i<120;i++) bus.step(.1);
  assert.equal(bus.read().atStop,true);
  const moving=runUntil(bus,v=>v.speed>1,{gas:.5});
  assert.ok(moving.speed<=4);
  for (let i=0;i<20;i++) bus.step(.1,{gas:1,brake:1});
  assert.equal(bus.read().speed,0);
  const arrival=runUntil(bus,v=>v.atStop,{gas:1});
  assert.equal(arrival.legs,1);
  bus.requestStop();
  const ride=bus.leave();
  const save={profile:{cash:13}};
  assert.equal(settleChesterBus(save,ride).save.profile.cash,25);
  assert.equal(save.profile.cash,13);
});
test('blocked lane never advances a bus into the obstruction',()=>{
  const bus=makeChesterBusService();
  for (let i=0;i<200;i++) bus.step(.1,{clear:()=>false});
  assert.equal(bus.read().x,CHESTER_BUS_STOPS[0].x);
  assert.equal(bus.read().speed,0);
});
test('board fare is deterministic and cannot overdraft; no free driver pay at the origin',()=>{
  const save={profile:{cash:2}};
  const paid=settleChesterBus(save,{role:'passenger'});
  assert.equal(paid.save.profile.cash,0);
  assert.equal(save.profile.cash,2);
  assert.equal(settleChesterBus(paid.save,{role:'passenger'}).ok,false);
  assert.equal(settleChesterBus(save,{role:'driver',legs:0}).amount,0);
});

test('all six exact boarding and exit points clear the built sidewalks and shop glass',async()=>{
  const { buildConnectedChester } = await import('../src/world/game/connected-chester.js');
  const { buildSurfaceIndex, groundAt, blockedByCapsule } = await import('../src/world/game/foot-physics.js');
  const scene=buildConnectedChester({streetFrame:true,settings:{mobile:true,quality:'low',dynamicLights:0}});
  const surfaces=buildSurfaceIndex(scene.grounds);
  for (const { id,curb:{x,z} } of CHESTER_BUS_STOPS) {
    const ground=groundAt(surfaces,x,z,{feetY:.5});
    assert.ok(ground, id);
    assert.ok(id==='springsteen-transfer' ? /sidewalk|footway|chester-continuous-walk|chester-springsteen-saluda-link/.test(ground.surface.tag) : ground.surface.tag==='street-sidewalk', id+': '+ground.surface.tag);
    assert.equal(blockedByCapsule(scene.colliders,x,z,ground.top),null,id);
  }
});


test('parked Local buses leave the full family driveway and the ambient 77X berth clear',()=>{
  const { x,width }=FAMILY_DRIVEWAY;
  for (let i=0;i<CHESTER_BUS_STOPS.length;i++) {
    const body=chesterBusBody(chesterBusPose(i));
    assert.ok(body.maxX < x-width/2 || body.minX > x+width/2,
      CHESTER_BUS_STOPS[i].name+' must not dwell across the garage approach');
  }
  const mainStop=chesterBusBody(chesterBusPose(0));
  assert.ok(mainStop.maxX<BUS_STOP.x-4.95,'do not queue the 77X coach across the driveway');
});

/** Same increasing-overlap gate as the live session. Test positions use the
 * actual traffic solver's chassis, never invented collision-free roads. */
const overlapArea=(a,b)=>Math.max(0,Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX))*
  Math.max(0,Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ));
const clearFrame=boxes=>(pose,old)=>!boxes.some(b=>overlapArea(chesterBusBody(pose),b)>overlapArea(chesterBusBody(old),b)+.0001);
const activeAmbient=a=>a.x>=CHESTER_BLOCK.west&&a.x<=TOWN_EXIT.to.x&&a.z<=STREETS.find(s=>s.id==='school').to.z;

test('physical forward clearance creates a gap behind a real stopped car and resumes, without bypassing it',()=>{
  const bus=makeChesterBusService();
  const obstruction={tag:'test-parked-car',minX:-24,maxX:-20,minZ:13.65,maxZ:15.75};
  let held=0;
  for(let i=0;i<400;i++){
    const previous=bus.read(),view=bus.step(.05,{clear:clearFrame([obstruction])});
    assert.ok(overlapArea(chesterBusBody(view),obstruction)<=overlapArea(chesterBusBody(previous),obstruction)+.0001);
    if(view.trafficHold){assert.equal(view.trafficHold.reason,'physical-clearance');held++;}
  }
  const waiting=bus.read();
  const distance=chesterBusBody(waiting).minX-obstruction.maxX;
  assert.equal(waiting.speed,0);
  assert.ok(held>30,'actual stationary hold, not a fake motion');
  assert.ok(distance>=1.5&&distance<2.3,'real stopping headway '+distance);
  assert.equal(waiting.trafficHold.seconds>1,true);
  const resumed=runUntil(bus,v=>v.atStop&&v.stop.id==='chester-counter');
  assert.equal(resumed.trafficHold,null);
  assert.equal(resumed.x,CHESTER_BUS_STOPS[1].x);
});

/** Before the fix: e.g. at 60 Hz the bus stopped at x=-99.47 and a
 * committed Pine sedan around x=-104.68 was blocked by chester-local-bus,
 * and actual protected browser ride #1229 timed out at x=-98.65951377,z=14.7
 * after 240 s with West Main→Springsteen passenger request pending,
 * both stopped indefinitely. At slower ticks the return leg could similarly
 * trap the Pine spawn. Exercise the actual bidirectional coupled solvers;
 * the native sidewalk crossing clock is modelled with its real phase/dwell. */
for(const [dt,prelude] of [[1/60,0],[1/30,0],[.05,0],[.1,0],[.05,9]]){
  test('Chester Local and ambient traffic clear Pine on two full loops at step '+dt+' phase '+prelude,()=>{
    const actors=createChesterTrafficState(),bus=makeChesterBusService();
    for(let t=0;t<prelude;t+=dt)advanceChesterTraffic(actors,dt);
    const zebra={phase:'curb',pause:5.5,z:MAIN_CROSSING.nearZ,dir:1,request:false};
    const stops=[],visits=new Set(),seenMoving=new Set(),heldSamples=[];
    let maxStuck=0,stuck=0,lastStop=null,trips=0,maximumOverlap=0,turns=0,pinePasses=0;
    for(let t=0;t<310;t+=dt){
      const before=bus.read(),visibleBoxes=actors.filter(activeAmbient).map(a=>chesterTrafficBody(a));
      const boxes=visibleBoxes.slice();
      if(zebra.phase==='crossing')boxes.push({tag:'pedestrian',minX:MAIN_CROSSING.x-.42,maxX:MAIN_CROSSING.x+.42,minZ:zebra.z-.42,maxZ:zebra.z+.42});
      if(before.atStop&&before.stop.id==='west-main'&&!before.role)assert.ok(bus.board());
      if(before.role&&!before.atStop&&before.speed>1&&!before.request)bus.requestStop();
      let next=bus.step(dt,{clear:clearFrame(boxes)});
      if(next.atStop&&next.stop.id!==lastStop){stops.push(next.stop.id);lastStop=next.stop.id;visits.add(next.stop.id);}
      if(next.atStop&&next.request){assert.equal(next.stop.id,'springsteen-transfer');assert.equal(bus.leave().role,'passenger');trips++;next=bus.read();}
      for(const box of boxes){
        const actual=overlapArea(chesterBusBody(next),box);
        maximumOverlap=Math.max(maximumOverlap,actual);
        assert.ok(actual<=overlapArea(chesterBusBody(before),box)+.0001,'bus did not invade '+box.tag);
      }
      if(!next.atStop&&Math.hypot(before.x-next.x,before.z-next.z)<.00001){stuck+=dt;maxStuck=Math.max(stuck,maxStuck);}else stuck=0;
      if(next.trafficHold)heldSamples.push(next.trafficHold.seconds);
      if(next.stop.id==='west-main'&&next.x<=-98.65951377&&before.x>-98.65951377&&next.speed>0.5)pinePasses++;
      zebra.pause=Math.max(0,zebra.pause-dt);
      if(zebra.phase==='curb'){
        zebra.request=zebra.pause<=0;
        if(zebra.request&&!crossingOccupied(visibleBoxes))zebra.phase='crossing';
      }else{
        const end=zebra.dir>0?MAIN_CROSSING.farZ:MAIN_CROSSING.nearZ;
        zebra.z+=zebra.dir*Math.min(Math.abs(end-zebra.z),dt*1.58);
        if(Math.abs(end-zebra.z)<1e-5){zebra.dir*=-1;zebra.phase='curb';zebra.pause=12;zebra.request=false;}
      }
      advanceChesterTraffic(actors,dt,{localBus:chesterBusBody(next),crossing:zebra.request,
        pedestrians:zebra.phase==='crossing'?[{x:MAIN_CROSSING.x,z:zebra.z}]:[]});
      for(const a of actors)if(a.speed>1&&activeAmbient(a))seenMoving.add(a.id);
      if(actors.some(a=>a.id==='chester-pine-stop-sedan'&&a.phase==='turn'&&a.speed>1))turns++;
      // No traffic actor may drive into the bus, either. Spawn/stop bodies
      // are kept; the bus is not allowed to phase through a queued car.
      for(const a of actors.filter(activeAmbient)){
        const actual=overlapArea(chesterBusBody(next),chesterTrafficBody(a));
        maximumOverlap=Math.max(maximumOverlap,actual);
        assert.ok(actual<.001,'ambient bus overlap '+a.id+' '+actual);
      }
      if(stuck>12)assert.fail('deadlock '+JSON.stringify({dt,next,actors:actors.map(({id,x,z,phase,speed,reason})=>({id,x,z,phase,speed,reason}))}));
    }
    const expected=CHESTER_BUS_STOPS.map(s=>s.id);
    assert.deepEqual(stops.slice(0,12),[...expected,...expected]);
    assert.equal(visits.size,6);assert.ok(trips>=2);assert.ok(pinePasses>=2,'passes actual observed stopped coordinate in motion');
    assert.ok(seenMoving.size>=6,'ambient traffic remained truly moving');
    assert.ok(turns>10,'Pine turn physically completed');
    assert.ok(maxStuck<12&&maximumOverlap<.001);
    console.log('TGG_CHESTER_FLOW '+JSON.stringify({dt,prelude,stopVisits:stops.length,passengerTrips:trips,
      maxOffStopStationarySeconds:Number(maxStuck.toFixed(3)),maxOverlapM2:maximumOverlap,
      movingAmbientIds:[...seenMoving],turnSamples:turns,pineObservedCoordinatePasses:pinePasses,holdSamples:heldSamples.length}));
  });
}
