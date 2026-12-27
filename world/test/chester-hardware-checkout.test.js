import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { chesterShopSite, chesterShopInfo, insideChesterShop } from '../src/world/life/chester-walk-in-shops.js';
import { doActivity, readActivities, defaultActivities } from '../src/world/life/city-activities.js';
import { needEffects } from '../src/world/life/needs.js';
import { settleCabinFare, readRide } from '../src/world/tgg-ride.js';
const fixture=()=>{
 const raw=createCareerSave({profile:{id:'hardware-contract-qa',name:'Hardware QA',careerId:'producer',cash:1487,reputation:18,xp:10}}).save;
 const prior={...raw,world:{...raw.world,life:{...raw.world.life,activities:defaultActivities()}}};
 const receipt={id:'prior-cabin-contract-qa',phase:'dropped-off',fromId:'curb:scene-neighborhood',toId:'dropoff:scene-neighborhood',fromName:'Pickup curb',toName:'Eastside Hardware',classId:'sedan',className:'TGG Ride Sedan',metres:15,minutes:.1,fare:5,day:2};
 const paid=settleCabinFare(prior,receipt,100);assert.ok(paid.ok&&paid.charged);return paid.save;
};
test('existing Hardware location, opening hours and authored supplies-only offer',()=>{
 const site=chesterShopSite('eastside-hardware');assert.ok(site);
 assert.deepEqual(site.door,{x:-42,z:18,radius:2});
 assert.deepEqual(site.service,{x:-42,z:23.15,radius:1.2});
 assert.equal(insideChesterShop(site,{x:-42,z:17.15}),false);
 assert.equal(insideChesterShop(site,site.service),true);
 for(const hour of [6.99,19])assert.equal(chesterShopInfo(site,{day:2,hour}).open,false);
 for(const hour of [7,12.3,18.99]){
  const info=chesterShopInfo(site,{day:2,hour});assert.equal(info.open,true);assert.equal(info.cost,16);assert.equal(info.minutes,35);
 }
});
test('original in-game supply activity has precisely one intended receipt and mood +2 per confirmed legitimate purchase',()=>{
 const save=fixture();assert.equal(save.profile.cash,1482);
 const before=readActivities(save);const result=doActivity(save,'hardware-store',{day:2,hour:12.3,at:101});
 assert.ok(result.ok);assert.deepEqual(result.activity.effects,{mood:2});assert.equal(result.minutes,35);
 assert.deepEqual(result.save.profile,{...save.profile,cash:1466});
 const after=readActivities(result.save);assert.deepEqual(after.stats,needEffects(before.stats,{mood:2}));
 assert.equal(after.count,before.count+1);assert.deepEqual(after.history,[{id:'hardware-store',at:101,day:2,hour:12.3,cost:16,cashGain:0,minutes:35}]);assert.deepEqual(after.last,after.history[0]);
 assert.deepEqual(result.save.progress,save.progress);assert.deepEqual(result.save.world.garage,save.world.garage);
 assert.deepEqual(result.save.world.story,save.world.story);assert.deepEqual(result.save.world.life.moodlets,save.world.life.moodlets);
 assert.deepEqual(readRide(result.save),readRide(save));
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 assert.ok(writeSave(result.save,storage).ok);const restored=loadSave(result.save.slot,storage).save;
 assert.equal(restored.profile.cash,1466);assert.deepEqual(readActivities(restored).history,after.history);
 assert.deepEqual(readRide(restored).history,readRide(save).history);
 for(const hour of [6,19]){const closed=doActivity(save,'hardware-store',{day:2,hour});assert.equal(closed.ok,false);assert.equal(closed.save,save);}
 const poor={...save,profile:{...save.profile,cash:15}};const denied=doActivity(poor,'hardware-store',{day:2,hour:12.3});assert.equal(denied.ok,false);assert.equal(denied.save,poor);
});