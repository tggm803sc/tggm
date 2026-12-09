import test from 'node:test';
import assert from 'node:assert/strict';

import { readLife, readSlice, writeSlice, lifeSummary } from '../src/world/life/life-save.js';
import {
  BUILDING,
  NEIGHBORS,
  apartmentSummary,
  collectKeys,
  leaseQuote,
  listUnits,
  meetNeighbor,
  moveInStep,
  payRent,
  setupStudio,
  signLease,
} from '../src/world/life/apartments.js';
import {
  CORRIDOR,
  advanceLeg,
  completeTrip,
  createTrip,
  returnToChester,
  travelOptions,
  tripStatus,
} from '../src/world/life/travel.js';
import { STATES, DISTRICT, TERRITORIES, INTERNATIONAL, PLAYABLE, atlasSummary, setDestination, setHometown } from '../src/world/life/world-atlas.js';
import { attendTerm, educationSummary, enroll, graduate, joinActivity, skipToAdult, STAGES } from '../src/world/life/education.js';
import { BEAT_STYLES, buyGear, makeBeat, producerSummary, recordTake, releaseTake } from '../src/world/life/producer.js';
import { ACTIVITIES, citySummary, doActivity, isOpen } from '../src/world/life/city-activities.js';
import { NEIGHBORHOOD, NEIGHBORHOOD_ANCHORS, STREETS, STORES, neighbourhoodSummary } from '../src/world/life/neighborhood.js';
import { entertainmentShelf, enterModule, leaveModule, MODULES } from '../src/world/entertainment/index.js';
import { REALMS } from '../src/world/mystic/atlas.js';
import { buildRealmMap, distinctRealmCount, hasDistinctRealm, realmEnvironment } from '../src/world/mystic/realms.js';
import { runAdventureQC } from '../src/world/mystic/qc.js';
import { createRealm } from '../src/world/mystic/realms.js';
import { activatePedestal, defaultWildRun, encounter, openChest, takeSeal, wildSummary } from '../src/world/mystic/wild3d.js';
import { HOME_ANCHORS } from '../src/world/game/family-home.js';

function baseSave() {
  return {
    version: 4,
    profile: { name: 'Nia Stackhouse', cash: 5000, reputation: 4, xp: 0, careerId: 'music-producer' },
    world: {
      day: 1,
      hour: 12,
      entry: {
        mode: 'new-life',
        stage: 'family-home',
        origin: { state: 'South Carolina', hometown: 'Chester', destination: 'Charlotte', destinationState: 'North Carolina' },
        vehicleId: 'compact-sedan',
        missionId: null,
        movingDay: { done: ['wake', 'gear', 'ride'], startedAt: 1 },
      },
      garage: { vehicles: [{ id: 'compact-sedan', name: 'Meridian Metro', fuel: 80, condition: 100 }], activeVehicleId: 'compact-sedan' },
      mystic: { seals: ['seal-awakening'], runs: { awakening: 1 }, totalRuns: 1, active: null },
    },
    progress: { level: 1, missionsCompleted: ['m1-01-deadline-gate-9'], missionsUnlocked: [] },
    releases: [{ id: 'existing-master', title: 'Existing' }],
  };
}

test('the life slice is one writer and leaves entry, garage, mystic and progress alone', () => {
  const save = baseSave();
  const next = writeSlice(save, 'apartment', { lease: { number: '2B' } }, 'test');
  assert.deepEqual(next.world.entry, save.world.entry);
  assert.deepEqual(next.world.garage, save.world.garage);
  assert.deepEqual(next.world.mystic, save.world.mystic);
  assert.deepEqual(next.progress, save.progress);
  assert.equal(readSlice(next, 'apartment').lease.number, '2B');
  assert.equal(lifeSummary(next).apartment.lease.number, '2B');
  assert.deepEqual(readLife(next).travel, null);
});

