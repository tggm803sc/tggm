import test from 'node:test';
import assert from 'node:assert/strict';
import { readApartment, leaseQuote, signLease, collectKeys, moveInStep, setupStudio } from '../src/world/life/apartments.js';

function fresh(cash = 1100) {
  return {
    format: 'tgg-world-save',
    version: 1,
    profile: { name: 'Route QA', cash, avatar: {} },
    world: { day: 1, hour: 9, entry: { mode: 'new-life', stage: 'family-home' } },
  };
}

test('the first-key programme waives deposit and first month, with rent on day 30', () => {
  const signed = signLease(fresh(), { unitId: '2b', firstKey: true });
  assert.equal(signed.ok, true);
  assert.equal(signed.lease.number, '2B');
  assert.equal(signed.lease.deposit, 0);
  assert.equal(signed.lease.monthly, 860);
  assert.equal(signed.lease.paidTotal, 0);
  assert.equal(signed.lease.nextDueDay, 31);
  assert.equal(signed.save.profile.cash, 1100);
  assert.equal(readApartment(signed.save).lease.number, '2B');
});

test('the read-only First Key quote and final charge use the same terms', () => {
  const save = fresh(100);
  const snapshot = JSON.stringify(save);
  const quote = leaseQuote('2b', 12, { firstKey: true });
  assert.equal(quote.ok, true);
  assert.equal(quote.term.months, 12);
  assert.equal(quote.monthly, 860);
  assert.equal(quote.deposit, 0);
  assert.equal(quote.dueAtSigning, 0);
  assert.equal(JSON.stringify(save), snapshot);
  const signed = signLease(save, { unitId: '2b', termMonths: 12, firstKey: true });
  assert.equal(signed.lease.paidTotal, quote.dueAtSigning);
  assert.equal(signed.lease.monthly, quote.monthly);
  assert.equal(signed.lease.deposit, quote.deposit);
});

test('without the programme a new producer still cannot rent 2B', () => {
  const refused = signLease(fresh(), { unitId: '2b' });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /1,720/);
  assert.equal(fresh().profile.cash, 1100, 'the original save is untouched');
});

test('keys then boxes then studio are the real 2B order', () => {
  const signed = signLease(fresh(), { unitId: '2b', firstKey: true });
  assert.equal(moveInStep(signed.save, 'boxes').ok, false, 'boxes need keys');
  const keyed = collectKeys(signed.save);
  assert.equal(keyed.ok, true);
  assert.equal(moveInStep(keyed.save, 'studio').ok, false, 'studio needs the boxes upstairs');
  const boxed = moveInStep(keyed.save, 'boxes');
  assert.equal(boxed.ok, true);
  const studio = setupStudio(boxed.save);
  assert.equal(studio.ok, true);
  assert.equal(readApartment(studio.save).studio, true);
  assert.equal(readApartment(studio.save).movedIn.includes('boxes'), true);
});
