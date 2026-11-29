/**
 * TGG World — the music portfolio and the first release.
 *
 * A room that pays on the take still leaves the player with nothing to own. This
 * module is the other half of the night: every finished session becomes a master
 * with an id, a title and a paper trail; a master can be kept, released
 * independently, or handed to Northside; and a released master earns on the
 * city clock through one ledger, not through a second wallet.
 *
 * The royalty rate is not a label of convenience. It exists only on a release
 * agreement — `track.release.rate` — written when the player releases, at the
 * rate the signed deal's terms name. A legacy `deal.royalty` field is never read:
 * nothing pays until a track is released, and no unreleased track ever earns.
 *
 * All state is `world.music` { tracks, count, ledger, history }. Everything here
 * is pure: the session and main.js persist the returned save.
 */
import { applyCareerRewards } from './careers.js';
import { offerLabelFollowUp, readLabelDeal, useFollowUpRelease } from './label-deal.js';
import { STUDIO_BOOKING_VENUE } from './studio-booking.js';
import { readVenueState } from './venues.js';

/** Titles cycle so two masters never share a name by accident. */
const TRACK_TITLES = [
  'Late Bus',
  'Room Tone',
  'Second Door',
  'Loading Bay',
  'Concrete Choir',
  'After Hours',
  'Northside Blue',
  'Eight Ball',
];

export const PROMO_COST = 140;
export const PROMO_REACH = 1.35;
export const PROMO_FOLLOWING = 18;
export const LEDGER_LIMIT = 60;

/** A first record has to move this far before Northside writes a second offer. */
export const FOLLOWUP_MIN_DAYS = 2;
export const FOLLOWUP_MIN_GROSS = 150;
export const FOLLOWUP_RATE = 55;
export const FOLLOWUP_TOP_GROSS = 450;
export const FOLLOWUP_TOP_RATE = 60;

const RELEASE_CHANNELS = new Set(['northside', 'independent']);

function normalizeTrack(raw) {
  const track = raw && typeof raw === 'object' ? { ...raw } : null;
  if (!track || !track.id) return null;
  const release = track.release && typeof track.release === 'object' ? { ...track.release } : null;
  return {
    ...track,
    status: track.status === 'released' ? 'released' : 'unreleased',
    master: track.master === 'northside' ? 'northside' : 'player',
    release,
    promo: track.promo && typeof track.promo === 'object' ? { ...track.promo } : null,
    revenue: {
      gross: Number(track.revenue?.gross) || 0,
      paid: Number(track.revenue?.paid) || 0,
      days: Number(track.revenue?.days) || 0,
    },
    history: Array.isArray(track.history) ? track.history.slice(-8) : [],
  };
}

/** Read `world.music` without mutating the save. */
export function readMusic(save) {
  const raw = save?.world?.music || {};
  const tracks = Array.isArray(raw.tracks) ? raw.tracks.map(normalizeTrack).filter(Boolean) : [];
  const ledger = Array.isArray(raw.ledger)
    ? raw.ledger
        .filter((entry) => entry && entry.id && entry.trackId)
        .map((entry) => ({ ...entry }))
        .slice(-LEDGER_LIMIT)
    : [];
  return {
    tracks,
    ledger,
    history: Array.isArray(raw.history) ? raw.history.slice(-8) : [],
    count: Math.max(tracks.length, Number(raw.count) || 0),
  };
}

function withMusic(save, music, at = Date.now()) {
  return {
    ...save,
    world: { ...(save.world || {}), music: { ...(save.world?.music || {}), ...music } },
    modified: at,
  };
}

export function trackById(save, trackId) {
  return readMusic(save).tracks.find((track) => track.id === trackId) || null;
}

export function trackTitle(count) {
  return TRACK_TITLES[Math.max(0, count) % TRACK_TITLES.length];
}

/**
 * Turn one settled session into a master. Called from the same settlement that
 * pays the booked rate, so a track cannot exist without a take and a take cannot
 * become two tracks: the session id is the key.
 */
