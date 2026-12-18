import assert from 'node:assert/strict';
import test from 'node:test';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import {
  ROCK_RETURN_ARRIVAL, ROCK_RETURN_CHARLOTTE, ROCK_RETURN_HOLD, ROCK_RETURN_HOLD_DISTANCE, ROCK_RETURN_LINE,
} from '../src/world/game/rock-hill-return-frontage.js';
import { stepRockHillReturn } from '../src/world/game/rock-hill-return-service.js';

test('a busy crossover holds the return coach wholly in the median pocket until traffic yields',()=>{
  const lease={line:ROCK_RETURN_LINE,destination:ROCK_RETURN_ARRIVAL.id,held:true,token:'return-qa'};
  const waiting={line:ROCK_RETURN_LINE,role:'passenger',scene:ROCK_RETURN_ARRIVAL.scene,
    phase:'wait-cross',distance:ROCK_RETURN_HOLD_DISTANCE,speed:0,stopQueued:true,pose:ROCK_RETURN_HOLD};
  const stopped=stepRockHillReturn(waiting,.1,{lease,clear:()=>true,trafficClear:()=>false});
  assert.equal(stopped,waiting);
  const released=stepRockHillReturn(waiting,.1,{lease,clear:()=>true,trafficClear:()=>true});
  assert.equal(released.phase,'crossing');
  const encounter=stepRockHillReturn(released,.1,{lease,clear:()=>false});
  assert.equal(encounter.distance,waiting.distance,'a physical blocker is not bypassed even with a permit');
  const moved=stepRockHillReturn(released,.1,{lease,clear:()=>true});
  assert.ok(moved.distance>waiting.distance);
});

test('live standby boards X, carries the passenger through the signalled turnout, and Continue is the Old Town sidewalk',()=>{
  const dom=installDom();
  const initial=createCareerSave({profile:{id:'rock-return-session',name:'Southbound QA',cash:100,careerId:'producer'}}).save;
  const save={...initial,world:{...initial.world,entry:{...initial.world.entry,stage:'chester',starterGaragePending:false}}};
  let buttons=[];
  globalThis.navigator.getGamepads=()=>[{index:0,mapping:'standard',connected:true,
    axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i)}))}];
  let terminalCheckpoint;
  const {session,prompts,engine}=createHeadlessSession({dom,save,callbacks:{onChesterBusSettlement(ride){
    if(ride.role==='passenger-arrival')terminalCheckpoint=session.worldPosition();
    return {ok:true,save};
  }}});
  Object.assign(engine.settings,{mobile:true,detail:'low',dynamicLights:0});
  try {
    session.start('family-home');
    session.enterScene(ROCK_RETURN_CHARLOTTE.scene);
    session.debugTeleport(ROCK_RETURN_CHARLOTTE.curb.x,ROCK_RETURN_CHARLOTTE.curb.z,0);
    session.debugTick(.1);
    assert.equal(session.debugSouthboundStandby(),true);
    assert.match(prompts.at(-1),/Board Southbound Coach/);
    buttons=[2];session.debugTick(.1);buttons=[];
    const started=session.debugExpressCoach(),origin=session.worldPosition();
    assert.equal(started.direction,'southbound');
    assert.equal(started.seat,'window');
    assert.equal(started.visiblePlayer,false);
    assert.equal(origin.sceneId,ROCK_RETURN_CHARLOTTE.scene);
    assert.ok(origin.vehicle);
    let queued=false, joined=null, held=null, crossing=null;
    let last;
    for(let tick=0;tick<1800;tick++){
      const view=session.debugExpressCoach();
      if(!view)break;
      last=view;
      if(!queued&&view.speed>1){
        buttons=[1];session.debugTick(.1);buttons=[];
        queued=true;
        assert.equal(session.debugExpressCoach().stopQueued,true);
        assert.deepEqual(session.worldPosition(),origin);
      }
      if(!joined&&view.scene===ROCK_RETURN_ARRIVAL.scene)joined=view;
      if(!held&&view.phase==='wait-cross'&&view.signal)held=view;
      if(!crossing&&view.phase==='crossing'&&view.signal)crossing=view;
      session.debugTick(.1);
    }
    assert.equal(session.debugExpressCoach(),null,JSON.stringify(last));
    assert.ok(joined&&held&&crossing,'arrived from 721 East into the real controlled crossover');
    assert.equal(joined.pose.x,25.4);assert.equal(joined.pose.z,890);
    assert.equal(joined.seat,started.seat);
    assert.equal(joined.hasPersonalCar,false);
    assert.ok(Math.hypot(held.pose.x-16,held.pose.z-867)<.05);
    assert.equal(held.speed,0);
    assert.equal(terminalCheckpoint.sceneId,ROCK_RETURN_ARRIVAL.scene);
    assert.equal(terminalCheckpoint.vehicle,null);
    assert.ok(Math.hypot(terminalCheckpoint.player.x-ROCK_RETURN_ARRIVAL.curb.x,
      terminalCheckpoint.player.z-ROCK_RETURN_ARRIVAL.curb.z)<.01);
    assert.equal(session.debugBody().visible,true);
    assert.equal(session.restoreWorldPosition(terminalCheckpoint).restored,true);
    assert.equal(session.worldPosition().vehicle,null);
  }finally{session.destroy();dom.restore();}
});
