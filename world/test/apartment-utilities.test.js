import test from 'node:test';
import assert from 'node:assert/strict';
import { collectKeys, rentStatus, signLease, writeApartment } from '../src/world/life/apartments.js';
import { openUtilityAccount, payUtilityBill, utilityStatus } from '../src/world/life/apartment-utilities.js';

const day = (save, value) => ({ ...save, world: { ...save.world, day: value } });
const funds = (save, cash) => ({ ...save, profile: { ...save.profile, cash } });
const start = { profile: { cash: 100 }, world: { day: 4 } };
const leased = () => signLease(start, { unitId: '2b', firstKey: true, at: 1 }).save;
const keys = () => collectKeys(leased(), 2).save;

test('utilities require keys and start on the setup day with no backdated debt', () => {
  assert.equal(openUtilityAccount(start).ok, false);
  assert.equal(openUtilityAccount(leased()).ok, false);
  const opened = openUtilityAccount(day(keys(), 104), 3);
  assert.equal(opened.ok, true);
  assert.equal(opened.save.profile.cash, 100);
  assert.equal(utilityStatus(opened.save).nextDueDay, 134);
  assert.equal(utilityStatus(day(opened.save, 133)).balance, 0);
  assert.equal(openUtilityAccount(opened.save).ok, false);
  const oldLease = writeApartment(opened.save, { lease: { ...leased().world.life.apartment.lease, signedAt: 100 } });
  assert.equal(utilityStatus(oldLease).active, false);
});

test('past-due utilities accrue, charge cash exactly once and persist separately from rent and laundry', () => {
  const opened = openUtilityAccount(writeApartment(keys(), { laundry: { loads: 2 } }), 3).save;
  const due = day(funds(opened, 83.25), 64);
  const rent = rentStatus(due);
  const quote = { dueDay: 34, amount: 54 };
  assert.equal(utilityStatus(due).periods, 2);
  const paid = payUtilityBill(due, quote, 4);
  assert.equal(paid.ok, true);
  assert.equal(paid.save.profile.cash, 29.25);
  assert.deepEqual(rentStatus(paid.save), rent);
  assert.deepEqual(paid.save.world.life.apartment.laundry, { loads: 2 });
  const reloaded = JSON.parse(JSON.stringify(paid.save));
  assert.equal(utilityStatus(reloaded).nextDueDay, 94);
  assert.deepEqual(utilityStatus(reloaded).receipts, [{ amount: 54, paidDay: 64, firstDueDay: 34, lastDueDay: 64 }]);
  assert.equal(payUtilityBill(reloaded, quote).ok, false);
  assert.equal(utilityStatus(day(reloaded, 94)).balance, 27);
});

test('insufficient cash and stale confirmations never write or debit a save', () => {
  const save = day(openUtilityAccount(keys(), 3).save, 64);
  const stale = payUtilityBill(save, { dueDay: 34, amount: 27 });
  const poor = funds(save, 53.99);
  const declined = payUtilityBill(poor, { dueDay: 34, amount: 54 });
  assert.equal(stale.ok, false);
  assert.equal(stale.save, save);
  assert.equal(declined.ok, false);
  assert.equal(declined.save, poor);
  assert.deepEqual(utilityStatus(declined.save).receipts, []);
});
