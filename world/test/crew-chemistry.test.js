import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave,readSaveSlots,writeSave } from '../src/world/save.js';
import { applyCrewHangout,crewHangoutView,readCrewHangout } from '../src/world/crew-hangouts.js';
import { ADULT_PEER_ID,SOCIAL_GIFT_COST,STUDIO_DUO_XP } from '../src/world/crew-chemistry.js';
import { contactRecords,logCall } from '../src/world/phone.js';
import { saveStudioSession,readStudioSessions } from '../src/world/studio-sessions.js';
import { eatFamilyMeal,talkToFamily } from '../src/world/life/family-visits.js';
import { readProducer } from '../src/world/life/producer.js';

const person=(save,id,day=1)=>crewHangoutView(save,true,day).chemistry[id];
const fresh=()=>createCareerSave({profile:{id:'qa',name:'Jordan',careerId:'producer',cash:100},now:1}).save;
function action(save,id,kind,day,extra={}) {
  return applyCrewHangout(save,'chemistry',{contactId:id,kind,...extra},{free:true,day});
}
function plan(save,contactId,kind,day) {
  const called=logCall(save,contactId,day*10000).save;
  const result=applyCrewHangout(called,'plan',{contactId,kind},{free:true,day});
  assert.ok(result.ok,result.reason);
  return result.save;
}
function diner(save,id,day) {
  const start=plan(save,id,'diner',day);
  const receipt={id:readCrewHangout(start).id};
  const ctx={free:true,scene:'scene-venue-meridian-diner',day,gap:1,onFoot:true};
  const met=applyCrewHangout(start,'meet',receipt,ctx);
  assert.ok(met.ok);
  assert.equal(applyCrewHangout(met.save,'dinerDone',receipt,ctx).ok,false);
  const done=applyCrewHangout(met.save,'dinerDone',receipt,{...ctx,diningSeat:true});
  assert.ok(done.ok);
  assert.equal(applyCrewHangout(done.save,'dinerDone',receipt,{...ctx,diningSeat:true}).ok,false);
  return done.save;
}
function dropoff(save,id,day,at=day*10000) {
  const start=plan(save,id,'studio',day), receipt={id:readCrewHangout(start).id};
  const ctx={free:true,scene:'scene-district',day,at,gap:6,driver:true,vehicleId:'sedan',seatId:'passenger',stopped:true};
  const board=applyCrewHangout(start,'board',receipt,ctx);
  assert.ok(board.ok);
  assert.equal(applyCrewHangout(board.save,'dropoff',receipt,{...ctx,vehicleId:'van'}).ok,false);
  const done=applyCrewHangout(board.save,'dropoff',receipt,ctx);
  assert.ok(done.ok);
  return done.save;
}

test('real seated hangouts separate crews and family from standing, gifts and keepsakes are once only',()=>{
  let save=fresh();
  save.world.relationships={'maya-osei':{shows:1,misses:0}};
  const standing=JSON.stringify(save.world.relationships);
  assert.ok(contactRecords(save).some(row=>row.id===ADULT_PEER_ID && row.role.includes('adult')));
  assert.equal(action(save,'ray-stackhouse','checkin',1).ok,false);
  save=diner(save,'ray-stackhouse',1);
  save=action(save,'ray-stackhouse','checkin',1).save;
  assert.equal(person(save,'ray-stackhouse').familyBond,2);
  assert.equal(person(save,'ray-stackhouse').friendship,0);
  assert.equal(action(save,'ray-stackhouse','checkin',1).ok,false);
  const memory=action(save,'ray-stackhouse','remember',1);
  assert.equal(memory.ok,true);
  assert.equal(action(memory.save,'ray-stackhouse','remember',2).ok,false);
  const rejected=action(memory.save,'ray-stackhouse','gift',1,{confirm:false});
  assert.equal(rejected.ok,false);
  assert.equal(rejected.save.profile.cash,100);
  const gift=action(memory.save,'ray-stackhouse','gift',1,{confirm:true});
  assert.equal(gift.save.profile.cash,100-SOCIAL_GIFT_COST);
  assert.equal(action(gift.save,'ray-stackhouse','gift',4,{confirm:true}).ok,false);
  assert.equal(JSON.stringify(gift.save.world.relationships),standing);
  assert.deepEqual(gift.save.progress,fresh().progress);
});

