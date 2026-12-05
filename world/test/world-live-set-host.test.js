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
import { createHeadlessSession } from './fixtures/world-session.js';
import { missionById } from '../src/world/data/story.js';
import { venueById, venueForSet } from '../src/world/venues.js';
import { defaultPattern, mountSequencer } from '../src/world/game/sequencer.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();
after(() => dom.restore());

const audio = { success() {}, fail() {}, step() {} };

/** A DJ save that has cleared the two missions before "Play It for the City". */
function saveBeforeNeonRoom() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Abel Cross' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile: { ...profile, cash: 4200, reputation: 12, xp: 900 }, now: 20 });
  assert.equal(created.ok, true);
  return {
    ...created.save,
    progress: {
      ...created.save.progress,
      missionsCompleted: ['m1-01-deadline-gate-9', 'm1-02-the-room'],
    },
  };
}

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

/**
 * The wiring test: the helper is only worth anything if the session feeds it the
 * mission's venue. This walks "Play It for the City" to the booth — dispatch for
 * the drive and the line check, then the real interact at the real trigger — and
 * reads the panel the player would have open. Dropping `missionVenueId` from the
 * call, or resolving the room before the mission is known, fails here.
 */
test('the session plays the street set in the Neon Room, credited to Nia', () => {
  const { session, container, toasts } = createHeadlessSession({ dom, save: saveBeforeNeonRoom() });

  session.start('m1-03-play-it-for-the-city');
  assert.equal(session.debugState.sceneId, 'scene-district', 'the set is played from the street');
  assert.equal(session.debugState.venue, null, 'and there is no interior to resolve a room from');

  // The drive, the hello and the line check are the same events the scene sends.
  ['enter-vehicle', 'arrive-venue', 'dialogue-complete', 'soundcheck-done'].forEach((type) => {
    const result = session.debugDispatch(type);
    assert.equal(result.ok, true, `${type} advances the mission`);
  });
  assert.equal(session.objective, 'play-live-set', 'the live set is the open objective');

  const booth = session.debugTriggers.booth;
  assert.ok(booth, 'the booth has an anchor in the street');
  session.debugTeleport(booth.x, booth.z);
  session.tapInteract();
  session.debugTick(1 / 60);

  const head = container.querySelector('.w-modal-head');
  const kicker = head?.querySelector('.w-kicker');
  const heading = head?.querySelector('h2');
  const review = container.querySelector('.w-btn.accent');
  assert.ok(review, 'the booth opened the sequencer');
  assert.equal(kicker.textContent, 'THE NEON ROOM · MIDTOWN', 'the console names the room, not the street');
  assert.equal(heading.textContent, 'Live Set');

  review.click();
  const verdict = container.querySelector('.w-seq-verdict').textContent;
  assert.match(verdict, /^Nia listens/, 'the room’s host reviews the set');
  assert.doesNotMatch(verdict, /Maya/, 'Studio 808’s engineer is not in this room');
  assert.ok(
    toasts.includes('The room moves. Nia stops taking notes.'),
    'the session credits the review to Nia, not the default name',
  );
  assert.ok(!toasts.some((message) => message.includes('Maya')), 'no toast credits Maya');
});
