import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACT3_DISTRIBUTOR, ACT3_INDEPENDENT, ACT3_MAJOR_CHANNEL,
  applyAct3Label, readAct3Label,
} from '../src/world/act3-label.js';
import { dailyGross, publishConsoleMaster, recordBoard, releaseTrack, settleReleaseDay } from '../src/world/releases.js';
import { createCareerSave, defaultStorage, loadSave, writeSave } from '../src/world/save.js';

const master = (id, percent = 93) => ({
  id, title: id, percent, quality: 3, status: 'unreleased', revenue: { gross: 0, paid: 0, days: 0 },
});
const offer = (save) => readAct3Label(save).offer.id;
function career(tracks = [master('lead')]) {
  const { save } = createCareerSave({ profile: { id: 'local-act3', name: 'Jordan', careerId: 'producer', cash: 420, reputation: 12 } });
  return { ...save, world: { ...save.world, music: { tracks, count: tracks.length } } };
}
function counter(save, choice) {
  return applyAct3Label(save, { action: 'counter', offerId: offer(save), ...choice });
}
function sign(save) {
  return applyAct3Label(save, { action: 'sign-major', offerId: offer(save) });
}

test('the boardroom is optional and non-spending before an explicit, current offer is signed', () => {
  const fresh = career();
  const state = readAct3Label(fresh);
  assert.equal(state.status, 'negotiating');
  assert.equal(state.ready, true);
  assert.deepEqual(state.offer, { id: 'offer-0', royaltyPct: 55, advance: 600, creativeControl: 'shared-approval' });
  const empty = career([master('rough', 52)]);
  assert.equal(readAct3Label(empty).ready, false);
  assert.equal(sign(empty).save, empty);
  const rejected = counter(fresh, { royaltyPct: 75, advance: 900, creativeControl: 'artist-final-cut' });
  assert.equal(rejected.ok, true);
  assert.equal(rejected.matched, false);
  assert.equal(rejected.save.profile, fresh.profile);
  assert.equal(rejected.save.progress, fresh.progress);
  assert.equal(rejected.save.world.story, fresh.world.story);
  const revised = readAct3Label(rejected.save);
  assert.equal(revised.round, 1);
  assert.equal(revised.offer.creativeControl, 'artist-final-cut');
  assert.ok(revised.offer.royaltyPct < 75);
  assert.ok(revised.offer.advance < 900);
  assert.equal(applyAct3Label(rejected.save, { action: 'sign-major', offerId: state.offer.id }).save, rejected.save);
  assert.equal(counter(rejected.save, { royaltyPct: 100, advance: 1_000_000, creativeControl: '__proto__' }).save, rejected.save);
});

test('good compromises become an executive offer, rounds are bounded, and only one advance is issued', () => {
  const ready = career();
  const terms = { royaltyPct: 60, advance: 150, creativeControl: 'artist-final-cut' };
  const first = counter(ready, terms);
  assert.equal(first.matched, true);
  const second = counter(first.save, terms);
  const final = counter(second.save, terms);
  assert.equal(readAct3Label(final.save).round, 3);
  assert.equal(counter(final.save, terms).save, final.save);
  const result = sign(final.save);
  assert.equal(result.ok, true);
  assert.equal(result.save.profile.cash, ready.profile.cash + 150);
  assert.equal(result.save.progress, ready.progress);
  assert.equal(result.save.world.music, ready.world.music);
  assert.equal(sign(result.save).save, result.save);
  assert.equal(applyAct3Label(result.save, { action: 'choose-independent' }).save, result.save);

  const storage = defaultStorage();
  assert.equal(writeSave(result.save, storage).ok, true);
  const restored = loadSave('slot-1', storage).save;
  assert.equal(readAct3Label(restored).remaining, 150);
  assert.equal(readAct3Label(restored).deal.royaltyPct, 60);
  assert.equal(sign(restored).save, restored);
});

