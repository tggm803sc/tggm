import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PASSENGER_ARRIVE_RADIUS,
  PASSENGER_SPEED,
  advancePassenger,
  callPassenger,
  exitPassenger,
  passengerSeated,
  passengerVisible,
  spawnPassenger,
  waitingSpot,
} from '../src/world/passenger-walk.js';

/** Run the walk until it reports a transition, or give up after `limit` seconds. */
function run(state, seconds, step = 1 / 60) {
  let current = state;
  let done = null;
  for (let t = 0; t < seconds && !done; t += step) {
    const next = advancePassenger(current, step);
    current = next.state;
    done = next.done;
  }
  return { state: current, done };
}

test('a new fare puts a waiting passenger on the pavement', () => {
  const state = spawnPassenger({ fareId: 'req-1', stopId: 'studio-808', x: 4, z: -2 });
  assert.equal(state.phase, 'waiting');
  assert.equal(passengerVisible(state), true);
  assert.equal(passengerSeated(state), false);
  // Standing still: a walk tick against their own spot moves nobody.
  const still = advancePassenger(state, 0.5);
  assert.equal(still.done, null);
  assert.equal(still.state.x, 4);
  assert.equal(still.state.z, -2);
  assert.equal(still.state.moving, false);
});

test('the passenger walks to the car and is only seated when they reach it', () => {
  const start = spawnPassenger({ fareId: 'req-1', x: 0, z: 0 });
  const called = callPassenger(start, { x: 6, z: 0 });
  assert.equal(called.phase, 'boarding');
  const quarter = run(called, 1);
  assert.equal(quarter.done, null);
  assert.ok(quarter.state.x > 0, 'the passenger actually moved');
  assert.ok(quarter.state.x < 6, 'and has not arrived in one second');
  assert.equal(quarter.state.phase, 'boarding');
  // 6 m at 1.4 m/s is a little over four seconds.
  const arrived = run(called, 8);
  assert.equal(arrived.done, 'seated');
  assert.equal(arrived.state.phase, 'seated');
  assert.equal(passengerVisible(arrived.state), false);
  assert.equal(passengerSeated(arrived.state), true);
});

test('the walk pace is the pace the module promises', () => {
  const called = callPassenger(spawnPassenger({ x: 0, z: 0 }), { x: 50, z: 0 });
  const one = advancePassenger(called, 1);
  assert.ok(Math.abs(one.state.x - PASSENGER_SPEED) < 0.001);
  assert.ok(PASSENGER_SPEED > 0.5 && PASSENGER_SPEED < 3);
  assert.ok(PASSENGER_ARRIVE_RADIUS > 0);
});

test('they step out to the side of the car and walk into the destination', () => {
  const seated = { ...spawnPassenger({ fareId: 'req-1', x: 0, z: 0 }), phase: 'seated' };
  const left = exitPassenger(seated, { x: 10, z: 10, toX: 10, toZ: 0 });
  assert.equal(left.phase, 'walking');
  assert.equal(passengerVisible(left), true);
  // Car at (10,10), door at (10,0): the step out is sideways, not forward.
  assert.ok(left.x > 10, 'stepped out to the side of the car');
  assert.ok(Math.abs(left.z - 10) < 0.001, 'and did not move toward the door yet');
  assert.equal(left.targetX, 10);
  assert.equal(left.targetZ, 0);
  const gone = run(left, 20);
  assert.equal(gone.done, 'walkedOff');
  assert.equal(gone.state.phase, 'gone');
  assert.equal(passengerVisible(gone.state), false);
});

test('a cab parked on the doorstep still leaves a stride to walk', () => {
  // The live run found this: a car exactly on the entrance collapsed the exit
  // to the stepped-out point, so the passenger vanished instead of walking.
  const seated = { ...spawnPassenger({ x: 0, z: 0 }), phase: 'seated' };
  const left = exitPassenger(seated, { x: -40, z: -32, toX: -40, toZ: -32 });
  assert.equal(left.phase, 'walking');
  const first = advancePassenger(left, 1 / 60);
  assert.equal(first.done, null, 'the walk is real, not instant');
  const gone = run(left, 10);
  assert.equal(gone.done, 'walkedOff');
});

test('only a waiting passenger is called and only a seated one gets out', () => {
  const waiting = spawnPassenger({ x: 0, z: 0 });
  const boarding = callPassenger(waiting, { x: 5, z: 0 });
  assert.equal(callPassenger(boarding, { x: 9, z: 0 }).targetX, 5, 'a second call is ignored');
  assert.equal(exitPassenger(waiting, { x: 1, z: 1, toX: 0, toZ: 0 }).phase, 'waiting');
});

test('the passenger turns to face the way they are walking', () => {
  const called = callPassenger(spawnPassenger({ x: 0, z: 0, heading: 0 }), { x: 0, z: 10 });
  let state = called;
  for (let i = 0; i < 90; i += 1) state = advancePassenger(state, 1 / 60).state;
  // Walking along +z in this world is heading 0, and the figure starts there.
  assert.ok(Math.abs(state.heading) < 0.05);
  const east = callPassenger(spawnPassenger({ x: 0, z: 0 }), { x: 30, z: 0 });
  let turned = east;
  for (let i = 0; i < 90; i += 1) turned = advancePassenger(turned, 1 / 60).state;
  assert.ok(Math.abs(turned.heading - Math.PI / 2) < 0.1, 'faces +x when walking east');
});

test('the waiting spot stands the passenger off the door, not in it', () => {
  const spot = waitingSpot({ x: 0, z: 0 });
  assert.ok(spot.x > 0 && spot.z > 0);
  const wide = waitingSpot({ x: 3, z: 4 }, { offset: 4 });
  assert.equal(wide.x, 7);
  assert.equal(wide.z, 8);
});