test('721 East has twelve units, five neighbours and a lease that costs real money', () => {
  assert.equal(BUILDING.units, 12);
  assert.equal(NEIGHBORS.length, 5);
  assert.equal(listUnits().length, 12);
  const save = baseSave();
  const quote = leaseQuote('2b', 12);
  assert.equal(quote.ok, true);
  assert.equal(quote.dueAtSigning, quote.deposit + quote.monthly);
  const signed = signLease(save, { unitId: '2b', day: 1 });
  assert.equal(signed.ok, true);
  assert.equal(signed.save.profile.cash, 5000 - quote.dueAtSigning);
  assert.equal(signed.save.world.entry.stage, 'first-apartment');
  assert.equal(signed.save.world.life.apartment.lease.number, '2B');
  const again = signLease({ ...save, profile: { ...save.profile, cash: 10 } }, { unitId: '2b' });
  assert.equal(again.ok, false);
  assert.equal(again.save.profile.cash, 10);
});

test('moving in is ordered: keys, boxes, studio, and no studio before boxes', () => {
  let save = baseSave();
  save = signLease(save, { unitId: '2b', day: 1 }).save;
  assert.equal(moveInStep(save, 'studio').ok, false, 'studio waits for boxes');
  assert.equal(moveInStep(save, 'boxes').ok, false, 'and boxes wait for keys');
  save = collectKeys(save).save;
  save = moveInStep(save, 'boxes').save;
  save = moveInStep(save, 'bed').save;
  save = moveInStep(save, 'kitchen').save;
  const studio = setupStudio(save);
  assert.equal(studio.ok, true);
  assert.equal(studio.apartment.studio, true);
  const summary = apartmentSummary(studio.save, { day: 1 });
  assert.equal(summary.studio, true);
  assert.equal(summary.rows.find((row) => row.id === 'boxes').done, true);
});

test('rent falls due thirty days after signing and is paid once', () => {
  let save = signLease(baseSave(), { unitId: '2b', day: 1 }).save;
  assert.equal(apartmentSummary(save, { day: 30 }).rent.due, false);
  assert.equal(apartmentSummary(save, { day: 31 }).rent.due, true);
  const paid = payRent(save, { day: 31 });
  assert.equal(paid.ok, true);
  assert.equal(paid.save.profile.cash, save.profile.cash - 860);
  assert.equal(payRent(paid.save, { day: 31 }).ok, false);
  assert.equal(apartmentSummary(paid.save, { day: 61 }).rent.due, true);
});

test('meeting neighbours unlocks their sessions and records who you met', () => {
  let save = signLease(baseSave(), { unitId: '2b' }).save;
  const met = meetNeighbor(save, 'darius-cole');
  assert.equal(met.ok, true);
  assert.match(met.line, /bass|compliment/i);
  save = met.save;
  assert.equal(apartmentSummary(save).met.includes('darius-cole'), true);
  assert.equal(meetNeighbor(save, 'nobody').ok, false);
});

test('the corridor has eight legs, a fuel decision and a real arrival', () => {
  assert.equal(CORRIDOR.corridorMiles, 26);
  assert.match(CORRIDOR.scaleNote, /compressed/i);
  const save = baseSave();
  const options = travelOptions(save);
  assert.equal(options.find((row) => row.id === 'drive').enabled, true);
  assert.equal(options.find((row) => row.id === 'fast').enabled, false);
  const started = createTrip(save, { mode: 'drive' });
  assert.equal(started.ok, true);
  let trip = started.trip;
  // Walk to the fuel stop and confirm it asks before spending.
  let guard = 0;
  while (tripStatus(trip).leg?.kind !== 'fuel' && guard < 10) {
    trip = advanceLeg(trip).trip;
    guard += 1;
  }
  assert.equal(tripStatus(trip).leg.kind, 'fuel');
  const decision = advanceLeg(trip, { stop: null });
  assert.equal(decision.needsFuelStop, true);
  assert.ok(decision.quote.cost > 0);
  trip = advanceLeg(trip, { stop: true }).trip;
  assert.equal(trip.fuelStops, 1);
  guard = 0;
  while (!trip.arrived && guard < 15) {
    trip = advanceLeg(trip, { stop: false }).trip;
    guard += 1;
  }
  assert.equal(trip.arrived, true);
  const arrived = completeTrip(save, trip);
  assert.equal(arrived.ok, true);
  assert.equal(arrived.save.world.entry.stage, 'first-apartment');
  assert.equal(arrived.save.world.life.travel.arrivedCharlotte, true);
  assert.ok(arrived.save.world.life.travel.visits.includes('charlotte'));
  assert.equal(travelOptions(arrived.save).find((row) => row.id === 'fast').enabled, true);
  const back = returnToChester(arrived.save);
  // The drive home lands in Chester. 'city' sent the player downtown and
  // skipped the neighbourhood the return-scene rule reads for Moving Day.
  assert.equal(back.save.world.entry.stage, 'chester');
});