test('100% Independent is branded, with no review minimum, advance or rewrite of legacy releases', () => {
  const existing = releaseTrack(career([master('old'), master('new', 48)]),
    { trackId: 'old', channel: 'independent', day: 1, at: 100 }).save;
  const indie = applyAct3Label(existing, { action: 'choose-independent', at: 200 });
  assert.equal(indie.ok, true);
  assert.equal(indie.save.profile, existing.profile);
  const upcoming = releaseTrack(indie.save, { trackId: 'new', channel: 'independent', day: 2, at: 300 });
  assert.equal(upcoming.rate, 100);
  assert.equal(upcoming.release.distributor, ACT3_INDEPENDENT);
  assert.equal(upcoming.master, 'player');
  assert.equal(upcoming.release.creativeControl, 'artist-final-cut');
  assert.deepEqual(upcoming.save.world.music.tracks[0], existing.world.music.tracks[0]);
  assert.equal(recordBoard(upcoming.save).tracks[0].statusLabel, `Released · ${ACT3_INDEPENDENT}`);
});

test('Major Partnership uses negotiated split and creative approval, licensing only distribution', () => {
  const ready = career([master('lead'), master('not-ready', 78)]);
  assert.equal(releaseTrack(ready, { trackId: 'lead', channel: ACT3_MAJOR_CHANNEL }).ok, false);
  assert.equal(publishConsoleMaster(ready, { signature: 'no-deal', channel: ACT3_MAJOR_CHANNEL }).ok, false);
  const countered = counter(ready, { royaltyPct: 65, advance: 150, creativeControl: 'label-approval' });
  const agreed = sign(countered.save).save;
  const denied = releaseTrack(agreed, { trackId: 'not-ready', channel: ACT3_MAJOR_CHANNEL });
  assert.match(denied.reason, /82%/);
  const released = releaseTrack(agreed, { trackId: 'lead', channel: ACT3_MAJOR_CHANNEL, day: 1 });
  assert.equal(released.ok, true);
  assert.equal(released.master, 'player');
  assert.equal(released.rate, 65);
  assert.equal(released.release.distributor, ACT3_DISTRIBUTOR);
  assert.equal(released.release.creativeControl, 'label-approval');
  assert.equal(releaseTrack(released.save, { trackId: 'lead', channel: ACT3_MAJOR_CHANNEL }).ok, false);
  const bounce = publishConsoleMaster(released.save, { title: 'Night Tape', signature: 'take-01', channel: ACT3_MAJOR_CHANNEL, day: 1 });
  assert.equal(bounce.ok, true);
  assert.equal(bounce.track.release.rate, 65);
  assert.equal(bounce.track.release.dealId, released.release.dealId);
  const independent = releaseTrack(ready, { trackId: 'lead', channel: 'independent', day: 1 });
  assert.ok(dailyGross(released.track, { day: 2 }) > dailyGross(independent.track, { day: 2 }));
});

test('the existing ledger recoups only from major payouts and old days cannot recoup twice', () => {
  const before = career([master('atlas'), master('first-record')]);
  const second = releaseTrack(before, { trackId: 'first-record', channel: 'independent', day: 1 }).save;
  const deal = sign(counter(second, { royaltyPct: 65, advance: 150, creativeControl: 'shared-approval' }).save).save;
  const released = releaseTrack(deal, { trackId: 'atlas', channel: ACT3_MAJOR_CHANNEL, day: 1 }).save;
  const result = settleReleaseDay(released, { day: 2 });
  const major = result.entries.find((entry) => entry.trackId === 'atlas');
  const legacy = result.entries.find((entry) => entry.trackId === 'first-record');
  assert.equal(major.payout, major.royalty - major.recouped);
  assert.equal(legacy.payout, legacy.gross);
  assert.equal(legacy.recouped, undefined);
  assert.equal(readAct3Label(result.save).remaining, 150 - major.recouped);
  assert.equal(result.save.profile.cash, released.profile.cash + major.payout + legacy.payout);
  assert.equal(settleReleaseDay(result.save, { day: 2 }).save, result.save);
  let rolling = result.save;
  for (let day = 3; day <= 70; day += 1) rolling = settleReleaseDay(rolling, { day }).save;
  assert.equal(readAct3Label(rolling).remaining, 0);
  const atlas = rolling.world.music.tracks.find((row) => row.id === 'atlas');
  assert.ok(atlas.revenue.paid > 0);
  const oldDay = settleReleaseDay(rolling, { day: 2 });
  assert.ok(!oldDay.entries.some(entry => entry.trackId === 'atlas'));
});
