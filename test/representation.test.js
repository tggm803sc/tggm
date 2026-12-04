import test from 'node:test';
import assert from 'node:assert/strict';

import {
  INDUSTRY_AGENCIES,
  INDUSTRY_AGENTS,
  acceptRepresentationOffer,
  declineRepresentationOffer,
  endRepresentation,
  ensureRepresentationOffers,
  expireRepresentation,
  readRepresentation,
  representationCommission,
  settleRepresentationCommission,
  representationSummary,
  recordAgentMeeting,
} from '../src/world/representation.js';

function careerSave(careerId = 'artist', reputation = 0) {
  return {
    profile: { careerId, cash: 500, reputation },
    world: { day: 1, career: { careerId, xp: 0 } },
  };
}

test('industry network registers distinct agencies and agents with valid agency links', () => {
  assert.equal(INDUSTRY_AGENCIES.length, 10);
  assert.equal(INDUSTRY_AGENTS.length, 10);
  for (const agent of INDUSTRY_AGENTS) {
    assert.ok(INDUSTRY_AGENCIES.some((agency) => agency.id === agent.agencyId), agent.id);
    assert.ok(agent.commissionPct > 0 && agent.commissionPct <= 30, agent.id);
    assert.ok(agent.termDays > 0, agent.id);
  }
});

test('representation offers are career-aware and do not reroll on reload during the same day', () => {
  const first = ensureRepresentationOffers(careerSave('actor', 5), { day: 3, at: 100 });
  const second = ensureRepresentationOffers(first.save, { day: 3, at: 200 });
  assert.ok(first.state.offers.length > 0);
  assert.ok(first.state.offers.every((offer) => ['vega-talent', 'studio-808-collective'].includes(offer.agencyId)));
  assert.deepEqual(second.state.offers, first.state.offers);
  assert.equal(second.save, first.save);
});

test('one active contract can be signed and its advance and signing reputation are paid once', () => {
  const board = ensureRepresentationOffers(careerSave('artist', 0), { day: 2, at: 100 });
  const offer = board.state.offers[0];
  const signed = acceptRepresentationOffer(board.save, offer.id, { day: 2, at: 200 });
  assert.equal(signed.ok, true);
  assert.equal(signed.contract.status, 'active');
  assert.equal(signed.save.profile.cash, 500 + offer.advance);
  assert.equal(signed.save.profile.reputation, offer.signingBonus);
  const second = acceptRepresentationOffer(signed.save, offer.id, { day: 2, at: 300 });
  assert.equal(second.ok, false);
  assert.equal(second.save, signed.save);
});

test('commission is calculated only as a transparent split of a real gross payout', () => {
  const board = ensureRepresentationOffers(careerSave('artist', 0), { day: 1, at: 100 });
  const signed = acceptRepresentationOffer(board.save, board.state.offers[0].id, { day: 1, at: 200 });
  const gross = representationCommission(signed.save, 1000);
  assert.equal(gross.gross, 1000);
  assert.equal(gross.commission, Math.round(1000 * signed.contract.commissionPct / 100));
  assert.equal(gross.net, gross.gross - gross.commission);
  const noContract = representationCommission(careerSave('artist'), 1000);
  assert.deepEqual(noContract, { gross: 1000, commission: 0, net: 1000, agentId: null });
});

test('declining is free and leaves the player independent', () => {
  const board = ensureRepresentationOffers(careerSave('actor', 5), { day: 1, at: 100 });
  const declined = declineRepresentationOffer(board.save, board.state.offers[0].id, { at: 200 });
  assert.equal(declined.ok, true);
  assert.equal(readRepresentation(declined.save).contract, null);
  assert.equal(readRepresentation(declined.save).history.at(-1).kind, 'declined');
  assert.equal(declined.save.profile.cash, 500);
});

test('contracts expire without auto-renewal and can be ended early without hidden fees', () => {
  const board = ensureRepresentationOffers(careerSave('actor', 5), { day: 1, at: 100 });
  const signed = acceptRepresentationOffer(board.save, board.state.offers[0].id, { day: 1, at: 200 });
  const early = endRepresentation(signed.save, { day: 2, at: 300 });
  assert.equal(early.ok, true);
  assert.equal(early.save.profile.cash, signed.save.profile.cash);
  assert.equal(representationSummary(early.save, { day: 2 }).contract.status, 'ended');

  const board2 = ensureRepresentationOffers(careerSave('artist', 0), { day: 1, at: 400 });
  const signed2 = acceptRepresentationOffer(board2.save, board2.state.offers[0].id, { day: 1, at: 500 });
  const expired = expireRepresentation(signed2.save, { day: signed2.contract.endsDay, at: 600 });
  assert.equal(expired.expired, true);
  assert.equal(expired.contract.status, 'expired');
  assert.equal(readRepresentation(expired.save).contract.status, 'expired');
});

test('invalid or stale offers cannot be signed', () => {
  const save = careerSave('artist', 0);
  const result = acceptRepresentationOffer(save, 'not-an-offer', { day: 1, at: 100 });
  assert.equal(result.ok, false);
  assert.equal(result.save, save);
});

test('agent meetings unlock trust-gated introductions and expired contracts cool down cleanly', () => {
  const promoter = careerSave('promoter', 5);
  const meeting = recordAgentMeeting(promoter, 'rome-castellanos', { at: 100 });
  assert.equal(meeting.ok, true);
  const board = ensureRepresentationOffers(meeting.save, { day: 1, at: 200 });
  assert.ok(board.state.offers.some((offer) => offer.agentId === 'rome-castellanos'));

  const actorBoard = ensureRepresentationOffers(careerSave('actor', 5), { day: 1, at: 300 });
  const signed = acceptRepresentationOffer(actorBoard.save, actorBoard.state.offers[0].id, { day: 1, at: 400 });
  const dayAfterExpiry = ensureRepresentationOffers(signed.save, { day: signed.contract.endsDay + 1, at: 500 });
  assert.equal(readRepresentation(dayAfterExpiry.save).contract.status, 'expired');
  assert.equal(dayAfterExpiry.state.offers.length, 0);
});

test('representation commissions are charged once on paid career payouts only', () => {
  const board = ensureRepresentationOffers(careerSave('artist', 0), { day: 1, at: 100 });
  const signed = acceptRepresentationOffer(board.save, board.state.offers[0].id, { day: 1, at: 200 });
  const paidSave = {
    ...signed.save,
    profile: { ...signed.save.profile, cash: signed.save.profile.cash + 1000 },
  };
  const settled = settleRepresentationCommission(paidSave, 1000, { sourceId: 'gig:neon:day-1', at: 300 });
  assert.equal(settled.gross, 1000);
  assert.equal(settled.commission, Math.round(1000 * signed.contract.commissionPct / 100));
  assert.equal(settled.netCash, 1000 - settled.commission);
  assert.equal(settled.save.profile.cash, paidSave.profile.cash - settled.commission);
  assert.equal(readRepresentation(settled.save).history.at(-1).kind, 'commission');

  const retry = settleRepresentationCommission(settled.save, 1000, { sourceId: 'gig:neon:day-1', at: 400 });
  assert.equal(retry.alreadySettled, true);
  assert.equal(retry.save, settled.save);
  assert.equal(retry.save.profile.cash, settled.save.profile.cash);
});
