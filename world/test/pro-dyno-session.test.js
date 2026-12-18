import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { CHESTER_MOTORS_YARD as MOTORS_YARD } from '../src/world/life/chester-motors-yard-layout.js';
import { applyProFitment } from '../src/world/pro-tuning.js';

test('Yard session gates owned fitment, persists it and reads it back into live corner telemetry',()=>{
  const dom=installDom();
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Jordan Dyno QA'}),
    backgroundId:'graft',careerId:'producer'}).profile;
  const {save}=createCareerSave({profile,stage:'chester'});
  save.world.entry.starterGaragePending=false;
  const memory=new Map();
  const storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)};
  let record=save,calls=0,data,road=null,touchBoost=false;
  const h=createHeadlessSession({dom,save,displayProfile:'mobile-low',callbacks:{
    onProFitment({id,fitment}) {
      calls++;
      const result=applyProFitment(record,id,fitment);
      if(!result.ok)return result;
      const value=writeSave(result.save,storage);
      if(!value.ok)return {ok:false,reason:value.message};
      record=value.save;
      return {...result,save:record};
    },
  }});
  const {session,hud,engine}=h;
  Object.assign(engine.settings,{detail:'low',mobile:true,dynamicLights:0});
  hud.setPhoneData=payload=>{data=payload;};
  hud.updateDrivingData=payload=>{road=payload;};
  hud.setProNitrous=active=>{touchBoost=active;};
  const step=(count=90)=>{for(let i=0;i<count;i++)session.debugTick(1/60);};
  const fitment={ boostPsi:10, gears:'close', spring:'track', rideDrop:14, camber:1, nitrous:'violet', finish:'signal-neon', engineSwap:'tgg-track-i6' };
  const submit=id=>session.phoneAction('proFitment',{id,fitment});
  const location=(spot,mode='foot')=>session.restoreWorldPosition({
    version:1,sceneId:'scene-neighborhood',mode,player:{x:spot.x,z:spot.z,y:.06,heading:0},
    vehicle:mode==='vehicle'?{x:spot.x,z:spot.z,heading:0,id:'family-sedan'}:null,seatId:mode==='vehicle'?'driver':null,
  });
  try{
    assert.equal(location({x:MOTORS_YARD.x-8,z:MOTORS_YARD.z}).restored,true);
    step(4);
    assert.equal(submit('family-sedan').ok,false);
    assert.equal(calls,0,'an away-from-counter request never reaches persistence');

    assert.equal(location(MOTORS_YARD).restored,true);
    step(8);
    assert.match(h.prompts.at(-1),/TGG Motors Yard.*dyno/);
    assert.equal(submit('pickup').ok,false,'unowned car never mutates ledger');
    assert.equal(submit('family-sedan').ok,true);
    assert.equal(data.proDyno.available,true);
    assert.deepEqual(loadSave('slot-1',storage).save.world.garage.vehicles[0].proTune,fitment);

    assert.equal(location({x:-156,z:-109},'vehicle').restored,true);
    step();
    assert.ok(session.debugDriveState().canDrive);
    assert.ok(touchBoost);
    assert.equal(road.street.charge,3);
    hud.touchState.proBoost=true;
    hud.touchState.y=-1;
    step(40);
    assert.ok(road.street.charge<3);
    assert.equal(road.street.boosting,true);
    assert.ok(road.pro.rpm>=900);
    assert.ok(session.debugDriveState().speed>2);
  }finally{
    session.destroy();dom.restore();
  }
});
