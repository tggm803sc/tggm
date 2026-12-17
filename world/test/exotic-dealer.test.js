import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { beginRivalRace, rivalRaceOffers, settleRivalRace } from '../src/world/act2-rival-race.js';
import { dealershipAction } from '../src/world/dealer-actions.js';
import { EXOTIC_DEALER_ID, applyExoticDealer, exoticDealerView, exoticDrivingTune, exoticTitleVault } from '../src/world/exotic-dealer.js';
import { paintVehicle } from '../src/world/garage.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { applyVehicleWrap } from '../src/world/game/vehicle-finish.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { EXIT78_TRIAL } from '../src/world/exit78-race.js';
import { stepVehicle } from '../src/world/driving.js';
import { DISTRICT_BUILDINGS, DISTRICT_ROADS } from '../src/world/data/district.js';
import { EXOTIC_SHOWROOM, buildExoticShowroom } from '../src/world/game/exotic-showroom.js';

const dom = installDom();
after(() => dom.restore());

const career = (cash = 150000) => createCareerSave({ profile: { id:'driver', name:'Jordan', careerId:'producer', cash } }).save;
const mem = () => {
  const values = new Map();
  return { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v) };
};
const act = (save, kind, extra = {}, context = {}) => applyExoticDealer(save,
  { id:'aster-r', kind, confirmed:true, ...extra }, { at:139, ...context });

test('premium stock requires a local showroom and charges once per title', () => {
  const save = career();
  const oldGarage = structuredClone(save.world.garage);
  const showroom = exoticDealerView(save);
  assert.deepEqual(showroom.stock.map(item => item.id), ['aster-r','veyra-x']);
  assert.ok(showroom.stock[1].speedKmh > showroom.stock[0].speedKmh);
  assert.equal(vehicleConfig('aster-r').dealership, EXOTIC_DEALER_ID);
  assert.equal(dealershipAction(save,'buyVehicle','aster-r').ok, false, 'ordinary dealer cannot bypass the station');
  assert.equal(act(save, 'buy', { confirmed:false }).save,save);
  assert.equal(act(save, 'buy', {}, { missionId:'chapter-1' }).ok,false);
  assert.equal(act(career(47999),'buy').ok,false);
  const bought = act(save,'buy');
  assert.equal(bought.ok,true);
  assert.equal(bought.save.profile.cash,102000);
  assert.deepEqual(save.world.garage,oldGarage,'purchase must not mutate input');
  assert.equal(bought.save.world.garage.activeVehicleId,oldGarage.activeVehicleId);
  assert.equal(act(bought.save,'buy').save,bought.save,'repeat spends nothing');
  assert.deepEqual(exoticTitleVault(bought.save).held.map(item => item.id), ['aster-r']);
});

test('wrap and drift purchases are idempotent, durable and scoped to the owned title', () => {
  const original = act(career(), 'buy').save;
  assert.equal(act(original,'wrap',{ id:'veyra-x',wrap:{finish:'matte',color:'#123456'} }).ok,false);
  assert.equal(act(original,'wrap',{ wrap:{finish:'matte',color:'#foo'} }).ok,false);
  const wrapped = act(original,'wrap',{wrap:{finish:'matte',color:'#1BADB0'}});
  assert.equal(wrapped.price,560);
  assert.equal(wrapped.save.world.garage.vehicles.find(x=>x.id==='aster-r').paint,'#1badb0');
  assert.equal(act(wrapped.save,'wrap',{wrap:{finish:'matte',color:'#1badb0'}}).save,wrapped.save);
  const tuned = act(wrapped.save,'tune',{tune:'tandem'});
  assert.equal(tuned.price,860);
  assert.equal(act(tuned.save,'tune',{tune:'tandem'}).save,tuned.save);
  const reset = act(tuned.save,'tune',{tune:'street'});
  assert.equal(reset.price,0);
  const reselect = act(reset.save,'tune',{tune:'tandem'});
  assert.equal(reselect.price,0,'an unlocked tune never bills again');
  const storage = mem();
  assert.equal(writeSave(reselect.save,storage).ok,true);
  const loaded = loadSave(reselect.save.slot,storage).save;
  const item = exoticDealerView(loaded).cars[0];
  assert.deepEqual([item.finish,item.paint,item.drift],['matte','#1badb0','tandem']);
  assert.equal(paintVehicle(loaded,'aster-r','bone').save.world.garage.vehicles.find(x=>x.id==='aster-r').wrap, undefined);
});

