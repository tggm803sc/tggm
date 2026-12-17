import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FESTIVAL_SONGS, FESTIVAL_CUE_WINDOW_MS, applyFestivalAction, festivalView, readFestival, scoreFestivalSong,
} from '../src/world/act3-festival.js';

const plan = city => ({
  city, config: { light: 'amber-gold', pyro: 'fountain' },
  lineup: [{ artistId: 'echo-vale', stageId: 'foundry' }, { artistId: 'marlo-flint', stageId: 'skyline' }],
});
const fixture = () => ({
  profile: { cash: 300, xp: 40, reputation: 4 },
  world: { flat: { keys: ['2B'] }, mogul: {
    roster: [
      { id: 'echo-vale', status: 'signed' }, { id: 'marlo-flint', status: 'signed' }, { id: 'june-circuit', status: 'scouted' },
    ],
  } },
});
const at = { at: 2345 };
function apply(save, kind, payload) {
  const result = applyFestivalAction(save, kind, payload, at);
  assert.equal(result.ok, true, result.reason);
  return result.save;
}
function ready(save, city = 'charlotte') {
  return apply(apply(save, 'configure', plan(city)), 'begin', { city });
}
const answers = (index, elapsedMs = 250) => FESTIVAL_SONGS[index].cues.map(input => ({ input, elapsedMs }));
function play(save, index, responses = answers(index), showId = readFestival(save).active?.id) {
  return apply(save, 'song', { showId, songId: FESTIVAL_SONGS[index].id, responses, assisted: false });
}

test('festival desk uses only actually signed label artists and rejects double bookings', () => {
  const save = fixture();
  const before = JSON.stringify(save);
  assert.deepEqual(festivalView(save).artists.map(row => row.id), ['echo-vale', 'marlo-flint']);
  for (const lineup of [
    [...plan('hollywood').lineup, { artistId: 'june-circuit', stageId: 'skyline' }],
    [...plan('hollywood').lineup, { artistId: 'echo-vale', stageId: 'skyline' }],
    [{ artistId: 'echo-vale', stageId: 'roof' }],
  ]) assert.equal(applyFestivalAction(save, 'configure', { ...plan('hollywood'), lineup }, at).ok, false);
  assert.equal(JSON.stringify(save), before);
  assert.equal(festivalView(fixture()).ready, false);
});

test('both stages must have a signed act; partial plans may be saved offline', () => {
  const save = fixture();
  const draft = apply(save, 'configure', { ...plan('charlotte'), lineup: [plan('charlotte').lineup[0]] });
  assert.equal(festivalView(draft).eligible, true);
  assert.equal(festivalView(draft).ready, false);
  assert.equal(applyFestivalAction(draft, 'begin', { city: 'charlotte' }, at).ok, false);
  const second = apply(draft, 'configure', plan('hollywood'));
  assert.equal(festivalView(second).ready, true);
  assert.equal(applyFestivalAction(second, 'begin', { city: 'charlotte' }, at).ok, false);
  assert.equal(readFestival(apply(second, 'begin', { city: 'hollywood' })).active.plan.city, 'hollywood');
});

test('unknown city or visual cues cannot be persisted', () => {
  const save = fixture();
  for (const invalid of [
    plan('unknown'), { ...plan('charlotte'), config: { light: 'unknown', pyro: 'off' } },
    { ...plan('hollywood'), config: { light: 'blue-hour', pyro: 'unlisted' } },
  ]) assert.equal(applyFestivalAction(save, 'configure', invalid, at).ok, false);
  assert.equal(applyFestivalAction({}, 'configure', plan('charlotte'), at).ok, false);
  assert.equal(applyFestivalAction(save, 'configure', null, at).ok, false);
});

