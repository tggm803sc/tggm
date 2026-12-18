import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { addSessionTrack as studioTake } from '../src/world/releases.js';
import { SIDE_HUSTLES, sideHustlePrompt, transactSideHustle } from '../src/world/side-hustles.js';
import { createStreetballGame, settleStreetballGame, stepStreetballGame } from '../src/world/streetball.js';
import { talkToFamily } from '../src/world/life/family-visits.js';
import { readNeeds } from '../src/world/life/needs.js';
import { createCypherBattle } from '../src/act2-cypher-battle-state.js';
import { stepVehicle,createVehicleState,VAN_SPEC } from '../src/world/driving.js';
import { chooseLifetimeAspiration, masteryBrakeForce, masteryPerk, masteryPlan, refreshMastery } from '../src/world/life/mastery.js';

const career=()=>skipMovingDay(createCareerSave({profile:{id:'mastery-test',name:'Jordan',careerId:'artist',cash:4200},now:12}).save,13).save;
const look=(save,id)=>masteryPlan(save).skills.find(row=>row.id===id).level;
const take=(save,day)=>studioTake(save,{day,at:100+day,result:{bookedRate:{record:{day},take:{
  beatId:'808',mixId:'clean',percent:64,accuracy:64,grade:'B',quality:2,
}},state:{booking:{day}}}});

test('six verified evidence channels, fresh save stays untouched; no raw calls, timers, outcomes, or unfinished games',()=>{
  const save=career();
  assert.strictEqual(refreshMastery(save),save);
  assert.deepEqual(masteryPlan(save).skills.map(row=>row.level),[0,0,0,0,0,0]);
  const world=save.world;
  Object.assign(world,{sideHustles:{sequence:1,settled:0,completed:{'vip-chauffeur':1}},
    lastCrewHangout:{id:'dante-story/pickup/no',contactId:'dante-story',kind:'pickup'},
    activeFit:{city:{id:'meridian-100m-v1',meters:100,stage:'walking'}},streetball:{games:0,stats:{makes:90}}});
  world.life={...world.life,plazaCypher:{wins:10,lastSerial:0,plays:0}};
  assert.deepEqual(masteryPlan(save).skills.map(row=>row.level),[0,0,0,0,0,0]);
  world.life.plazaCypher={wins:1,lastSerial:1,plays:1};
  world.lastCrewHangout={id:'dante-story/pickup/26',contactId:'dante-story',kind:'pickup'};
  world.activeFit.city.stage='done';
  assert.deepEqual(masteryPlan(save).skills.map(row=>row.level),[1,0,0,0,1,1]);
});

test('booked take deduplicates by actual studio session day; bounded earned polish persists on the next take',()=>{
  const first=take(career(),2);
  assert.ok(first.ok);
  const saved=refreshMastery(first.save);
  assert.equal(look(saved,'beat'),1);
  assert.equal(masteryPerk(saved,'beat'),1);
  assert.equal(take(saved,2).duplicate,true);
  const second=take(saved,3);
  assert.ok(second.ok);
  assert.equal(second.track.masteryLift,1);
  assert.equal(second.track.percent,65);
  assert.deepEqual(second.save.profile,saved.profile);
  assert.strictEqual(refreshMastery(saved),saved);
});

test('distinct completed physical driving routes earn stable marks; starting, returning and repeating one route cannot farm a level',()=>{
  const ctx={onDriverSeat:true,freeRoam:true,vehicleId:'meridian-horizon',speed:0};
  const at=p=>({...ctx,...p});
  let save=career();
  function use(where, expected){
    const context=at(where), offer=sideHustlePrompt(save,context);
    const change=transactSideHustle(save,offer,context);
    assert.ok(change.ok,change.reason);
    assert.equal(change.action,expected);
    save=refreshMastery(change.save);
  }
  const first=SIDE_HUSTLES[0],second=SIDE_HUSTLES[1];
  use(first.pickup,'accept');assert.equal(look(save,'driving'),0);
  use(first.pickup,'return');assert.equal(look(save,'driving'),0);
  use(first.pickup,'accept');use(first.destination,'deliver');assert.equal(look(save,'driving'),1);
  use(first.pickup,'accept');use(first.destination,'deliver');assert.equal(look(save,'driving'),1);
  use(second.pickup,'accept');use(second.destination,'deliver');assert.equal(look(save,'driving'),2);
  const before=createVehicleState({speed:8}), input={throttle:-1};
  const brakeForce=masteryBrakeForce(save,VAN_SPEC.brakeForce,{...input,speed:8,driving:true,free:true});
  assert.ok(stepVehicle(before,input,.1,{...VAN_SPEC,brakeForce}).speed<stepVehicle(before,input,.1,VAN_SPEC).speed);
  assert.equal(masteryBrakeForce(save,VAN_SPEC.brakeForce,{...input,speed:-1,driving:true,free:true}),VAN_SPEC.brakeForce);
  assert.equal(masteryBrakeForce(save,VAN_SPEC.brakeForce,{...input,speed:8,driving:true,free:true,hasJob:true}),VAN_SPEC.brakeForce);

});

