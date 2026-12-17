import test from 'node:test';
import assert from 'node:assert/strict';
import { AWARDS_CUES, act3AwardsView, act3AwardsYear, readAct3Awards, settleAct3Awards } from '../src/world/act3-awards.js';

const master = (id, day, percent = 100, gross = 250) => ({
  id, title: 'Master ' + id, status: 'released', percent,
  release: { day, at: day * 20000, channel: 'independent' },
  revenue: { gross, paid: gross, days: 2 },
});
const career = tracks => ({ profile: { name: 'Jordan', cash: 500, reputation: 4 },
  world: { story: { safe: true }, music: { tracks } } });
const attempt = (trackId, overrides = {}) => ({
  year: 1, trackId, hits: AWARDS_CUES.map(() => true), speech: 'team', ...overrides,
});

test('awards calendar uses the game day; stale, future and unreleased masters cannot qualify', () => {
  assert.equal(act3AwardsYear(365), 1);
  assert.equal(act3AwardsYear(366), 2);
  assert.equal(act3AwardsYear(0), null);
  assert.equal(act3AwardsYear(Infinity), null);
  const tracks = [master('old', 350), master('new', 369),
    { ...master('unreleased', 373), status: 'unreleased' }, master('future', 380)];
  const view = act3AwardsView(career(tracks), { day: 375 });
  assert.deepEqual(view.chart.map(row => row.id), ['new']);
  assert.equal(view.year, 2);
  assert.equal(view.canEnter, true);
  assert.equal(act3AwardsView(career([]), { day: 1 }).canEnter, false);
});

test('chart points and actual ranked releases choose the nominees; six live cues produce a durable receipt', () => {
  const save = career([master('a', 1, 100), master('b', 2, 89), master('c', 3, 81), master('d', 4, 72)]);
  const baseline = structuredClone(save);
  const view = act3AwardsView(save, { day: 8 });
  assert.equal(view.nominee.id, 'a');
  assert.deepEqual(view.album.tracks.map(row => row.title), ['Master a', 'Master b', 'Master c']);
  assert.deepEqual(view.eligible, ['best-new-artist', 'album-of-the-year']);
  const result = settleAct3Awards(save, attempt('a'), { day: 8, at: 120 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.receipt.awards, view.eligible);
  assert.equal(result.receipt.hits, 6);
  assert.equal(result.save.modified, 120);
  assert.deepEqual(result.save.profile, baseline.profile);
  assert.deepEqual(result.save.world.story, baseline.world.story);
  assert.deepEqual(result.save.world.music, baseline.world.music);
  assert.deepEqual(save, baseline);
  const reloaded = JSON.parse(JSON.stringify(result.save));
  assert.equal(act3AwardsView(reloaded, { day: 8 }).canEnter, false);
  assert.equal(settleAct3Awards(reloaded, attempt('a'), { day: 8 }).ok, false);
});

test('shortlists use rank and score; missing stage cues record participation only', () => {
  const stale = [
    master('old1', 1, 100, 1000), master('old2', 2, 100, 1000), master('old3', 3, 100, 1000),
    master('old4', 4, 100, 1000), master('old5', 5, 100, 1000), master('season', 369, 91, 250),
  ];
  const view = act3AwardsView(career(stale), { day: 375 });
  assert.equal(view.nominee.rank, 6);
  assert.deepEqual(view.eligible, []);
  const weak = career([master('a', 1), master('b', 2), master('c', 3)]);
  const attemptResult = settleAct3Awards(weak, attempt('a', { hits: [true, false, false, true, false, false] }), { day: 4 });
  assert.equal(attemptResult.ok, true);
  assert.deepEqual(attemptResult.receipt.awards, []);
  assert.equal(readAct3Awards(attemptResult.save).firstWin, false);
});

test('Best New Artist is once per career while albums may win in future years', () => {
  const first = settleAct3Awards(career([master('a', 6)]), attempt('a'), { day: 8 }).save;
  const fresh = [master('d', 367), master('e', 368), master('f', 369)];
  const later = { ...first, world: { ...first.world, music: { tracks: fresh } } };
  assert.deepEqual(act3AwardsView(later, { day: 370 }).eligible, ['album-of-the-year']);
  const result = settleAct3Awards(later, attempt('d', { year: 2 }), { day: 370 });
  assert.deepEqual(result.receipt.awards, ['album-of-the-year']);
  assert.deepEqual(readAct3Awards(result.save).records.map(row => row.year), [1, 2]);
  assert.equal(act3AwardsView(result.save, { day: 8 }).canEnter, false);
});

test('stale invitations, forged chart entries, incomplete sets and prototype keys have no side effects', () => {
  const save = career([master('a', 1)]);
  for (const input of [attempt('not-on-chart'), attempt('a', { year: 2 }), attempt('a', { hits: [true] }),
    attempt('a', { hits: new Array(6) }), attempt('a', { speech: '__proto__' })]) {
    const result = settleAct3Awards(save, input, { day: 4 });
    assert.equal(result.ok, false);
    assert.equal(result.save, save);
  }
  const duplicate = career([master('a', 1), master('a', 1), master('a', 1)]);
  assert.equal(act3AwardsView(duplicate, { day: 4 }).album, null);
});
