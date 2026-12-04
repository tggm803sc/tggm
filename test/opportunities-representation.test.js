import test from 'node:test';
import assert from 'node:assert/strict';

import { OPPORTUNITY_TEMPLATES, opportunityRequirement } from '../src/world/opportunities.js';

const template = OPPORTUNITY_TEMPLATES.find((entry) => entry.id === 'crown-label-showcase');

function saveWithContract(contract = null) {
  return {
    profile: { careerId: 'artist', reputation: 20 },
    world: {
      day: 2,
      career: { careerId: 'artist', xp: 400 },
      representation: { contract },
    },
  };
}

test('agency-secured opportunity stays locked without a matching active agreement', () => {
  assert.equal(opportunityRequirement(template, saveWithContract(), { day: 2 }).ok, false);
  assert.equal(opportunityRequirement(template, saveWithContract({
    status: 'active',
    endsDay: 10,
    unlocks: ['radio-rotation'],
  }), { day: 2 }).ok, false);
});

test('the correct active representative unlocks its career opportunity', () => {
  const result = opportunityRequirement(template, saveWithContract({
    status: 'active',
    endsDay: 10,
    unlocks: ['label-showcase'],
  }), { day: 2 });
  assert.equal(result.ok, true);
});

test('expired representation cannot keep agency opportunities open', () => {
  const result = opportunityRequirement(template, saveWithContract({
    status: 'active',
    endsDay: 1,
    unlocks: ['label-showcase'],
  }), { day: 2 });
  assert.equal(result.ok, false);
});
