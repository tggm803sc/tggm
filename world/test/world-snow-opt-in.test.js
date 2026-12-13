import assert from 'node:assert/strict';
import test from 'node:test';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';
import {createCareerSave,defaultStorage,writeSave,loadSave} from '../src/world/save.js';

test('legacy save keeps original rain; snow can be stored, rendered lazily, then released',()=>{
 const dom=installDom();
 const storage=defaultStorage();
 const {save}=createCareerSave({profile:{id:'test',name:'Snow QA',careerId:'producer'},now:100});
 const legacy={...save,settings:{...save.settings},world:{...save.world,day:1,hour:8,weatherSeed:2}};
 delete legacy.settings.allowSnow;
 const opted={...legacy,settings:{...legacy.settings,allowSnow:true}};
 assert.equal(writeSave(opted,storage).ok,true);
 const resumed=loadSave('slot-1',storage).save;
 assert.equal(resumed.settings.allowSnow,true);
 const {session,engine}=createHeadlessSession({dom,save:legacy,displayProfile:'performance'});
 try {
   session.start();
   session.enterScene('scene-neighborhood',{spawn:{x:18,z:12,heading:1.57}});
   session.debugSetHour(8);
   session.debugTick();
   assert.equal(session.debugState.weather.id,'rain');
   assert.equal(engine.scene.getObjectByName('weather-snow'),undefined);
   session.syncSave(resumed);
   assert.equal(session.debugState.weather.id,'snow');
   session.debugTick();
   assert.equal(session.debugState.weather.flakes,170);
   assert.equal(engine.scene.getObjectByName('weather-snow').visible,true);
   session.setWeatherFx(false);
   assert.equal(session.debugState.weather.flakes,0);
   session.syncSave({...resumed,settings:{...resumed.settings,allowSnow:false}});
   assert.equal(session.debugState.weather.id,'rain');
   assert.equal(engine.scene.getObjectByName('weather-snow'),undefined);
 } finally {session.destroy();dom.restore();}
});
