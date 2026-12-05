import test from 'node:test';
import assert from 'node:assert/strict';

import { VENUES, applyVenueAction, emptyVenueState } from '../src/world/venues.js';
import { VENUE_ACTIVITY_SCRIPTS, venueActivityScript } from '../src/world/venue-activities.js';

test('every enterable venue has a playable activity sequence and outcome', () => {
  for (const venue of VENUES) {
    const script = venueActivityScript(venue.id);
    assert.ok(script, `${venue.id} has an activity script`);
    assert.ok(script.action, `${venue.id} names its outcome action`);
    assert.equal(
      script.kind === 'sequencer' || script.kind === 'dialogue' || script.kind === 'event',
      true,
      `${venue.id} has a supported activity kind`,
    );

    if (script.kind === 'dialogue') {
      assert.ok(script.lines.length >= 2, `${venue.id} has dialogue`);
      assert.ok(script.prompt.length > 8, `${venue.id} has a choice prompt`);
      assert.ok(script.options.length >= 2, `${venue.id} offers a real choice`);
      assert.equal(new Set(script.options.map((option) => option.id)).size, script.options.length, `${venue.id} choice ids are unique`);
    }

    const outcome = applyVenueAction(venue.id, emptyVenueState(), script.action, { day: 1 });
    assert.ok(outcome, `${venue.id}/${script.action} resolves to a payout`);
    assert.ok(outcome.cash > 0 && outcome.xp > 0, `${venue.id} activity pays and advances`);
    const repeat = applyVenueAction(venue.id, outcome.state, script.action, { day: 1 });
    assert.equal(repeat, null, `${venue.id} activity is locked for the same day`);
  }
});

test('activity scripts and venue ids stay in lockstep', () => {
  assert.deepEqual(Object.keys(VENUE_ACTIVITY_SCRIPTS).sort(), VENUES.map((venue) => venue.id).sort());
  assert.equal(venueActivityScript('unknown-venue'), null);
});