test('the cue envelope scores misses, wrong answers, timed and untimed answers without score injection', () => {
  const song = FESTIVAL_SONGS[0];
  const mixed = answers(0, FESTIVAL_CUE_WINDOW_MS);
  mixed[0] = null;
  mixed[1] = { input: 'crowd', elapsedMs: 10 };
  mixed[2].elapsedMs += 1;
  assert.deepEqual(scoreFestivalSong(song.id, mixed, false), { id: song.id, hits: 1, cues: 4, assisted: false });
  assert.deepEqual(scoreFestivalSong(song.id, mixed, true), { id: song.id, hits: 2, cues: 4, assisted: true });
  assert.equal(scoreFestivalSong(song.id, [{ hits: 99 }], true), null);
  assert.equal(scoreFestivalSong(song.id, Array(4)), null);
  assert.equal(scoreFestivalSong(song.id, [{ input: 'wash', elapsedMs: NaN }, ...mixed.slice(1)]), null);
});

test('song order and replay guards preserve one reward per city, across Continue', () => {
  const before = fixture();
  let save = ready(before, 'hollywood');
  const showId = readFestival(save).active.id;
  assert.equal(applyFestivalAction(save, 'configure', plan('charlotte'), at).ok, false);
  const action = { showId, songId: FESTIVAL_SONGS[1].id, assisted: false, responses: answers(1) };
  assert.equal(applyFestivalAction(save, 'song', action, at).ok, false);
  save = play(save, 0);
  assert.equal(JSON.stringify(save.profile), JSON.stringify(before.profile));
  save = JSON.parse(JSON.stringify(save));
  assert.equal(readFestival(save).active.songs.length, 1);
  const second = apply(save, 'song', action);
  assert.equal(applyFestivalAction(second, 'song', action, at).ok, false);
  const complete = play(second, 2);
  const final = readFestival(complete);
  assert.equal(final.active, null);
  assert.equal(final.receipts.hollywood.hits, 12);
  assert.equal(final.receipts.hollywood.hype, 100);
  assert.equal(final.receipts.hollywood.songs.length, 3);
  assert.equal(complete.profile.xp - before.profile.xp, 105);
  assert.equal(complete.profile.reputation - before.profile.reputation, 6);
  assert.equal(complete.profile.cash, before.profile.cash);
  assert.deepEqual(complete.world.flat, before.world.flat);
  assert.deepEqual(complete.world.mogul, before.world.mogul);
  assert.equal(applyFestivalAction(complete, 'song', { ...action, songId: FESTIVAL_SONGS[2].id, responses: answers(2) }, at).ok, false);
  assert.equal(applyFestivalAction(complete, 'configure', plan('hollywood'), at).ok, false);
  assert.equal(festivalView(apply(complete, 'configure', plan('charlotte'))).ready, true);
});

test('discard preserves plan, revokes stale runs, and changes no career reward', () => {
  const before = fixture();
  const starting = ready(before);
  const onStage = play(starting, 0);
  const showId = readFestival(onStage).active.id;
  const discarded = apply(onStage, 'abandon', { showId });
  assert.equal(readFestival(discarded).active, null);
  assert.deepEqual(readFestival(discarded).plan, plan('charlotte'));
  assert.deepEqual(discarded.profile, before.profile);
  const restarted = apply(discarded, 'begin', { city: 'charlotte' });
  assert.notEqual(readFestival(restarted).active.id, showId);
  assert.equal(applyFestivalAction(restarted, 'song', { showId, songId: FESTIVAL_SONGS[0].id,
    responses: answers(0), assisted: false }, at).ok, false);
});

test('malformed active and historical receipts are ignored, including sparse scoring slots', () => {
  const save = fixture();
  const state = { plan: plan('charlotte'), sequence: 1,
    active: { plan: plan('charlotte'), id: 'festival:charlotte:1', songs: Array(1) },
    receipts: { charlotte: { plan: plan('charlotte'), songs: Array(3), at: 20 } },
  };
  save.world.act3Festival = state;
  assert.equal(readFestival(save).active, null);
  assert.deepEqual(readFestival(save).receipts, {});
});
