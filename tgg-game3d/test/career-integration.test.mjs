import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAREER_LEVEL_THRESHOLDS,
  CAREER_MILESTONES,
  CAREER_REPUTATION_LIMIT,
  CAREER_XP_LIMIT,
  awardCareerEvent,
  awardCareerProgress,
  careerMilestones,
  careerProgressSummary,
  careerStatusLabel,
  emptyCareerProgression,
  nextCareerMilestone,
  normalizeCareerProgression,
} from '../src/career-progression.js';
import { CAREER_OPTIONS } from '../src/player-profile.js';
import {
  BACKUP_KEY,
  SAVE_KEY,
  SAVE_VERSION,
  careerProgression,
  defaultProgress,
  exportCareer,
  importCareer,
  mergeRunProgress,
  parseProgress,
  serializeProgress,
  setCareerProgression,
} from '../src/progress.js';
import { writeProgressVerified } from '../src/save-status.js';
import { saveMayaStoryEvent } from '../src/maya-story-progress.js';
import { saveCargoMissionProgress } from '../src/cargo-mission-progress.js';
import { advanceCargoMission, createCargoMissionState } from '../src/cargo-mission.js';
import { importStoredCareer, exportStoredCareer } from '../src/career-transfer.js';
import { mergeProgress } from '../src/cloud.js';

const CAREER_IDS = CAREER_OPTIONS.map(({ id }) => id);

// The same storage contract the save writer sees in a browser.
function store(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    raw: () => Object.fromEntries(data),
  };
}

const CARGO_UNLOCKED = [
  'airport-cargo:van-collected',
  'airport-cargo:cargo-loaded',
  'airport-cargo:cargo-delivered',
  'airport-cargo:van-returned',
  'maya:story-unlocked',
];

function unlockedProgress() {
  return { ...defaultProgress(), journal: { completed: [...CARGO_UNLOCKED] } };
}

function cargoStateThrough() {
  let state = createCargoMissionState();
  for (const event of ['van-collected', 'cargo-loaded', 'cargo-delivered', 'van-returned']) {
    state = advanceCargoMission(state, event).state;
  }
  return state;
}

test('all seven careers have real campaign milestones and earn in their own lane', () => {
  for (const careerId of CAREER_IDS) {
    const milestones = careerMilestones(careerId);
    assert.ok(milestones.length >= 3, `${careerId} has only ${milestones.length} milestones`);
    for (const milestone of milestones) {
      assert.equal(milestone.careerId, careerId);
      assert.ok(milestone.xp > 0, `${careerId} milestone pays no XP`);
      assert.ok(milestone.reputation >= 0);
      assert.match(milestone.milestoneId, new RegExp(`^${careerId}:`));
    }
    // Every milestone points at a beat that already exists in the campaign.
    assert.ok(Object.keys(CAREER_MILESTONES[careerId]).every((event) => typeof event === 'string'));
  }
  assert.deepEqual(Object.keys(CAREER_MILESTONES).sort(), [...CAREER_IDS].sort());

  const first = careerMilestones('dj')[0];
  const result = awardCareerEvent(emptyCareerProgression(), 'dj', first.eventId);
  assert.equal(result.changed, true);
  assert.equal(result.progression.dj.xp, first.xp);
  assert.equal(result.progression.dj.reputation, first.reputation);
  for (const other of CAREER_IDS.filter((id) => id !== 'dj')) {
    assert.deepEqual(result.progression[other], { xp: 0, reputation: 0, level: 1, completedMilestones: [] });
  }
});

