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
import {
  ACT3_DISTRIBUTOR, ACT3_INDEPENDENT, ACT3_MAJOR_CHANNEL, ACT3_MAJOR_REACH,
  act3MajorMasterError, readAct3Label, recordAct3Recoupment,
} from './act3-label.js';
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

export const LEDGER_LIMIT = 60;

/**
 * The console's genres. Reach is what makes the choice a decision rather than a
 * label: a genre the city is buying today earns more per night, and the player
 * cannot change it after the release.
 */
export const CONSOLE_GENRES = [
  { id: 'neon-soul', label: 'Neon soul', reach: 1.08, line: 'Strings, a room mic and a chorus that arrives late.' },
  { id: 'midtown-rap', label: 'Midtown rap', reach: 1.12, line: 'The sound of the block that books you.' },
  { id: 'slow-rnb', label: 'Slow R&B', reach: 1, line: 'Late, low and unhurried.' },
  { id: 'warehouse', label: 'Warehouse', reach: 0.92, line: 'Built for a room with no chairs.' },
  { id: 'afro-fusion', label: 'Afro-fusion', reach: 1.05, line: 'Polyrhythm, live bass, a city that dances.' },
];

export function genreById(id) {
  return CONSOLE_GENRES.find((genre) => genre.id === id) || null;
}

/** A first record has to move this far before Northside writes a second offer. */
export const FOLLOWUP_MIN_DAYS = 2;
export const FOLLOWUP_MIN_GROSS = 150;
export const FOLLOWUP_RATE = 55;
export const FOLLOWUP_TOP_GROSS = 450;
export const FOLLOWUP_TOP_RATE = 60;

const RELEASE_CHANNELS = new Set(['northside', 'independent', ACT3_MAJOR_CHANNEL]);

function act3ReleaseTerms(distribution, channel) {
  if (channel === ACT3_MAJOR_CHANNEL && distribution.status === 'major') {
    return {
      dealId: distribution.deal.id,
      distributor: ACT3_DISTRIBUTOR,
      creativeControl: distribution.deal.creativeControl,
    };
  }
  return channel === 'independent' && distribution.status === 'independent'
    ? { distributor: ACT3_INDEPENDENT, creativeControl: distribution.deal.creativeControl } : {};
}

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
    genre: track.genre && typeof track.genre === 'object' ? { ...track.genre } : null,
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

