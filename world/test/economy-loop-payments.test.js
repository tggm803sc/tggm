import test, { after } from 'node:test';
import { installDom } from './fixtures/headless-dom.js';
const restoreDom = installDom();
after(restoreDom);
import assert from 'node:assert/strict';
import { applyMissionResult, createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { missionById } from '../src/world/data/story.js';
import { activeVehicleId, applyRefuel, applyRepair, GARAGE_RIMS, installGarageRim } from '../src/world/garage.js';
import { beginMeteredFuel, advanceMeteredFuel, settleMeteredFuel } from '../src/world/garage-metered-fuel.js';
import { applyVehicleRim, buildVehicle } from '../src/world/game/vehicle-factory.js';
import { buyChesterGrocery, eatHomeGrocery, readChesterFridge, readChesterGroceries } from '../src/world/life/chester-market.js';
import { changeRoom, emptyRoom, catalogFurniture, footprint } from '../src/world/life/furniture-room.js';
import { SPECTRUM_ROUTER } from '../src/world/life/tgg-build-catalog.js';
import { bookStudioRoom } from '../src/world/studio-booking.js';
import { createStreetballGame, reserveStreetballStake, settleStreetballGame, STREETBALL_ENTRY_CASH } from '../src/world/streetball.js';
import { createRushDrivingCombo, drivingComboCash } from '../src/world/rush-driving-combo.js';
import { recordRushFare, startRush } from '../src/world/city-rush.js';

import { availableBuiltObjectUse, builtObjectActionLabel, useBuiltObject } from '../src/world/game/tgg-built-object-use.js';
import { collectKeys, signLease } from '../src/world/life/apartments.js';

const initial = cash => {
  const s=createCareerSave({ profile:{id:'wallet',name:'Jordan',careerId:'artist'},now:1 }).save;
  return { ...s,profile:{ ...s.profile,cash },
    world:{ ...s.world,garage:{ activeVehicleId:'family-sedan',
      vehicles:[{ id:'family-sedan',name:'Meridian Horizon',fuel:75,condition:90 }] } } };
};
function roundtrip(save) {
  const map=new Map(), storage={ setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k) };
  assert.ok(writeSave(save,storage).ok);
  return loadSave(save.slot,storage).save;
}
function outcome(game, winner) {
  const score=winner==='home'?{home:7,away:4}:winner==='away'?{home:4,away:7}:{home:7,away:7};
  return { ...game, phase:'finished',score,result:{winner,won:winner==='home',score,
    stats:{shots:3,makes:2},stamina:.7} };
}
test('Gate 9 and 3v3 earnings travel through one wallet into groceries, fuel, Studio and Fiber',()=>{
  const base=initial(30), mission=missionById('m1-01-deadline-gate-9');
  const earned=applyMissionResult(base,{missionId:mission.id,rewards:mission.rewards});
  assert.equal(earned.save.profile.cash,1230);
  assert.equal(applyMissionResult(earned.save,{missionId:mission.id,rewards:mission.rewards}).granted.cash,0);
  const game=createStreetballGame({mode:'3v3',id:'game-1'});
  const booked=reserveStreetballStake(earned.save,game);
  assert.equal(booked.cost,STREETBALL_ENTRY_CASH);
  assert.equal(reserveStreetballStake(booked.save,game).cost,0);
  const result=settleStreetballGame(roundtrip(booked.save),outcome(game,'home'));
  assert.equal(result.cashPayout,50);
  assert.equal(result.save.profile.cash,1255);
  assert.equal(settleStreetballGame(roundtrip(result.save),outcome(game,'home')).already,true);
  const groceries=buyChesterGrocery(result.save,'market-grocery-bag',{hour:12});
  assert.equal(groceries.save.profile.cash,1233);
  const fuel=applyRefuel(groceries.save,activeVehicleId(groceries.save));
  assert.equal(fuel.save.profile.cash,1133);
  const studio=bookStudioRoom(fuel.save,{optionId:'studio-two-hours',day:1,hour:22,at:200});
  assert.equal(studio.save.profile.cash,953);
  const router=changeRoom(studio.save,{...emptyRoom('808'),items:[
    {id:'the-router',catalogId:SPECTRUM_ROUTER,x:5,z:-3.5,rotation:0},
  ]},{unit:'808'});
  assert.ok(router.ok,router.reason);
  assert.equal(router.save.profile.cash,953-catalogFurniture(SPECTRUM_ROUTER).price);
  const repair=applyRepair(router.save,'family-sedan');
  assert.equal(repair.save.profile.cash,router.save.profile.cash-60);
  assert.equal(roundtrip(repair.save).profile.cash,repair.save.profile.cash);
});
test('purchased groceries can stock a real placed fridge, survive Continue, and feed Apartment 2B without a second charge',()=>{
  const lease=signLease(initial(2200),{unitId:'2b',day:1,at:2});
  assert.ok(lease.ok);
  const save=collectKeys(lease.save,3).save;
  const fridge={id:'kitchen-fridge',catalogId:'tgg-compact-fridge',x:13.25,z:6.5,rotation:0};
  const bought=changeRoom(save,{...emptyRoom('2b'),items:[fridge]});
  assert.ok(bought.ok,bought.reason);
  const selected=availableBuiltObjectUse(bought.room,{x:13.25,z:7.2,y:0},[footprint(fridge)]);
  assert.ok(selected,'an ordinary walk-up can reach the fridge');
  const groceries=buyChesterGrocery(bought.save,'market-grocery-bag',{hour:12,at:4});
  assert.equal(builtObjectActionLabel(groceries.save,selected),'Restock the fridge');
  const restocked=useBuiltObject(groceries.save,selected,{at:5});
  assert.ok(restocked.ok);
  const reloaded=roundtrip(restocked.save);
  assert.equal(reloaded.profile.cash,groceries.save.profile.cash);
  assert.deepEqual(readChesterGroceries(reloaded),[]);
  assert.equal(readChesterFridge(reloaded,'2b')[0].count,1);
  assert.deepEqual(readChesterFridge(reloaded,'family-living'),[]);
  assert.equal(builtObjectActionLabel(reloaded,selected),'Take groceries from the fridge');
  const fetched=useBuiltObject(reloaded,selected,{at:6});
  assert.equal(readChesterGroceries(fetched.save)[0].count,1);
  assert.deepEqual(readChesterFridge(fetched.save,'2b'),[]);
  const eaten=eatHomeGrocery(reloaded,'2b','market-grocery-bag',{at:7});
  assert.ok(eaten.ok,eaten.reason);
  assert.equal(eaten.save.profile.cash,reloaded.profile.cash);
  assert.deepEqual(readChesterFridge(eaten.save,'2b'),[]);
  assert.equal(eatHomeGrocery(eaten.save,'2b','market-grocery-bag').ok,false);
  assert.equal(eatHomeGrocery(eaten.save,'2b','__proto__').ok,false);
});
test('metered pump uses the same wallet and cannot charge a replayed fill',()=>{
  const base=initial(45), id=activeVehicleId(base);
  const started=beginMeteredFuel(base,id);
  assert.ok(started.ok);
  assert.equal(settleMeteredFuel(base,started.session).ok,false,'before any dispensing, cancel is free');
  let progress=started.session;
  for(let n=0;n<12;n++) progress=advanceMeteredFuel(progress,.1);
  assert.ok(progress.gallons>2&&progress.gallons<3);
  assert.equal(base.profile.cash,45);
  const paid=settleMeteredFuel(roundtrip(base),progress,20);
  assert.ok(paid.ok);
  assert.equal(paid.save.profile.cash,45-progress.cost);
  assert.equal(paid.fuel,88.2);
  assert.equal(settleMeteredFuel(roundtrip(paid.save),progress).ok,false);
  assert.equal(settleMeteredFuel({...base,profile:{...base.profile,cash:0}},progress).ok,false);
  const refill=beginMeteredFuel(initial(5),id);
  let limited=refill.session;
  for(let n=0;n<40;n++) limited=advanceMeteredFuel(limited,.1);
  assert.equal(limited.status,'wallet-limit');
  assert.equal(settleMeteredFuel(initial(5),limited).save.profile.cash,0);
  const full=applyRefuel(initial(500),id);
  assert.equal(beginMeteredFuel(full.save,id).ok,false);
});
test('paid court loss, draw, abandoned entry, insufficient funds and free pickup stay independent',()=>{
  let save=initial(40);
  const old=createStreetballGame({mode:'3v3',id:'old'});
  const booked=reserveStreetballStake(save,old);
  assert.equal(booked.save.profile.cash,15);
  assert.equal(reserveStreetballStake(initial(10),old).ok,false);
  const free=createStreetballGame({mode:'3v3',id:'free'});
  assert.equal(settleStreetballGame(booked.save,outcome(free,'home')).cashPayout,0);
  assert.equal(settleStreetballGame(booked.save,outcome(old,'away')).save.profile.cash,15);
  assert.equal(settleStreetballGame(booked.save,outcome(old,null)).save.profile.cash,40);
  save=initial(100);
  const newer=createStreetballGame({mode:'3v3',id:'newer'});
  const abandoned=reserveStreetballStake(save,old).save;
  const switched=reserveStreetballStake(abandoned,newer).save;
  assert.equal(settleStreetballGame(roundtrip(switched),outcome(old,'home')).cashPayout,0);
});
test('cosmetic rims charge once and tint only the owned vehicle’s rim material',()=>{
  const save=initial(700), id=activeVehicleId(save);
  assert.equal(installGarageRim(initial(100),id,'bronze').ok,false);
  assert.equal(installGarageRim(save,'unknown','bronze').ok,false);
  const bronze=installGarageRim(save,id,'bronze');
  const next=installGarageRim(roundtrip(bronze.save),id,'graphite');
  const equip=installGarageRim(next.save,id,'bronze');
  assert.equal(equip.cost,0);
  assert.equal(equip.save.profile.cash,700-195-145);
  assert.equal(installGarageRim(equip.save,id,'bronze').cost,0);
  for (const type of ['family-sedan','sports-coupe','suv','pickup','cargo-van','motorcycle']) {
    const car=buildVehicle(type);
    const trim=car.userData.chrome.color.getHex();
    assert.ok(applyVehicleRim(car,equip.save.world.garage.vehicles[0].rim),type);
    assert.equal('#'+car.userData.rimMaterial.color.getHexString(),GARAGE_RIMS[1].color);
    assert.equal(car.userData.chrome.color.getHex(),trim);
  }
});
test('Rush qualifies a close pass plus a completed brake turn and banks after a clean fare only',()=>{
  const combo=createRushDrivingCombo();
  const traffic=[{tag:'neighbor',minX:1.8,maxX:3.8,minZ:0,maxZ:4}];
  const pose=(z,heading=0)=>({x:0,z,heading,speed:12});
  function feed(before,after,options={}){combo.update({rideId:'ride-a',before,after,delta:.1,footprint:{radius:.95,halfLength:1.3},...options});}
  let last=pose(-7);
  for(let z=-6;z<=9;z++) { const next=pose(z);feed(last,next,{traffic});last=next; }
  assert.equal(combo.summary('ride-a').nearMisses,1);
  for(let n=1;n<=4;n++) {const next=pose(9+n*.8,n*.06);feed(last,next,{brake:true,steer:.9});last=next;}
  feed(last,pose(13,.24));
  const evidence=combo.summary('ride-a');
  assert.deepEqual(evidence,{nearMisses:1,drifts:1,bestChain:2,contact:false});
  assert.equal(combo.summary('other').bestChain,0);
  assert.equal(drivingComboCash(evidence,{onTime:true,collisions:0}),12);
  assert.equal(drivingComboCash(evidence,{onTime:true,collisions:1}),0);
  const active=startRush(initial(1000),{at:5}).save;
  const paid=recordRushFare(active,{elapsedSeconds:30,estimateSeconds:100,drivingCombo:evidence});
  assert.equal(paid.comboCash,12);
  assert.equal(paid.save.profile.cash,1012);
  feed(pose(13,.24),pose(14,.24),{impact:.5});
  assert.equal(drivingComboCash(combo.summary('ride-a'),{onTime:true}),0);
  assert.equal(recordRushFare(active,{elapsedSeconds:150,estimateSeconds:100,drivingCombo:evidence}).comboCash,0);
});

test('Rush counts distinct traffic, never the same actor twice or split frames across district reloads',()=>{
  const combo=createRushDrivingCombo();
  const pose=z=>({x:0,z,heading:0,speed:12});
  function pass(tag, group) {
    let last=pose(-7);
    const traffic=[{tag,minX:1.8,maxX:3.8,minZ:0,maxZ:4}];
    for(let z=-6;z<=9;z++) {
      const next=pose(z);
      combo.update({rideId:'active',before:last,after:next,delta:.1,traffic,
        trafficGroup:group,footprint:{radius:.95,halfLength:1.3}});
      last=next;
    }
  }
  pass('corridor:0','north');
  pass('corridor:0','north');
  assert.equal(combo.summary('active').nearMisses,1);
  pass('corridor:1','north');
  pass('corridor:0','south');
  assert.equal(combo.summary('active').nearMisses,3);
  assert.equal(combo.summary('active').bestChain,3);
  combo.update({rideId:'new'});
  assert.equal(combo.summary('active').nearMisses,0);
});