export function addSessionTrack(save, { result, day = null, hour = null, at = Date.now() } = {}) {
  const record = result?.bookedRate?.record;
  const take = result?.bookedRate?.take;
  const booking = result?.state?.booking;
  if (!record || !take || !booking) return { ok: false, save };
  const recordedDay = Number(record.day ?? day ?? booking.day) || 1;
  const sessionId = `${STUDIO_BOOKING_VENUE}:d${recordedDay}`;
  const music = readMusic(save);
  if (music.tracks.some((track) => track.sessionId === sessionId)) {
    return { ok: false, duplicate: true, save };
  }

  const count = music.count + 1;
  const track = {
    id: `master-${String(count).padStart(3, '0')}`,
    sessionId,
    title: trackTitle(count - 1),
    beatLabel: take.beatLabel,
    mixLabel: take.mixLabel,
    grade: take.grade,
    gradeLabel: take.gradeLabel || record.qualityLabel || 'Take',
    percent: Number(take.percent) || 0,
    accuracy: Number(take.accuracy) || 0,
    quality: Number(take.quality) || Number(record.quality) || 1,
    coverage: booking.covered ? 'northside' : 'desk',
    recordedDay,
    recordedHour: Number(record.hour ?? hour) || null,
    recordedAt: at,
    // Signing never takes a master; only a release agreement can move ownership.
    master: 'player',
    status: 'unreleased',
    release: null,
    promo: null,
    revenue: { gross: 0, paid: 0, days: 0 },
    history: [{ kind: 'recorded', day: recordedDay, at }],
  };

  return {
    ok: true,
    track,
    save: withMusic(
      save,
      {
        tracks: [...music.tracks, track],
        count,
        history: [...music.history, { kind: 'recorded', trackId: track.id, title: track.title, day: recordedDay, at }].slice(-8),
      },
      at,
    ),
  };
}

/** The newest unreleased master and the first released one still worth pushing. */
export function releaseDesk(save, { day = null } = {}) {
  const music = readMusic(save);
  const label = readLabelDeal(save);
  const unreleased = [...music.tracks].reverse().find((track) => track.status === 'unreleased') || null;
  const released = music.tracks.filter((track) => track.status === 'released');
  const promo = released.find((track) => !track.promo) || null;
  const followUp = label.followUp?.status === 'offer' ? label.followUp : null;
  return {
    signed: label.status === 'signed',
    terms: label.terms,
    followUp,
    rate: followUp?.rate ?? label.terms.royaltyPct,
    tracks: music.tracks,
    count: music.tracks.length,
    track: unreleased,
    released,
    promo,
    promoCost: PROMO_COST,
    ledger: music.ledger,
    day,
  };
}

/**
 * Release one master. Ownership is the choice: an independent release keeps the
 * master with the player at 100% of a smaller reach; a Northside release hands
 * the master over for the deal's royalty on a bigger one. Released once, only.
 */
export function releaseTrack(save, { trackId, channel = 'northside', day = 1, hour = null, at = Date.now() } = {}) {
  if (!RELEASE_CHANNELS.has(channel)) return { ok: false, reason: 'That is not a release this city knows.' };
  const music = readMusic(save);
  const track = music.tracks.find((entry) => entry.id === trackId);
  if (!track) return { ok: false, reason: 'That master is not in your portfolio.' };
  if (track.status === 'released') return { ok: false, reason: `“${track.title}” is already out.` };

  const label = readLabelDeal(save);
  if (channel === 'northside' && label.status !== 'signed') {
    return { ok: false, reason: 'Northside releases need a signed deal.' };
  }
  const followUp = label.followUp?.status === 'offer' ? label.followUp : null;
  const rate = channel === 'northside' ? (followUp?.rate ?? label.terms.royaltyPct) : 100;
  const master = channel === 'northside' ? 'northside' : 'player';
  const release = {
    channel,
    day,
    hour,
    at,
    rate,
    ownership: master,
    eligibleFrom: day + 1,
  };
  const nextTrack = {
    ...track,
    master,
    status: 'released',
    release,
    history: [...track.history, { kind: 'released', channel, day, rate, at }].slice(-8),
  };

  let next = withMusic(
    save,
    {
      tracks: music.tracks.map((entry) => (entry.id === track.id ? nextTrack : entry)),
      history: [...music.history, { kind: 'released', trackId: track.id, title: track.title, channel, day, at }].slice(-8),
    },
    at,
  );
  // The follow-up rate belonged to this release; it cannot be spent twice.
  if (channel === 'northside' && followUp) next = useFollowUpRelease(next, { trackId, day, at });

  return {
    ok: true,
    track: nextTrack,
    release,
    rate,
    master,
    followUp: channel === 'northside' ? followUp : null,
    save: next,
    line:
      channel === 'northside'
        ? `“${track.title}” goes to Northside at ${rate}%. The master is theirs; the royalty is yours.`
        : `“${track.title}” is out independently. The master stays in your name, and the reach is smaller.`,
  };
}

/**
 * Buy a push behind one released master. The spend is the existing wallet; the
 * result lives on that track and lifts the room's following, so the next days
 * of that track's revenue and the studio's audience both move.
 */
