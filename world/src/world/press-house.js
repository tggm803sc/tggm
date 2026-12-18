/**
 * TGG World — PRESS HOUSE, the promotion desk on Studio Row.
 *
 * PRESS HOUSE was a shop sign and a coffee counter. This module makes the
 * storefront the place where a released record is actually worked: pick the
 * master, buy one of three campaigns, and let the city days resolve it. The
 * money is the existing wallet, the audience is a new per-master count, and the
 * followers land in the same studio following block the room already keeps.
 *
 * A campaign is not a button. `startCampaign` charges once and writes the
 * campaign; `resolvePromotionDay` is called by the midnight settlement and
 * produces that night's reach from the master's quality, the campaign's swing
 * and the audience the record already has. The settlement id is the campaign id
 * plus the day, so a reload, a second midnight or a replayed debug call cannot
 * pay the same night twice.
 *
 * Campaign reach also rides the existing release ledger: `track.promo` carries a
 * multiplier and an `until` night, and `dailyGross` honours the window. No second
 * royalty system, no second wallet.
 */
import { applyCareerRewards } from './careers.js';
import { readMusic } from './releases.js';
import { STUDIO_BOOKING_VENUE } from './studio-booking.js';
import { readVenueState } from './venues.js';

/** The storefront on Studio Row, beside the studio and the label office. */
export const PRESS_HOUSE = {
  id: 'press-house',
  name: 'PRESS HOUSE',
  sign: 'COFFEE · TAPES · 6AM',
  contactId: 'imani-rowe',
  point: { x: -85.5, z: -110.8, radius: 2.7 },
};

/**
 * Three campaigns with different money, length, reach and swing. The cheap one
 * is predictable and small; the expensive one can outrun its cost or barely
 * cover it, and its variance is the point.
 */
export const PRESS_CAMPAIGNS = [
  {
    id: 'street-push',
    name: 'Street push',
    short: 'Street push',
    cost: 120,
    days: 2,
    reach: 1.12,
    audience: 64,
    followers: 16,
    swing: 0.1,
    reputation: 0,
    risk: 'Low risk',
    line: 'Posters, flyers and the shop window. Cheap, small, hard to get wrong.',
  },
  {
    id: 'local-media',
    name: 'Local media',
    short: 'Local media',
    cost: 320,
    days: 3,
    reach: 1.26,
    audience: 220,
    followers: 38,
    swing: 0.18,
    reputation: 1,
    risk: 'Balanced',
    line: 'A radio drop and a print feature. Steady reach with a little lift.',
  },
  {
    id: 'full-campaign',
    name: 'Full campaign',
    short: 'Full campaign',
    cost: 780,
    days: 4,
    reach: 1.44,
    audience: 560,
    followers: 82,
    swing: 0.36,
    reputation: 2,
    risk: 'High variance',
    line: 'Billboards, radio and a video cut. The biggest swing, in both directions.',
  },
];

const CAMPAIGN_LIMIT = 12;

export function campaignTemplate(id) {
  return PRESS_CAMPAIGNS.find((campaign) => campaign.id === id) || null;
}

function normalizeDay(entry) {
  if (!entry || !Number(entry.day)) return null;
  return {
    day: Number(entry.day),
    followers: Math.max(0, Number(entry.followers) || 0),
    audience: Math.max(0, Number(entry.audience) || 0),
  };
}

function normalizeCampaign(raw) {
  if (!raw || !raw.id || !raw.trackId) return null;
  const days = Array.isArray(raw.days) ? raw.days.map(normalizeDay).filter(Boolean) : [];
  return {
    id: String(raw.id),
    campaignId: String(raw.campaignId || ''),
    name: String(raw.name || 'Campaign'),
    trackId: String(raw.trackId),
    title: String(raw.title || 'Master'),
    cost: Math.max(0, Number(raw.cost) || 0),
    startDay: Number(raw.startDay) || 1,
    endDay: Number(raw.endDay) || Number(raw.startDay) || 1,
    nights: Math.max(1, Number(raw.nights) || days.length || 1),
    status: raw.status === 'finished' ? 'finished' : 'running',
    percent: Math.max(0, Math.min(100, Number(raw.percent) || 0)),
    days,
    followers: Math.max(0, Number(raw.followers) || 0),
    audience: Math.max(0, Number(raw.audience) || 0),
    results: raw.results && typeof raw.results === 'object' ? { ...raw.results } : null,
    at: Number(raw.at) || null,
    finishedAt: Number(raw.finishedAt) || null,
  };
}

