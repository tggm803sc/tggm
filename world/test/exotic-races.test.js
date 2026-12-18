import assert from 'node:assert/strict';
import test from 'node:test';
import { readRivalBackup } from '../src/world/act2-rival-race.js';
import { beginExoticRace, exoticRaceOffers, EXOTIC_RIVAL_COURSES, settleExoticRace } from '../src/world/exotic-races.js';
import { createCareerSave, readSaveSlots, writeSave } from '../src/world/save.js';

const profile = { id: 'exotic-qa', name: 'Jordan', careerId: 'producer', cash: 2000 };
const owned = (id, fields) => ({ id, name: id, fuel: 100, condition: 100, ...fields });
const storage = () => {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
};
const save = () => {
  const result = createCareerSave({ profile, now: 123 }).save;
  result.world.entry.starterGaragePending = false;
  result.world.garage.vehicles.push(owned('compact-sedan', { paint: '#bb8833', tuning: { ecu: 'touring' } }));
  return result;
};
const dispatch = (original, values = {}, persist = storage()) => beginExoticRace(original, {
  courseId: 'north', rivalId: 'static-order', kind: 'cash', stakeId: 'cash', confirmed: true, ...values,
}, { id: 'test-ticket', at: 5050, storage: persist });
const finish = (courseId = 'north', seconds = 5.7, fields = {}) => {
  const route = EXOTIC_RIVAL_COURSES[courseId];
  return { route: route.id, rollingStarted: true, phase: 'finished', gate: route.gates.length, seconds,
    previous: { x: route.laneX, z: route.gates.at(-1) }, ...fields };
};

test('two separate closed circuits face three original rival teams and show an exact fictional cash stake', () => {
  const original = save();
  const north = exoticRaceOffers(original, 'north');
  const harbor = exoticRaceOffers(original, 'harbor');
  assert.equal(EXOTIC_RIVAL_COURSES.north.heading, 0);
  assert.equal(EXOTIC_RIVAL_COURSES.harbor.heading, Math.PI);
  assert.equal(EXOTIC_RIVAL_COURSES.harbor.scene, 'scene-district');
  assert.equal(EXOTIC_RIVAL_COURSES.harbor.gates.length, 4);
  assert.deepEqual(north.map(({id})=>id),['static-order','vault-syndicate']);
  assert.deepEqual(harbor.map(({id})=>id),['salt-kings','vault-syndicate']);
  assert.equal(north[0].cashStakes[0].name, '$150 in-game cash');
  assert.deepEqual(exoticRaceOffers(original,'__proto__'),[]);
});

test('no effect without explicit confirmation, backed storage, a spare or enough funds', () => {
  const original = save();
  assert.equal(dispatch(original,{ confirmed:false }).ok,false);
  assert.equal(dispatch(original,{ kind:'card', stakeId:'bank' }).ok,false);
  assert.equal(dispatch(original,{ courseId:'open-world-live',confirmed:true }).ok,false);
  assert.equal(dispatch(original,{}, { getItem:()=>null, setItem(){} }).ok,false);
  const noMoney = { ...original, profile: { ...original.profile, cash: 149 } };
  assert.equal(dispatch(noMoney).ok,false);
  const onlyCar = save();
  onlyCar.world.garage.vehicles.pop();
  assert.deepEqual(exoticRaceOffers(onlyCar,'north')[0].carStakes,[]);
  onlyCar.world.garage.vehicles = [owned('compact-sedan'), owned('suv',{ borrowed:true })];
  onlyCar.world.garage.activeVehicleId='suv';
  assert.deepEqual(exoticRaceOffers(onlyCar,'north')[0].carStakes,[],'a borrowed car cannot count as the last owned car');
  const activeMission = { ...original, session: { id:'live-mission' } };
  assert.equal(dispatch(activeMission).ok,false);
  const fresh = save();
  fresh.world.entry.starterGaragePending=true;
  assert.equal(dispatch(fresh).ok,false);
  assert.equal(original.profile.cash,2000);
});