export function promoteTrack(save, { trackId, day = 1, at = Date.now() } = {}) {
  const music = readMusic(save);
  const track = music.tracks.find((entry) => entry.id === trackId);
  if (!track) return { ok: false, reason: 'That master is not in your portfolio.' };
  if (track.status !== 'released') return { ok: false, reason: `“${track.title}” is not out yet.` };
  if (track.promo) return { ok: false, reason: `“${track.title}” already has a push behind it.` };
  const cash = Number(save?.profile?.cash) || 0;
  if (cash < PROMO_COST) return { ok: false, reason: `A push costs $${PROMO_COST}. You have $${cash}.` };

  const promo = { spend: PROMO_COST, day, multiplier: PROMO_REACH, following: PROMO_FOLLOWING, at };
  const nextTrack = {
    ...track,
    promo,
    history: [...track.history, { kind: 'promoted', day, spend: PROMO_COST, at }].slice(-8),
  };
  const state = readVenueState(save, STUDIO_BOOKING_VENUE);
  const following = (state.following || 0) + PROMO_FOLLOWING;
  let next = applyCareerRewards(
    withMusic(
      save,
      {
        tracks: music.tracks.map((entry) => (entry.id === track.id ? nextTrack : entry)),
        history: [...music.history, { kind: 'promoted', trackId: track.id, title: track.title, day, at }].slice(-8),
      },
      at,
    ),
    { cash: -PROMO_COST, xp: 40, at },
  );
  next = {
    ...next,
    world: {
      ...next.world,
      venues: { ...(next.world?.venues || {}), [STUDIO_BOOKING_VENUE]: { ...state, following } },
    },
  };

  return {
    ok: true,
    save: next,
    track: nextTrack,
    promo,
    cash: -PROMO_COST,
    following: PROMO_FOLLOWING,
    line: `$${PROMO_COST} on “${track.title}”. The posters are up along Studio Row and the room is listening.`,
  };
}

/**
 * A small deterministic day-to-day wave, so two tracks never move in lockstep
 * and a reload replays the same numbers instead of rerolling a payout.
 */
function dayWave(key) {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unit = ((hash >>> 0) % 1000) / 1000;
  return 0.82 + unit * 0.36;
}

/** What one released track earns before the agreement's split, on one day. */
export function dailyGross(track, { day = 1, following = 0 } = {}) {
  if (!track || track.status !== 'released' || !track.release) return 0;
  if (Number(day) <= Number(track.release.day)) return 0;
  const quality = Math.max(1, Math.min(3, Number(track.quality) || 1));
  const reach = track.release.channel === 'northside' ? 1 : 0.58;
  const promo = track.promo ? Number(track.promo.multiplier) || 1 : 1;
  const base = 34 + quality * 16 + Math.min(160, Math.max(0, following)) * 0.28;
  const age = Math.max(0, Number(day) - Number(track.release.day));
  const taper = Math.max(0.5, 1 - age * 0.05);
  return Math.round(base * reach * promo * taper * dayWave(`${track.id}:${Number(day)}`));
}

/**
 * The phone's Records tab: every master, newest first, with the ownership,
 * release, push and settled royalties the save already stores. Read-only.
 */
export function recordBoard(save) {
  const music = readMusic(save);
  const tracks = [...music.tracks].reverse().map((track) => {
    const settled = music.ledger.filter((entry) => entry.trackId === track.id);
    return {
      id: track.id,
      title: track.title,
      grade: track.grade,
      gradeLabel: track.gradeLabel,
      percent: track.percent,
      beatLabel: track.beatLabel,
      mixLabel: track.mixLabel,
      recordedDay: track.recordedDay,
      master: track.master,
      masterLabel: track.master === 'northside' ? 'Northside' : 'You',
      status: track.status,
      statusLabel:
        track.status === 'released'
          ? track.release?.channel === 'northside'
            ? 'Released · Northside'
            : 'Released · independent'
          : 'Unreleased · in the folder',
      channel: track.release?.channel || null,
      rate: track.release?.rate ?? null,
      releasedDay: track.release?.day ?? null,
      promo: track.promo ? { spend: track.promo.spend, day: track.promo.day, multiplier: track.promo.multiplier } : null,
      promoLabel: track.promo
        ? `Push · $${track.promo.spend} · night ${track.promo.day} · ${track.promo.multiplier}x`
        : '',
      gross: track.revenue.gross,
      royalties: track.revenue.paid,
      days: track.revenue.days,
      royaltyLabel: track.revenue.days
        ? `$${track.revenue.paid} settled over ${track.revenue.days} night${track.revenue.days === 1 ? '' : 's'}`
        : track.status === 'released'
          ? 'No royalties settled yet'
          : 'Unreleased · earns nothing',
      lastSettlement: settled.length ? settled[settled.length - 1] : null,
      settlements: settled.length,
    };
  });
  const totals = tracks.reduce(
    (sum, track) => ({
      masters: sum.masters + 1,
      released: sum.released + (track.status === 'released' ? 1 : 0),
      gross: sum.gross + track.gross,
      royalties: sum.royalties + track.royalties,
    }),
    { masters: 0, released: 0, gross: 0, royalties: 0 },
  );
  return { tracks, totals, ledger: music.ledger.slice(-8), followUp: readLabelDeal(save).followUp };
}

