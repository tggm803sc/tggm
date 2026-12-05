import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAREER_LEVEL_THRESHOLDS,
  awardCareerProgress,
  careerLevelForXp,
  emptyCareerProgression,
  normalizeCareerProgression,
} from '../src/career-progression.js';
import { CAREER_OPTIONS } from '../src/player-profile.js';

test('progression model covers all seven canonical careers without adding story characters', () => {
  const progression = emptyCareerProgression();
  assert.deepEqual(Object.keys(progression), CAREER_OPTIONS.map(({ id }) => id));
  for (const entry of Object.values(progression)) {
    assert.deepEqual(entry, { xp: 0, reputation: 0, level: 1, completedMilestones: [] });
  }
});

test('career levels follow the shared XP thresholds', () => {
  assert.equal(careerLevelForXp(0), 1);
  for (let index = 1; index < CAREER_LEVEL_THRESHOLDS.length; index += 1) {
    assert.equal(careerLevelForXp(CAREER_LEVEL_THRESHOLDS[index] - 1), index);
    assert.equal(careerLevelForXp(CAREER_LEVEL_THRESHOLDS[index]), index + 1);
  }
});

test('one milestone awards XP and reputation once and reports a level-up', () => {
  const first = awardCareerProgress(emptyCareerProgression(), 'producer', {
    milestoneId: 'studio-808:first-approved-take',
    xp: 100,
    reputation: 12,
  });
  assert.equal(first.changed, true);
  assert.deepEqual(first.reward, {
    careerId: 'producer',
    milestoneId: 'studio-808:first-approved-take',
    xpAwarded: 100,
    reputationAwarded: 12,
    levelBefore: 1,
    levelAfter: 2,
    leveledUp: true,
  });
  assert.deepEqual(first.progression.producer, {
    xp: 100,
    reputation: 12,
    level: 2,
    completedMilestones: ['studio-808:first-approved-take'],
  });
  const retry = awardCareerProgress(first.progression, 'producer', {
    milestoneId: 'studio-808:first-approved-take',
    xp: 100,
    reputation: 12,
  });
  assert.equal(retry.changed, false);
  assert.equal(retry.reason, 'already-awarded');
  assert.deepEqual(retry.progression, first.progression);
});

test('awards affect only the selected career', () => {
  const result = awardCareerProgress(emptyCareerProgression(), 'event-promoter', {
    milestoneId: 'first-event-settled',
    xp: 250,
    reputation: 20,
  });
  assert.equal(result.progression['event-promoter'].xp, 250);
  assert.equal(result.progression.artist.xp, 0);
  assert.equal(result.progression.dj.reputation, 0);
});

test('unknown careers and malformed milestone IDs fail closed', () => {
  const initial = emptyCareerProgression();
  assert.equal(awardCareerProgress(initial, 'unknown', { milestoneId: 'x', xp: 10 }).reason, 'unknown-career');
  assert.equal(awardCareerProgress(initial, 'artist', { milestoneId: '  ' }).reason, 'invalid-milestone');
  assert.deepEqual(initial, emptyCareerProgression());
});

test('normalization bounds numbers, derives level, and removes unknown career keys', () => {
  const result = normalizeCareerProgression({
    artist: { xp: 260, reputation: 1_000_000, level: 99, completedMilestones: ['one', 'one', '', 4] },
    unknown: { xp: 9000 },
  });
  assert.deepEqual(result.artist, {
    xp: 260,
    reputation: 100000,
    level: 3,
    completedMilestones: ['one'],
  });
  assert.equal(Object.hasOwn(result, 'unknown'), false);
});


test('legacy career save keys migrate into canonical lanes without losing earned progress', () => {
  const migrated = normalizeCareerProgression({
    filmmaker: { xp: 220, reputation: 26, completedMilestones: ['filmmaker:maya:release-complete'] },
    creator: { xp: 200, reputation: 44, completedMilestones: ['creator:maya:release-complete'] },
    entrepreneur: { xp: 120, reputation: 10, completedMilestones: ['entrepreneur:airport-cargo:cargo-delivered'] },
    promoter: { xp: 290, reputation: 26, completedMilestones: ['promoter:airport-cargo:van-returned'] },
    'event-promoter': { xp: 300, reputation: 30, completedMilestones: ['event-promoter:maya:met'] },
  });
  assert.equal(migrated['actor-filmmaker'].xp, 220);
  assert.equal(migrated['content-creator'].xp, 200);
  assert.equal(migrated['entertainment-entrepreneur'].xp, 120);
  assert.equal(migrated['event-promoter'].xp, 300);
  assert.deepEqual(migrated['actor-filmmaker'].completedMilestones, ['actor-filmmaker:maya:release-complete']);
  assert.deepEqual(migrated['content-creator'].completedMilestones, ['content-creator:maya:release-complete']);
  assert.deepEqual(migrated['event-promoter'].completedMilestones, [
    'event-promoter:airport-cargo:van-returned',
    'event-promoter:maya:met',
  ]);
});
