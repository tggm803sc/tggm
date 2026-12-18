import test from 'node:test';
import assert from 'node:assert/strict';

import { emptyVenueState } from '../src/world/venues.js';
import { planVenueActivity, payVenueActivity } from '../src/world/venue-activity-run.js';

test('Neon Room plans the sequencer branch instead of the dialogue branch', () => {
  const plan = planVenueActivity('neon-room', emptyVenueState(), 3);
  assert.equal(plan.status, 'ready');
  assert.equal(plan.kind, 'sequencer');
  assert.equal(plan.action, 'set');
  assert.equal(plan.script.kind, 'sequencer');
  assert.equal(plan.day, 3);
});

test('Neon Room sequencer payout pays once and relocks the same day', () => {
  const initial = emptyVenueState();
  const paid = payVenueActivity('neon-room', initial, 3, 23);
  assert.ok(paid);
  assert.equal(paid.cash, 180);
  assert.equal(paid.reputation, 3);
  assert.equal(paid.xp, 90);
  assert.equal(paid.state.sets, 1);
  assert.equal(paid.state.lastActivityDay, 3);

  const second = payVenueActivity('neon-room', paid.state, 3, 23);
  assert.equal(second, null);
  assert.equal(paid.state.sets, 1);

  const relock = planVenueActivity('neon-room', paid.state, 3);
  assert.equal(relock.status, 'locked');
  assert.equal(relock.kind, undefined);
  assert.equal(relock.action, 'set');
});

test('the sequencer payout opens again on a new in-game day', () => {
  const paid = payVenueActivity('neon-room', emptyVenueState(), 3, 23);
  const nextDay = planVenueActivity('neon-room', paid.state, 4);
  assert.equal(nextDay.status, 'ready');
  assert.equal(nextDay.kind, 'sequencer');
  const paidAgain = payVenueActivity('neon-room', paid.state, 4, 23);
  assert.equal(paidAgain.state.sets, 2);
  assert.equal(paidAgain.state.lastActivityDay, 4);
});

test('the plan rejects missing days and locks string day values defensively', () => {
  const invalid = planVenueActivity('neon-room', emptyVenueState(), null);
  assert.equal(invalid.status, 'invalid-day');
  assert.equal(payVenueActivity('neon-room', emptyVenueState(), null, 23), null);

  const legacyStringLock = planVenueActivity('neon-room', { ...emptyVenueState(), lastActivityDay: '3' }, 3);
  assert.equal(legacyStringLock.status, 'locked');
});

test('dialogue venues keep their own branch and action', () => {
  const plan = planVenueActivity('west-depot', emptyVenueState(), 3);
  assert.equal(plan.status, 'ready');
  assert.equal(plan.kind, 'dialogue');
  assert.equal(plan.action, 'rehearse');
  assert.ok(plan.script.lines.length >= 2);
});
