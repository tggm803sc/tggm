/**
 * TGG World — PRESS HOUSE campaigns.
 *
 * What these pin: only released masters can be worked; a campaign charges the
 * wallet once and remembers the selected master; results resolve one night at a
 * time through the existing day clock and never twice; the strong master travels
 * further on the same money; the campaign's reach lifts the release ledger only
 * inside its own window; and the finish produces Imani's numbers, not another
 * follower button.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createCareerSave } from '../src/world/save.js';
import { dailyGross, readMusic } from '../src/world/releases.js';
import { readVenueState } from '../src/world/venues.js';
import {
  PRESS_HOUSE,
  campaignTemplate,
  promotionPrompt,
  promotionReaction,
  promotionSummary,
  promotionTracks,
  readPromotion,
  resolvePromotionDay,
  selectPromotionTrack,
  startCampaign,
} from '../src/world/press-house.js';

const track = (id, title, percent, extra = {}) => ({
  id,
  sessionId: `studio-808:d${8 + Number(id.slice(-1))}`,
  title,
  beatId: 'boom-bap',
  mixId: 'ride',
  beatLabel: 'Boom bap · 92',
  mixLabel: 'Ride the fader',
  grade: percent >= 78 ? 'A' : 'D',
  gradeLabel: percent >= 78 ? 'Mastered' : 'Salvage',
  percent,
  quality: percent >= 78 ? 3 : 1,
  coverage: 'desk',
  recordedDay: 8,
  master: 'player',
  status: 'released',
  release: { channel: 'independent', day: 8, hour: 23, rate: 100, ownership: 'player', eligibleFrom: 9 },
  revenue: { gross: 0, paid: 0, days: 0 },
  audience: 0,
  history: [{ kind: 'recorded', day: 8 }],
  ...extra,
});

const strong = track('master-001', 'Open Late', 100);
const weak = track('master-002', 'After Hours', 21);
const unreleased = {
  ...track('master-003', 'Loading Bay', 100, { status: 'unreleased', release: null }),
};

function baseSave({ cash = 2000 } = {}) {
  const save = createCareerSave({
    profile: {
      id: 'press-house-test',
      name: 'Ade Goode',
      careerId: 'producer',
      careerLabel: 'Producer',
      districtId: 'studio-row',
      cash,
      reputation: 20,
      xp: 400,
      energy: 90,
      skills: { performance: 2, writing: 2, production: 3, business: 1 },
    },
  }).save;
  return {
    ...save,
    world: {
      ...save.world,
      day: 10,
      venues: { ...(save.world.venues || {}), 'studio-808': { ...(save.world.venues?.['studio-808'] || {}), following: 40 } },
      music: { tracks: [strong, weak, unreleased], count: 3, ledger: [], history: [] },
    },
  };
}

test('PRESS HOUSE only works released masters and says which one is on the desk', () => {
  const save = baseSave();
  const tracks = promotionTracks(save);
  assert.deepEqual(tracks.map((entry) => entry.id), ['master-002', 'master-001'], 'released only, newest first');
  assert.equal(promotionPrompt(save, { day: 10 }).action, 'desk');
  assert.equal(PRESS_HOUSE.point.x, -85.5, 'the desk is the storefront on Studio Row');

  const empty = { ...save, world: { ...save.world, music: { tracks: [unreleased], count: 1, ledger: [], history: [] } } };
  assert.equal(promotionPrompt(empty, { day: 10 }).action, 'empty');

  // A selection is remembered even when no campaign was bought.
  const selected = selectPromotionTrack(save, { trackId: 'master-001' });
  assert.equal(selected.ok, true);
  assert.equal(readPromotion(selected.save).selectedTrackId, 'master-001');
  assert.equal(selectPromotionTrack(save, { trackId: 'master-003' }).ok, false);
});

test('one campaign, paid once, for one released master', () => {
  const save = baseSave();
  const cashBefore = save.profile.cash;
  const started = startCampaign(save, { trackId: 'master-001', campaignId: 'street-push', day: 10, at: 1000 });
  assert.equal(started.ok, true, started.reason);
  assert.equal(started.save.profile.cash, cashBefore - 120);
  assert.equal(readPromotion(started.save).campaigns[0].id, 'campaign-001');
  assert.equal(readPromotion(started.save).campaigns[0].status, 'running');
  assert.equal(readPromotion(started.save).campaigns[0].startDay, 10);
  assert.equal(readPromotion(started.save).campaigns[0].endDay, 12);
  assert.equal(readPromotion(started.save).selectedTrackId, 'master-001');

  const promotedTrack = readMusic(started.save).tracks.find((entry) => entry.id === 'master-001');
  assert.equal(promotedTrack.promo.spend, 120);
  assert.equal(promotedTrack.promo.until, 12);
  assert.equal(readMusic(started.save).tracks.find((entry) => entry.id === 'master-002').promo, null);

  // One campaign at a time, no unreleased work, no money the player does not have.
  assert.equal(startCampaign(started.save, { trackId: 'master-002', campaignId: 'local-media', day: 10 }).ok, false);
  assert.equal(startCampaign(save, { trackId: 'master-003', campaignId: 'street-push', day: 10 }).ok, false);
  const broke = { ...save, profile: { ...save.profile, cash: 50 } };
  assert.equal(startCampaign(broke, { trackId: 'master-001', campaignId: 'full-campaign', day: 10 }).ok, false);
});

test('campaign nights resolve once each, on the selected track, and close with results', () => {
  const started = startCampaign(baseSave(), { trackId: 'master-001', campaignId: 'street-push', day: 10 }).save;
  const cashAfterBuy = started.profile.cash;
  const followingBefore = readVenueState(started, 'studio-808').following;

  // The buy night itself pays nothing: the campaign starts at the next midnight.
  const sameNight = resolvePromotionDay(started, { day: 10 });
  assert.equal(sameNight.changed, false);

  const first = resolvePromotionDay(started, { day: 11 });
  assert.equal(first.changed, true);
  assert.equal(first.entries.length, 1);
  assert.equal(first.finished.length, 0);
  assert.ok(first.entries[0].followers > 0);
  assert.ok(first.entries[0].audience > 0);
  assert.equal(first.save.profile.cash, cashAfterBuy, 'a campaign night costs nothing more');
  assert.equal(readVenueState(first.save, 'studio-808').following, followingBefore + first.entries[0].followers);
  assert.ok(readMusic(first.save).tracks.find((entry) => entry.id === 'master-001').audience > 0);
  assert.equal(readMusic(first.save).tracks.find((entry) => entry.id === 'master-002').audience, 0);

  // Replaying the same midnight is a no-op, including after a JSON round trip.
  const replay = resolvePromotionDay(JSON.parse(JSON.stringify(first.save)), { day: 11 });
  assert.equal(replay.changed, false);
  assert.equal(replay.save.profile.cash, first.save.profile.cash);

  const last = resolvePromotionDay(first.save, { day: 12 });
  assert.equal(last.finished.length, 1);
  const campaign = last.finished[0];
  assert.equal(campaign.status, 'finished');
  assert.equal(campaign.results.nights, 2);
  assert.equal(campaign.results.followers, campaign.followers);
  assert.ok(campaign.results.audience > 0);
  assert.equal(readPromotion(last.save).campaigns[0].status, 'finished');

  // A finished campaign leaves the desk free for the next one.
  assert.equal(startCampaign(last.save, { trackId: 'master-002', campaignId: 'street-push', day: 12 }).ok, true);
});

test('a strong master travels further than a weak one on the same campaign', () => {
  const run = (trackId) => {
    const started = startCampaign(baseSave(), { trackId, campaignId: 'full-campaign', day: 10 }).save;
    let save = started;
    for (let day = 11; day <= 14; day += 1) save = resolvePromotionDay(save, { day }).save;
    return readPromotion(save).campaigns[0].results;
  };
  const strongResults = run('master-001');
  const weakResults = run('master-002');
  assert.ok(strongResults.followers > weakResults.followers * 1.3, `${strongResults.followers} vs ${weakResults.followers}`);
  assert.ok(strongResults.audience > weakResults.audience * 1.3, `${strongResults.audience} vs ${weakResults.audience}`);
  // Neither result is absurd: a full campaign is a few nights, not a career.
  assert.ok(strongResults.followers < 180);
});

test('campaign reach lifts the release ledger only inside its own window', () => {
  const started = startCampaign(baseSave(), { trackId: 'master-001', campaignId: 'local-media', day: 10 }).save;
  const base = dailyGross(strong, { day: 12, following: 40 });
  const during = dailyGross(readMusic(started).tracks.find((entry) => entry.id === 'master-001'), { day: 12, following: 40 });
  const after = dailyGross(readMusic(started).tracks.find((entry) => entry.id === 'master-001'), { day: 20, following: 40 });
  assert.ok(during > base, 'the campaign nights earn more');
  assert.equal(after, dailyGross(strong, { day: 20, following: 40 }), 'the reach stops when the campaign does');
});

test('the finish reads back the numbers, and Imani repeats them once', () => {
  const started = startCampaign(baseSave(), { trackId: 'master-001', campaignId: 'street-push', day: 10 }).save;
  let save = resolvePromotionDay(started, { day: 11 }).save;
  save = resolvePromotionDay(save, { day: 12 }).save;
  const campaign = readPromotion(save).campaigns[0];
  const line = promotionReaction(campaign);
  assert.match(line, /Open Late/);
  assert.match(line, new RegExp(String(campaign.results.followers)));
  assert.match(line, /2 nights/);

  const summary = promotionSummary(save);
  assert.equal(summary.running, null);
  assert.equal(summary.last.id, campaign.id);
  assert.equal(campaignTemplate('full-campaign').cost, 780);
});
