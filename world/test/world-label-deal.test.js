/**
 * Northside Label — the follow-on meeting.
 *
 * The offer is opened by a clean take, settled once when it is answered, and
 * remembered on the save. These tests pin all three, plus the door coordinate
 * the frontage draws and the buzzer reads.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LABEL_ADVANCE,
  LABEL_CAREER_XP,
  LABEL_FOLLOWING,
  LABEL_REPUTATION,
  NORTHSIDE_LABEL,
  PASS_REPUTATION,
  labelPrompt,
  passLabelDeal,
  readLabelDeal,
  signLabelDeal,
  unlockLabelOffer,
} from '../src/world/label-deal.js';
import { scoreTake } from '../src/world/studio-recording.js';
import { STUDIO_ROW_FRONTAGE } from '../src/world/game/studio-row.js';
import { createCareerSave, validateSave } from '../src/world/save.js';
import { readVenueState } from '../src/world/venues.js';

function baseSave() {
  return createCareerSave({
    profile: {
      id: 'northside-test',
      name: 'Ade Goode',
      careerId: 'producer',
      careerLabel: 'Producer',
      districtId: 'studio-row',
      cash: 1200,
      reputation: 8,
      xp: 400,
      energy: 90,
      skills: { performance: 2, writing: 3, production: 4, business: 1 },
    },
  }).save;
}

const cleanTake = scoreTake({ beatId: 'boom-bap', mixId: 'ride', hits: Array.from({ length: 12 }, () => ({ delta: 5 })) });
const roughTake = scoreTake({ beatId: 'boom-bap', mixId: 'dry', hits: [] });

test('only a clean take opens the label meeting', () => {
  assert.equal(cleanTake.grade, 'S');
  const rough = unlockLabelOffer(baseSave(), { take: roughTake, day: 1, hour: 23 });
  assert.equal(rough.ok, false);
  assert.equal(readLabelDeal(rough.save).status, 'none');

  const opened = unlockLabelOffer(baseSave(), { take: cleanTake, day: 1, hour: 23, at: 5000 });
  assert.equal(opened.ok, true);
  assert.equal(readLabelDeal(opened.save).status, 'offer');
  assert.equal(opened.offer.advance, LABEL_ADVANCE);
  assert.match(opened.offer.label, /Mastered/);

  // A second clean take does not replace the meeting already waiting.
  const again = unlockLabelOffer(opened.save, { take: cleanTake, day: 2, hour: 23 });
  assert.equal(again.already, true);
  assert.equal(readLabelDeal(again.save).offer.day, 1);
});

test('signing pays the advance once and writes one deal', () => {
  const opened = unlockLabelOffer(baseSave(), { take: cleanTake, day: 1, hour: 23 });
  const before = opened.save;
  const signed = signLabelDeal(before, { at: 8000 });
  assert.equal(signed.ok, true);

  const next = signed.save;
  assert.equal(next.profile.cash, before.profile.cash + LABEL_ADVANCE);
  assert.equal(next.profile.reputation, before.profile.reputation + LABEL_REPUTATION);
  assert.equal(next.profile.xp, before.profile.xp + signed.xp);
  assert.equal(next.world.career.xp, before.world.career.xp + LABEL_CAREER_XP);
  assert.equal(readVenueState(next, 'studio-808').following, LABEL_FOLLOWING);
  assert.equal(readLabelDeal(next).status, 'signed');
  assert.equal(readLabelDeal(next).deal.advance, LABEL_ADVANCE);
  assert.equal(validateSave(next).ok, true, JSON.stringify(validateSave(next).errors));

  // No second advance, from any path.
  const twice = signLabelDeal(next);
  assert.equal(twice.ok, false);
  assert.equal(twice.save.profile.cash, next.profile.cash);
  const laterTake = unlockLabelOffer(next, { take: cleanTake, day: 3, hour: 23 });
  assert.equal(laterTake.ok, false);
  assert.equal(labelPrompt(next).action, 'signed');
});

test('passing keeps the masters, pays the smaller reputation and is remembered', () => {
  const opened = unlockLabelOffer(baseSave(), { take: cleanTake, day: 2, hour: 22 });
  const before = opened.save;
  const passed = passLabelDeal(before, { at: 9000 });
  assert.equal(passed.ok, true);
  assert.equal(passed.save.profile.cash, before.profile.cash);
  assert.equal(passed.save.profile.reputation, before.profile.reputation + PASS_REPUTATION);
  assert.equal(readLabelDeal(passed.save).status, 'passed');
  assert.equal(labelPrompt(passed.save).action, 'passed');
  assert.equal(signLabelDeal(passed.save).ok, false);
  assert.equal(validateSave(passed.save).ok, true);
});

test('the buzzer on the frontage is the point the label answers', () => {
  const { x, z, buzzer } = STUDIO_ROW_FRONTAGE.labelOffice;
  assert.equal(NORTHSIDE_LABEL.point.x, buzzer.x);
  assert.equal(NORTHSIDE_LABEL.point.z, buzzer.z);
  assert.equal(buzzer.x, x);
  assert.ok(NORTHSIDE_LABEL.point.radius > 1);
  assert.match(NORTHSIDE_LABEL.point.label, /Northside/);

  // With no offer there is nothing to answer.
  assert.equal(labelPrompt(baseSave()).action, 'none');
});
