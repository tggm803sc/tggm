import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cancelRide,
  classUnlocked,
  completeRide,
  distanceBetween,
  estimateMinutes,
  quoteFare,
  readTransport,
  showroomRows,
  starsFor,
  tipFor,
  transportRank,
  transportSummary,
  unlocksForLevel,
} from '../src/world/transportation.js';

function makeSave(overrides = {}) {
  return {
    format: 'tgg-world-save',
    version: 1,
    slot: 'slot-1',
    profile: { id: 'p-1', name: 'Test Driver', careerId: 'music-producer', cash: 5000, reputation: 0, xp: 0 },
    progress: { level: 1, xp: 0, missionsCompleted: [], missionsUnlocked: [], districtsUnlocked: [] },
    world: { day: 1, hour: 12, phone: {}, garage: { vehicles: [], activeVehicleId: 'cargo-van' } },
    settings: {},
    releases: [],
    createdAt: 0,
    modified: 0,
    playSeconds: 0,
    ...overrides,
  };
}

function withXp(save, xp) {
  return { ...save, world: { ...save.world, transport: { ...readTransport(save), xp } } };
}

test('a save from before transportation reads as an empty career without being mutated', () => {
  const save = makeSave();
  const before = JSON.stringify(save);
  const transport = readTransport(save);
  assert.equal(transport.xp, 0);
  assert.equal(transport.rides, 0);
  assert.deepEqual(transport.history, []);
  assert.equal(transport.rating, 5);
  assert.equal(JSON.stringify(save), before);
});

test('career XP maps onto the ten published ranks', () => {
  assert.equal(transportRank(0).level, 1);
  assert.equal(transportRank(0).name, 'Rookie Driver');
  assert.equal(transportRank(899).level, 1);
  assert.equal(transportRank(900).level, 5);
  assert.equal(transportRank(900).name, 'City Professional');
  assert.equal(transportRank(2600).level, 10);
  assert.equal(transportRank(120000).level, 100);
  assert.equal(transportRank(120000).name, 'Transportation Legend');
  assert.equal(transportRank(120000).percent, 100);
});

test('the app, the arcade and the company are open on day one', () => {
  const rookie = unlocksForLevel(1);
  ['taxi', 'rideshare', 'airport', 'city-rush', 'drivers', 'garages'].forEach((id) => {
    assert.ok(rookie.has(id), `${id} should not need a rank`);
  });
  // Cars and contracts are still earned.
  assert.ok(!rookie.has('luxury'));
  assert.ok(!unlocksForLevel(74).has('autonomous'));
  assert.ok(unlocksForLevel(75).has('autonomous'));
});

test('distance is measured between licensed stops in metres', () => {
  const metres = distanceBetween('studio-808', 'the-crown');
  assert.equal(metres, 2324);
  assert.equal(distanceBetween('studio-808', 'studio-808'), 0);
  // A speedier car covers the same distance in less meter time.
  assert.ok(estimateMinutes(2324, 'executive-sedan') < estimateMinutes(2324, 'city-taxi'));
});

test('a quote is deterministic, metered and refuses a trip to where you already are', () => {
  const first = quoteFare({ fromId: 'studio-808', toId: 'the-crown', classId: 'city-taxi', hour: 12 });
  const second = quoteFare({ fromId: 'studio-808', toId: 'the-crown', classId: 'city-taxi', hour: 12 });
  assert.deepEqual(first, second);
  assert.equal(first.ok, true);
  assert.ok(first.fare >= 6);
  assert.ok(first.fare < 60);
  assert.equal(first.fromName, 'Studio 808');
  assert.equal(first.toName, 'THE CROWN');
  assert.equal(quoteFare({ fromId: 'the-vault', toId: 'the-vault' }).ok, false);
  assert.equal(quoteFare({ fromId: 'nowhere', toId: 'the-vault' }).ok, false);
});

test('a locked surge is honoured, so the number on the phone is the number paid', () => {
  const meter = quoteFare({ fromId: 'studio-808', toId: 'the-crown', hour: 12, surge: 1 });
  const doubled = quoteFare({ fromId: 'studio-808', toId: 'the-crown', hour: 12, surge: 2 });
  assert.equal(doubled.fare, meter.fare * 2);
  assert.equal(meter.surge, 1);
});

