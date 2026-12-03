import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_VERSION,
  defaultProgress,
  parseProgress,
  serializeProgress,
  mergeRunProgress,
  formatTime,
  appendJournalCompletion,
  hasJournalCompletion,
  JOURNAL_LIMIT,
  setStudioRelease,
  exportCareer,
  importCareer,
  studioRelease,
  studioSession,
  setStudioSession,
} from '../src/progress.js';

test('empty or missing payload is reported as empty, not an error', () => {
  for (const raw of ['', '   ', null, undefined, 12]) {
    const { progress, status } = parseProgress(raw);
    assert.equal(status, 'empty');
    assert.deepEqual(progress, defaultProgress());
  }
});

test('a v1 save migrates and keeps its best and run count', () => {
  const { progress, status } = parseProgress(JSON.stringify({ best: 91.5, runs: 4 }));
  assert.equal(status, 'migrated');
  assert.equal(progress.version, SAVE_VERSION);
  assert.equal(progress.best, 91.5);
  assert.equal(progress.runs, 4);
  assert.equal(progress.lastRun, null);
});

test('a current-version save loads as ok', () => {
  const raw = JSON.stringify({ version: SAVE_VERSION, best: 30, runs: 2, lastRun: 33 });
  const { progress, status } = parseProgress(raw);
  assert.equal(status, 'ok');
  assert.deepEqual(progress, {
    version: SAVE_VERSION, best: 30, runs: 2, lastRun: 33,
    ui: { lastScreen: 1 }, journal: { completed: [] },
  });
});

test('corrupt JSON is reported and never throws', () => {
  const { progress, status } = parseProgress('{"best": 12, "runs": ');
  assert.equal(status, 'corrupt');
  assert.deepEqual(progress, defaultProgress());
});

test('non-object payloads count as corrupt', () => {
  for (const raw of ['[]', '"text"', '42', 'null', 'true']) {
    assert.equal(parseProgress(raw).status, 'corrupt', raw);
  }
});

test('a save from a newer build is readable but flagged', () => {
  const { progress, status } = parseProgress(
    JSON.stringify({ version: SAVE_VERSION + 3, best: 12, runs: 9, lastRun: 12 }),
  );
  assert.equal(status, 'newer');
  assert.equal(progress.best, 12);
  assert.equal(progress.runs, 9);
});

test('invalid fields fall back without losing the valid ones', () => {
  const { progress, status } = parseProgress(
    JSON.stringify({ version: SAVE_VERSION, best: -5, runs: 'many', lastRun: Number.POSITIVE_INFINITY }),
  );
  assert.equal(status, 'ok');
  assert.equal(progress.best, null);
  assert.equal(progress.runs, 0);
  assert.equal(progress.lastRun, null);
  assert.deepEqual(progress.ui, { lastScreen: 1 });
  assert.deepEqual(progress.journal, { completed: [] });
});

test('merging a faster run replaces the best and counts the run', () => {
  const before = { version: SAVE_VERSION, best: 40, runs: 2, lastRun: 44 };
  const after = mergeRunProgress(before, 31.2);
  assert.equal(after.best, 31.2);
  assert.equal(after.runs, 3);
  assert.equal(after.lastRun, 31.2);
});

test('merging a slower run keeps the best but still records the run', () => {
  const before = { version: SAVE_VERSION, best: 30, runs: 2, lastRun: 44 };
  const after = mergeRunProgress(before, 55);
  assert.equal(after.best, 30);
  assert.equal(after.runs, 3);
  assert.equal(after.lastRun, 55);
});

test('an invalid run time counts the run but cannot poison the best', () => {
  const before = { version: SAVE_VERSION, best: 30, runs: 1, lastRun: 30 };
  for (const bad of [0, -3, Number.NaN, Number.POSITIVE_INFINITY, 'fast']) {
    const after = mergeRunProgress(before, bad);
    assert.equal(after.best, 30, String(bad));
    assert.equal(after.runs, 2, String(bad));
    assert.equal(after.lastRun, 30, String(bad));
  }
});

test('merging into missing progress starts a fresh record', () => {
  const after = mergeRunProgress(undefined, 12);
  assert.equal(after.best, 12);
  assert.equal(after.runs, 1);
});