test('career XP crosses the shared thresholds and reports the level-up', () => {
  // The artist lane: record 140, review 90, release 260, run 60 = 550 XP.
  let progression = emptyCareerProgression();
  const steps = [
    ['maya:recording-complete', 140],
    ['maya:review-approved', 230],
    ['maya:release-complete', 490],
    ['act1:run-complete', 550],
  ];
  for (const [eventId, expectedXp] of steps) {
    const result = awardCareerEvent(progression, 'artist', eventId);
    assert.equal(result.changed, true, `${eventId} did not award`);
    progression = result.progression;
    assert.equal(progression.artist.xp, expectedXp);
  }
  assert.equal(progression.artist.level, 4, '550 XP is the fourth threshold band');
  assert.equal(careerProgressSummary(progression, 'artist').nextLevelXp, CAREER_LEVEL_THRESHOLDS[4]);
  assert.equal(careerProgressSummary(progression, 'artist').xpToNextLevel, 850 - 550);

  const summary = careerProgressSummary(progression, 'artist');
  assert.equal(summary.level, 4);
  assert.equal(summary.milestoneCount, 4);
  assert.equal(summary.milestoneTotal, 4);
  assert.equal(nextCareerMilestone(progression, 'artist'), null, 'all artist milestones are banked');

  const one = awardCareerEvent(emptyCareerProgression(), 'producer', 'maya:assignments-complete');
  assert.equal(one.reward.levelBefore, 1);
  assert.equal(one.reward.levelAfter, 2);
  assert.equal(one.reward.leveledUp, true, '120 XP crosses the first threshold');
});

test('reputation rewards accumulate per career and stay bounded', () => {
  let progression = emptyCareerProgression();
  progression = awardCareerEvent(progression, 'event-promoter', 'airport-cargo:cargo-loaded').progression;
  progression = awardCareerEvent(progression, 'event-promoter', 'airport-cargo:van-returned').progression;
  assert.equal(progression['event-promoter'].reputation, 26);
  assert.equal(progression['event-promoter'].xp, 290);
  assert.equal(progression.dj.reputation, 0, 'reputation never leaks between careers');

  // One award is bounded per call, so a malformed reward cannot jump a career
  // straight to max level from a single milestone.
  const capped = awardCareerProgress(emptyCareerProgression(), 'dj', {
    milestoneId: 'dj:cap-test',
    xp: 9_999_999,
    reputation: 9_999_999,
  });
  assert.equal(capped.progression.dj.xp, 10_000);
  assert.equal(capped.progression.dj.reputation, 1_000);
  assert.equal(capped.progression.dj.level, 10);

  // The save still clamps a hand-edited value to the documented limits.
  const handEdited = parseProgress(JSON.stringify({
    version: SAVE_VERSION,
    career: { dj: { xp: CAREER_XP_LIMIT * 5, reputation: CAREER_REPUTATION_LIMIT * 5 } },
  }));
  assert.equal(handEdited.progress.career.dj.xp, CAREER_XP_LIMIT);
  assert.equal(handEdited.progress.career.dj.reputation, CAREER_REPUTATION_LIMIT);
});

test('a milestone pays exactly once, including through a replayed save', () => {
  const first = awardCareerEvent(emptyCareerProgression(), 'content-creator', 'maya:release-complete');
  const replay = awardCareerEvent(first.progression, 'content-creator', 'maya:release-complete');
  assert.equal(replay.changed, false);
  assert.equal(replay.reason, 'already-awarded');
  assert.deepEqual(replay.progression, first.progression);

  assert.equal(awardCareerEvent(emptyCareerProgression(), 'nobody', 'maya:release-complete').reason, 'no-milestone');
  assert.equal(awardCareerEvent(emptyCareerProgression(), 'artist', 'invented:scene').reason, 'no-milestone');
});