/**
 * What the first record buys: a second chance at better terms. Called after a
 * settlement, once — a slower record simply has not earned the offer yet.
 */
export function checkFollowUp(save, { day = 1, at = Date.now() } = {}) {
  const label = readLabelDeal(save);
  if (label.status !== 'signed') return { ok: false, reason: 'No Northside deal.', save };
  if (label.followUp) return { ok: false, already: true, save, followUp: label.followUp };
  const music = readMusic(save);
  const track =
    music.tracks
      .filter((entry) => entry.status === 'released' && entry.release?.channel === 'northside')
      .sort((a, b) => b.revenue.gross - a.revenue.gross)[0] || null;
  if (!track) return { ok: false, reason: 'No Northside record yet.', save };
  if (track.revenue.days < FOLLOWUP_MIN_DAYS || track.revenue.gross < FOLLOWUP_MIN_GROSS) {
    return {
      ok: false,
      reason: 'The first record has not moved enough yet.',
      save,
      basedOn: { gross: track.revenue.gross, days: track.revenue.days },
    };
  }
  const rate = track.revenue.gross >= FOLLOWUP_TOP_GROSS ? FOLLOWUP_TOP_RATE : FOLLOWUP_RATE;
  const line = `“${track.title}” has earned $${track.revenue.gross} across ${track.revenue.days} nights. Northside will cover the next room and pay you ${rate}% of the follow-up.`;
  const offered = offerLabelFollowUp(save, {
    rate,
    day,
    trackId: track.id,
    basedOn: { gross: track.revenue.gross, paid: track.revenue.paid, days: track.revenue.days },
    line,
    at,
  });
  if (!offered.ok) return { ...offered, save };
  return { ok: true, save: offered.save, followUp: offered.followUp, track, line };
}

/**
 * Settle one city day. Each released track pays its agreement's rate exactly
 * once: the settlement id is `${trackId}:d${day}` and the ledger is the
 * authority, so a reload, a second midnight or a replayed debug call cannot pay
 * the same day twice. Unreleased masters are skipped outright.
 */
export function settleReleaseDay(save, { day = 1, at = Date.now() } = {}) {
  const words = Number(day) || 0;
  const music = readMusic(save);
  if (!words) return { ok: false, paid: 0, entries: [], save };
  const following = readVenueState(save, STUDIO_BOOKING_VENUE).following || 0;
  const seen = new Set(music.ledger.map((entry) => entry.id));
  const entries = [];
  const tracks = music.tracks.map((track) => {
    if (track.status !== 'released') return track;
    const id = `${track.id}:d${words}`;
    if (seen.has(id)) return track;
    const gross = dailyGross(track, { day: words, following });
    if (!gross) return track;
    const rate = Math.max(0, Math.min(100, Number(track.release?.rate) || 0));
    const payout = Math.round((gross * rate) / 100);
    const entry = {
      id,
      trackId: track.id,
      title: track.title,
      day: words,
      channel: track.release.channel,
      gross,
      rate,
      payout,
      at,
    };
    seen.add(id);
    entries.push(entry);
    return {
      ...track,
      revenue: {
        gross: track.revenue.gross + gross,
        paid: track.revenue.paid + payout,
        days: track.revenue.days + 1,
      },
      history: [...track.history, { kind: 'settled', day: words, payout, at }].slice(-8),
    };
  });

  if (!entries.length) return { ok: true, paid: 0, entries: [], save };

  const paid = entries.reduce((sum, entry) => sum + entry.payout, 0);
  let next = withMusic(
    save,
    {
      tracks,
      ledger: [...music.ledger, ...entries].slice(-LEDGER_LIMIT),
      history: [
        ...music.history,
        { kind: 'settled', day: words, paid, entries: entries.length, at },
      ].slice(-8),
    },
    at,
  );
  if (paid) next = applyCareerRewards(next, { cash: paid, xp: Math.round(paid / 12), at });
  return { ok: true, paid, entries, save: next };
}

/** Total the ledger has paid, for a desk read-back or a QA hook. */
export function ledgerTotal(save) {
  return readMusic(save).ledger.reduce((sum, entry) => sum + (Number(entry.payout) || 0), 0);
}
