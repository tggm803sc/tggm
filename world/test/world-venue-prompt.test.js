import test from 'node:test';
import assert from 'node:assert/strict';

import { ringPrompt } from '../src/world/game/venue-prompt.js';
import { venueById } from '../src/world/venues.js';
import { applyCareerWork, careerWork } from '../src/world/careers.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';

const VAULT = venueById('the-vault');
const HOURS = '20:00 – 03:00';

function careerOffer(overrides = {}) {
  return {
    available: true,
    venue: { id: VAULT.id },
    track: { verb: 'run a session for a paying artist' },
    pay: 260,
    rank: { name: 'Beat maker' },
    ...overrides,
  };
}

function sideOffer(overrides = {}) {
  return { id: 'vault-encore-slot', available: true, verb: 'play the encore slot', pay: 180, ...overrides };
}

test('the activity ring always offers the room’s own activity', () => {
  const prompt = ringPrompt({ ring: 'activity', venue: VAULT, open: true, career: careerOffer(), side: sideOffer(), hoursLabel: HOURS });
  assert.equal(prompt.action, 'activity');
  assert.equal(prompt.label, `Press E to ${VAULT.activity.prompt}`);
  assert.ok(!prompt.label.includes('career'), 'career work does not hijack the activity ring');
});

test('the work station pays the career before side work and the shift', () => {
  const prompt = ringPrompt({
    ring: 'shift',
    venue: VAULT,
    open: true,
    career: careerOffer(),
    side: sideOffer(),
    shiftDone: false,
    hoursLabel: HOURS,
  });
  assert.equal(prompt.action, 'career');
  assert.equal(prompt.label, 'Press E to run a session for a paying artist · $260 · Beat maker');
  assert.equal(prompt.career.pay, 260);
});

test('side work takes the station when the career is not offered here', () => {
  const elsewhere = careerOffer({ venue: { id: 'neon-room' } });
  const prompt = ringPrompt({ ring: 'shift', venue: VAULT, open: true, career: elsewhere, side: sideOffer(), hoursLabel: HOURS });
  assert.equal(prompt.action, 'side');
  assert.equal(prompt.label, 'Press E to play the encore slot · $180');

  const doneToday = careerOffer({ available: false });
  assert.equal(
    ringPrompt({ ring: 'shift', venue: VAULT, open: true, career: doneToday, side: sideOffer(), hoursLabel: HOURS }).action,
    'side',
    'a career day used up does not block side work',
  );
});

test('the ordinary shift is the fallback, and says when it is already done', () => {
  const unused = careerOffer({ available: false });
  const shift = ringPrompt({ ring: 'shift', venue: VAULT, open: true, career: unused, side: null, hoursLabel: HOURS });
  assert.equal(shift.action, 'shift');
  assert.equal(shift.label, `Press E to ${VAULT.shift.prompt} · $${VAULT.shift.pay}`);

  const done = ringPrompt({ ring: 'shift', venue: VAULT, open: true, career: null, side: null, shiftDone: true, hoursLabel: HOURS });
  assert.equal(done.action, 'shift-done');
  assert.equal(done.label, 'Shift done today · back tomorrow');
});

test('a closed venue offers nothing but the way out', () => {
  for (const ring of ['activity', 'shift']) {
    const prompt = ringPrompt({ ring, venue: VAULT, open: false, career: careerOffer(), side: sideOffer(), hoursLabel: HOURS });
    assert.equal(prompt.action, 'closed');
    assert.equal(prompt.label, `${VAULT.name} is closed · doors ${HOURS}`);
  }
  const exit = ringPrompt({ ring: 'exit', venue: VAULT, open: false, hoursLabel: HOURS });
  assert.equal(exit.action, 'leave');
  assert.equal(exit.label, `Press E to leave ${VAULT.name}`);
});

test('unknown rings and missing venues stay quiet', () => {
  assert.equal(ringPrompt({ ring: 'npc', venue: VAULT, open: true }).action, 'none');
  assert.equal(ringPrompt({ ring: 'shift', venue: null, open: true }).action, 'none');
});