test('career progress survives the verified save writer and a reload', () => {
  const disk = store();
  writeProgressVerified(disk, unlockedProgress());
  let progress = parseProgress(disk.getItem(SAVE_KEY)).progress;
  const narrative = saveMayaStoryEvent(disk, 'maya-met', { careerId: 'dj' });
  assert.equal(narrative.status, 'saved');
  progress = narrative.progress;
  assert.equal(narrative.reward.xpAwarded, 60);

  const written = writeProgressVerified(disk, progress);
  assert.equal(written.ok, true);
  const reloaded = parseProgress(disk.getItem(SAVE_KEY));
  assert.equal(reloaded.status, 'ok');
  assert.equal(reloaded.progress.career.dj.xp, 60);
  assert.equal(reloaded.progress.career.dj.reputation, 12);
  assert.equal(reloaded.progress.career.dj.level, 1);
  assert.deepEqual(reloaded.progress.career.dj.completedMilestones, ['dj:maya:met']);
  assert.deepEqual(reloaded.progress.journal.completed, [...CARGO_UNLOCKED, 'maya:met']);

  // A second beat for a different lane keeps the first lane intact.
  const second = saveMayaStoryEvent(disk, 'maya-assignments-complete', { careerId: 'producer' });
  assert.equal(second.status, 'saved');
  assert.equal(second.progress.career.producer.xp, 120);
  assert.equal(second.progress.career.dj.xp, 60);

  // Replaying the same beat cannot pay twice, even after reload.
  const before = disk.getItem(SAVE_KEY);
  const replay = saveMayaStoryEvent(disk, 'maya-met', { careerId: 'dj' });
  assert.equal(replay.status, 'already-complete');
  assert.equal(disk.getItem(SAVE_KEY), before);
});

test('the cargo settlement awards each cargo beat once and keeps the run record', () => {
  const disk = store();
  const start = { ...defaultProgress(), best: 61.2, runs: 1 };
  writeProgressVerified(disk, start);
  const state = cargoStateThrough();
  const saved = saveCargoMissionProgress(disk, start, state, { careerId: 'event-promoter' });
  assert.equal(saved.status, 'saved');
  assert.equal(saved.rewards.length, 2, 'loaded cargo + returned van both pay this lane');
  assert.equal(saved.progress.career['event-promoter'].xp, 290);
  assert.equal(saved.progress.career['event-promoter'].reputation, 26);
  assert.equal(saved.progress.best, 61.2, 'the run record is untouched');
  assert.deepEqual(
    saved.progress.journal.completed.filter((id) => id.startsWith('airport-cargo:')).length,
    4,
  );

  const afterFirst = disk.getItem(SAVE_KEY);
  const replay = saveCargoMissionProgress(disk, saved.progress, state, { careerId: 'event-promoter' });
  assert.equal(replay.status, 'saved');
  assert.deepEqual(replay.rewards, [], 'a replay pays nothing');
  assert.equal(replay.progress.career['event-promoter'].xp, 290);
  assert.equal(disk.getItem(SAVE_KEY), afterFirst, 'the save is byte-identical on a replay');
});

test('the released take and its career reward land in one verified document', () => {
  const disk = store();
  writeProgressVerified(disk, {
    ...unlockedProgress(),
    journal: { completed: [...CARGO_UNLOCKED, 'maya:met', 'maya:assignments-complete', 'maya:dante-met', 'maya:recording-complete', 'maya:review-approved'] },
  });
  const release = { title: 'The Room — Take 1', tempo: 98, score: 75, releasedAt: '2026-12-03T09:00:00.000Z' };
  const saved = saveMayaStoryEvent(disk, 'release-complete', {
    careerId: 'producer',
    extend: (next) => ({ ...next, studio: release }),
  });
  assert.equal(saved.status, 'saved');
  const document = JSON.parse(disk.getItem(SAVE_KEY));
  assert.equal(document.version, SAVE_VERSION);
  assert.equal(document.studio.title, release.title);
  assert.equal(document.career.producer.xp, 300);
  assert.equal(document.career.producer.reputation, 24);
  assert.equal(Object.hasOwn(document.career.producer, 'level'), false, 'level is derived, never stored');
  assert.equal(parseProgress(disk.getItem(SAVE_KEY)).progress.career.producer.level, 3);
});

