import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCrewHangout, crewHangoutView, CREW_HANGOUT_CONTACTS, readCrewHangout } from '../src/world/crew-hangouts.js';
import { contactRecords, logCall, readPhone } from '../src/world/phone.js';
import { createStreetballGame, settleStreetballGame, stepStreetballGame } from '../src/world/streetball.js';

function fresh(){
  return { profile:{cash:123},progress:{missionsCompleted:['sentinel']},world:{phone:{calls:[]},other:{unchanged:true}} };
}
function start(kind,contactId='maya-osei'){
  const phone=logCall(fresh(),contactId,123).save;
  return applyCrewHangout(phone,'plan',{kind,contactId},{free:true}).save;
}

test('each crew member is callable and can book one of three hangouts in free roam',()=>{
  const contacts=contactRecords(fresh());
  for(const contactId of Object.keys(CREW_HANGOUT_CONTACTS)){
    assert.ok(contacts.some(c=>c.id===contactId));
    for(const kind of ['diner','pickup','studio']){
      const input=fresh();
      assert.equal(applyCrewHangout(input,'plan',{contactId,kind},{free:true}).ok,false);
      const called=logCall(input,contactId,123).save;
      assert.equal(crewHangoutView(called).connected,contactId);
      assert.equal(readPhone(called).calls.length,1);
      assert.equal(applyCrewHangout(called,'plan',{contactId,kind},{free:false}).ok,false);
      const booked=applyCrewHangout(called,'plan',{contactId,kind},{free:true});
      assert.ok(booked.ok);
      assert.equal(readCrewHangout(booked.save).stage,'planned');
      assert.strictEqual(called.profile,booked.save.profile);
      assert.strictEqual(called.progress,booked.save.progress);
      assert.equal(applyCrewHangout(booked.save,'plan',{contactId,kind},{free:true}).ok,false);
      assert.equal(readCrewHangout(applyCrewHangout(booked.save,'cancel').save),null);
    }
  }
});

test('diner greeting and actual seated hangout are one-shot and do not buy lunch',()=>{
  let save=start('diner');
  const {id}=readCrewHangout(save);
  const scene='scene-venue-meridian-diner';
  assert.equal(applyCrewHangout(save,'meet',{id},{free:true,onFoot:true,scene,gap:18}).ok,false);
  save=applyCrewHangout(save,'meet',{id},{free:true,onFoot:true,scene,gap:1}).save;
  assert.equal(readCrewHangout(save).stage,'met');
  assert.equal(applyCrewHangout(save,'dinerDone',{id},{free:true,scene,gap:1,diningSeat:false}).ok,false);
  const finish=applyCrewHangout(save,'dinerDone',{id},{free:true,scene,gap:1,diningSeat:true});
  assert.ok(finish.ok);
  assert.equal(finish.save.profile.cash,123);
  assert.deepEqual(finish.save.progress,fresh().progress);
  assert.equal(readCrewHangout(finish.save),null);
  assert.equal(applyCrewHangout(finish.save,'dinerDone',{id},{free:true,scene,gap:1,diningSeat:true}).ok,false);
  assert.equal(applyCrewHangout(finish.save,'plan',{contactId:'maya-osei',kind:'diner'},{free:true}).ok,false);
});

test('free 3v3 uses crew AI teammate on the real court; only a played match finishes the plan',()=>{
  const save=start('pickup','dante-story'), {id,contactId}=readCrewHangout(save);
  const crewGuest={id,contactId,name:'Dante'};
  const original=createStreetballGame({courtId:'west-end',mode:'3v3',seed:7});
  assert.ok(original.teams.home.includes('home-1'));
  let game=createStreetballGame({courtId:'west-end',mode:'3v3',seed:7,crewGuest});
  assert.ok(game.teams.home.includes(contactId));
  assert.equal(game.actors.find(a=>a.id===contactId)?.team,'home');
  assert.equal(applyCrewHangout(save,'pickupDone',{id,game},{free:true}).ok,false);
  game=stepStreetballGame(game,{pass:true},.05);
  assert.equal(game.crewGuest.id,id);
  const noPlay={...game,phase:'finished',result:{stats:{}}};
  assert.equal(applyCrewHangout(save,'pickupDone',{id,game:noPlay},{free:true}).ok,false);
  const played={...game,phase:'finished',result:{stats:{passes:1},winner:'home',won:true}};
  const wrongGuest={...played,crewGuest:{...crewGuest,contactId:'maya-osei'}};
  const wrongMatch={...played,crewGuest:undefined};
  const wrongPlan={...played,crewGuest:{...crewGuest,id:'older-plan'}};
  for(const ordinary of [wrongGuest,wrongMatch,wrongPlan]){
    assert.equal(applyCrewHangout(save,'pickupDone',{id,game:ordinary},{free:true}).ok,false);
    assert.equal(readCrewHangout(save)?.id,id);
    assert.equal(save.profile.cash,123);
  }
  const settled=settleStreetballGame(save,played);
  assert.ok(settled.ok);
  assert.equal(settled.save.profile.cash,123);
  const final=applyCrewHangout(settled.save,'pickupDone',{id,game:played},{free:true});
  assert.ok(final.ok);
  assert.equal(final.save.profile.cash,123);
  assert.equal(readCrewHangout(final.save),null);
});

test('Studio 808 ride uses stopped car and real passenger seat; state survives reload',()=>{
  const save=start('studio','denise-stackhouse'),{id}=readCrewHangout(save);
  const ctx={free:true,scene:'scene-district',gap:10,driver:true,vehicleId:'sedan',seatId:'passenger',stopped:true};
  assert.equal(applyCrewHangout(save,'board',{id},{...ctx,seatId:'driver'}).ok,false);
  assert.equal(applyCrewHangout(save,'board',{id},{...ctx,stopped:false}).ok,false);
  assert.equal(applyCrewHangout(save,'board',{id},{...ctx,scene:'scene-corridor'}).ok,false);
  const boarded=applyCrewHangout(save,'board',{id},ctx);
  assert.ok(boarded.ok);
  const reloaded=JSON.parse(JSON.stringify(boarded.save));
  assert.equal(readCrewHangout(reloaded).stage,'riding');
  assert.equal(applyCrewHangout(reloaded,'dropoff',{id},{...ctx,vehicleId:'van'}).ok,false);
  assert.equal(applyCrewHangout(reloaded,'dropoff',{id},{...ctx,gap:20}).ok,false);
  const finished=applyCrewHangout(reloaded,'dropoff',{id},ctx);
  assert.ok(finished.ok);
  assert.equal(finished.save.profile.cash,123);
  assert.equal(readCrewHangout(finished.save),null);
});