test('only a staked spare is offered; starter, retrieved, parked, mission and borrowed cars stay safe', () => {
  const original = save();
  const garage = original.world.garage;
  garage.vehicles.push(owned('suv',{ borrowed:true }), owned('performance-sedan',{ starter:true }),
    owned('sports-coupe',{ missionLoan:true }), owned('electric-sedan'));
  garage.activeVehicleId='electric-sedan';
  original.world.entry.vehicleId='performance-sedan';
  original.world.position={ vehicle:{ id:'sports-coupe' } };
  assert.deepEqual(exoticRaceOffers(original,'harbor')[0].carStakes,[], 'full garage cannot fit the rival prize');
  garage.vehicles=garage.vehicles.filter(car=>car.id!=='sports-coupe');
  assert.deepEqual(exoticRaceOffers(original,'harbor')[0].carStakes.map(({id})=>id),['compact-sedan']);
  const verified = storage();
  const attempt = dispatch(original,{courseId:'harbor',rivalId:'salt-kings',kind:'car',stakeId:'compact-sedan'},verified);
  assert.equal(attempt.ok,true);
  assert.match(readRivalBackup(original,verified),/test-ticket/);
  assert.equal(attempt.ticket.tuned,true);
  const loss = settleExoticRace(original,attempt.ticket,finish('harbor',12),8080);
  assert.equal(loss.outcome,'lost');
  assert.deepEqual(loss.save.world.garage.vehicles.map(({id})=>id),['family-sedan','suv','performance-sedan','electric-sedan']);
  assert.equal(loss.save.world.garage.activeVehicleId,'electric-sedan');
  assert.equal(loss.save.profile.cash,2000);
  assert.equal(original.world.garage.vehicles.length,5);
});

test('cancel, forged tickets, stale revisions, invalid times, wrong course and impossible gate positions do not pay', () => {
  const original = save();
  const { ticket } = dispatch(original);
  assert.equal(settleExoticRace(original,{...ticket},finish()).ok,false);
  const checks = [
    finish('north',0,{phase:'aborted',gate:0,rollingStarted:false}), finish('harbor'),
    finish('north',.2), finish('north',5,{gate:2}),
    finish('north',5,{previous:{x:25,z:185}}),
    finish('north',5,{previous:{x:7,z:206}}),
    finish('north',5,{phase:'timed-out',gate:2}),
  ];
  for(const race of checks) {
    const reject = settleExoticRace(original,ticket,race);
    assert.equal(reject.ok,false);
    assert.equal(reject.save,original);
  }
  assert.equal(settleExoticRace({...original, revision:3},ticket,finish()).ok,false);
  assert.equal(settleExoticRace({...original, world:{...original.world,day:2}},ticket,finish()).ok,false);
  assert.equal(settleExoticRace(original,ticket,finish()).outcome,'won', 'rejected attempts never consume the real race');
});

test('cash adds a single verified purse, ties transfer nothing, timed-out and post-start forfeits subtract the documented stake', () => {
  const original = save();
  const {ticket} = dispatch(original);
  const won = settleExoticRace(original,ticket,finish(),7777);
  assert.equal(won.cashDelta,300);
  assert.equal(won.save.profile.cash,2300);
  assert.equal(original.profile.cash,2000);
  const persisted = storage();
  assert.ok(writeSave(won.save,persisted).ok);
  const reloaded = readSaveSlots(persisted).saves[0];
  assert.equal(reloaded.profile.cash,2300);
  assert.equal(settleExoticRace(reloaded,ticket,finish()).already,true);
  assert.equal(settleExoticRace(original,ticket,finish()).ok,false,'the old in-memory save cannot pay twice');
  assert.equal(exoticRaceOffers(reloaded,'north')[0].cashStakes.length,0);
  reloaded.world.day+=1;
  assert.equal(exoticRaceOffers(reloaded,'north')[0].cashStakes.length,1);

  const exact = exoticRaceOffers(original,'north')[0].seconds;
  const tied = settleExoticRace(original,dispatch(original).ticket,finish('north',exact));
  assert.equal(tied.outcome,'tied');
  assert.equal(tied.save.profile.cash,2000);
  const timeout = settleExoticRace(original,dispatch(original).ticket,finish('north',48,{phase:'timed-out',gate:2}));
  assert.equal(timeout.outcome,'lost');
  assert.equal(timeout.save.profile.cash,1850);
  const abort = settleExoticRace(original,dispatch(original).ticket,finish('north',1,{phase:'aborted',gate:0}));
  assert.equal(abort.outcome,'lost');
  assert.equal(abort.save.profile.cash,1850);
});

test('pink-slip victory adds the rival car without taking the spare or transferring the active vehicle', () => {
  const original = save();
  const {ticket} = dispatch(original,{kind:'car',stakeId:'compact-sedan'});
  const result = settleExoticRace(original,ticket,finish());
  assert.equal(result.outcome,'won');
  const garage = result.save.world.garage;
  assert.deepEqual(garage.vehicles.map(({id})=>id),['family-sedan','compact-sedan','sports-coupe']);
  assert.equal(garage.activeVehicleId,'family-sedan');
  assert.equal(result.save.profile.cash,2000);
  result.save.world.garage.vehicles=garage.vehicles.filter(({id})=>id!=='sports-coupe');
  assert.deepEqual(exoticRaceOffers(result.save,'north')[0].carStakes,[],'selling the prize does not make it farmable');
});
