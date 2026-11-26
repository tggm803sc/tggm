/**
 * The Neon Room's live set credits the room's own host.
 *
 * The set in "Play It for the City" is played from the street, not from the
 * interior, so the session had no venue in hand and fell back to the sequencer's
 * default name — Maya, who is Studio 808's engineer and has nothing to do with
 * the room. The room now comes from the mission that books it, and the sequencer
 * credits whoever that room's host is.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { missionById } from '../src/world/data/story.js';
import { venueById, venueForSet } from '../src/world/venues.js';
import { defaultPattern, mountSequencer } from '../src/world/game/sequencer.js';

const dom = installDom();
after(() => dom.restore());

const audio = { success() {}, fail() {}, step() {} };

test('the street live set belongs to the Neon Room and its own host', () => {
  const mission = missionById('m1-03-play-it-for-the-city');
  assert.equal(mission.implementation.venue, 'neon-room', 'the mission books the room it plays in');

  const room = venueForSet({ missionVenueId: mission.implementation.venue });
  assert.equal(room.id, 'neon-room');
  assert.equal(room.npc.name, 'Nia', 'the room’s host is the artist on the bill');
  assert.notEqual(room.npc.name, 'Maya', 'Studio 808’s engineer does not host this room');
});

test('an interior set keeps the room it is standing in', () => {
  const room = venueForSet({
    interior: venueById('the-vault'),
    missionVenueId: 'neon-room',
  });
  assert.equal(room.id, 'the-vault', 'the room in front of the player wins');
});

test('the sequencer credits the room host, not its default name', () => {
  const room = venueForSet({ missionVenueId: 'neon-room' });
  const root = dom.createElement('div');
  const sequencer = mountSequencer({
    root,
    audio,
    initial: { pattern: defaultPattern(), bpm: 92, title: 'The Neon Room — Live Set' },
    heading: room.name,
    reviewer: room.npc.name,
    reviewLabel: 'Play to the room',
  });

  root.querySelector('.w-btn.accent').click();

  const verdict = root.querySelector('.w-seq-verdict').textContent;
  assert.match(verdict, /^Nia listens/, 'the host reacts by name');
  assert.doesNotMatch(verdict, /Maya/, 'no default name leaks into the room');
  sequencer.close();
});
