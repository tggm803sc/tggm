import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { finishBodyCare } from '../src/world/life/body-care.js';
import { readActivities,writeActivities } from '../src/world/life/city-activities.js';
import { readNeeds,needMood,studioInspiration } from '../src/world/life/needs.js';
import { addSessionTrack,publishConsoleMaster,settleReleaseDay,readMusic } from '../src/world/releases.js';

const startup=()=>createCareerSave({profile:{id:'life-care',name:'Local',careerId:'producer',cash:1500},now:10}).save;
const body=(save,stats)=>writeActivities(save,{stats:{...readActivities(save).stats,...stats}},'qa-needs');
test('complete physical actions restore hygiene and energy once per day; old saves normalize',()=>{
  const old=body(startup(),{hygiene:21,energy:17});
  assert.equal(readNeeds(startup()).hygiene,74);
  assert.equal(finishBodyCare(old,{kind:'shower',place:'chester-family-home',day:2,completed:false}).save,old);
  assert.equal(finishBodyCare(old,{kind:'sleep',place:'diner',day:2,completed:true}).save,old);
  assert.equal(finishBodyCare(old,{kind:'constructor',place:'chester-family-home',day:2,completed:true}).save,old);
  const washed=finishBodyCare(old,{kind:'shower',place:'chester-family-home',day:2,completed:true,at:11}).save;
  assert.equal(readNeeds(washed).hygiene,59);
  assert.equal(finishBodyCare(washed,{kind:'shower',place:'apartment-2b',day:2,completed:true}).save,washed);
  const rested=finishBodyCare(washed,{kind:'sleep',place:'apartment-2b',day:2,completed:true,at:12}).save;
  assert.equal(readNeeds(rested).energy,53);
  const mem=new Map(),store={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
  assert.ok(writeSave(rested,store).ok);
  const resumed=loadSave('slot-1',store).save;
  assert.deepEqual(readNeeds(resumed),readNeeds(rested));
  assert.equal(rested.profile.cash,old.profile.cash);
});

test('creative inspiration requires energy and adds bounded polish without changing actual timing',()=>{
  const inspired=body(startup(),{inspiration:94,energy:75,stress:16});
  const result={bookedRate:{record:{day:2},take:{percent:75,accuracy:73,quality:2,grade:'B'}},state:{booking:{day:2}}};
  assert.equal(needMood(readNeeds(inspired)),'Inspired');
  const recorded=addSessionTrack(inspired,{day:2,result,at:15});
  assert.ok(recorded.ok&&recorded.track.percent>75&&recorded.track.percent<=81);
  assert.equal(recorded.track.accuracy,73);
  assert.equal(studioInspiration(body(inspired,{energy:12})),0);
  assert.equal(studioInspiration(body(inspired,{stress:83})),0);
});

test('an inspired master attracts more simulated streams, with unchanged royalty formula and no duplicate growth',()=>{
  const plain=body(startup(),{inspiration:45,energy:75,stress:15});
  const inspired=body(plain,{inspiration:98});
  const input={signature:'original-qa',genre:'neon-soul',title:'Night loop',day:2,at:16};
  const low=settleReleaseDay(publishConsoleMaster(plain,input).save,{day:3,at:17});
  const high=settleReleaseDay(publishConsoleMaster(inspired,input).save,{day:3,at:17});
  assert.equal(high.paid,low.paid);
  assert.ok(high.entries[0].streams>low.entries[0].streams);
  assert.equal(readMusic(high.save).tracks[0].revenue.streams,high.entries[0].streams);
  assert.equal(settleReleaseDay(high.save,{day:3,at:18}).save,high.save);
});
