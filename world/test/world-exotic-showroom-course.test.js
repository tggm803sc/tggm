import assert from 'node:assert/strict';
import test from 'node:test';
import {createCareerSave, writeSave, loadSave} from '../src/world/save.js';
import {exoticShowroomAction, SONATA_GT, EXOTIC_SHOWROOM} from '../src/world/exotic-dealership.js';
import {EXOTIC_RIVAL_COURSES, exoticRaceOffers, beginExoticRace, settleExoticRace} from '../src/world/exotic-races.js';
import {startTrial, driveTrial, ROLLING_SPEED} from '../src/world/game/exit78-drive.js';
import {exit78Receipt, EXIT78_TRIAL} from '../src/world/exit78-race.js';
import {DISTRICT_BUILDINGS, DISTRICT_ROADS} from '../src/world/data/district.js';
import {vehicleConfig} from '../src/world/game/vehicle-config.js';

function career() {
  const save=createCareerSave({profile:{id:'showroom',name:'Sonata tester',careerId:'music-producer',cash:75000},
    stage:'chester'}).save;
  save.profile.cash=75000;
  return save;
}

test('Sonata transaction and validated cosmetics survive a normal career save and reload',()=>{
  const before=career();
  const denied=exoticShowroomAction(before,'styleExotic',{id:SONATA_GT,style:{wrap:'stock',neon:'ice-blue',camber:'sport'}});
  assert.equal(denied.ok,false);
  const bought=exoticShowroomAction(before,'buyExotic',{id:SONATA_GT});
  assert.equal(bought.ok,true);
  assert.equal(bought.vehicle.name,'Sonata GT');
  assert.ok(bought.price>0);
  assert.equal(bought.save.profile.cash,before.profile.cash-bought.price);
  assert.equal(exoticShowroomAction(bought.save,'buyExotic',{id:SONATA_GT}).ok,false);
  assert.equal(exoticShowroomAction(before,'buyExotic',{id:SONATA_GT},{missionId:'story'}).ok,false);
  const style={wrap:'midnight-stripe',neon:'hot-violet',camber:'sport'};
  assert.equal(exoticShowroomAction(bought.save,'styleExotic',{id:SONATA_GT,style:{...style,wrap:'invalid'}}).ok,false);
  const styled=exoticShowroomAction(bought.save,'styleExotic',{id:SONATA_GT,style});
  assert.equal(styled.ok,true);
  assert.equal(styled.save.profile.cash,bought.save.profile.cash);
  assert.notEqual(styled.save.world.garage.activeVehicleId,SONATA_GT);
  const records=new Map();
  const storage={getItem:id=>records.get(id)??null,setItem:(id,value)=>records.set(id,value)};
  assert.equal(writeSave(styled.save,storage).ok,true);
  const loaded=loadSave(styled.save.slot,storage);
  assert.equal(loaded.ok,true);
  assert.deepEqual(loaded.save.world.garage.vehicles.find(v=>v.id===SONATA_GT).exoticStyle,style);
  assert.equal(vehicleConfig(SONATA_GT).bodyId,'coupe');
});

test('Uptown showroom is on a pedestrian forecourt outside its own footprint and all roads',()=>{
  const bay=EXOTIC_SHOWROOM;
  const building=DISTRICT_BUILDINGS.find(b=>b.id===bay.id);
  assert.ok(building);
  assert.ok(bay.z<building.z-building.d/2);
  assert.equal(DISTRICT_ROADS.some(road=>Math.abs(bay.x-road.x)<road.w/2&&Math.abs(bay.z-road.z)<road.d/2),false);
});

for(const [key,course] of Object.entries(EXOTIC_RIVAL_COURSES)) {
  test(key+' resolves all authored gates from actual drive frames and keeps the Exit 78 receipt separate',()=>{
    let run=startTrial({rolling:true,nitrous:true,tuned:true,vehicleId:SONATA_GT,course});
    for(let i=0;i<45&&run.car.speed<ROLLING_SPEED.min;i++) run=driveTrial(run,{accelerate:true},1/60);
    run=driveTrial(run,{accelerate:true,flash:true},1/60);
    assert.equal(run.race.rollingStarted,true);
    for(let i=0;i<900&&run.race.phase==='running';i++) run=driveTrial(run,{accelerate:true,boost:i<190},1/60);
    assert.equal(run.race.phase,'finished');
    assert.equal(run.race.gate,course.gates.length);
    assert.equal(exit78Receipt(run.race,EXIT78_TRIAL),null);
    assert.equal(exit78Receipt(run.race,course).event,course.id);
    assert.ok(exoticRaceOffers(career(),key).some(rival=>run.race.seconds<rival.seconds),
      'at least one rival can be beaten by legal simulated hand inputs');
  });
}

test('the Uptown sidewalk interaction opens the real showroom action without moving the player',async()=>{
  const {installDom}=await import('./fixtures/headless-dom.js');
  const {createHeadlessSession}=await import('./fixtures/world-session.js');
  const dom=installDom(),actions=[];
  const save=career();
  save.world.entry.starterGaragePending=false;
  const {session,prompts}=createHeadlessSession({dom,save,callbacks:{onPhone:(action,args)=>actions.push({action,args})}});
  try{
    session.start('free-roam');
    session.debugTeleport(EXOTIC_SHOWROOM.x,EXOTIC_SHOWROOM.z,0);
    session.debugTick(1/60);
    assert.match(prompts.at(-1),/enter Uptown Exotic Showroom/);
    assert.equal(session.tapInteract(),true);
    session.debugTick(1/60);
    assert.deepEqual(actions,[{action:'openExoticShowroom',args:{walkup:true}}]);
    assert.deepEqual(session.debugState.player,{x:EXOTIC_SHOWROOM.x,z:EXOTIC_SHOWROOM.z});
  }finally{session.destroy();dom.restore();}
});

test('a real Sonata pink-slip race adds the rival car once and never transfers the active starter',()=>{
  const owned=exoticShowroomAction(career(),'buyExotic',{id:SONATA_GT}).save;
  owned.world.entry.starterGaragePending=false;
  const route=EXOTIC_RIVAL_COURSES.north;
  const offer=exoticRaceOffers(owned,'north').find(rival=>rival.id==='static-order');
  assert.deepEqual(offer.carStakes.map(stake=>stake.id),[SONATA_GT]);
  const backups=new Map();
  const begun=beginExoticRace(owned,{courseId:'north',rivalId:offer.id,kind:'car',stakeId:SONATA_GT,confirmed:true},{
    storage:{getItem:id=>backups.get(id)??null,setItem:(id,value)=>backups.set(id,value)},id:'actual-sonata-pink',at:2000,
  });
  assert.equal(begun.ok,true);
  let run=startTrial({rolling:true,nitrous:true,vehicleId:begun.ticket.stakeId,course:route});
  for(let i=0;i<45&&run.car.speed<ROLLING_SPEED.min;i++) run=driveTrial(run,{accelerate:true},1/60);
  run=driveTrial(run,{accelerate:true,flash:true},1/60);
  for(let i=0;i<900&&run.race.phase==='running';i++) run=driveTrial(run,{accelerate:true,boost:i<130},1/60);
  const result=settleExoticRace(owned,begun.ticket,run.race,3000);
  assert.equal(result.outcome,'won');
  assert.equal(result.save.world.garage.activeVehicleId,'family-sedan');
  assert.deepEqual(result.save.world.garage.vehicles.map(car=>car.id),['family-sedan',SONATA_GT,offer.vehicle]);
  assert.equal(exoticRaceOffers(result.save,'north').find(rival=>rival.id===offer.id).carStakes.length,0);
});