test('played basketball earns skill, paid or unplayed results do not mint new mastery currency; free recovery perk is bounded',()=>{
  let save=career();
  const game=createStreetballGame({courtId:'chester',seed:1});
  assert.equal(settleStreetballGame(save,game).ok,false);
  const ended={...game,phase:'finished',result:{won:false,winner:'away',stats:{shots:1,makes:1,steals:1},stamina:.6}};
  save=refreshMastery(settleStreetballGame(save,ended).save);
  assert.equal(look(save,'streetball'),1);assert.equal(look(save,'fitness'),1);
  assert.deepEqual(settleStreetballGame(save,ended).save,save);
  assert.equal(save.profile.cash,4200);
  const normal=createStreetballGame({seed:1});
  const helped=createStreetballGame({seed:1,recoveryBoost:999});
  normal.stamina=helped.stamina=.5;
  const a=stepStreetballGame(normal,{},.1);
  const b=stepStreetballGame(helped,{},.1);
  assert.ok(b.stamina>a.stamina);
  assert.equal(helped.recoveryBoost,.1);
});

test('aspiration switches do not reset permanent ranks, pay money, or re-award lifetime milestones on Continue',()=>{
  const save=career();
  save.world.life={...save.world.life,plazaCypher:{plays:9,lastSerial:9,wins:7}};
  save.world.music={tracks:Array.from({length:6},(_,i)=>({sessionId:'studio-808:d'+(i+1),recordedDay:i+1,recordedAt:100+i,
    coverage:'desk',beatId:'beat',percent:65}))};
  let result=chooseLifetimeAspiration(save,'independent-voice');
  assert.ok(result.ok);
  const earned=masteryPlan(result.save).aspirations.find(row=>row.id==='independent-voice');
  assert.equal(earned.earned,3);
  assert.deepEqual(result.save.profile,save.profile);
  let changed=chooseLifetimeAspiration(result.save,'road-and-court').save;
  changed={...changed,world:{...changed.world,music:{tracks:[]}}};
  const store=new Map(),storage={getItem:key=>store.get(key)??null,setItem:(key,v)=>store.set(key,v)};
  assert.ok(writeSave(changed,storage).ok);
  const continued=loadSave(changed.slot,storage).save;
  assert.equal(masteryPerk(continued,'beat'),2);
  const back=chooseLifetimeAspiration(continued,'independent-voice').save;
  assert.deepEqual(back.world.life.mastery.milestones['independent-voice'],[
    'independent-voice:1','independent-voice:2','independent-voice:3',
  ]);
  assert.strictEqual(refreshMastery(back),back);
});

test('family bonus acts only on a new real conversation and Cypher timing grace is zero-stake and capped',()=>{
  let save=career();
  save.world.life={...save.world.life,family:{checkIn:{day:2,count:1}}};
  save=refreshMastery(save);
  const normal=career();
  const bef=readNeeds(save).social;
  const withBonus=talkToFamily(save,'denise-stackhouse',{day:3,hour:10,at:20}).save;
  const baseline=talkToFamily(normal,'denise-stackhouse',{day:3,hour:10,at:20}).save;
  assert.ok(readNeeds(withBonus).social-bef>readNeeds(baseline).social-readNeeds(normal).social);
  assert.strictEqual(talkToFamily(withBonus,'denise-stackhouse',{day:3,hour:10,at:21}).save,withBonus);
  assert.equal(createCypherBattle({id:'plaza-1123',masteryGrace:400})?.masteryGrace,30);
  assert.equal(createCypherBattle({id:'plaza-1123',masteryGrace:400,stake:5,availableRep:100})?.masteryGrace,undefined);
});
