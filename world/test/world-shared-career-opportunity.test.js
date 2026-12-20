import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { careerRoster, switchCareer } from '../src/world/careers.js';
import {
  acceptOpportunity, ensureOpportunities, readOpportunities, settleOpportunityAfterVenueWork,
} from '../src/world/opportunities.js';

test('a shared Studio 808 opportunity can hand off from Producer to DJ and pay only one career, even after Continue', () => {
  const initial = createCareerSave({
    profile: { id: 'qa-shared-opportunity', name: 'Shared Job QA', careerId: 'producer',
      districtId: 'studio-row', cash: 1000, reputation: 15, xp: 100 },
    now: 1000,
  });
  assert.ok(initial.ok, initial.message);
  const roster = save => Object.fromEntries(careerRoster(save).filter(row => ['producer', 'dj'].includes(row.id))
    .map(row => [row.id, { xp: row.xp, gigs: row.gigs }]));
  const finance = save => ({ cash: save.profile.cash, xp: save.profile.xp, reputation: save.profile.reputation });
  const hour = 18;
  let board, offer, day;
  for (day = 1; day <= 31; day++) {
    board = ensureOpportunities(initial.save, { day, hour, at: day * 1000 });
    offer = board.offers.find(item => item.templateId === 'studio-beat-pack');
    if (offer) break;
  }
  assert.ok(offer, 'the authored Producer/DJ Studio 808 beat pack must appear');
  const clock = { day, hour };
  const before = finance(board.save);
  const beforeTracks = roster(board.save);
  const accepted = acceptOpportunity(board.save, { id: offer.id, ...clock, at: 32000 });
  assert.ok(accepted.ok, accepted.message);
  const next = switchCareer(accepted.save, 'dj', { day, at: 33000 });
  assert.ok(next.ok, next.reason);
  assert.deepEqual(finance(next.save), before);
  const work = { venueId: 'studio-808', ...clock, at: 34000 };
  assert.ok(!settleOpportunityAfterVenueWork(next.save, { ...work, venueId: 'the-vault' }).settled);
  const paid = settleOpportunityAfterVenueWork(next.save, work);
  assert.ok(paid.settled, paid.message);
  assert.equal(paid.offer.id, offer.id);
  const paidFinance = { cash: before.cash + offer.pay, xp: before.xp + offer.xp,
    reputation: before.reputation + offer.reputation };
  assert.deepEqual(finance(paid.save), paidFinance);
  const expectedTracks = { producer: beforeTracks.producer,
    dj: { xp: beforeTracks.dj.xp + offer.careerXp, gigs: beforeTracks.dj.gigs + 1 } };
  assert.deepEqual(roster(paid.save), expectedTracks);

  const slots = new Map();
  const storage = { getItem: key => slots.get(key) ?? null, setItem: (key, value) => slots.set(key, value) };
  const wrote = writeSave(paid.save, storage);
  assert.ok(wrote.ok, wrote.message);
  const restored = loadSave(paid.save.slot, storage);
  assert.ok(restored.ok);
  const back = switchCareer(restored.save, 'producer', { day, at: 35000 });
  assert.ok(back.ok, back.reason);
  const repeated = settleOpportunityAfterVenueWork(back.save, { ...work, at: 36000 });
  assert.equal(repeated.settled, false);
  assert.deepEqual(finance(repeated.save), paidFinance);
  assert.deepEqual(roster(repeated.save), expectedTracks);
  assert.equal(readOpportunities(repeated.save).history.filter(item => item.id === offer.id && item.status === 'completed').length, 1);
});
