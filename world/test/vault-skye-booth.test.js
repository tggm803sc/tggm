import test from 'node:test';
import assert from 'node:assert/strict';

import { characterById } from '../src/world/data/cast.js';
import { missionById } from '../src/world/data/story.js';
import { day4Beat, day4Mission } from '../src/world/day4-missions.js';
import { createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';

const id = 'm2-02-the-vault-set';

test('Skye gives booth feedback while Rome hosts and the player still builds and plays the Vault set', () => {
  const mission = missionById(id), definition = day4Mission(id);
  const encore = day4Beat(id, 'encore');
  assert.deepEqual(mission.objectives.map(x => x.id), ['build-set', 'hold-room', 'encore']);
  assert.equal(definition.venueId, 'the-vault');
  assert.equal(definition.giverId, 'rome-castellanos');
  assert.equal(encore.speakerId, 'rome-castellanos');
  assert.deepEqual(encore.lines.map(line => line.speakerId), ['rome-castellanos', 'skye-adeyemi', 'rome-castellanos']);
  assert.match(encore.lines[1].line, /^\[Booth comms\]/);
  const skye = characterById('skye-adeyemi');
  assert.match(skye.role, /The Vault resident/);
  assert.equal(skye.pronouns, 'they/them');
  assert.ok(skye.relationships.some(row => row.with === 'rome-castellanos'));
});

test('both existing player encore choices retain their effects and unlock Harborline Money', () => {
  const encore = day4Beat(id, 'encore');
  assert.deepEqual(encore.branch.options.map(x => [x.id, x.effects.flag, x.effects.cash]), [
    ['play-encore', 'vault-encore', 300], ['walk-off', 'vault-walkoff', 0],
  ]);
  for (const { id: choiceId } of encore.branch.options) {
    const initial = createMissionRun({ missionId: id }).run;
    const saved = dispatchMissionEvent(initial, { type: 'set-built' });
    const staged = dispatchMissionEvent(saved.run, { type: 'room-held' });
    const choice = dispatchMissionEvent(staged.run, { type: 'choose', choiceId });
    const settled = dispatchMissionEvent(choice.run, { type: 'dialogue-complete' });
    assert.equal(settled.complete, true);
    assert.ok(settled.rewards.unlocks.includes('m2-03-harborline-money'));
  }
});

test('Marisol’s community hall benefit and later rezoning hearing remain distinct native rooms', () => {
  assert.equal(day4Mission('m3-03-meridian-sound').sceneId, 'scene-venue-neon-room');
  assert.equal(day4Mission('m4-08-three-minutes').sceneId, 'scene-venue-meridian-hall');
  assert.equal(day4Mission('m3-03-meridian-sound').giverId, 'marisol-vega');
  assert.equal(day4Mission('m4-08-three-minutes').giverId, 'marisol-vega');
});
