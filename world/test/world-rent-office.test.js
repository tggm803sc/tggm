import test from 'node:test';
import assert from 'node:assert/strict';
import { collectKeys, payRent, readApartment, rentStatus, signLease } from '../src/world/life/apartments.js';
import { openLifeHub } from '../src/world/ui/life-hub.js';

function tenant(cash = 5000, signingDay = 1) {
  const save = { profile: { cash }, world: { day: signingDay, entry: { mode: 'new-life', stage: 'charlotte' } } };
  return collectKeys(signLease(save, { unitId: '2b', firstKey: true, day: signingDay }).save).save;
}

test('late payments stay anchored to the first due day and receipts survive reload', () => {
  const start = tenant();
  const first = payRent(start, { day: 94, at: 123, expectedDueDay: 31 });
  assert.ok(first.ok);
  assert.equal(first.save.profile.cash, 4140);
  assert.equal(first.save.modified, 123);
  assert.equal(first.save.world.life.apartment.keys, true);
  assert.equal(first.receipt.firstDueDay, 31);
  const reloaded = JSON.parse(JSON.stringify(first.save));
  const debt = rentStatus(reloaded, { day: 94 });
  assert.equal(debt.nextDueDay, 61);
  assert.equal(debt.periodsDue, 2);
  assert.equal(debt.balanceDue, 1720);
  assert.deepEqual(debt.receipts, [first.receipt]);
  assert.deepEqual(debt.paidDays, [1, 94]);
  const repeated = payRent(reloaded, { day: 94, expectedDueDay: 31 });
  assert.equal(repeated.ok, false);
  assert.equal(repeated.save, reloaded);
  const rest = payRent(reloaded, { day: 94, all: true, expectedDueDay: 61 });
  assert.ok(rest.ok);
  assert.equal(rest.save.profile.cash, 2420);
  assert.equal(rest.receipt.lastDueDay, 91);
  assert.equal(rest.receipt.periods, 2);
  assert.equal(rentStatus(rest.save, { day: 94 }).nextDueDay, 121);
  assert.equal(payRent(rest.save, { day: 94 }).ok, false);
});

test('funds are checked against the selected amount with no partial debits', () => {
  const start = tenant(1000);
  const full = payRent(start, { day: 94, all: true });
  assert.equal(full.ok, false);
  assert.equal(full.save, start);
  assert.equal(start.profile.cash, 1000);
  const first = payRent(start, { day: 94 });
  assert.equal(first.save.profile.cash, 140);
  const second = payRent(first.save, { day: 94 });
  assert.equal(second.ok, false);
  assert.equal(second.save, first.save);
  assert.equal(rentStatus(first.save, { day: 94 }).balanceDue, 1720);
});

function installDocument(t) {
  class Element {
    nodeType = 1;
    children = [];
    events = {};
    attributes = {};
    dataset = {};
    style = {};
    textContent = '';
    constructor(tag) { this.tag = tag; }
    append(...items) { this.children.push(...items); }
    appendChild(item) { this.children.push(item); return item; }
    replaceChildren(...items) { this.children = items; }
    setAttribute(key, value) { this.attributes[key] = value; }
    addEventListener(key, fn) { this.events[key] = fn; }
    set innerHTML(_value) { this.children = []; }
    remove() {}
    focus() {}
  }
  const doc = {
    createElement: (name) => new Element(name),
    createTextNode: (value) => ({ nodeType: 3, textContent: value }),
    getElementById: () => null,
    body: new Element('body'),
    head: new Element('head'),
    addEventListener() {},
    removeEventListener() {},
  };
  const original = globalThis.document;
  globalThis.document = doc;
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document; });
}

function find(universe, pattern) {
  return (pattern.test(universe.textContent) ? universe : undefined)
    || (universe.children || []).map(node => find(node, pattern)).find(Boolean);
}

test('a leased save without keys is sent to the office, where recovery preserves its lease and money', (t) => {
  installDocument(t);
  const save = tenant(2200);
  save.world.life.apartment.keys = false;
  const legacy = JSON.parse(JSON.stringify(save));
  const prior = readApartment(legacy);
  let writes = 0;
  const hub = openLifeHub({ save: legacy, onSave() { writes++; } });
  assert.ok(find(hub.root, /Pick up your keys at the leasing office/));
  assert.equal(find(hub.root, /^Collect$/), undefined);
  assert.equal(writes, 0);

  // The existing physical office uses collectKeys directly for a signed tenant.
  const recovered = collectKeys(legacy, 123);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.save.profile.cash, legacy.profile.cash);
  const continued = JSON.parse(JSON.stringify(recovered.save));
  const apartment = readApartment(continued);
  assert.equal(apartment.keys, true);
  assert.deepEqual(apartment.lease, prior.lease);
  assert.deepEqual(apartment.rentPaid, prior.rentPaid);
  assert.deepEqual(apartment.movedIn, prior.movedIn);
  assert.equal(collectKeys(continued, 321).save, continued);
});

test('the tenant panel requires confirmation and then shows the persisted receipt', (t) => {
  installDocument(t);
  let save = tenant(2200);
  save.world.day = 94;
  let writes = 0;
  const hub = openLifeHub({ save, onSave(next) { save = next; writes++; } });
  assert.equal(find(hub.root, /Review full balance/).disabled, true);
  find(hub.root, /Review \$860 payment/).events.click();
  assert.equal(writes, 0);
  find(hub.root, /^Cancel$/).events.click();
  assert.equal(writes, 0);
  find(hub.root, /Review \$860 payment/).events.click();
  find(hub.root, /^Confirm payment$/).events.click();
  assert.equal(writes, 1);
  assert.equal(save.profile.cash, 1340);
  assert.ok(find(hub.root, /^Recent rent receipts$/));
  assert.ok(find(hub.root, /paid day 94 · due day 31/));
});