test('serialize then parse round-trips current progress', () => {
  const progress = {
    version: SAVE_VERSION, best: 12.34, runs: 7, lastRun: 19,
    ui: { lastScreen: 6 }, journal: { completed: ['airport-cargo:van-collected'] },
  };
  const { progress: loaded, status } = parseProgress(serializeProgress(progress));
  assert.equal(status, 'ok');
  assert.deepEqual(loaded, progress);
});

test('formatTime renders minutes and tenths', () => {
  assert.equal(formatTime(0), '0:00.0');
  assert.equal(formatTime(2.25), '0:02.3');
  assert.equal(formatTime(61.04), '1:01.0');
  assert.equal(formatTime(Number.NaN), '0:00.0');
});

test('mission journal completions append once and survive run-record merges', () => {
  const before = {
    ...defaultProgress(),
    best: 12,
    runs: 3,
    journal: { completed: ['act-one:studio'] },
  };
  const once = appendJournalCompletion(before, 'airport-cargo:van-collected');
  const twice = appendJournalCompletion(once, 'airport-cargo:van-collected');
  const merged = mergeRunProgress(twice, 11);
  assert.equal(hasJournalCompletion(merged, 'airport-cargo:van-collected'), true);
  assert.deepEqual(merged.journal.completed, ['act-one:studio', 'airport-cargo:van-collected']);
  assert.equal(merged.best, 11);
  assert.equal(merged.runs, 4);
});

test('journal and UI state are bounded and normalized on load', () => {
  const ids = Array.from({ length: JOURNAL_LIMIT + 4 }, (_, index) => `mission-${index}`);
  const parsed = parseProgress(JSON.stringify({
    version: SAVE_VERSION,
    best: 10,
    runs: 1,
    ui: { lastScreen: 999 },
    journal: { completed: ['alpha', 'alpha', ...ids, 42, ''] },
  }));
  assert.equal(parsed.progress.ui.lastScreen, 12);
  assert.equal(parsed.progress.journal.completed.length, JOURNAL_LIMIT);
  assert.equal(parsed.progress.journal.completed.includes('alpha'), false);
  assert.equal(parsed.progress.journal.completed.at(-1), `mission-${JOURNAL_LIMIT + 3}`);
});

test('career export and import preserve mission journal and last screen', () => {
  const current = {
    ...defaultProgress(),
    best: 18,
    runs: 2,
    lastRun: 19,
    ui: { lastScreen: 7 },
    journal: { completed: ['act-one:studio', 'airport-cargo:van-returned'] },
  };
  const exported = exportCareer(current, '2026-12-02T00:00:00.000Z');
  const imported = importCareer(exported);
  assert.equal(imported.status, 'ok');
  assert.equal(imported.progress.best, 18);
  assert.equal(imported.progress.ui.lastScreen, 7);
  assert.deepEqual(imported.progress.journal.completed, current.journal.completed);
});

test('legacy saves migrate into the current save version without losing existing run records', () => {
  const parsed = parseProgress(JSON.stringify({ version: 1, best: 22, runs: 5, lastRun: 24 }));
  assert.equal(parsed.status, 'migrated');
  assert.equal(parsed.progress.version, SAVE_VERSION);
  assert.equal(parsed.progress.best, 22);
  assert.equal(parsed.progress.runs, 5);
  assert.deepEqual(parsed.progress.journal.completed, []);
});

test('career import merges mission history without replacing local UI restore state', () => {
  const current = {
    ...defaultProgress(),
    ui: { lastScreen: 9 },
    journal: { completed: ['act-one:studio'] },
  };
  const incoming = exportCareer({
    ...defaultProgress(),
    ui: { lastScreen: 3 },
    journal: { completed: ['airport-cargo:van-returned'] },
  });
  const result = importCareer(incoming, { current });
  assert.equal(result.progress.ui.lastScreen, 9);
  assert.deepEqual(result.progress.journal.completed, [
    'act-one:studio',
    'airport-cargo:van-returned',
  ]);
});


