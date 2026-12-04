import test from 'node:test';
import assert from 'node:assert/strict';

import { OPPORTUNITY_TEMPLATES, ensureOpportunities, opportunityRequirement, readOpportunities } from '../src/world/opportunities.js';

const template = OPPORTUNITY_TEMPLATES.find((entry) => entry.id === 'crown-label-showcase');

function saveWithContract(careerId = 'artist', contract = null) {
  return {
    profile: { careerId, reputation: 20 },
    world: {
      day: 2,
      career: { careerId, xp: 400 },
      representation: { contract },
    },
  };
}

test('agency-secured opportunity stays locked without a matching active agreement', () => {
  assert.equal(opportunityRequirement(template, saveWithContract(), { day: 2 }).ok, false);
  assert.equal(opportunityRequirement(template, saveWithContract('artist', {
    status: 'active',
    endsDay: 10,
    unlocks: ['radio-rotation'],
  }), { day: 2 }).ok, false);
});

test('the correct active representative unlocks its career opportunity', () => {
  const result = opportunityRequirement(template, saveWithContract('artist', {
    status: 'active',
    endsDay: 10,
    unlocks: ['label-showcase'],
  }), { day: 2 });
  assert.equal(result.ok, true);
});

test('expired representation cannot keep agency opportunities open', () => {
  const result = opportunityRequirement(template, saveWithContract('artist', {
    status: 'active',
    endsDay: 1,
    unlocks: ['label-showcase'],
  }), { day: 2 });
  assert.equal(result.ok, false);
});

test('publishing, screen, touring and creator agencies unlock their matching jobs', () => {
  const cases = [
    ['meridian-publishing-admin', 'producer', 'publishing-admin'],
    ['silverline-film-audition', 'actor', 'film-auditions'],
    ['atlas-regional-tour-routing', 'promoter', 'tour-routing'],
    ['signal-brand-campaign', 'creator', 'brand-campaigns'],
  ];
  for (const [id, careerId, unlock] of cases) {
    const job = OPPORTUNITY_TEMPLATES.find((entry) => entry.id === id);
    const result = opportunityRequirement(job, saveWithContract(careerId, {
      status: 'active',
      endsDay: 10,
      unlocks: [unlock],
    }), { day: 2 });
    assert.equal(result.ok, true, id);
  }
});

test('agency introductions are promoted onto the live district opportunity board', () => {
  const save = saveWithContract('artist', {
    status: 'active',
    endsDay: 10,
    unlocks: ['label-showcase'],
  });
  const result = ensureOpportunities(save, { day: 2, hour: 22, at: 500 });
  const offers = readOpportunities(result.save).offers;
  assert.ok(offers.some((offer) => offer.templateId === 'crown-label-showcase'));
  assert.equal(offers[0].templateId, 'crown-label-showcase');
});