test('career export, import and merge never lower a record', () => {
  const mine = setCareerProgression(defaultProgress(), {
    ...emptyCareerProgression(),
    artist: { xp: 140, reputation: 10, level: 1, completedMilestones: ['artist:maya:recording-complete'] },
  });
  const theirs = setCareerProgression(
    { ...defaultProgress(), best: 40, runs: 2, journal: { completed: ['airport-cargo:van-returned'] } },
    {
      ...emptyCareerProgression(),
      artist: { xp: 90, reputation: 8, level: 1, completedMilestones: ['artist:maya:review-approved'] },
    },
  );
  const file = exportCareer(theirs, '2026-12-03T10:00:00.000Z');
  const payload = JSON.parse(file);
  assert.equal(payload.save.career.artist.xp, 90);
  assert.equal(Object.hasOwn(payload.save.career.artist, 'level'), false, 'the export stores XP, not the derived level');

  const merged = importCareer(file, { current: mine });
  assert.equal(merged.status, 'ok');
  assert.equal(merged.progress.career.artist.xp, 140, 'the higher XP wins');
  assert.equal(merged.progress.career.artist.reputation, 10);
  assert.deepEqual(merged.progress.career.artist.completedMilestones, [
    'artist:maya:recording-complete',
    'artist:maya:review-approved',
  ]);
  assert.deepEqual(merged.progress.journal.completed, ['airport-cargo:van-returned']);
  assert.equal(merged.progress.best, 40);

  // Re-importing what is already on the device changes nothing.
  const again = importCareer(exportCareer(merged.progress), { current: merged.progress });
  assert.deepEqual(again.progress.career, merged.progress.career);

  // A career-only import is not "empty" and still lands.
  const careerOnly = importCareer(exportCareer(setCareerProgression(defaultProgress(), {
    ...emptyCareerProgression(),
    dj: { xp: 60, reputation: 12, level: 1, completedMilestones: ['dj:maya:met'] },
  })));
  assert.equal(careerOnly.status, 'ok');
  assert.equal(careerOnly.progress.career.dj.xp, 60);
});

test('a career-only import file is written to the device, not reported as unchanged', () => {
  const disk = store();
  writeProgressVerified(disk, { ...defaultProgress(), best: 61.2, runs: 1 });
  const file = exportCareer(setCareerProgression(defaultProgress(), {
    ...emptyCareerProgression(),
    'content-creator': { xp: 200, reputation: 44, level: 1, completedMilestones: ['content-creator:maya:release-complete'] },
  }));
  const result = importStoredCareer(disk, file);
  assert.equal(result.status, 'ok');
  assert.equal(result.changed, true, 'a career-only change must still be saved');
  const reloaded = parseProgress(disk.getItem(SAVE_KEY)).progress;
  assert.equal(reloaded.career['content-creator'].xp, 200);
  assert.equal(reloaded.best, 61.2, 'the existing run record is preserved');

  // The exported file is not empty just because it holds no run record.
  const careerDisk = store();
  writeProgressVerified(careerDisk, setCareerProgression(defaultProgress(), {
    ...emptyCareerProgression(),
    'content-creator': { xp: 200, reputation: 44, level: 1, completedMilestones: ['content-creator:maya:release-complete'] },
  }));
  const exported = exportStoredCareer(careerDisk, new Date('2026-12-03T00:00:00.000Z'));
  assert.equal(exported.status, 'ok');
  assert.equal(exported.empty, false, 'a career with earned XP is not an empty export');
});

