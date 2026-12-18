import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptRequest,
  arrivePickup,
  bookPassengerRide,
  cancelActive,
  completeActiveRide,
  driverFareScene,
  driverView,
  readRide,
  rideSummary,
  satisfactionFor,
  setOnline,
} from '../src/world/tgg-ride.js';
import { dispatchBoard, generateRequests, rivalStandings } from '../src/world/transport-ai.js';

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

test('the dispatch board is deterministic for a save at a given city hour', () => {
  const save = makeSave();
  const first = generateRequests({ save, day: 3, hour: 9, count: 3 });
  const again = generateRequests({ save, day: 3, hour: 9, count: 3 });
  assert.deepEqual(first, again);
  const later = generateRequests({ save, day: 3, hour: 21, count: 3 });
  assert.notDeepEqual(first, later);
  assert.ok(first.length >= 1);
  first.forEach((request) => {
    assert.ok(request.fare > 0);
    assert.ok(request.metres > 0);
    assert.notEqual(request.fromId, request.toId);
    assert.ok(request.passengerLabel.length > 0);
    assert.ok(request.patience > 0);
  });
});

test('driver mode has to be online before a request can be accepted', () => {
  const save = makeSave();
  assert.equal(readRide(save).online, false);
  const refused = acceptRequest(save, 'anything');
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /online/i);
});

test('going online fills the board and accepting a request takes it off', () => {
  const save = makeSave();
  const online = setOnline(save, true, { day: 2, hour: 12, at: 1000 });
  assert.equal(online.ok, true);
  assert.ok(online.board.length >= 1);
  const request = online.board[0];
  const accepted = acceptRequest(online.save, request.id, { at: 2000 });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.save.world.tggRide.active.phase, 'pickup');
  assert.equal(accepted.save.world.tggRide.board.some((entry) => entry.id === request.id), false);
  // A second acceptance cannot start on top of the live one.
  assert.equal(acceptRequest(accepted.save, request.id).ok, false);
});

test('the passenger boards once, and only once', () => {
  const save = makeSave();
  const online = setOnline(save, true, { day: 2, hour: 12 }).save;
  const request = readRide(online).board[0];
  const accepted = acceptRequest(online, request.id).save;
  const boarded = arrivePickup(accepted, { at: 3000 });
  assert.equal(boarded.ok, true);
  assert.equal(boarded.active.phase, 'dropoff');
  assert.equal(arrivePickup(boarded.save).ok, false);
});

test('completing a ride pays it exactly once and clears the live ride', () => {
  const save = makeSave();
  const online = setOnline(save, true, { day: 2, hour: 12 }).save;
  const request = readRide(online).board[0];
  const accepted = acceptRequest(online, request.id).save;
  const boarded = arrivePickup(accepted).save;
  const done = completeActiveRide(boarded, {
    elapsedSeconds: Math.round(request.minutes * 60),
    collisions: 0,
    at: 4000,
    day: 2,
  });
  assert.equal(done.ok, true);
  assert.equal(done.save.world.tggRide.active, null);
  assert.equal(done.save.world.transport.rides, 1);
  assert.ok(done.save.profile.cash > 5000);
  assert.ok(done.satisfaction >= 40 && done.satisfaction <= 100);
  assert.equal(done.save.world.tggRide.lastRide.passenger, request.passengerLabel);
  assert.equal(completeActiveRide(done.save).ok, false);
});

test('a fare pays the quote the passenger accepted, not a re-quote on arrival', () => {
  const save = makeSave();
  // 23:00 is peak surge, which is exactly where a re-quote would diverge.
  const online = setOnline(save, true, { day: 2, hour: 23 }).save;
  const request = readRide(online).board[0];
  const accepted = acceptRequest(online, request.id).save;
  const boarded = arrivePickup(accepted).save;
  const done = completeActiveRide(boarded, { elapsedSeconds: 60, collisions: 0, at: 9000, day: 2 });
  assert.equal(done.ok, true);
  assert.equal(done.fare, request.fare);
  assert.equal(done.save.world.tggRide.history[0].fare, request.fare);
});

