import assert from 'node:assert/strict';
import test from 'node:test';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { EXPRESS_ROCK_HILL, EXPRESS_CHARLOTTE } from '../src/world/game/carolinas-express-road.js';

test('Northbound Coach stays in the same passenger seat at the actual road seam, then saves the walking terminal',()=>{
  const dom=installDom();
  const initial=createCareerSave({profile:{id:'express-session-qa',name:'Jordan QA',cash:30,careerId:'producer'}}).save;
  const save={...initial,world:{...initial.world,entry:{...initial.world.entry,stage:'chester',starterGaragePending:false}}};
  let buttons=[];
  globalThis.navigator.getGamepads=()=>[{index:0,mapping:'standard',connected:true,
    axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i)}))}];
  let arrivalCheckpoint;
  const {session,prompts,engine}=createHeadlessSession({dom,save,callbacks:{onChesterBusSettlement(ride){
    assert.equal(ride.role,'passenger-arrival');
    arrivalCheckpoint=session.worldPosition();
    return {ok:true,save};
  }}});
  Object.assign(engine.settings,{mobile:true,detail:'low',dynamicLights:0});
  try {
    session.start('family-home');
    session.enterScene(EXPRESS_ROCK_HILL.scene);
    session.debugTeleport(EXPRESS_ROCK_HILL.curb.x,EXPRESS_ROCK_HILL.curb.z,0);
    session.debugTick(.1);
    assert.match(prompts.at(-1),/Northbound coach/);
    buttons=[4,2];session.debugTick(.1);buttons=[];
    const boarded=session.debugExpressCoach(), pickup=session.worldPosition();
    assert.ok(boarded,JSON.stringify({prompt:prompts.at(-1),local:session.debugLocalBus()}));
    assert.equal(boarded.phase,'corridor');
    assert.equal(boarded.seat,'window');
    assert.equal(boarded.visiblePlayer,false);
    assert.equal(pickup.sceneId,EXPRESS_ROCK_HILL.scene);
    assert.ok(pickup.vehicle,'original parked vehicle is part of safe boarding checkpoint');
    let queued=false, crossed=null, lastZ=0;
    for(let tick=0;tick<1500;tick++){
      const view=session.debugExpressCoach();
      if(!view)break;
      if(view.scene===EXPRESS_ROCK_HILL.scene)lastZ=view.pose.z;
      if(!queued&&view.speed>2){
        buttons=[1];session.debugTick(.1);buttons=[];
        queued=true;
        assert.equal(session.debugExpressCoach().stopQueued,true);
        assert.deepEqual(session.worldPosition(),pickup);
      }
      if(!crossed&&view.scene===EXPRESS_CHARLOTTE.scene)crossed=view;
      session.debugTick(.1);
    }
    assert.equal(session.debugExpressCoach(),null,JSON.stringify(session.debugExpressCoach()));
    assert.ok(queued&&crossed,'B was requested and the carried in-game passenger reached Charlotte');
    assert.ok(lastZ>906&&lastZ<908,lastZ);
    assert.equal(crossed.phase,'approach');
    assert.equal(crossed.seat,boarded.seat);
    assert.equal(crossed.look,boarded.look);
    assert.equal(crossed.hasPersonalCar,false);
    assert.equal(crossed.visiblePlayer,false);
    assert.equal(crossed.pose.x,EXPRESS_CHARLOTTE.entry.x);
    assert.equal(arrivalCheckpoint.sceneId,EXPRESS_CHARLOTTE.scene);
    assert.equal(arrivalCheckpoint.vehicle,null);
    assert.equal(arrivalCheckpoint.player.x,EXPRESS_CHARLOTTE.curb.x);
    assert.equal(arrivalCheckpoint.player.z,EXPRESS_CHARLOTTE.curb.z);
    assert.ok(session.debugBody().visible,'normal player is visible at the curb after disembark');
    const resumed=session.restoreWorldPosition(arrivalCheckpoint);
    assert.equal(resumed.restored,true);
    assert.equal(session.worldPosition().sceneId,EXPRESS_CHARLOTTE.scene);
    assert.equal(session.worldPosition().vehicle,null);
  } finally {
    session.destroy();
    dom.restore();
  }
});