/** Read `world.promotion` without mutating the save. */
export function readPromotion(save) {
  const raw = save?.world?.promotion;
  const campaigns = Array.isArray(raw?.campaigns) ? raw.campaigns.map(normalizeCampaign).filter(Boolean) : [];
  return {
    selectedTrackId: raw?.selectedTrackId ? String(raw.selectedTrackId) : null,
    campaigns,
  };
}

function patchWorld(save, patch, at = Date.now()) {
  return {
    ...save,
    world: { ...(save.world || {}), ...patch },
    modified: at,
  };
}

/** Released masters only: a record that is still in the folder has nothing to push. */
export function promotionTracks(save) {
  return readMusic(save)
    .tracks.filter((track) => track.status === 'released')
    .map((track) => ({
      ...track,
      audience: Math.max(0, Number(track.audience) || 0),
    }))
    .reverse();
}

export function runningCampaign(save) {
  return readPromotion(save).campaigns.find((campaign) => campaign.status === 'running') || null;
}

/** What the storefront says when the player walks up to it. */
export function promotionPrompt(save, { day = 1 } = {}) {
  const running = runningCampaign(save);
  if (running) {
    const night = Math.max(1, Math.min(running.nights, Number(day) - running.startDay));
    return {
      action: 'running',
      running,
      label: `Press E · PRESS HOUSE · “${running.title}” · ${running.name} · night ${night}/${running.nights}`,
    };
  }
  const tracks = promotionTracks(save);
  if (!tracks.length) {
    return { action: 'empty', running: null, label: 'Press E · PRESS HOUSE · nothing out to push' };
  }
  return { action: 'desk', running: null, label: 'Press E · PRESS HOUSE · promotion desk' };
}

/**
 * Remember the master the player picked, even if they walk away before buying a
 * campaign. The selection is part of the save, not of the dialogue.
 */
export function selectPromotionTrack(save, { trackId, at = Date.now() } = {}) {
  const track = readMusic(save).tracks.find((entry) => entry.id === trackId);
  if (!track) return { ok: false, reason: 'That master is not in your portfolio.', save };
  if (track.status !== 'released') {
    return { ok: false, reason: `“${track.title}” is not out yet. Nothing to push.`, save };
  }
  const promotion = readPromotion(save);
  return {
    ok: true,
    save: patchWorld(save, { promotion: { ...promotion, selectedTrackId: track.id } }, at),
    track,
  };
}

/**
 * Buy one campaign for one released master. The cost is taken from the wallet
 * once, the campaign is written with its own id, and the master carries the
 * reach multiplier for the nights the campaign runs.
 */
