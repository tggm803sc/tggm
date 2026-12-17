import test from 'node:test';
import assert from 'node:assert/strict';
import { startAirportHustle, arrivePickup, completeActiveRide, readRide, bookPassengerRide } from '../src/world/tgg-ride.js';
import { AIRPORT_HUSTLE_STOPS, TRANSPORT_STOPS } from '../src/world/transport-data.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave, defaultStorage, loadSave, writeSave } from '../src/world/save.js';
import { realisticLightingExposure } from '../src/world/game/engine.js';

test('Meridian pilot reuses a real paid fare, preserves Continue state and cannot pay twice', () => {
  const storage=defaultStorage();
  const real=createCareerSave({ profile:{ id:'slice1', name:'Slice QA', careerId:'producer', cash:100 }, now:10 }).save;
  const save={ ...real, world:{ ...real.world, life:{ apartment:{ unit:'2B', rentPaid:true } } },
    settings:{ ...real.settings, realisticLighting:true } };
  assert.equal(startAirportHustle(save,{ at:100 }).ok,false);
  const started = startAirportHustle(save,{ ready:true, at:100 });
  assert.equal(started.ok,true);
  assert.equal(started.active.request.fromId,'airport-vip-curb');
  assert.equal(started.active.route.toId,'airport-vip-drop');
  assert.equal(completeActiveRide(started.save,{at:200}).ok,false);
  assert.equal(startAirportHustle(started.save,{ready:true,at:200}).ok,false);
  const aboard=arrivePickup(started.save,{at:1000});
  assert.equal(writeSave(aboard.save,storage).ok,true);
  const restored=loadSave('slot-1',storage).save;
  assert.deepEqual(restored.world.life,save.world.life);
  assert.deepEqual(restored.world.phone,save.world.phone);
  assert.equal(restored.settings.realisticLighting,true);
  assert.equal(readRide(restored).active.phase,'dropoff');
  const paid=completeActiveRide(restored,{at:12000});
  assert.equal(paid.ok,true);
  assert.equal(readRide(paid.save).lastRide.airportHustle,true);
  assert.ok(paid.save.profile.cash>100);
  assert.equal(completeActiveRide(paid.save,{at:13000}).ok,false);
  assert.equal(TRANSPORT_STOPS.some(s=>Object.hasOwn(AIRPORT_HUSTLE_STOPS,s.id)), false);
  assert.equal(bookPassengerRide(save,{fromId:'airport-vip-curb',toId:'airport-vip-drop'}).ok,false);
});

test('desktop exposure is opt-in; constrained renderers keep exact baseline',()=>{
  assert.equal(realisticLightingExposure(1.2),1.2);
  assert.equal(realisticLightingExposure(1.2,{optedIn:true,constrained:true}),1.2);
  assert.equal(realisticLightingExposure(1.2,{optedIn:true,renderer:'ANGLE (NVIDIA GeForce RTX 4060)'}),1.2*.94);
  assert.equal(realisticLightingExposure(1.2,{optedIn:true,renderer:'ANGLE (Google SwiftShader)'}),1.2);
});

test('actual session and phone show the Meridian fare, route, restored passenger and exactly one payout', () => {
  const dom = installDom();
  const sessions=[];
  const profile = { id:'slice1-session', name:'Slice QA', careerId:'producer', cash:100 };
  const initial=createCareerSave({profile,now:10}).save;
  const storage=defaultStorage();
  let current={...initial,world:{...initial.world,entry:{...initial.world.entry,starterGaragePending:false}}};
  let phone;
  const stage=(scene) => {
    const {session,hud}=createHeadlessSession({dom,save:current,callbacks:{onPhone(action,payload){
      const result=action==='rideArrive'?arrivePickup(current,{at:1000}):
        action==='rideComplete'?completeActiveRide(current,{...payload,at:12000}):null;
      if (!result?.ok) return null;
      current=result.save;
      return current;
    }}});
    sessions.push(session);
    hud.setPhoneData=(data)=>{phone=data;};
    session.start('free-roam');
    session.enterScene(scene);
    return session;
  };
  const tick=(session,frames)=>{for(let i=0;i<frames;i++)session.debugTick(1/60);};
  try {
    const apartment=stage('scene-apartments');
    apartment.syncPhone();
    assert.equal(phone.ride.airportHustleReady,false);
    apartment.destroy();
    sessions.pop();
    const session=stage('scene-airport');
    assert.equal(session.canStartAirportHustle(),false);
    session.getInVehicle();
    tick(session,70);
    assert.equal(session.canStartAirportHustle(),true);
    session.syncPhone();
    assert.equal(phone.ride.airportHustleReady,true);
    const started=startAirportHustle(current,{ready:session.canStartAirportHustle(),at:100});
    current=started.save;
    session.syncSave(current);
    session.syncPhone();
    assert.match(phone.ride.driver.active.request.passengerLabel,/festival promoter/i);
    assert.equal(phone.ride.driver.active.phase,'pickup');
    assert.equal(session.navigateTo('airport-hustle:airport-vip-drop'),false);
    assert.equal(session.navigateTo('airport-hustle:airport-vip-curb'),true);
    assert.equal(phone.map.nav.id,'airport-hustle:airport-vip-curb');
    session.debugSetVan(4,-26.5,Math.PI);
    tick(session,120);
    assert.equal(readRide(current).active.phase,'dropoff');
    assert.equal(session.debugRidePassenger().phase,'seated');
    assert.equal(writeSave(current,storage).ok,true);
    current=loadSave('slot-1',storage).save;
    session.destroy();
    sessions.pop();
    const resumed=stage('scene-airport');
    resumed.getInVehicle();
    resumed.debugSetVan(4,-26.5,Math.PI);
    tick(resumed,75);
    assert.equal(resumed.debugRidePassenger().phase,'seated');
    resumed.syncPhone();
    assert.equal(phone.ride.driver.active.phase,'dropoff');
    assert.match(phone.ride.driver.active.request.toName,/Meridian ground transport/);
    assert.equal(resumed.navigateTo('airport-hustle:airport-vip-drop'),true);
    assert.equal(phone.map.nav.id,'airport-hustle:airport-vip-drop');
    resumed.debugSetVan(4,64,Math.PI);
    tick(resumed,120);
    assert.equal(readRide(current).active,null);
    assert.ok(current.profile.cash>100);
    assert.equal(readRide(current).history.filter(row=>row.airportHustle).length,1);
    const paid=current.profile.cash;
    tick(resumed,60);
    assert.equal(current.profile.cash,paid);
  } finally {
    for(const session of sessions)session.destroy();
    dom.restore();
  }
});