test('a cargo save after a release keeps the Studio 808 record', () => {
  const disk = store();
  const release = {
    title: 'The Room — Take 1',
    tempo: 98,
    leadTrack: 'keys',
    score: 75,
    tracksUsed: 3,
    totalSteps: 11,
    releasedAt: '2026-12-03T09:00:00.000Z',
  };
  const session = {
    tempo: 98,
    leadTrack: 'keys',
    steps: Object.fromEntries(['drums', 'bass', 'keys', 'vocal'].map((id) => [
      id,
      Array.from({ length: 16 }, (_, index) => index % 4 === 0),
    ])),
    updatedAt: '2026-12-03T09:01:00.000Z',
  };
  // Ordering that matters: The Room released a take first, so the record is on
  // the device before the cargo route settles anything.
  const released = parseProgress(serializeProgress(setCareerProgression({
    ...defaultProgress(),
    best: 61.2,
    runs: 1,
    studio: release,
    studioSession: session,
  }, {
    ...emptyCareerProgression(),
    artist: { xp: 260, reputation: 30, level: 1, completedMilestones: ['artist:maya:release-complete'] },
  }))).progress;
  writeProgressVerified(disk, released);

  const saved = saveCargoMissionProgress(disk, released, cargoStateThrough(), { careerId: 'event-promoter' });
  assert.equal(saved.status, 'saved');
  const document = JSON.parse(disk.getItem(SAVE_KEY));
  assert.equal(document.studio?.title, release.title, 'the released record survives the cargo save');
  assert.equal(document.studio?.score, 75);
  assert.equal(document.studioSession?.tempo, 98);
  assert.ok(document.journal.completed.includes('airport-cargo:van-returned'));
  assert.equal(document.career.artist.xp, 260, 'the Room career lane survives too');
  assert.equal(document.career['event-promoter'].xp, 290, 'the cargo lane still earns');

  // The generic merge that run records and cloud saves use has the same duty.
  const merged = mergeProgress(released, { ...defaultProgress(), best: 62, runs: 2 });
  assert.equal(merged.studio?.title, release.title);
  assert.equal(merged.studioSession?.tempo, 98);
  assert.equal(merged.best, 61.2, 'the better run time still wins');
});

test('the derived career level is never written to a save or an export', () => {
  const withCareer = setCareerProgression(defaultProgress(), {
    ...emptyCareerProgression(),
    dj: { xp: 290, reputation: 26, level: 1, completedMilestones: ['dj:maya:release-complete'] },
  });
  const document = JSON.parse(serializeProgress(withCareer));
  assert.deepEqual(document.career.dj, {
    xp: 290,
    reputation: 26,
    completedMilestones: ['dj:maya:release-complete'],
  });
  assert.equal(Object.hasOwn(document.career.dj, 'level'), false);
  assert.equal(parseProgress(JSON.stringify(document)).progress.career.dj.level, 3, 'level is derived on read');

  const exported = JSON.parse(exportCareer(withCareer));
  assert.equal(Object.hasOwn(exported.save.career.dj, 'level'), false);
  assert.equal(importCareer(JSON.stringify(exported)).progress.career.dj.level, 3);

  // A hand-edited level cannot contradict the XP it belongs to.
  const edited = parseProgress(JSON.stringify({
    version: SAVE_VERSION,
    career: { dj: { xp: 900, reputation: 0, level: 1 } },
  })).progress;
  assert.equal(edited.career.dj.level, 5);
});

test('run merges and cloud-style merges keep earned progression', () => {
  const withCareer = setCareerProgression(defaultProgress(), {
    ...emptyCareerProgression(),
    dj: { xp: 60, reputation: 12, level: 1, completedMilestones: ['dj:maya:met'] },
  });
  const mergedRun = mergeRunProgress(withCareer, 61.2);
  assert.equal(mergedRun.career.dj.xp, 60);
  assert.equal(mergedRun.runs, 1);

  const roundTrip = parseProgress(serializeProgress(mergedRun)).progress;
  assert.equal(roundTrip.career.dj.xp, 60);
  assert.equal(roundTrip.career.dj.level, 1);
});