test('adult-only peer dating is a mutual choice and dismissing or leaving never punishes friendship',()=>{
  let save=fresh();
  assert.equal(action(save,ADULT_PEER_ID,'ask',1,{playingAdult:true}).ok,false);
  save=diner(save,ADULT_PEER_ID,1);
  save=action(save,ADULT_PEER_ID,'checkin',1).save;
  save=diner(save,ADULT_PEER_ID,2);
  const before=person(save,ADULT_PEER_ID,2);
  assert.ok(before.canAsk);
  assert.equal(action(save,ADULT_PEER_ID,'accept',2,{confirm:true,playingAdult:true}).ok,false);
  assert.equal(action(save,ADULT_PEER_ID,'ask',2,{playingAdult:false}).ok,false);
  assert.equal(action({...save,profile:{...save.profile,age:'17'}},ADULT_PEER_ID,'ask',2,{playingAdult:true}).ok,false);
  assert.equal(action({...save,world:{...save.world,life:{education:{stageId:'middle'}}}},ADULT_PEER_ID,'ask',2,{playingAdult:true}).ok,false);
  assert.equal(action({...save,profile:{...save.profile,familyIds:[ADULT_PEER_ID]}},ADULT_PEER_ID,'ask',2,{playingAdult:true}).ok,false);
  assert.equal(action(save,'ray-stackhouse','ask',2,{playingAdult:true}).ok,false);
  const offered=action(save,ADULT_PEER_ID,'ask',2,{playingAdult:true});
  assert.equal(offered.ok,true);
  assert.equal(person(offered.save,ADULT_PEER_ID).romance,'offered');
  const declined=applyCrewHangout(offered.save,'chemistry',{contactId:ADULT_PEER_ID,kind:'decline'},{free:false,day:2});
  assert.equal(declined.ok,true);
  assert.equal(person(declined.save,ADULT_PEER_ID).romance,'dismissed');
  assert.equal(person(declined.save,ADULT_PEER_ID).friendship,before.friendship);
  assert.equal(person(declined.save,ADULT_PEER_ID).loyalty,before.loyalty);
  assert.equal(action(declined.save,ADULT_PEER_ID,'ask',3,{playingAdult:true}).ok,false);
  const accepted=action(offered.save,ADULT_PEER_ID,'accept',2,{playingAdult:true,confirm:true});
  assert.equal(person(accepted.save,ADULT_PEER_ID).romance,'partner');
  const ended=action(accepted.save,ADULT_PEER_ID,'end',2);
  assert.equal(person(ended.save,ADULT_PEER_ID).friendship,before.friendship);
  assert.equal(ended.save.profile.cash,save.profile.cash);
});

test('Studio duo reward waits for a fresh witnessed take and settles once then survives slots',()=>{
  const id='maya-osei';
  let save=diner(fresh(),id,1);
  save=action(save,id,'checkin',1).save;
  save=dropoff(save,id,2);
  assert.equal(person(save,id,2).duoPending,false);
  save=dropoff(save,id,3,30000);
  assert.equal(person(save,id,3).duoPending,true);
  const wallet=save.profile.cash;
  const file={id:'take-A',recorded:true,durationSeconds:1.5,createdAt:30004,takeCapturedAt:30002};
  assert.equal(saveStudioSession(save,{...file,takeCapturedAt:10000},{day:3}).duoXp,0);
  assert.equal(saveStudioSession(save,{...file,recorded:false},{day:3}).duoXp,0);
  assert.equal(saveStudioSession(save,{...file,durationSeconds:.5},{day:3}).duoXp,0);
  assert.equal(saveStudioSession(save,file,{day:5}).duoXp,0);
  const kept=saveStudioSession(save,file,{day:3});
  assert.equal(kept.duoXp,STUDIO_DUO_XP);
  assert.equal(kept.save.profile.cash,wallet);
  assert.equal(readProducer(kept.save).xp,STUDIO_DUO_XP);
  assert.equal(readStudioSessions(kept.save)[0].takeCapturedAt,undefined);
  assert.equal(saveStudioSession(kept.save,file,{day:3}).duoXp,0);
  const records=new Map();
  const storage={getItem:key=>records.get(key)||null,setItem:(key,value)=>records.set(key,value)};
  assert.ok(writeSave(kept.save,storage).ok);
  const restored=readSaveSlots(storage).saves[0];
  assert.equal(person(restored,id,3).loyalty,2);
  assert.equal(person(restored,id,3).duoPending,false);
  assert.equal(readProducer(restored).xp,STUDIO_DUO_XP);
});

test('Homecoming is a real completed home visit, once per year with no wallet change',()=>{
  let save=fresh();
  save.world.entry.stage='city';
  const visit=(start,day)=>{
    const options={day,hour:14,at:day*400};
    let current=eatFamilyMeal(start,options).save;
    for (const id of ['ray-stackhouse','denise-stackhouse']) current=talkToFamily(current,id,options).save;
    return talkToFamily(current,'nia-stackhouse',options);
  };
  const ordinary=visit(save,364);
  assert.equal(ordinary.homecoming,false);
  assert.equal(person(ordinary.save,'ray-stackhouse').familyBond,0);
  const annual=visit(ordinary.save,365);
  assert.equal(annual.homecoming,true);
  assert.match(annual.line,/Homecoming supper/);
  assert.equal(person(annual.save,'ray-stackhouse').familyBond,1);
  assert.equal(person(annual.save,'denise-stackhouse').familyBond,1);
  assert.equal(annual.save.profile.cash,save.profile.cash);
  const replay=visit(annual.save,365);
  assert.ok(!replay.homecoming);
  assert.equal(person(replay.save,'ray-stackhouse').familyBond,1);
  assert.equal(person(visit(replay.save,730).save,'ray-stackhouse').familyBond,2);
});