export function startCampaign(save, { trackId, campaignId, day = 1, at = Date.now() } = {}) {
  const template = campaignTemplate(campaignId);
  if (!template) return { ok: false, reason: 'That is not a campaign PRESS HOUSE runs.', save };
  const music = readMusic(save);
  const track = music.tracks.find((entry) => entry.id === trackId);
  if (!track) return { ok: false, reason: 'That master is not in your portfolio.', save };
  if (track.status !== 'released') {
    return { ok: false, reason: `“${track.title}” is not out yet. Nothing to push.`, save };
  }
  const promotion = readPromotion(save);
  const running = promotion.campaigns.find((campaign) => campaign.status === 'running');
  if (running) {
    return {
      ok: false,
      reason: `“${running.title}” is still running. PRESS HOUSE finishes one campaign before it starts the next.`,
      save,
    };
  }
  const cash = Number(save?.profile?.cash) || 0;
  if (cash < template.cost) {
    return { ok: false, reason: `${template.name} costs $${template.cost}. You have $${cash}.`, save };
  }

  const startDay = Math.max(1, Number(day) || 1);
  const endDay = startDay + template.days;
  const campaign = {
    id: `campaign-${String(promotion.campaigns.length + 1).padStart(3, '0')}`,
    campaignId: template.id,
    name: template.name,
    trackId: track.id,
    title: track.title,
    cost: template.cost,
    startDay,
    endDay,
    nights: template.days,
    status: 'running',
    percent: Math.max(0, Math.min(100, Number(track.percent) || 0)),
    days: [],
    followers: 0,
    audience: 0,
    results: null,
    at,
  };

  const rawMusic = save.world?.music || {};
  const rawTracks = Array.isArray(rawMusic.tracks) ? rawMusic.tracks : [];
  const tracks = rawTracks.map((entry) =>
    entry?.id === track.id
      ? {
          ...entry,
          promo: {
            campaignId: campaign.id,
            name: template.name,
            spend: template.cost,
            day: startDay,
            multiplier: template.reach,
            until: endDay,
            at,
          },
          history: [
            ...(Array.isArray(entry.history) ? entry.history : []),
            { kind: 'campaign', campaignId: campaign.id, name: template.name, day: startDay, spend: template.cost, at },
          ].slice(-8),
        }
      : entry,
  );
  let next = patchWorld(
    save,
    {
      promotion: {
        ...promotion,
        selectedTrackId: track.id,
        campaigns: [campaign, ...promotion.campaigns].slice(0, CAMPAIGN_LIMIT),
      },
      music: {
        ...rawMusic,
        tracks,
        history: [
          ...(Array.isArray(rawMusic.history) ? rawMusic.history : []),
          { kind: 'campaign-started', campaignId: campaign.id, trackId: track.id, title: track.title, day: startDay, at },
        ].slice(-8),
      },
    },
    at,
  );
  next = applyCareerRewards(next, { cash: -template.cost, xp: 25, at });

  return {
    ok: true,
    save: next,
    campaign,
    template,
    track,
    cash: -template.cost,
    line: `$${template.cost} buys ${template.name.toLowerCase()} on “${track.title}” — ${template.days} nights, running from tonight.`,
  };
}