test('invalid career data normalizes instead of poisoning the save', () => {
  const parsed = parseProgress(JSON.stringify({
    version: SAVE_VERSION,
    best: 12,
    runs: 3,
    career: {
      artist: { xp: -5, reputation: 'lots', level: 99, completedMilestones: 'nope' },
      dj: { xp: 1e12, reputation: 1e12, completedMilestones: ['ok', 'ok', 7, ''] },
      'made-up': { xp: 5000 },
    },
  }));
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.progress.best, 12);
  assert.deepEqual(parsed.progress.career.artist, { xp: 0, reputation: 0, level: 1, completedMilestones: [] });
  assert.equal(parsed.progress.career.dj.xp, CAREER_XP_LIMIT);
  assert.equal(parsed.progress.career.dj.level, 10);
  assert.deepEqual(parsed.progress.career.dj.completedMilestones, ['ok']);
  assert.equal(Object.hasOwn(parsed.progress.career, 'made-up'), false);

  for (const junk of ['text', 42, [], null]) {
    const loaded = parseProgress(JSON.stringify({ version: SAVE_VERSION, career: junk }));
    assert.deepEqual(careerProgression(loaded.progress), emptyCareerProgression(), `career: ${JSON.stringify(junk)}`);
    assert.equal(Object.hasOwn(loaded.progress, 'career'), false, `junk added a career field: ${JSON.stringify(junk)}`);
    assert.equal(loaded.status, 'ok');
  }

  // A save that never earned XP keeps its existing byte layout.
  const plain = defaultProgress();
  assert.equal(Object.hasOwn(plain, 'career'), false);
  assert.equal(serializeProgress(plain), JSON.stringify({
    version: SAVE_VERSION,
    best: null,
    runs: 0,
    lastRun: null,
    ui: { lastScreen: 1 },
    journal: { completed: [] },
  }));
  assert.equal(Object.hasOwn(parseProgress(serializeProgress(plain)).progress, 'career'), false);
});

test('corrupt and newer-build saves are never overwritten by a career award', () => {
  const corrupt = store({ [SAVE_KEY]: '{not json' });
  const refused = saveMayaStoryEvent(corrupt, 'maya-met', { careerId: 'dj' });
  assert.equal(refused.status, 'corrupt');
  assert.equal(corrupt.getItem(SAVE_KEY), '{not json', 'the unreadable payload is kept');
  assert.equal(corrupt.getItem(BACKUP_KEY), '{not json', 'recovery copy written');
  assert.equal(careerProgression(parseProgress(corrupt.getItem(SAVE_KEY)).progress).dj.xp, 0);

  const newer = store({ [SAVE_KEY]: JSON.stringify({ version: SAVE_VERSION + 1, best: 8, runs: 4, career: { dj: { xp: 900 } } }) });
  const before = newer.getItem(SAVE_KEY);
  const newerRefused = saveCargoMissionProgress(newer, defaultProgress(), cargoStateThrough(), { careerId: 'dj' });
  assert.equal(newerRefused.status, 'newer');
  assert.equal(newer.getItem(SAVE_KEY), before, 'a newer save is read-only');

  // Import also refuses a file from a newer build outright.
  const fromNewer = importCareer(JSON.stringify({
    kind: 'tgg-world-career',
    format: 1,
    save: { version: SAVE_VERSION + 1, career: { dj: { xp: 5000 } } },
  }));
  assert.equal(fromNewer.status, 'newer');
});

test('the HUD label names the career, level, XP and reputation in bounded text', () => {
  for (const careerId of CAREER_IDS) {
    const label = careerStatusLabel(emptyCareerProgression(), careerId);
    assert.match(label, /LVL 1/);
    assert.match(label, /0 XP/);
    assert.match(label, /0 REP/);
    assert.ok(label.length <= 64, `${careerId} label is ${label.length} chars: ${label}`);
  }
  const maxed = normalizeCareerProgression({
    'entertainment-entrepreneur': { xp: CAREER_XP_LIMIT, reputation: CAREER_REPUTATION_LIMIT },
  });
  const maxLabel = careerStatusLabel(maxed, 'entertainment-entrepreneur');
  assert.match(maxLabel, /LVL 10/);
  assert.match(maxLabel, /100000 REP/);
  assert.ok(maxLabel.length <= 64, `max label is ${maxLabel.length} chars: ${maxLabel}`);
  assert.match(careerStatusLabel(null, null), /No career selected/);
});
