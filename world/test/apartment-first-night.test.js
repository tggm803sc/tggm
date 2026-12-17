import assert from 'node:assert/strict';
import test from 'node:test';
import { FIRST_NIGHT_CLOSE_ANCHOR, apartmentListeningRoom, apartmentStudioPrompt, finishFirstNight, firstNightArrival, firstNightClosureStatus } from '../src/world/life/apartment-first-night.js';
import { continueDecision, movingDayState, readEntry } from '../src/world/entry.js';
import { moveInStep, setupStudio } from '../src/world/life/apartments.js';
import { ambienceFor, ambienceRain } from '../src/world/ambience.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';

const makeSave = ({stats = {energy:70, stress:14}, unitId='2b', keys=true} = {}) => ({
  profile: { cash: 0 },
  world: { life: { apartment: { lease: { unitId, number: '2B' }, keys, movedIn: [], studio:false },
    activities: { stats } } },
});

test('first door beat follows a real box action, can offer either choice, and adds no data', () => {
  const prior = makeSave();
  const result = moveInStep(prior, 'boxes');
  const original = JSON.stringify(result.save);
  assert.match(firstNightArrival(prior, result, {hour:17}), /room settles[.] Set up the recording corner or set up the bed to rest/);
  assert.match(firstNightArrival(prior, result, {hour:22, rain:.4}), /Rain taps the window[.] Set up the bed to rest or set up the recording corner/);
  const tired = makeSave({stats:{energy:22,stress:10}});
  assert.match(firstNightArrival(tired, moveInStep(tired,'boxes'), {hour:15}), /Set up the bed to rest or set up the recording corner/);
  assert.equal(JSON.stringify(result.save), original);
  assert.equal(result.save.profile.cash,0);
  assert.equal(firstNightArrival(result.save, moveInStep(result.save,'boxes'), {hour:23}), null);
  const locked = makeSave({keys:false});
  assert.equal(firstNightArrival(locked, moveInStep(locked,'boxes')), null);
  const other = makeSave({unitId:'2a'});
  assert.equal(firstNightArrival(other, moveInStep(other,'boxes')), null);
  assert.equal(apartmentStudioPrompt(result.save), null);
  assert.equal(apartmentStudioPrompt(setupStudio(result.save).save), 'open your recording corner');
});

test('window acoustics are scoped to the leased physical room and rain already in the forecast', () => {
  const { apartmentRooms:rooms } = buildApartments({settings:{mobile:true,dynamicLights:0}});
  const input = { save:makeSave(), sceneId:'scene-apartments', mode:'foot', position:{x:15,y:0,z:1}, rooms };
  assert.equal(apartmentListeningRoom(input),'unit-2b');
  for (const position of [{x:15,y:0,z:-6},{x:15,y:3,z:1},{x:-8,y:0,z:11}]) {
    assert.equal(apartmentListeningRoom({...input,position}),null);
  }
  assert.equal(apartmentListeningRoom({...input,save:makeSave({keys:false})}),null);
  const sceneId = 'scene-apartments';
  const room = ambienceFor({sceneId,roomId:'unit-2b'});
  const hall = ambienceFor({sceneId});
  assert.equal(room.key,'721-east-unit-2b');
  assert.ok(room.filter<hall.filter && room.rainFilter<hall.rainFilter);
  assert.ok(ambienceRain(room,{rain:.7})>0 && ambienceRain(room,{rain:.7})<ambienceRain(hall,{rain:.7}));
  assert.equal(ambienceRain(room,{rain:0}),0);
  assert.equal(ambienceRain(room,{rain:.7},{enabled:false}),0);
  assert.equal(ambienceFor({sceneId:'scene-corridor',roomId:'unit-2b'}).key,'i77-open-road');
  const f = buildApartments({settings:{mobile:true,dynamicLights:0}});
  assert.ok(f.root.getObjectByName('apartment-box-kraft-top'));
  assert.equal(f.colliders.filter(x=>x.tag==='boxes').length,2);
  for (const box of f.colliders.filter(x=>x.tag==='boxes')) {
    assert.ok(Math.abs(box.maxX-box.minX-.8)<1e-7 && Math.abs(box.maxZ-box.minZ-.6)<1e-7);
  }
});

test('physical first-night close is explicit, optional, idempotent and old-career safe', () => {
  const dest = { x:FIRST_NIGHT_CLOSE_ANCHOR.x, y:0, z:FIRST_NIGHT_CLOSE_ANCHOR.z };
  const save = makeSave();
  save.world.entry = { mode:'new-life', stage:'first-apartment', movingDay:{ done:['leave'], startedAt:10 } };
  assert.equal(firstNightClosureStatus(save), 'unavailable');
  const moved = moveInStep(save, 'boxes', 11).save;
  assert.equal(firstNightClosureStatus(moved), 'needs-task');
  assert.equal(finishFirstNight(moved, {position:dest}).save, moved);
  for (const ready of [moveInStep(moved,'bed',12).save, setupStudio(moved,12).save]) {
    assert.equal(firstNightClosureStatus(ready), 'ready');
    assert.equal(finishFirstNight(ready).ok, false);
    assert.equal(finishFirstNight(ready, {position:{...dest,y:3}}).ok, false);
    assert.equal(finishFirstNight(ready, {position:{...dest,x:5}}).ok, false);
    const finished = finishFirstNight(ready, {position:dest,at:13});
    assert.equal(finished.ok, true);
    assert.deepEqual(finished.save.world.life, ready.world.life);
    assert.deepEqual(finished.save.profile, ready.profile);
    assert.equal(movingDayState(finished.save).complete, movingDayState(ready).complete);
    const restored = JSON.parse(JSON.stringify(finished.save));
    assert.equal(readEntry(restored).movingDay.firstNightClosed, true);
    assert.equal(movingDayState(restored).chapterClosed, true);
    assert.match(continueDecision(restored).detail, /Moving Day complete/);
    assert.equal(finishFirstNight(restored,{position:dest}).save, restored);
    const campaign = {...ready, world:{...ready.world,entry:{...ready.world.entry,mode:'campaign'}}};
    assert.equal(finishFirstNight(campaign, {position:dest}).save, campaign);
  }
  assert.equal(readEntry({}).movingDay.firstNightClosed, undefined);
});
