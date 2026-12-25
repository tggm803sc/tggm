import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceChesterTraffic, chesterTrafficObstacleBoxes, createChesterTrafficState } from '../src/world/game/chester-traffic.js';
import { chesterBusBody, chesterBusTrafficClear, makeChesterBusService } from '../src/world/game/chester-bus-service.js';

const overlap=(a,b)=>Math.max(0,Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX))
  *Math.max(0,Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ));

test('real Chester traffic and transit solve a full bus loop from West Main under different clock phases',()=>{
  // This is the same order as session.tick: bus first, then local NPC
  // traffic with the bus body including its pending-turn reservation.
  // Different departure delays reproduce three historical mutual holds.
  let runs=0,maxStall=0;
  for(const dt of [.1,.05,.0333]){
    for(let initialDelay=0;initialDelay<=50;initialDelay+=2){
      for(const crosswalk of [false,true]){
        const actors=createChesterTrafficState(),bus=makeChesterBusService();
        let elapsed=0,stall=0,prev=bus.read(),boarded=false,arrivals=[];
        while(elapsed<660){
          const before=bus.read();
          if(!boarded&&before.atStop&&before.stop.id==='west-main'){
            assert.ok(bus.board('passenger'));
            boarded=true;
          }
          const boxes=chesterTrafficObstacleBoxes(actors);
          const state=elapsed<initialDelay?before:bus.step(dt,{clear:(next,old)=>
            chesterBusTrafficClear(next,old,boxes)});
          const travel=Math.hypot(state.x-prev.x,state.z-prev.z);
          // Guided motion can finish its last sub-step but cannot skip
          // an intermediate stop or teleport to destination.
          assert.ok(travel<=8*dt+.06,'unexpected bus jump: '+travel);
          assert.ok(boxes.every(other=>overlap(chesterBusBody(state),other)<=overlap(chesterBusBody(prev),other)+.0001),
            'bus entered traffic chassis');
          advanceChesterTraffic(actors,dt,{localBus:chesterBusBody(state),
            player:before.role?{x:-70,z:18}:null,crossing:crosswalk&&(elapsed%26<6)});
          stall=!state.atStop&&travel<.001?stall+dt:0;
          maxStall=Math.max(maxStall,stall);
          assert.ok(stall<35,`deadlock dt=${dt} lag=${initialDelay} crossing=${crosswalk} at ${state.x},${state.z}`);
          if(boarded&&state.atStop&&state.legs>arrivals.length)arrivals.push(state.stop.id);
          elapsed+=dt;prev=state;
          if(arrivals.length===8)break;
        }
        assert.deepEqual(arrivals,['springsteen-transfer','north-main','family-block','main-seventh','chester-counter',
          'west-main','springsteen-transfer','north-main']);
        runs++;
      }
    }
  }
  assert.equal(runs,156);
  assert.ok(maxStall<35);
});

test('following space is distinct from the solid bus footprint and never permits a collision',()=>{
  const current={routeId:'chester-local',x:0,z:0,heading:Math.PI/2},next={...current,x:.3};
  const leader={minX:4.3,maxX:7,minZ:-1,maxZ:1};
  assert.equal(overlap(chesterBusBody(next),leader),0);
  assert.equal(chesterBusTrafficClear(next,current,[leader]),false);
  assert.equal(chesterBusTrafficClear({...current,x:-.3},current,[leader]),true);
  const actual={...leader,minX:3.2};
  assert.equal(chesterBusTrafficClear(next,current,[actual]),false);
  assert.equal(chesterBusTrafficClear(next,current,[{...leader,minX:7}]),true);
  assert.equal(chesterBusTrafficClear(next,current,[{...leader,minZ:2,maxZ:3}]),true);
});

test('turn reservation is identical in translated house and street frames without changing body dimensions',()=>{
  const a=makeChesterBusService(),offset=17,b=makeChesterBusService(offset);
  const seen=new Set();
  for(let i=0;i<3500;i++){
    const u=a.step(.1),v=b.step(.1),ub=chesterBusBody(u),vb=chesterBusBody(v);
    assert.equal(ub.turnReservation,vb.turnReservation);
    assert.ok(Math.abs(ub.minZ+offset-vb.minZ)<1e-9);
    assert.ok(Math.abs(ub.maxZ+offset-vb.maxZ)<1e-9);
    assert.equal(ub.minX,vb.minX); assert.equal(ub.maxX,vb.maxX);
    if(ub.turnReservation)seen.add(ub.turnReservation);
  }
  assert.deepEqual([...seen].sort(),['pine','seventh']);
});