test('the World Atlas holds 50 states, DC, five territories and international places', () => {
  assert.equal(STATES.length, 50);
  assert.equal(DISTRICT.id, 'DC');
  assert.equal(TERRITORIES.length, 5);
  assert.ok(INTERNATIONAL.length >= 12);
  assert.equal(PLAYABLE.length, 2);
  const save = baseSave();
  const atlas = atlasSummary(save);
  assert.equal(atlas.states + atlas.dc + atlas.territories + atlas.international, atlas.totalPlaces);
  assert.equal(atlas.rows.filter((row) => row.status === 'playable').length, 2);
  const planned = setHometown(save, 'CA');
  assert.equal(planned.ok, true);
  assert.equal(planned.playable, false);
  assert.match(planned.line, /planned/i);
  assert.equal(planned.save.world.life.atlas.hometown, 'CA');
  const built = setDestination(planned.save, 'NC');
  assert.equal(built.playable, true);
});

test('education covers six stages, skips childhood, and graduates high school', () => {
  assert.equal(STAGES.length, 6);
  let save = baseSave();
  const adult = skipToAdult(save);
  assert.equal(adult.ok, true);
  assert.equal(educationSummary(adult.save).adult, true);
  save = adult.save;
  assert.equal(enroll(save, { stageId: 'college' }).ok, false, 'college needs high school');
  save = enroll(save, { stageId: 'high' }).save;
  assert.equal(educationSummary(save).school.name, 'Chester High School');
  assert.ok(educationSummary(save).schedule.length >= 4);
  assert.equal(joinActivity(save, 'music-program').ok, true);
  for (let i = 0; i < 10; i += 1) {
    const term = attendTerm(save, { focus: 'music-tech' });
    if (term.ok) save = term.save;
  }
  assert.ok(educationSummary(save).graduated.includes('high'));
  assert.equal(enroll(save, { stageId: 'college' }).ok, true);
});

test('beats are deterministic, gear changes quality, and releases use the one master list', () => {
  const save = baseSave();
  const a = makeBeat(save, { styleId: BEAT_STYLES[0].id, seed: 42 });
  const b = makeBeat(save, { styleId: BEAT_STYLES[0].id, seed: 42 });
  assert.deepEqual(a.beat.pattern, b.beat.pattern);
  const better = buyGear(a.save, 'monitors');
  assert.equal(better.ok, true);
  const richer = makeBeat(better.save, { styleId: 'house', seed: 42 });
  assert.ok(richer.beat.quality >= a.beat.quality);
  const take = recordTake(richer.save, { beatId: richer.beat.id, seed: 7 });
  assert.equal(take.ok, true);
  assert.ok(take.take.score >= 0 && take.take.score <= 100);
  const released = releaseTake(take.save, { takeId: take.take.id });
  assert.equal(released.ok, true);
  assert.equal(released.save.releases.length, 2, 'existing master kept, new release appended');
  assert.ok(producerSummary(released.save).rank.label.length > 2);
});

test('city activities respect opening hours, costs and apartment gating', () => {
  const coffee = ACTIVITIES.find((row) => row.id === 'coffee-late');
  assert.equal(isOpen(coffee, { hour: 23, day: 2 }), true);
  assert.equal(isOpen(coffee, { hour: 1, day: 2 }), true);
  assert.equal(isOpen(coffee, { hour: 12, day: 2 }), false);
  const save = baseSave();
  const gated = doActivity(save, 'rooftop-quiet', { hour: 18, day: 2 });
  assert.equal(gated.ok, false, 'needs the apartment');
  const breakfast = doActivity(save, 'diner-breakfast', { hour: 9, day: 2 });
  assert.equal(breakfast.ok, true);
  assert.equal(breakfast.save.profile.cash, 5000 - 11);
  assert.ok(citySummary(breakfast.save, { hour: 9, day: 2 }).openNow >= 1);
});

