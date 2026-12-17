import assert from 'node:assert/strict';
import test from 'node:test';
import { apartmentListeningRoom, apartmentStudioPrompt, firstNightArrival } from '../src/world/life/apartment-first-night.js';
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