test('tips and stars follow satisfaction, and an unknown passenger still tips', () => {
  assert.equal(starsFor(80), 4);
  assert.equal(starsFor(95), 5);
  assert.equal(starsFor(41), 2);
  assert.ok(tipFor({ fare: 100, satisfaction: 95, archetype: 'label-exec' }) > tipFor({ fare: 100, satisfaction: 72, archetype: 'label-exec' }));
  assert.equal(tipFor({ fare: 100, satisfaction: 60 }), 0);
});

test('a completed fare pays the meter plus tip into the one wallet', () => {
  const save = makeSave();
  const result = completeRide(save, {
    fromId: 'studio-808',
    toId: 'the-crown',
    classId: 'city-taxi',
    satisfaction: 95,
    archetypeId: 'label-exec',
    day: 1,
    at: 1000,
  });
  assert.equal(result.ok, true);
  assert.ok(result.fare >= 6);
  assert.ok(result.tip >= 1);
  assert.equal(result.save.profile.cash, 5000 + result.total);
  assert.equal(result.save.world.transport.rides, 1);
  assert.equal(result.save.world.transport.earnings, result.total);
  assert.equal(result.save.profile.xp, result.xp);
  assert.equal(result.save.profile.reputation, 2);
  assert.equal(result.save.world.transport.history.length, 1);
  assert.equal(result.save.world.transport.history[0].toName, 'THE CROWN');
  assert.equal(result.save.world.transport.rating, 5);
});

test('the driver rating averages across fares, and ranks advance with XP', () => {
  let save = makeSave();
  const first = completeRide(save, { fromId: 'studio-808', toId: 'the-crown', satisfaction: 95, at: 1000 });
  save = first.save;
  const second = completeRide(save, { fromId: 'the-vault', toId: 'neon-room', satisfaction: 80, at: 2000 });
  assert.equal(second.save.world.transport.rides, 2);
  assert.equal(second.save.world.transport.rating, 4.5);
  assert.equal(second.save.world.transport.history.length, 2);
  assert.equal(second.save.world.transport.history[0].id.startsWith('fare-'), true);
});

test('vehicle classes stay locked until the rank that sells them', () => {
  const rookie = makeSave();
  assert.equal(classUnlocked(rookie, 'city-taxi'), true);
  assert.equal(classUnlocked(rookie, 'executive-sedan'), false);
  assert.equal(classUnlocked(rookie, 'autocab'), false);
  const executive = withXp(rookie, 5200);
  assert.equal(classUnlocked(executive, 'executive-sedan'), true);
  assert.equal(classUnlocked(executive, 'vip-suv'), false);
  const pioneer = withXp(rookie, 72000);
  assert.equal(classUnlocked(pioneer, 'autocab'), true);
});

test('cancelling a fare costs the record, not the wallet', () => {
  const save = makeSave();
  const result = cancelRide(save, { reason: 'Passenger walked off', at: 500, day: 2 });
  assert.equal(result.ok, true);
  assert.equal(result.save.profile.cash, 5000);
  assert.equal(result.save.world.transport.cancelled, 1);
  assert.equal(result.save.world.transport.history[0].kind, 'cancel');
  assert.equal(result.save.world.transport.history[0].fare, 0);
});

test('the showroom knows what the fleet already owns', () => {
  const save = makeSave();
  const rows = showroomRows(save);
  assert.equal(rows.length, 7);
  assert.equal(rows.every((row) => row.owned === false), true);
  const withFleet = {
    ...save,
    world: { ...save.world, empire: { fleet: [{ id: 'f1', classId: 'city-taxi' }] } },
  };
  const owned = showroomRows(withFleet).find((row) => row.id === 'city-taxi');
  assert.equal(owned.owned, true);
});

test('the summary is the phone card: rank, rating and earnings in one read', () => {
  const save = completeRide(makeSave(), {
    fromId: 'the-vault',
    toId: 'meridian-festival',
    satisfaction: 88,
    at: 1000,
  }).save;
  const summary = transportSummary(save);
  assert.equal(summary.rides, 1);
  assert.equal(summary.level, 1);
  assert.equal(summary.rankName, 'Rookie Driver');
  assert.ok(summary.earnings > 0);
  assert.equal(summary.ratingLabel.endsWith('★'), true);
  assert.ok(Array.isArray(summary.history));
});
