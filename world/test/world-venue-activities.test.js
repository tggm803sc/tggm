import { streetShopMenu, visitStreetShop } from '../src/world/street-shops.js';
import test from 'node:test';
import assert from 'node:assert/strict';

import { VENUES, applyVenueAction, emptyVenueState } from '../src/world/venues.js';
import { VENUE_ACTIVITY_SCRIPTS, venueActivityScript } from '../src/world/venue-activities.js';
import { UPTOWN_VENUES, uptownClub } from '../src/world/uptown-club-catalog.js';

test('enterable venues have a scripted outcome or a dedicated residency or retail flow', () => {
  for (const venue of VENUES) {
    const script = venueActivityScript(venue.id);
    if (venue.activity.id === 'street-shop') {
      assert.equal(script, null, `${venue.id} does not have a second activity script`);
      assert.equal(applyVenueAction(venue.id, emptyVenueState(), 'street-shop', { day:1 }), null,
        `${venue.id} cannot mint a generic venue payout`);
      const save = {world:{day:1},profile:{cash:1000,avatar:{name:'Jordan'}}};
      const items = streetShopMenu(save, venue.id);
      assert.ok(items.length >= 2, `${venue.id} offers real products`);
      assert.equal(new Set(items.map(item=>item.id)).size, items.length);
      for (const {id, price, slot} of items) {
        const purchased = visitStreetShop(save, venue.id, id);
        assert.ok(purchased.ok, `${venue.id}/${id} is purchasable`);
        assert.equal(purchased.save.profile.cash, save.profile.cash - price);
        assert.equal(purchased.save.profile.avatar.drip[slot], id);
        const equippedAgain = visitStreetShop(purchased.save, venue.id, id);
        assert.ok(equippedAgain.ok);
        assert.equal(equippedAgain.save.profile.cash, purchased.save.profile.cash);
      }
      continue;
    }
    if (uptownClub(venue.id)) {
      // These stages settle timed, chosen setlists through the residency
      // ledger, not through the old generic once-a-day payout.
      assert.equal(venue.activity.id, 'residency');
      assert.equal(script, null);
      assert.equal(applyVenueAction(venue.id, emptyVenueState(), 'residency', { day: 1 }), null);
      continue;
    }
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

test('scripted activities, residencies, and dedicated retail cover every venue exactly once', () => {
  const retailIds = VENUES.filter(venue => venue.activity.id === 'street-shop').map(venue => venue.id);
  assert.deepEqual(retailIds.sort(), ['tgg-boutique', 'west-end-jewels']);
  const activityIds = [...Object.keys(VENUE_ACTIVITY_SCRIPTS), ...UPTOWN_VENUES.map(club => club.id), ...retailIds];
  assert.deepEqual(activityIds.sort(), VENUES.map(venue => venue.id).sort());
  assert.equal(venueActivityScript('unknown-venue'), null);
});
