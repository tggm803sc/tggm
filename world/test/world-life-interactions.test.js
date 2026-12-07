import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greetApartmentNeighbor, inviteApartmentNeighbor, adventureReturnScene } from '../src/world/life-interactions.js';
import { newLifeState } from '../src/world/entry.js';
import { readApartment } from '../src/world/life/apartments.js';
import { readProducer } from '../src/world/life/producer.js';

const save = () => ({
  profile: { cash: 975, xp: 30 },
  progress: { missionsCompleted: ['example'] },
  world: {
    entry: newLifeState({stage:'first-apartment',at:1}),
    life: { apartment: { lease:{number:'2B'}, keys:true, movedIn:['boxes','studio'], met:[], studio:true } },
    garage:{activeVehicleId:'family-sedan'},
  },
});

test('two real neighbor conversations complete the existing move-in objective once',()=>{
  const original=save();
  const first=greetApartmentNeighbor(original,'darius-cole',2);
  assert.equal(first.ok,true);
  assert.equal(first.person.name,'Darius Cole');
  assert.deepEqual(readApartment(first.save).met,['darius-cole']);
  const second=greetApartmentNeighbor(first.save,'tasha-monroe',3);
  assert.equal(second.ok,true);
  assert.ok(readApartment(second.save).movedIn.includes('neighbors'));
  const again=greetApartmentNeighbor(second.save,'tasha-monroe',4);
  assert.equal(again.already,true);
  assert.equal(readApartment(again.save).met.length,2);
  assert.equal(readApartment(again.save).movedIn.filter(x=>x==='neighbors').length,1);
  assert.deepEqual(original.world.life.apartment.met,[]);
  assert.deepEqual(again.save.profile,original.profile);
  assert.deepEqual(again.save.progress,original.progress);
  assert.deepEqual(again.save.world.garage,original.world.garage);
});

test('collaboration requires meeting a neighbor and a working recording corner',()=>{
  const original=save();
  assert.equal(inviteApartmentNeighbor(original,'tasha-monroe').ok,false);
  const met=greetApartmentNeighbor(original,'tasha-monroe').save;
  const invited=inviteApartmentNeighbor(met,'tasha-monroe',5);
  assert.equal(invited.ok,true);
  assert.deepEqual(readProducer(invited.save).collabs,['tasha-monroe']);
  assert.equal(inviteApartmentNeighbor(invited.save,'tasha-monroe').already,true);
  const noStudio=structuredClone(met);
  noStudio.world.life.apartment.studio=false;
  assert.equal(inviteApartmentNeighbor(noStudio,'tasha-monroe').ok,false);
});

test('adventure returns to the original supported life scene, not always the parents house',()=>{
  const s=save();
  for (const id of ['scene-family-home','scene-neighborhood','scene-apartments','scene-district','scene-studio']) {
    assert.equal(adventureReturnScene(s,id),id);
  }
  assert.equal(adventureReturnScene(s,'scene-wild-kingdom'),'scene-apartments');
  assert.equal(adventureReturnScene(s),'scene-apartments');
  s.world.entry.stage='chester';
  assert.equal(adventureReturnScene(s),'scene-neighborhood');
  s.world.entry.stage='city';
  assert.equal(adventureReturnScene(s),'scene-district');
});
