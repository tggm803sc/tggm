import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { changeRoom, emptyRoom, readRoom } from '../src/world/life/furniture-room.js';
import { SPECTRUM_ROUTER } from '../src/world/life/tgg-build-catalog.js';
import { spectrumOnline, useBuiltObject } from '../src/world/game/tgg-built-object-use.js';

test('the Chester radio cannot steal the placed-router prompt or its touch ACT',async()=>{
 const dom=installDom();
 const unit='family-living';
 const initial=skipMovingDay(createCareerSave({profile:{id:'router-test',name:'Jordan',careerId:'producer',cash:4000}}).save).save;
 const item={id:'test-router',catalogId:SPECTRUM_ROUTER,x:-2.25,z:6.25,rotation:0};
 const placed=changeRoom(initial,{...emptyRoom(unit),items:[item]},{unit});
 assert.equal(placed.ok,true,placed.reason);
 let save=placed.save,calls=0;
 const {session,hud,prompts}=createHeadlessSession({dom,save,callbacks:{onBuiltObjectUse(used){
  assert.equal(used.itemId,item.id); calls++;
  const result=useBuiltObject(save,used);if(result.ok)save=result.save;
  return result;
 }}});
 try{
  session.start('free-roam');
  session.enterScene('scene-family-home',{spawn:{x:-2.25,z:5.46,heading:0}});
  session.skipCinematic();
  for(let i=0;session.playerIdentity.status==='loading'&&i<80;i++)await new Promise(resolve=>setImmediate(resolve));
  for(let i=0;i<8;i++)session.debugTick(.05);
  assert.match(prompts.at(-1),/toggle tgg spectrum wi-fi/i);
  hud.touchState.interact=true;session.debugTick(.05);hud.touchState.interact=false;session.debugTick(.05);
  assert.equal(calls,1);
  assert.equal(spectrumOnline(save,unit,readRoom(save,unit).items),true);
 }finally{session.destroy();dom.restore();}
});