/** A deterministic wave, so the same campaign night replays the same numbers. */
function waveUnit(key) {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

/** 0.6 at a salvage take, 1.4 at a mastered one: a weak master really does travel less. */
function qualityFactor(percent) {
  return 0.6 + Math.min(1, Math.max(0, Number(percent) / 100)) * 0.8;
}

function dayResult(campaign, template, track, day) {
  const quality = qualityFactor(campaign.percent);
  const swing = 1 + (waveUnit(`${campaign.id}:${campaign.trackId}:${day}`) * 2 - 1) * template.swing;
  // A record that already reached people travels a little further, but never
  // without limit: the boost tops out at +35%.
  const existing = 1 + Math.min(0.35, (Math.max(0, Number(track.audience) || 0) / 4000));
  return {
    followers: Math.max(1, Math.min(42, Math.round((template.followers / template.days) * quality * swing))),
    audience: Math.max(1, Math.min(420, Math.round((template.audience / template.days) * quality * swing * existing))),
  };
}

function finishCampaign(campaign, at = Date.now()) {
  const best = campaign.days.reduce((top, entry) => (entry.followers > top ? entry.followers : top), 0);
  return {
    ...campaign,
    status: 'finished',
    finishedAt: at,
    results: {
      followers: campaign.followers,
      audience: campaign.audience,
      nights: campaign.days.length,
      bestDay: best,
      percent: campaign.percent,
      campaignName: campaign.name,
      trackTitle: campaign.title,
      spend: campaign.cost,
    },
  };
}

function reputationFor(campaign) {
  const template = campaignTemplate(campaign.campaignId);
  const base = template?.reputation ?? 0;
  return base + (campaign.percent >= 78 ? 1 : 0);
}

/**
 * Resolve one city night for every running campaign. Called from the same
 * midnight settlement that pays royalties. Each campaign night is written once:
 * `days` holds the night, so a reload cannot pay it twice, and a campaign that
 * reaches its last night closes with its results and its reputation.
 */
export function resolvePromotionDay(save, { day = 1, at = Date.now() } = {}) {
  const promotion = readPromotion(save);
  const target = Number(day) || 0;
  const running = promotion.campaigns.filter((campaign) => campaign.status === 'running');
  if (!target || !running.length) return { ok: true, changed: false, save, finished: [], entries: [] };

  const rawMusic = save.world?.music || {};
  const rawTracks = Array.isArray(rawMusic.tracks) ? rawMusic.tracks : [];
  const tracksById = new Map(rawTracks.map((track) => [track?.id, track]));
  const entries = [];
  const finished = [];

  const campaigns = promotion.campaigns.map((campaign) => {
    if (campaign.status !== 'running') return campaign;
    if (target <= campaign.startDay) return campaign;
    if (campaign.days.some((entry) => entry.day === target)) return campaign;
    const track = tracksById.get(campaign.trackId);
    if (!track) {
      const closed = finishCampaign(campaign, at);
      finished.push(closed);
      return closed;
    }
    const template = campaignTemplate(campaign.campaignId) || PRESS_CAMPAIGNS[0];
    const result = dayResult(campaign, template, track, target);
    const days = [...campaign.days, { day: target, ...result }];
    const updated = {
      ...campaign,
      days,
      followers: campaign.followers + result.followers,
      audience: campaign.audience + result.audience,
    };
    tracksById.set(track.id, {
      ...track,
      audience: (Math.max(0, Number(track.audience) || 0) + result.audience),
    });
    entries.push({ trackId: track.id, title: campaign.title, campaignId: campaign.id, day: target, ...result });
    if (target >= campaign.endDay) {
      const closed = finishCampaign(updated, at);
      finished.push(closed);
      return closed;
    }
    return updated;
  });

  if (!entries.length && !finished.length) return { ok: true, changed: false, save, finished, entries };

  const venueState = readVenueState(save, STUDIO_BOOKING_VENUE);
  const gained = entries.reduce((sum, entry) => sum + entry.followers, 0);
  let next = patchWorld(
    save,
    {
      promotion: { ...promotion, campaigns },
      music: {
        ...rawMusic,
        tracks: rawTracks.map((track) => tracksById.get(track?.id) || track),
        history: [
          ...(Array.isArray(rawMusic.history) ? rawMusic.history : []),
          ...entries.map((entry) => ({
            kind: 'campaign-night',
            campaignId: entry.campaignId,
            trackId: entry.trackId,
            title: entry.title,
            day: entry.day,
            followers: entry.followers,
            audience: entry.audience,
            at,
          })),
        ].slice(-8),
      },
      venues: {
        ...(save.world?.venues || {}),
        [STUDIO_BOOKING_VENUE]: { ...venueState, following: (venueState.following || 0) + gained },
      },
    },
    at,
  );
  const reputation = finished.reduce((sum, campaign) => sum + reputationFor(campaign), 0);
  if (reputation) next = applyCareerRewards(next, { reputation, at });

  return {
    ok: true,
    changed: true,
    save: next,
    finished,
    entries,
    following: gained,
    reputation,
  };
}

/** Imani's note when a campaign closes: the numbers, not a coupon. */
export function promotionReaction(campaign) {
  const results = campaign.results || {
    followers: campaign.followers,
    audience: campaign.audience,
    nights: campaign.days.length,
    bestDay: 0,
  };
  const moved =
    results.bestDay >= 28
      ? 'That one is moving without us now.'
      : results.followers >= 25
        ? 'It moved. The next one has to be better than the last one.'
        : 'It moved a little. Small campaign, small room — that is the trade.';
  return `“${campaign.title}” finished its ${campaign.name.toLowerCase()}: ${results.followers} new followers and ${results.audience} people reached across ${results.nights} nights. ${moved}`;
}

/** Phone/Records summary of the desk: what is running, what it has done. */
export function promotionSummary(save) {
  const promotion = readPromotion(save);
  const running = promotion.campaigns.find((campaign) => campaign.status === 'running') || null;
  const last = promotion.campaigns.find((campaign) => campaign.status === 'finished') || null;
  return {
    running,
    last,
    campaigns: promotion.campaigns.length,
    selectedTrackId: promotion.selectedTrackId,
  };
}
