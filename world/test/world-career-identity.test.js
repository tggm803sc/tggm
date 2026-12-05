/**
 * The career identity record: the one place the phone learns who the player is
 * and what they do. It must be derivable from a save alone, with no DOM.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createCareerSave } from '../src/world/save.js';
import { careerLabel, careerTrack } from '../src/world/careers.js';
import { careerIdentity } from '../src/world/career-identity.js';

const careerSave = () => {
  const created = createCareerSave({
    profile: {
      id: 'p-identity',
      name: 'Ade',
      careerId: 'producer',
      districtId: 'studio-row',
      avatar: { skin: 'medium', hair: 'crop', hairColor: 'black', outfit: 'male-suit' },
    },
    now: 12,
  });
  assert.equal(created.ok, true, created.message);
  return created.save;
};

test('identity joins the profile name to the career track and rank', () => {
  const save = careerSave();
  const identity = careerIdentity(save);
  assert.equal(identity.name, 'Ade');
  assert.equal(identity.track, careerLabel('producer'));
  assert.equal(identity.careerId, 'producer');
  assert.equal(identity.rank, careerTrack('producer').ranks[0].name);
  assert.equal(identity.xp, 0);
  assert.equal(identity.percent, 0);
  assert.equal(identity.nextRank, careerTrack('producer').ranks[1].name);
  assert.equal(identity.nextXp, careerTrack('producer').ranks[1].xp);
  assert.equal(identity.district, 'studio-row');
  assert.ok(identity.venue, 'no home venue for the career');
  assert.ok(identity.venueId, 'no home venue id for the career');
  assert.match(identity.line, new RegExp(identity.rank));
});

test('identity carries the saved look as usable colours', () => {
  const identity = careerIdentity(careerSave());
  assert.match(identity.look.skin, /^#[0-9a-f]{6}$/i);
  assert.match(identity.look.hair, /^#[0-9a-f]{6}$/i);
  assert.match(identity.look.outfit, /^#[0-9a-f]{6}$/i);
  assert.equal(typeof identity.look.hairStyle, 'string');
  assert.equal(typeof identity.look.outfitLabel, 'string');
});

test('identity follows career XP and never mutates the save', () => {
  const save = careerSave();
  const before = JSON.stringify(save);
  const grown = {
    ...save,
    world: { ...save.world, career: { ...save.world.career, careerId: 'producer', xp: 200 } },
  };
  const identity = careerIdentity(grown);
  assert.equal(identity.xp, 200);
  assert.ok(identity.percent > 0, 'a career with XP shows no progress');
  assert.equal(identity.rank, careerTrack('producer').ranks[1].name);
  assert.equal(JSON.stringify(save), before, 'careerIdentity mutated the save');
});

test('identity falls back instead of throwing on an empty save', () => {
  const identity = careerIdentity({});
  assert.equal(identity.name, 'Newcomer');
  assert.equal(identity.track, 'Unassigned');
  assert.equal(identity.rank, 'Unranked');
  assert.equal(identity.percent, 0);
  assert.equal(typeof identity.look, 'object');
});
