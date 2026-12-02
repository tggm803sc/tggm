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
  STUDIO_RELEASE_LIMIT,
  appendStudioRelease,
  exportCareer,
  importCareer,
  normalizeStudio,
  studioRelease,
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
    ui: { lastScreen: 1 }, journal: { completed: [] }, studio: { releases: [] },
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
    JSON.stringify({ version: 2, best: -5, runs: 'many', lastRun: Number.POSITIVE_INFINITY }),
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
    studio: { releases: [] },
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

test('v1 saves migrate into save-v2 without losing existing run records', () => {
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

test('a released studio take round-trips through the save and drops junk', () => {
  const release = {
    id: 'the-room-release',
    title: '  Room mix  ',
    tempo: 92.6,
    leadTrack: 'keys',
    score: 88,
    tracksUsed: 3,
    totalSteps: 11,
    releasedAt: '2026-12-02T12:00:00.000Z',
  };
  const dirty = {
    ...defaultProgress(),
    studio: { releases: [release, { id: '', title: 'no id' }, { id: 'x', title: '   ' }, 'nope', null] },
  };
  const parsed = parseProgress(serializeProgress(dirty)).progress;
  assert.deepEqual(parsed.studio.releases, [{ ...release, title: 'Room mix', tempo: 93 }]);
  assert.equal(studioRelease(parsed, 'the-room-release').title, 'Room mix');
  assert.equal(studioRelease(parsed, 'missing'), null);
});

test('re-releasing a record replaces it and the list stays capped', () => {
  const base = { id: 'the-room-release', title: 'Room mix', tempo: 92, score: 88 };
  let progress = appendStudioRelease(defaultProgress(), base);
  progress = appendStudioRelease(progress, { ...base, title: 'Room mix v2', score: 95 });
  assert.equal(progress.studio.releases.length, 1);
  assert.equal(progress.studio.releases[0].title, 'Room mix v2');

  for (let index = 0; index < STUDIO_RELEASE_LIMIT + 4; index += 1) {
    progress = appendStudioRelease(progress, { id: `record-${index}`, title: `Take ${index}` });
  }
  assert.equal(progress.studio.releases.length, STUDIO_RELEASE_LIMIT);
  assert.equal(progress.studio.releases.at(-1).id, `record-${STUDIO_RELEASE_LIMIT + 3}`);
  assert.equal(normalizeStudio({ releases: 'nope' }).releases.length, 0);
});

test('run records, journal appends and career files keep the released take', () => {
  const withTake = appendStudioRelease(defaultProgress(), {
    id: 'the-room-release',
    title: 'Room mix',
    tempo: 92,
    score: 88,
  });
  assert.equal(mergeRunProgress(withTake, 12).studio.releases.length, 1);
  assert.equal(appendJournalCompletion(withTake, 'act-one:studio').studio.releases.length, 1);
  assert.equal(importCareer(exportCareer(withTake)).progress.studio.releases[0].title, 'Room mix');
  // The career already on the device wins a record id clash.
  const imported = importCareer(exportCareer({ ...withTake, studio: { releases: [{ ...withTake.studio.releases[0], title: 'Older file' }] } }), { current: withTake });
  assert.equal(imported.progress.studio.releases[0].title, 'Room mix');
});