test('a purchased, wrapped spare car can stake a title through the existing Midnight Ladder', () => {
  const bought = act(career(), 'buy').save;
  const save = act(bought,'wrap',{wrap:{finish:'metallic',color:'#1badb0'}}).save;
  assert.equal(rivalRaceOffers(save).find(item=>item.id==='relay').carStakes[0].id,'aster-r');
  const started = beginRivalRace(save,{ rivalId:'relay',kind:'car',stakeId:'aster-r',confirmed:true },{storage:mem(),id:'studio-title-proof',at:15});
  assert.equal(started.ok,true);
  const result = settleRivalRace(save,started.ticket,{ route:EXIT78_TRIAL.id,rollingStarted:true,phase:'finished',seconds:4,gate:EXIT78_TRIAL.gates.length });
  assert.equal(result.outcome,'won');
  const vault = exoticTitleVault(result.save);
  assert.deepEqual(vault.held.map(item=>item.id),['aster-r','muscle-car']);
  assert.equal(vault.held[1].source,'Midnight Ladder pink slip');
  assert.equal(vault.recent[0].outcome,'won');
  assert.equal(vault.recent[0].title,'Relay’s Gold Rumble');
  assert.equal(exoticTitleVault(settleRivalRace(result.save,started.ticket,{}).save).recent.length,1);
});

test('wrap finishes genuinely change the paint material and restore factory response', () => {
  const aster = buildVehicle('aster-r');
  const veyra = buildVehicle('veyra-x');
  assert.notEqual(aster.scale.x,veyra.scale.x);
  assert.ok(aster.getObjectByName('aster-airfoil'));
  assert.ok(veyra.getObjectByName('veyra-ducktail'));
  const body = aster.userData.paint;
  const factory = [body.metalness,body.roughness,body.clearcoat];
  applyVehicleWrap(body,'metallic');
  const metallic = [body.metalness,body.roughness,body.clearcoat];
  applyVehicleWrap(body,'matte');
  assert.ok(body.roughness > metallic[1] && body.metalness < metallic[0]);
  assert.notEqual(veyra.userData.paint.roughness,body.roughness);
  applyVehicleWrap(body,null);
  assert.deepEqual([body.metalness,body.roughness,body.clearcoat],factory);
});

test('the fitted setup rotates a real gameplay vehicle without raising its speed or duplicating normal steering', () => {
  const original = vehicleConfig('aster-r').tuning;
  const tune = exoticDrivingTune(original,{id:'aster-r',tuning:{drift:'tandem'}});
  const state = {x:0,z:0,speed:12,heading:0,steer:0.2,distance:0};
  const input = { throttle:0.2, steer:1, brake:1, handbrake:true };
  assert.ok(stepVehicle(state,input,0.05,tune).heading > stepVehicle(state,input,0.05,original).heading);
  assert.equal(tune.maxSpeed,original.maxSpeed);
  assert.equal(exoticDrivingTune(original, {id:'family-sedan',tuning:{drift:'tandem'}}),original);
});

test('the paved approach and marked interaction remain outside buildings, road traffic and display colliders', () => {
  const colliders=[],map={markers:[]};
  const group = buildExoticShowroom(new THREE.Group(),{colliders,map});
  assert.equal(group.name,'uptown-exotics-showroom');
  assert.ok(group.getObjectByName('exotics-wordmark'));
  for (let z = -116; z <= -108; z++) {
    const x = EXOTIC_SHOWROOM.x;
    const contains = rect => x >= rect.x-rect.w/2 && x <= rect.x+rect.w/2 && z >= rect.z-rect.d/2 && z <= rect.z+rect.d/2;
    assert.ok(!DISTRICT_BUILDINGS.some(contains),'building-free approach');
    assert.ok(!DISTRICT_ROADS.some(contains),'no live traffic at the counter');
    assert.ok(!colliders.some(rect => x > rect.minX && x < rect.maxX && z > rect.minZ && z < rect.maxZ));
  }
  assert.equal(map.markers[0].id,'uptown-exotics');
});