/** The most recent release: the master a support bill asks you to play. */
export function newestReleased(save) {
  const released = readMusic(save).tracks.filter((track) => track.status === 'released');
  const stamp = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  return (
    released.sort(
      (a, b) =>
        stamp(b.release?.day) - stamp(a.release?.day) ||
        stamp(b.release?.hour) - stamp(a.release?.hour) ||
        stamp(b.recordedDay) - stamp(a.recordedDay),
    )[0] || null
  );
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
    // The direction is kept as ids as well as labels: a later brief can ask for
    // a record that does not repeat this one without parsing display text.
    beatId: take.beatId || null,
    mixId: take.mixId || null,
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

/**
 * Turn a bounced console session into a real release.
 *
 * One call creates the master and releases it, because a bounce with a title, a
 * genre and a royalty path is already a finished record. Nothing is paid here:
 * the record earns through `settleReleaseDay` like every other release, so a
 * replayed bounce cannot mint cash. The bounce signature is the key, so the
 * same take cannot be released twice.
 */
export function publishConsoleMaster(
  save,
  { title = '', genre = null, channel = 'independent', signature = null, day = 1, hour = null, at = Date.now() } = {},
) {
  if (!save) return { ok: false, reason: 'No save.' };
  const picked = genreById(genre) || CONSOLE_GENRES[0];
  if (!RELEASE_CHANNELS.has(channel)) return { ok: false, reason: 'That is not a release this city knows.' };
  const key = `console-${signature || 'untitled'}`;
  const music = readMusic(save);
  if (signature && music.tracks.some((track) => track.sessionId === key)) {
    return { ok: false, duplicate: true, reason: 'That take is already out.' };
  }
  const label = readLabelDeal(save);
  if (channel === 'northside' && label.status !== 'signed') {
    return { ok: false, reason: 'Northside releases need a signed deal.' };
  }
  const distribution = readAct3Label(save);
  const major = distribution.status === 'major' ? distribution.deal : null;
  const followUp = label.followUp?.status === 'offer' ? label.followUp : null;
  const rate = channel === ACT3_MAJOR_CHANNEL ? major?.royaltyPct
    : channel === 'northside' ? (followUp?.rate ?? label.terms.royaltyPct) : 100;
  if (channel === ACT3_MAJOR_CHANNEL) {
    const reason = act3MajorMasterError(major, { percent: 100 });
    if (reason) return { ok: false, reason };
  }
  const count = music.count + 1;
  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 48) || trackTitle(count - 1);
  const track = {
    id: `master-${String(count).padStart(3, '0')}`,
    sessionId: key,
    title: cleanTitle,
    genre: { id: picked.id, label: picked.label },
    beatLabel: 'Console bounce',
    mixLabel: `${picked.label} · ${channel === 'northside' ? 'Northside' :
      channel === ACT3_MAJOR_CHANNEL ? ACT3_DISTRIBUTOR : 'independent'}`,
    grade: 'A',
    gradeLabel: 'Console master',
    percent: 100,
    accuracy: 100,
    quality: 2,
    recordedDay: Number(day) || 1,
    recordedHour: Number(hour) || null,
    recordedAt: at,
    master: channel === 'northside' ? 'northside' : 'player',
    status: 'released',
    release: {
      channel,
      day: Number(day) || 1,
      hour: Number(hour) || null,
      at,
      rate,
      ownership: channel === 'northside' ? 'northside' : 'player',
      eligibleFrom: (Number(day) || 1) + 1,
      ...act3ReleaseTerms(distribution, channel),
    },
    promo: null,
    revenue: { gross: 0, paid: 0, days: 0 },
    history: [{ kind: 'released', channel, day: Number(day) || 1, rate, at }],
  };
  return {
    ok: true,
    track,
    rate,
    channel,
    save: withMusic(
      save,
      {
        tracks: [...music.tracks, track],
        count,
        history: [...music.history, { kind: 'released', trackId: track.id, title: track.title, channel, day: Number(day) || 1, at }].slice(-8),
      },
      at,
    ),
    line: `“${track.title}” is out — ${picked.label}, ${channel === 'northside' ? `Northside at ${rate}%` :
      channel === ACT3_MAJOR_CHANNEL ? `Atlas House at ${rate}%, master in your name` :
        distribution.status === 'independent' ? `${ACT3_INDEPENDENT} at 100%, master in your name` :
          'independent, master in your name'}.`,
  };
}

