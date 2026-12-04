import test from 'node:test';
import assert from 'node:assert/strict';

import { DISTRICT_BUILDINGS, DISTRICT_LANDMARKS, NEON_SIGNS, RETAIL_UNITS } from '../src/world/data/district.js';
import { VENUES, applyVenueAction, venueActivityOutcome, venueById } from '../src/world/venues.js';
import { venueActivityScript } from '../src/world/venue-activities.js';
import { payVenueActivity, planVenueActivity } from '../src/world/venue-activity-run.js';

const ID = 'meridian-talent-exchange';

test('Meridian Talent Exchange is a real mapped, enterable district location', () => {
  const building = DISTRICT_BUILDINGS.find((entry) => entry.id === 'west-annex');
  const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === ID);
  const venue = venueById(ID);

  assert.equal(building.name, 'Meridian Talent Exchange');
  assert.equal(building.landmarkId, ID);
  assert.equal(building.storefront, true);
  assert.ok(RETAIL_UNITS['west-annex'].some((unit) => unit.name === 'MERIDIAN TALENT EXCHANGE'));
  assert.equal(landmark.name, 'Meridian Talent Exchange');
  assert.deepEqual(landmark.entrance, { x: -124, z: 136 });
  assert.ok(NEON_SIGNS.some((sign) => sign.id === 'sign-talent-exchange'));
  assert.equal(venue.name, landmark.name);
  assert.deepEqual(venue.entrance, landmark.entrance);
});

test('Talent Exchange meeting uses the existing office and cast interaction contract', () => {
  const venue = venueById(ID);
  const script = venueActivityScript(ID);

  assert.equal(venue.kind, 'office');
  assert.equal(venue.npc.id, 'deuce-hamilton');
  assert.equal(venue.extraNpcs[0].id, 'imani-rowe');
  assert.equal(script.kind, 'dialogue');
  assert.equal(script.action, 'brief');
  assert.deepEqual(script.options.map((option) => option.id), ['independent', 'limited', 'introductions']);
  assert.deepEqual(venueActivityOutcome(ID, 'brief'), {
    counter: 'briefings',
    cash: 120,
    reputation: 4,
    xp: 80,
    line: 'Representation brief reviewed. Deuce logged the meeting and left every term open for review.',
  });
});

test('Talent Exchange activity settles once per in-game day through the shared venue ledger', () => {
  const firstPlan = planVenueActivity(ID, {}, 12, 12);
  assert.equal(firstPlan.status, 'ready');

  const first = payVenueActivity(ID, {}, 12, 12, 12);
  assert.ok(first);
  assert.equal(first.cash, 120);
  assert.equal(first.reputation, 4);
  assert.equal(first.xp, 80);
  assert.equal(first.state.briefings, 1);
  assert.equal(first.state.lastActivityDay, 12);

  assert.equal(planVenueActivity(ID, first.state, 12, 12).status, 'locked');
  assert.equal(payVenueActivity(ID, first.state, 12, 12, 12), null);

  const nextDay = applyVenueAction(ID, first.state, 'brief', { day: 13, hour: 12, night: 13 });
  assert.ok(nextDay);
  assert.equal(nextDay.state.briefings, 2);
});
