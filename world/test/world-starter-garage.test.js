import test from 'node:test';
import assert from 'node:assert/strict';
import { awaitingStarterGarageDeparture, completeMovingDay, recordStarterGarageDeparture } from '../src/world/entry.js';
import { FAMILY_DRIVEWAY,FAMILY_GARAGE_START } from '../src/world/game/family-driveway-link.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';

function fresh() {
  return createCareerSave({
    profile:createPlayerProfile({ avatar:defaultAvatarConfig({name:'Garage Starter QA'}),
      backgroundId:'graft', careerId:'producer', now:10 }).profile,
    now:20, vehicleId:'compact-sedan',
  }).save;
}

test('the new marker survives checklist writes, but old saves do not acquire it', () => {
  const save = fresh();
  assert.equal(awaitingStarterGarageDeparture(save),true);
  const packed = completeMovingDay(save,'pack').save;
  assert.equal(awaitingStarterGarageDeparture(packed),true);
  assert.equal(packed.world.entry.starterGaragePending,true);
  const legacy = fresh();
  delete legacy.world.entry.starterGaragePending;
  assert.equal(awaitingStarterGarageDeparture(completeMovingDay(legacy,'pack').save),false);
  const departure = recordStarterGarageDeparture(packed,30);
  assert.equal(departure.ok,true);
  assert.equal(awaitingStarterGarageDeparture(departure.save),false);
  assert.equal(departure.save.world.entry.stage,'chester');
  assert.deepEqual(departure.save.world.entry.movingDay.done,['pack','leave']);
  assert.equal(recordStarterGarageDeparture(departure.save).ok,false);
});

test('selected starter car loads in the garage, survives Continue and drives onto Main Street', () => {
  const dom = installDom();
  let save = fresh();
  const actions=[];
  const h=createHeadlessSession({dom,save,callbacks:{onHomeAction(action){
    actions.push(action);
    if(action==='load') save=completeMovingDay(save,'load',40).save;
    if(action==='garage-departure') save=recordStarterGarageDeparture(save,45).save;
    h.session.syncSave(save);
  }}});
  const {session,hud,prompts,engine}=h;
  const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  const act=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step();};
  try {
    session.start('family-home');
    const car = session.debugDriveState();
    assert.equal(session.debugVehicle().id,'compact-sedan');
    assert.equal(car.mode,'foot');
    assert.equal(car.x,FAMILY_GARAGE_START.x);
    assert.equal(car.z,FAMILY_GARAGE_START.z);
    assert.equal(car.heading,FAMILY_GARAGE_START.heading);
    assert.ok(session.debugPose().player.x< -3,'the player begins in the bedroom, not at the car');
    for(const id of ['pack','gear'])save=completeMovingDay(save,id).save;
    session.syncSave(save);
    // Only the headless setup jumps to the loading side. Browser acceptance
    // walks here from the original bedroom with the actual controls.
    session.debugTeleport(10.45,3.25,Math.PI/2);
    step();
    assert.match(prompts.at(-1), /load the boxes and music gear/);
    act();
    assert.deepEqual(actions,['load']);
    assert.ok(save.world.entry.movingDay.done.includes('load'));
    assert.equal(session.debugDriveState().mode,'foot');
    const checkpoint=session.worldPosition();
    assert.equal(checkpoint.vehicle.id,'compact-sedan');
    assert.deepEqual([checkpoint.vehicle.x,checkpoint.vehicle.z,checkpoint.vehicle.heading],[car.x,car.z,car.heading]);
    assert.equal(session.restoreWorldPosition(checkpoint).restored,true);
    step(5);
    assert.match(prompts.at(-1), /get in your car/);
    act();
    step(95);
    assert.equal(session.debugDriveState().canDrive,true);
    let garageClearance=0;
    for(let i=0;i<850 && session.sceneName==='family-home';i++){
      const p=session.debugDriveState();
      garageClearance=Math.max(garageClearance,session.debugDoorStates().find(door=>door.id==='chester-garage-overhead').clearance);
      hud.touchState.y=p.speed<3?-1:0;
      if(p.z<FAMILY_DRIVEWAY.homeZ && save.world.entry.movingDay.done.includes('leave')) assert.fail('early departure');
      step();
    }
    hud.touchState.y=0;
    assert.equal(session.sceneName,'neighborhood');
    const property = engine.scene.getObjectByName('chester-stackhouse-exterior');
    assert.ok(property?.getObjectByName('family-frontage-batched')?.visible, 'the exterior stays mounted after physical handoff');
    assert.ok(property.getObjectByName('family-garage-apron')?.visible, 'the inside part of the driveway stays mounted');
    assert.ok(property.getObjectByName('garage-overhead-sectional-panels')?.visible);
    assert.ok(garageClearance>1.5,'the live garage door raised enough to clear the car before the longer drive');
    const street=session.debugDriveState();
    assert.ok(street.z>FAMILY_DRIVEWAY.z && street.speed>0 && street.canDrive);
    assert.ok(Math.abs(street.x-car.x)<0.08 && Math.abs(street.heading)<0.08);
    assert.deepEqual(actions,['load','garage-departure']);
    assert.deepEqual(save.world.entry.movingDay.done,['pack','gear','load','leave']);
    assert.equal(awaitingStarterGarageDeparture(save),false);
    assert.equal(session.debugVehicle().id,'compact-sedan');
  } finally { session.destroy(); dom.restore(); }
});
