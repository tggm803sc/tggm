import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave} from '../src/world/save.js';
import {readActivities} from '../src/world/life/city-activities.js';
import {applyChesterErrand,readChesterErrand,chesterErrandChoices,CHESTER_ERRAND,chesterErrandObjective,chesterErrandWaitOffer,chesterErrandWaitHours} from '../src/world/life/chester-main-street-errand.js';
const career=()=>createCareerSave({profile:{id:'chester-errand-unit',name:'Jordan QA',cash:500,careerId:'producer'}}).save;
const ctx=(siteId,patch={})=>({free:true,onChesterLot:true,sceneId:'scene-neighborhood',mode:'foot',inside:true,nearService:true,day:3,hour:9,siteId,...patch});
const counter=ctx(CHESTER_ERRAND.origin),hardware=ctx(CHESTER_ERRAND.pickup);
const act=(s,a,c)=>applyChesterErrand(s,a,c,50);
test('accept at Counter, collect at Hardware, return to Counter once; atomic fictional cash and receipt',()=>{
 const original=career(),before=JSON.stringify(original),cash=original.profile.cash;
 const accepted=act(original,'errand-accept',counter);
 assert.ok(accepted.ok);assert.equal(accepted.save.profile.cash,cash);assert.equal(readChesterErrand(accepted.save).phase,'accepted');
 const picked=act(accepted.save,'errand-pickup',hardware);
 assert.ok(picked.ok);assert.equal(readChesterErrand(picked.save).phase,'collected');assert.equal(picked.save.profile.cash,cash);
 const reloaded=JSON.parse(JSON.stringify(picked.save));
 const completed=act(reloaded,'errand-deliver',counter);
 assert.ok(completed.ok);assert.equal(completed.save.profile.cash,cash+24);
 assert.deepEqual(readChesterErrand(completed.save),{id:CHESTER_ERRAND.id,phase:'complete',acceptedDay:3,pickupDay:3,completedDay:3,reward:24});
 assert.equal(readActivities(completed.save).count,readActivities(original).count);
 assert.deepEqual(readActivities(completed.save).history,readActivities(original).history);
 assert.deepEqual(completed.save.world.entry,original.world.entry);
 assert.deepEqual(completed.save.world.story,original.world.story);
 assert.equal(JSON.stringify(original),before);
 const again=act(JSON.parse(JSON.stringify(completed.save)),'errand-deliver',counter);
 assert.equal(again.ok,false);assert.equal(again.save.profile.cash,cash+24);
 assert.deepEqual(chesterErrandChoices(completed.save,counter),[]);
});
test('wrong counter, closed service, mission, vehicle, remote/phone, outside or missing context cannot advance',()=>{
 const s=career();
 const attempts=[hardware,ctx(CHESTER_ERRAND.origin,{inside:false}),ctx(CHESTER_ERRAND.origin,{nearService:false}),
  ctx(CHESTER_ERRAND.origin,{onChesterLot:false}),ctx(CHESTER_ERRAND.origin,{free:false}),ctx(CHESTER_ERRAND.origin,{mode:'vehicle'}),
  ctx(CHESTER_ERRAND.origin,{sceneId:'scene-district'}),ctx(CHESTER_ERRAND.origin,{hour:17}),null];
 for(const c of attempts){const result=act(s,'errand-accept',c);assert.equal(result.ok,false);assert.equal(result.save,s);}
 const accepted=act(s,'errand-accept',counter).save;
 assert.equal(act(accepted,'errand-deliver',counter).ok,false);
 assert.equal(act(accepted,'errand-pickup',counter).ok,false);
 assert.equal(act(accepted,'errand-pickup',ctx(CHESTER_ERRAND.pickup,{day:2})).ok,false);
 const picked=act(accepted,'errand-pickup',hardware).save;
 assert.equal(act(picked,'errand-pickup',hardware).ok,false);
 assert.equal(act(picked,'errand-deliver',hardware).ok,false);
});
test('drop or back pays nothing; player may retry abandoned errands, but completed receipt remains one-time',()=>{
 const s=career(),cash=s.profile.cash;
 const accepted=act(s,'errand-accept',counter).save;
 const back=act(accepted,'cancel',counter);assert.equal(back.ok,false);assert.equal(back.save,accepted);
 const dropped=act(accepted,'errand-cancel',counter);
 assert.ok(dropped.ok);assert.equal(dropped.save.profile.cash,cash);
 assert.equal(readChesterErrand(dropped.save).phase,'cancelled');
 const restart=act(dropped.save,'errand-accept',counter);
 assert.ok(restart.ok);
 const picked=act(restart.save,'errand-pickup',hardware).save;
 const dropAfterPickup=act(picked,'errand-cancel',hardware);assert.ok(dropAfterPickup.ok);
 assert.equal(dropAfterPickup.save.profile.cash,cash);
 assert.equal(act(dropAfterPickup.save,'errand-deliver',counter).ok,false);
 const fresh=act(dropAfterPickup.save,'errand-accept',ctx(CHESTER_ERRAND.origin,{day:4})).save;
 const next=act(fresh,'errand-pickup',ctx(CHESTER_ERRAND.pickup,{day:4})).save;
 const completed=act(next,'errand-deliver',ctx(CHESTER_ERRAND.origin,{day:5})).save;
 assert.equal(completed.profile.cash,cash+24);
 assert.equal(act(completed,'errand-accept',ctx(CHESTER_ERRAND.origin,{day:6})).ok,false);
});
test('malformed or inconsistent prior journal fails closed instead of allowing duplicate money',()=>{
 const s=career();
 for(const journal of [{id:CHESTER_ERRAND.id,phase:'complete',acceptedDay:3,reward:24},
  {id:CHESTER_ERRAND.id,phase:'accepted',acceptedDay:3,reward:24},
  {id:CHESTER_ERRAND.id,phase:'collected',acceptedDay:4,pickupDay:3}]){
   const corrupted=structuredClone(s);corrupted.world.life={...(corrupted.world.life||{}),activities:{chesterErrand:journal}};
   assert.equal(readChesterErrand(corrupted).phase,'invalid');
   assert.equal(act(corrupted,'errand-accept',counter).ok,false);
   assert.equal(act(corrupted,'errand-deliver',counter).ok,false);
 }
});

