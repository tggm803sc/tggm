import assert from 'node:assert/strict';
import test from 'node:test';
import { readStream, streamAction, streamView } from '../src/world/act3-stream.js';

const tracks = [
  { id: 'master-one', title: 'Concrete Choir', status: 'released', percent: 100,
    release: { day: 1, channel: 'independent', rate: 100 } },
  { id: 'master-two', title: 'Later Night', status: 'released', percent: 100,
    release: { day: 190, channel: 'northside', rate: 50 } },
  { id: 'master-private', title: 'In the Vault', status: 'unreleased' },
];
const clips = [
  { id: 'director-cut-one', title: 'Porch storyboard', durationMs: 8000 },
  { id: 'director-cut-two', title: 'Studio storyboard', durationMs: 7600 },
];
const save = (world = {}, profile = {}) => ({
  profile: { name: 'Jordan', cash: 120, xp: 20, reputation: 2, ...profile },
  progress: { flag: 'keep' },
  world: { day: 1, hour: 20, music: { tracks, ledger: [{ id: 'daily', trackId: 'master-one' }] },
    act2Gram: { clips }, ...world },
});
const owner = rows => rows.filter(row => row.owned);
const act = (input, kind, payload = {}, day = 1) => streamAction(input, kind, payload, { day, at:99 });

test('Stream reads only released masters and the player’s published Gram clips', () => {
  const a = save({}, { name: 'Verse Jr.' });
  const before = JSON.stringify(a);
  const view = streamView(a, { day:200, hour:20 });
  assert.deepEqual(owner(view.tracks).map(row => row.id).sort(), ['master-one', 'master-two']);
  assert.equal(owner(view.clips).length, 2);
  assert.equal(owner(view.clips)[0].artist, 'Verse Jr.');
  assert.ok(view.listeners && view.viewers);
  assert.equal(view.tracks[0].rank, 1);
  assert.ok(view.tracks.slice(1).every((row, idx) => row.plays <= view.tracks[idx].plays));
  assert.equal(JSON.stringify(a), before);
  assert.equal(streamView({}).listeners, 0);
  assert.equal(streamView({}).viewers, 0);
});

test('both plaque milestones derive from lifetime plays and survive a round trip', () => {
  const a = save();
  const at = { day:224, hour:20 };
  const plaques = view => Object.fromEntries(owner(view.tracks).map(({ id, plaque }) => [id, plaque]));
  const expected = { 'master-one': 'Diamond', 'master-two': 'Platinum' };
  assert.deepEqual(plaques(streamView(a, at)), expected);
  assert.deepEqual(plaques(streamView(JSON.parse(JSON.stringify(a)), at)), expected);
});

test('live counts vary only the audience sample and do not mint streams or cash', () => {
  const a = save();
  const first = streamView(a, { day:6, hour:19, sample:0 });
  const later = Array.from({ length: 16 }, (_, i) => streamView(a, { day:6, hour:19, sample:i+1 }));
  assert.ok(later.some(view => view.listeners !== first.listeners));
  assert.ok(later.some(view => view.viewers !== first.viewers));
  assert.ok(later.every(view => JSON.stringify(view.tracks.map(row => row.plays)) === JSON.stringify(first.tracks.map(row => row.plays))));
  assert.equal(a.profile.cash, 120);
  assert.equal(a.world.act3Stream, undefined);
});

test('weekly credits respect release terms and are paid once per closed city week', () => {
  const contract = rate => save({ music: { tracks: [{ ...tracks[0], release: { ...tracks[0].release, rate } }], ledger: [{ id: 'daily' }] }, act2Gram:{ clips: [] } });
  const original = contract(100);
  assert.equal(act(original, 'collect', {}, 7).ok, false);
  const full = act(original, 'collect', {}, 8);
  const partial = act(contract(50), 'collect', {}, 8);
  assert.ok(full.credits > partial.credits && partial.credits > 0);
  assert.equal(full.save.profile.cash, original.profile.cash + full.credits);
  const restored = JSON.parse(JSON.stringify(full.save));
  const replay = act(restored, 'collect', {}, 8);
  assert.equal(replay.ok, false);
  assert.equal(replay.save, restored);
  assert.equal(streamView(restored).lifetimePaid, full.credits);
  assert.deepEqual(full.save.world.music, original.world.music);
  const next = act(restored, 'collect', {}, 15);
  assert.equal(next.save.profile.cash, full.save.profile.cash + next.credits);
  assert.deepEqual(readStream(next.save).ledger.map(row => row.week), [1, 2]);
  assert.equal(original.profile.cash, 120);
});

test('a clip gives three actual city days of boost, and cannot be replayed or stacked on the same track', () => {
  const a = act(save(), 'collect', {}, 1).save;
  const p = { clipId: clips[0].id, trackId: tracks[0].id };
  const rejected = act(a, 'boost', { clipId: 'fan-chester', trackId: tracks[0].id }, 2);
  assert.equal(rejected.save, a);
  assert.equal(act(a, 'boost', { clipId: clips[0].id, trackId: tracks[2].id }, 2).ok, false);
  const out = act(a, 'boost', p, 2);
  assert.equal(out.ok, true);
  assert.equal(out.save.profile.cash, 120);
  const restored = JSON.parse(JSON.stringify(out.save));
  assert.equal(act(restored, 'boost', p, 3).ok, false);
  assert.equal(act(restored, 'boost', { ...p, clipId: clips[1].id }, 4).ok, false);
  assert.equal(act(restored, 'boost', { ...p, clipId: clips[1].id }, 5).ok, true);
  const earlier = streamView(a, { day:3, hour:20 });
  const now = streamView(restored, { day:3, hour:20 });
  assert.ok(now.listeners > earlier.listeners);
  assert.ok(now.viewers > earlier.viewers);
  assert.equal(now.promos[0].active, true);
  assert.equal(streamView(restored, { day:5 }).promos[0].active, false);
  assert.equal(streamView(restored, { day:5, hour:20 }).listeners, streamView(a, { day:5, hour:20 }).listeners);
  assert.equal(a.world.act3Stream.firstSeen[0].day, 1);
});

test('first observation cannot retroactively monetize a new video; two saves stay independent', () => {
  const a = save({ music: { tracks: [] } });
  const b = save({ music: { tracks: [] } });
  const seen = act(a, 'collect', {}, 8);
  assert.equal(seen.credits, 0);
  assert.equal(readStream(seen.save).firstSeen[0].day, 8);
  const earned = act(seen.save, 'collect', {}, 15);
  assert.ok(earned.credits > 0);
  assert.equal(readStream(b).firstSeen.length, 0);
  assert.equal(b.profile.cash, 120);
});

test('refuses malformed promo and sanitizes duplicate/corrupt receipts', () => {
  const a = save({
    act3Stream: { boosts: [{ clipId: 'director-cut-one', trackId: 'master-one', day: -2 }, null],
      firstSeen: [{ clipId: 'director-cut-one', day: 3 }, { clipId: 'director-cut-one', day: 1 }, {}],
      settledWeek: Number.NaN, lifetimePaid: -200,
      ledger: [{ week: 1, credits: 5 }, { week: 1, credits: 999 }, { week: 2, credits: -400 }] },
  });
  assert.deepEqual(readStream(a), { boosts: [], firstSeen: [{ clipId: 'director-cut-one', day:3 }],
    ledger: [{ week: 1, credits: 5 }], settledWeek:0, lifetimePaid:0 });
  assert.equal(act(a, 'boost', null).ok, false);
});