test('the released take is stored once and survives a round-trip', () => {
  const release = {
    title: '  Room mix  ',
    tempo: 92.6,
    leadTrack: 'keys',
    score: 88,
    tracksUsed: 3,
    totalSteps: 11,
    releasedAt: '2026-12-02T12:00:00.000Z',
  };
  const withTake = setStudioRelease({ ...defaultProgress(), journal: { completed: ['act-one:studio'] } }, release);
  assert.deepEqual(withTake.studio, { ...release, title: 'Room mix', tempo: 93 });

  const loaded = parseProgress(serializeProgress(withTake)).progress;
  assert.deepEqual(studioRelease(loaded), withTake.studio);
  assert.deepEqual(loaded.journal, withTake.journal, 'story progress is untouched');
  assert.deepEqual(studioRelease(mergeRunProgress(withTake, 12)), withTake.studio);
  assert.deepEqual(studioRelease(importCareer(exportCareer(withTake)).progress), withTake.studio);
});

test('a save without a release keeps the pre-studio byte layout', () => {
  const plain = defaultProgress();
  assert.equal(Object.hasOwn(plain, 'studio'), false);
  assert.equal(
    serializeProgress(plain),
    JSON.stringify({ version: SAVE_VERSION, best: null, runs: 0, lastRun: null, ui: { lastScreen: 1 }, journal: { completed: [] } }),
  );
  assert.equal(Object.hasOwn(parseProgress(serializeProgress(plain)).progress, 'studio'), false);
});

test('junk releases are dropped and a re-release replaces the record', () => {
  const junk = parseProgress(JSON.stringify({ version: SAVE_VERSION, studio: { release: { title: '   ' } } })).progress;
  assert.equal(studioRelease(junk), null);
  assert.equal(Object.hasOwn(junk, 'studio'), false);

  let progress = setStudioRelease(defaultProgress(), { title: 'Take 1', tempo: 92, score: 70 });
  progress = setStudioRelease(progress, { title: 'Take 2', tempo: 96, score: 90 });
  assert.equal(studioRelease(progress).title, 'Take 2');
  assert.equal(Object.hasOwn(progress.studio, 'release'), false, 'the record is not nested');
});


test('Studio 808 arrangement is normalized, bounded and survives save and career transfer', () => {
  const steps = Object.fromEntries(['drums', 'bass', 'keys', 'vocal'].map((id) => [
    id,
    Array.from({ length: 16 }, (_, index) => index % 4 === 0),
  ]));
  const arrangement = {
    tempo: 96,
    leadTrack: 'keys',
    steps,
    updatedAt: '2026-12-03T04:00:00.000Z',
  };
  const saved = setStudioSession(defaultProgress(), arrangement);
  assert.deepEqual(studioSession(saved), arrangement);

  const loaded = parseProgress(serializeProgress(saved)).progress;
  assert.deepEqual(studioSession(loaded), arrangement);
  assert.deepEqual(studioSession(mergeRunProgress(loaded, 12)), arrangement);
  assert.deepEqual(studioSession(importCareer(exportCareer(loaded)).progress), arrangement);

  const merged = importCareer(exportCareer({
    ...defaultProgress(),
    studioSession: { ...arrangement, updatedAt: '2026-12-03T04:01:00.000Z', tempo: 100 },
  }), { current: loaded });
  assert.equal(studioSession(merged.progress).tempo, 100);
  assert.deepEqual(loaded.journal, merged.progress.journal);
});

test('invalid Studio 808 snapshots are discarded without poisoning campaign saves', () => {
  const malformed = {
    tempo: 900,
    leadTrack: 'unknown',
    steps: { drums: [true], bass: [], keys: [], vocal: [] },
  };
  const raw = JSON.stringify({ version: SAVE_VERSION, runs: 2, studioSession: malformed });
  const parsed = parseProgress(raw);
  assert.equal(parsed.status, 'ok');
  assert.equal(studioSession(parsed.progress), null);
  assert.equal(parsed.progress.runs, 2);
});


test('save-v2 clients migrate safely to the new Studio session schema version', () => {
  const legacy = {
    version: 2,
    best: 19,
    runs: 4,
    lastRun: 20,
    journal: { completed: ['airport-cargo:van-returned'] },
  };
  const parsed = parseProgress(JSON.stringify(legacy));
  assert.equal(parsed.status, 'migrated');
  assert.equal(parsed.progress.version, SAVE_VERSION);
  assert.equal(parsed.progress.best, 19);
  assert.equal(parsed.progress.runs, 4);
  assert.deepEqual(parsed.progress.journal, legacy.journal);
});