test('closed active target supplies exact shared opening and only local eligible wait',()=>{
 const accepted=act(career(),'errand-accept',counter).save;
 const collected=act(accepted,'errand-pickup',hardware).save;
 const closed={...counter,day:3,hour:15,nearDoor:true,inside:false,nearService:false};
 assert.equal(chesterErrandObjective(collected,closed).openingLabel,'tomorrow 06:00');
 assert.deepEqual(chesterErrandWaitOffer(collected,closed).opening,{day:4,hour:6});
 assert.equal(chesterErrandWaitOffer(collected,{...closed,siteId:CHESTER_ERRAND.pickup}),null);
 assert.equal(chesterErrandWaitOffer(collected,{...closed,nearDoor:false}),null);
 assert.equal(chesterErrandWaitOffer(collected,{...closed,free:false}),null);
 assert.equal(chesterErrandWaitOffer(collected,{...closed,hour:12}),null);
 assert.equal(chesterErrandWaitOffer(career(),closed),null);
 assert.equal(act(collected,'errand-deliver',{...counter,hour:15}).ok,false);
 const early=chesterErrandObjective(accepted,{day:3,hour:6});
 assert.equal(early.openingLabel,'today 07:00');
 assert.equal(chesterErrandObjective(accepted,{day:3,hour:8}).opening,null);
});
test('waiting fast-forward is capped and stops exactly at opening through ordinary midnight',()=>{
 const target={day:4,hour:6};let day=3,hour=15,count=0;
 while(day<4||hour<6){
  const inc=chesterErrandWaitHours({day,hour},target,.05);
  assert.ok(inc>0&&inc<=.25);
  const before=hour;hour=(hour+inc)%24;if(hour<before)day++;
  assert.ok(++count<500);
 }
 assert.deepEqual({day,hour},target);
 assert.equal(chesterErrandWaitHours({day,hour},target,.05),0);
 assert.equal(chesterErrandWaitHours({day:3,hour:15},{day:5,hour:6},.05),0);
});