test('late trips and impacts cost satisfaction, and the floor is 40', () => {
  const clean = satisfactionFor({ elapsedSeconds: 100, estimateSeconds: 200, collisions: 0, matched: true });
  const late = satisfactionFor({ elapsedSeconds: 400, estimateSeconds: 200, collisions: 0, matched: true });
  const hit = satisfactionFor({ elapsedSeconds: 100, estimateSeconds: 200, collisions: 3, matched: true });
  assert.ok(clean > late);
  assert.ok(clean > hit);
  assert.equal(satisfactionFor({ elapsedSeconds: 10000, estimateSeconds: 60, collisions: 9, matched: false }), 40);
});

test('cancelling the live ride records it and pays nothing', () => {
  const save = makeSave();
  const online = setOnline(save, true, { day: 2, hour: 12 }).save;
  const request = readRide(online).board[0];
  const accepted = acceptRequest(online, request.id).save;
  const cancelled = cancelActive(accepted, { reason: 'Passenger never showed', day: 2 });
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.save.profile.cash, 5000);
  assert.equal(cancelled.save.world.transport.cancelled, 1);
  assert.equal(cancelled.save.world.tggRide.active, null);
});

test('the player can book a ride as a passenger and pay the meter', () => {
  const save = makeSave();
  const booked = bookPassengerRide(save, {
    fromId: 'studio-808',
    toId: 'the-crown',
    classId: 'city-taxi',
    hour: 12,
    day: 2,
    at: 5000,
  });
  assert.equal(booked.ok, true);
  assert.ok(booked.fare >= 6);
  assert.equal(booked.save.profile.cash, 5000 - booked.fare);
  assert.equal(booked.trip.kind, 'passenger');
  assert.ok(booked.eta >= 3);
  assert.equal(booked.save.world.tggRide.history[0].toName, 'THE CROWN');
});

test('a passenger booking is refused when the wallet cannot cover it', () => {
  const broke = { ...makeSave(), profile: { ...makeSave().profile, cash: 2 } };
  const refused = bookPassengerRide(broke, { fromId: 'studio-808', toId: 'the-crown', hour: 12 });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /costs \$/);
});

test('driver view and summary report the board, the wallet split and the rating', () => {
  const save = makeSave();
  const online = setOnline(save, true, { day: 2, hour: 12 }).save;
  const view = driverView(online, { day: 2, hour: 12 });
  assert.equal(view.online, true);
  assert.ok(view.board.length >= 1);
  const summary = rideSummary(online);
  assert.equal(summary.online, true);
  assert.equal(summary.board, view.board.length);
  assert.equal(summary.earned, 0);
  assert.equal(summary.spent, 0);
});

test('the dispatch board carries the rivals and the hot zone', () => {
  const save = makeSave();
  const board = dispatchBoard({ save, day: 4, hour: 23 });
  assert.ok(board.requests.length >= 1);
  assert.equal(board.rivals.length, 3);
  assert.ok(board.hot.demand > 0);
  assert.ok(board.surge >= 0.85 && board.surge <= 2.2);
  const standings = rivalStandings({ save, day: 4, hour: 23 });
  assert.equal(standings.length, 3);
  assert.deepEqual(standings, rivalStandings({ save, day: 4, hour: 23 }));
});

test('the displayed driver board is the persisted accept contract across a live clock tick',()=>{
  const save=makeSave();
  const initial=setOnline(save,true,{day:12,hour:8,at:10});
  const offers=driverView(initial.save,{day:12,hour:9}).board;
  assert.deepEqual(offers,initial.board);
  const posted=offers.find(row=>row.fromId==='the-vault'&&row.toId==='vega-casting');
  assert.ok(posted);
  const accepted=acceptRequest(initial.save,posted.id,{day:12,hour:9,at:20});
  assert.equal(accepted.ok,true);
  assert.equal(accepted.save.world.tggRide.active.request.id,posted.id);
  assert.equal(driverFareScene(accepted.save.world.tggRide.active.request),'scene-district');
  assert.equal(driverFareScene({airportHustle:true}),'scene-airport');
  assert.equal(driverFareScene(null),null);
});