test('a support bill is named at the ring, and a worked night is refused', () => {
  const support = { artistName: 'Kite Season', guarantee: 285 };
  const bill = ringPrompt({ ring: 'activity', venue: VAULT, open: true, hoursLabel: HOURS, support });
  assert.equal(bill.action, 'activity');
  assert.equal(bill.label, 'Press E to open for Kite Season · $285 guarantee');
  assert.equal(bill.support.artistName, 'Kite Season');

  const worked = ringPrompt({ ring: 'activity', venue: VAULT, open: true, hoursLabel: HOURS, worked: true });
  assert.equal(worked.action, 'worked');
  assert.equal(worked.label, `${VAULT.activity.prompt} done today · back tomorrow`);

  assert.equal(
    ringPrompt({ ring: 'activity', venue: VAULT, open: true, hoursLabel: HOURS, support, worked: true }).action,
    'activity',
    'the accepted bill outranks an earlier activity on the same night',
  );
});

test('a support bill opens the ring outside ordinary hours, and nothing else', () => {
  const support = { artistName: 'Kite Season', guarantee: 285 };
  const late = ringPrompt({ ring: 'activity', venue: VAULT, open: false, hoursLabel: HOURS, support });
  assert.equal(late.action, 'activity');
  assert.equal(late.label, 'Press E to open for Kite Season · $285 guarantee · late door');

  assert.equal(
    ringPrompt({ ring: 'activity', venue: VAULT, open: false, hoursLabel: HOURS }).action,
    'closed',
    'a closed room stays closed without a bill',
  );
  assert.equal(
    ringPrompt({ ring: 'shift', venue: VAULT, open: false, hoursLabel: HOURS, support }).action,
    'closed',
    'the work station stays shut even when the bill is on',
  );
});


test('the Vault entrepreneur shift discloses pay and no fee before settling only once', () => {
  const { save } = createCareerSave({
    profile: { id: 'vault-cost-fixture', name: 'Disposable shift', careerId: 'entrepreneur', cash: 900, districtId: 'runway' },
  });
  const day = 1;
  const hour = 21;
  const action = { venueId: VAULT.id, day, hour };
  const work = careerWork(save, { day, hour });
  const offer = ringPrompt({ ring: 'shift', venue: VAULT, open: true, career: work, hoursLabel: HOURS });
  assert.equal(offer.action, 'career');
  assert.equal(offer.label, 'Press E to close the room deal · Earn $320 · No shift fee · Hustler');
  assert.equal(offer.career.pay, 320);

  const closed = ringPrompt({ ring: 'shift', venue: VAULT, open: false, career: careerWork(save, { day, hour: 12 }), hoursLabel: HOURS });
  assert.equal(closed.label, 'The Vault is closed · doors 20:00 – 03:00');
  assert.equal(applyCareerWork(save, { ...action, hour: 12 }), null);
  assert.equal(applyCareerWork(save, { ...action, venueId: 'harborline' }), null);

  const result = applyCareerWork(save, action);
  assert.equal(result.cash, 320);
  assert.equal(result.save.profile.cash, save.profile.cash + 320, 'no fee or extra award');
  assert.equal(result.save.world.career.history.length, 1);
  assert.equal(applyCareerWork(result.save, action), null, 'ordinary duplicate settlement is refused');

  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  assert.ok(writeSave(result.save, storage).ok);
  const restored = loadSave(result.save.slot, storage).save;
  assert.equal(restored.profile.cash, 1220);
  assert.equal(restored.world.career.history.length, 1);
  assert.equal(applyCareerWork(restored, action), null, 'restored duplicate settlement is refused');

  const worked = careerWork(restored, { day, hour });
  const closedOut = ringPrompt({
    ring: 'shift', venue: VAULT, open: true, career: worked,
    shiftDone: worked.workedToday && worked.venue?.id === VAULT.id, hoursLabel: HOURS,
  });
  assert.deepEqual(closedOut, { action: 'shift-done', label: 'Shift done today · back tomorrow' });
});