/** The newest unreleased master waiting for a release decision. */
export function releaseDesk(save) {
  const music = readMusic(save);
  const label = readLabelDeal(save);
  const followUp = label.followUp?.status === 'offer' ? label.followUp : null;
  return {
    signed: label.status === 'signed',
    followUp,
    rate: followUp?.rate ?? label.terms.royaltyPct,
    track: [...music.tracks].reverse().find((track) => track.status === 'unreleased') || null,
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
  const distribution = readAct3Label(save);
  const major = distribution.status === 'major' ? distribution.deal : null;
  const followUp = label.followUp?.status === 'offer' ? label.followUp : null;
  const rate = channel === ACT3_MAJOR_CHANNEL ? major?.royaltyPct
    : channel === 'northside' ? (followUp?.rate ?? label.terms.royaltyPct) : 100;
  if (channel === ACT3_MAJOR_CHANNEL) {
    const reason = act3MajorMasterError(major, track);
    if (reason) return { ok: false, reason };
  }
  const master = channel === 'northside' ? 'northside' : 'player';
  const release = {
    channel,
    day,
    hour,
    at,
    rate,
    ownership: master,
    eligibleFrom: day + 1,
    ...act3ReleaseTerms(distribution, channel),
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
        : channel === ACT3_MAJOR_CHANNEL
          ? `“${track.title}” goes out through Atlas House at ${rate}%. You keep the master.`
          : distribution.status === 'independent'
            ? `“${track.title}” is out on ${ACT3_INDEPENDENT} at 100%. You keep the master.`
            : `“${track.title}” is out independently. The master stays in your name, and the reach is smaller.`,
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
  const reach = track.release.channel === ACT3_MAJOR_CHANNEL ? ACT3_MAJOR_REACH :
    track.release.channel === 'northside' ? 1 : 0.58;
  const genreReach = genreById(track.genre?.id)?.reach ?? 1;
  // A campaign buys reach for its own window. A legacy push (no `until`) is
  // still honoured, so older saves keep the reach they paid for.
  const promoActive = !!track.promo && (track.promo.until == null || Number(day) <= Number(track.promo.until));
  const promo = promoActive ? Number(track.promo.multiplier) || 1 : 1;
  const base = 34 + quality * 16 + Math.min(160, Math.max(0, following)) * 0.28;
  const age = Math.max(0, Number(day) - Number(track.release.day));
  const taper = Math.max(0.5, 1 - age * 0.05);
  return Math.round(base * reach * genreReach * promo * taper * dayWave(`${track.id}:${Number(day)}`));
}

/**
 * The phone's Records tab: every master, newest first, with the ownership,
 * release, push and settled royalties the save already stores. Read-only.
 */
export function recordBoard(save) {
  const music = readMusic(save);
  const tracks = [...music.tracks].reverse().map((track) => {
    return {
      id: track.id,
      title: track.title,
      grade: track.grade,
      gradeLabel: track.gradeLabel,
      percent: track.percent,
      audience: Math.max(0, Number(track.audience) || 0),
      beatLabel: track.beatLabel,
      mixLabel: track.mixLabel,
      genre: track.genre?.label || '',
      recordedDay: track.recordedDay,
      masterLabel: track.master === 'northside' ? 'Northside' : 'You',
      status: track.status,
      statusLabel:
        track.status === 'released'
          ? track.release?.channel === 'northside'
            ? 'Released · Northside'
            : track.release?.distributor ? `Released · ${track.release.distributor}` : 'Released · independent'
          : 'Unreleased · in the folder',
      rate: track.release?.rate ?? null,
      promoLabel: track.promo
        ? `Campaign · ${track.promo.name || 'push'} · ${track.promo.multiplier}x${
            track.promo.until ? ` · through night ${track.promo.until}` : ''
          }`
        : '',
      gross: track.revenue.gross,
      royalties: track.revenue.paid,
      days: track.revenue.days,
      royaltyLabel: track.revenue.days
        ? `$${track.revenue.paid} settled over ${track.revenue.days} night${track.revenue.days === 1 ? '' : 's'}`
        : track.status === 'released'
          ? 'No royalties settled yet'
          : 'Unreleased · earns nothing',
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
  return { tracks, totals, followUp: readLabelDeal(save).followUp };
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
  const distribution = readAct3Label(save);
  let remaining = distribution.remaining;
  const tracks = music.tracks.map((track) => {
    if (track.status !== 'released') return track;
    const id = `${track.id}:d${words}`;
    if (seen.has(id)) return track;
    const major = track.release?.channel === ACT3_MAJOR_CHANNEL;
    if (major && (distribution.status !== 'major' || track.release.dealId !== distribution.deal.id ||
        words <= Number(track.majorSettledThrough || 0))) return track;
    const gross = dailyGross(track, { day: words, following });
    if (!gross) return track;
    const rate = Math.max(0, Math.min(100, Number(track.release?.rate) || 0));
    const royalty = Math.round((gross * rate) / 100);
    const recouped = major ? Math.min(royalty, remaining) : 0;
    remaining -= recouped;
    const payout = royalty - recouped;
    const entry = {
      id,
      trackId: track.id,
      title: track.title,
      day: words,
      channel: track.release.channel,
      gross,
      rate,
      payout,
      ...(major ? { royalty, recouped } : {}),
      at,
    };
    seen.add(id);
    entries.push(entry);
    return {
      ...track,
      ...(major ? { majorSettledThrough: words } : {}),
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
  if (remaining < distribution.remaining) {
    next = recordAct3Recoupment(next, distribution.deal.id, distribution.remaining - remaining, at);
  }
  if (paid) next = applyCareerRewards(next, { cash: paid, xp: Math.round(paid / 12), at });
  return { ok: true, paid, entries, save: next };
}

/** Total the ledger has paid, for a desk read-back or a QA hook. */
export function ledgerTotal(save) {
  return readMusic(save).ledger.reduce((sum, entry) => sum + (Number(entry.payout) || 0), 0);
}