test('the Chester neighbourhood has streets, shops, people and anchors', () => {
  const summary = neighbourhoodSummary();
  assert.equal(NEIGHBORHOOD.city, 'Chester');
  assert.ok(STREETS.length >= 4);
  assert.ok(STORES.length >= 5);
  assert.ok(summary.houses >= 7);
  assert.ok(NEIGHBORHOOD_ANCHORS.some((row) => row.id === 'drive'));
  assert.ok(NEIGHBORHOOD_ANCHORS.some((row) => row.id === 'bus-stop'));
});

test('entertainment registry opens and closes modules without touching their save slices', () => {
  const save = baseSave();
  const shelf = entertainmentShelf(save);
  assert.ok(shelf.modules.length >= 5);
  assert.equal(shelf.modules.find((row) => row.id === 'mystic-realms').status, 'playable');
  assert.equal(shelf.modules.find((row) => row.id === 'crown-fighting').status, 'registered');
  const opened = enterModule(save, 'mystic-realms');
  assert.equal(opened.ok, true);
  assert.equal(opened.save.world.entertainment.activeId, 'mystic-realms');
  assert.deepEqual(opened.save.world.mystic, save.world.mystic, 'adventure state is untouched');
  const closed = leaveModule(opened.save);
  assert.equal(closed.save.world.entertainment.activeId, null);
  assert.equal(closed.scene, 'scene-family-home');
  assert.equal(enterModule(save, 'crown-fighting').ok, false);
});

test('six realms have their own generators, and all seventeen realms clear the QC pass', () => {
  assert.equal(distinctRealmCount(), 6);
  const ids = ['wild-kingdom', 'forgotten-sands', 'outer-reach', 'frozen-dominion', 'sunken-realm', 'hollow-realm'];
  const kinds = new Set();
  for (const id of ids) {
    assert.equal(hasDistinctRealm(id), true);
    assert.ok(realmEnvironment(id).objective.length > 10);
    const map = buildRealmMap(id, 99);
    kinds.add(map.kind);
    assert.equal(map.tiles.length, map.width * map.height);
    assert.notEqual(map.kind, 'jungle');
  }
  assert.equal(kinds.size, 6, 'no two of the six share an environment kind');
  assert.ok(REALMS.length >= 17);
  const qc = runAdventureQC();
  assert.equal(qc.cleared, qc.realms);
  assert.equal(qc.ok, true);
  const distinct = qc.results.filter((row) => row.distinct);
  assert.equal(distinct.length, 6);
});

test('Wild Kingdom 3D needs three runes before the seal, and encounters count once', () => {
  let run = defaultWildRun();
  const animal = run.wildlife[0];
  const first = encounter(run, { x: animal.x, z: animal.z });
  assert.equal(first.fired.length, 1);
  assert.equal(first.run.threat, 2);
  const second = encounter(first.run, { x: animal.x, z: animal.z });
  assert.equal(second.fired.length, 0, 'the same animal does not raise threat twice');
  run = second.run;
  assert.equal(takeSeal(run).taken, false);
  for (const pedestal of run.pedestals) run = activatePedestal(run, pedestal.id).run;
  assert.equal(wildSummary(run).shrineReady, true);
  const chest = openChest(run);
  assert.equal(chest.opened, true);
  assert.equal(chest.cash, 260);
  run = chest.run;
  const seal = takeSeal(run);
  assert.equal(seal.taken, true);
  assert.equal(seal.run.seal.id, 'seal-wild');
  assert.ok(createRealm({ realm: REALMS.find((row) => row.id === 'wild-kingdom'), seed: 7 }).map.kind === 'savanna');
});

test('the Atlas has a physical anchor on the coffee table in the family home', () => {
  const atlas = HOME_ANCHORS.find((row) => row.id === 'atlas');
  assert.ok(atlas);
  assert.match(atlas.prompt, /Atlas of Echoes/);
});

test('module registration names every planned franchise', () => {
  const ids = MODULES.map((row) => row.id);
  for (const id of ['mystic-realms', 'crown-fighting', 'city-sports', 'life-sim', 'meridian-studio']) {
    assert.ok(ids.includes(id), id);
  }
});
