import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, SAVE_KEY, loadSave, writeSave } from '../src/world/save.js';
import { applySeatedActivity } from '../src/world/life/seated-activities.js';
import { collectOpeningKit, completeMovingDay } from '../src/world/entry.js';

test('seated notebook and pad practice save small life outcomes without changing the story or paying for repeatedly tapping',()=>{
 const initial=createCareerSave({profile:{id:'chair-life',name:'Chair Life',cash:5000,careerId:'producer'}}).save;
 assert.equal(applySeatedActivity(initial,'notebook',{at:100}).ok,false);
 const ready=['wake','family'].reduce((s,id)=>completeMovingDay(s,id,30).save,initial);
 const owned=collectOpeningKit(ready,31).save;
 const first=applySeatedActivity(owned,'notebook',{at:100});
 assert(first.ok);
 assert.equal(first.save.profile.cash,owned.profile.cash);
 assert.deepEqual(first.save.world.entry,owned.world.entry);
 assert.equal(first.save.world.life.activities.seated.notebookEntries,1);
 assert.equal(applySeatedActivity(first.save,'notebook',{at:101}).ok,false);
 const beat=applySeatedActivity(first.save,'studio',{at:105});
 assert(beat.ok);
 assert.equal(beat.save.world.life.activities.seated.practiceTakes,1);
 const disk=new Map(), store={getItem:key=>disk.get(key)??null,setItem:(key,value)=>disk.set(key,value)};
 assert(writeSave(beat.save,store).ok);assert(disk.has(SAVE_KEY));
 assert.deepEqual(loadSave(beat.save.slot,store).save.world.life.activities.seated,beat.save.world.life.activities.seated);
});
