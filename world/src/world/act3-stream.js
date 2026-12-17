/**
 * TGG Stream is a simulated, offline career chart. Published masters and the
 * player's own Gram posts are the catalogue, not a second upload or wallet.
 * Only completed city weeks pay. The receipt cursor and career cash must be
 * persisted by the caller together as one save.
 */
import { normalizeGramState } from '../act2-gram-state.js';
import { applyCareerRewards } from './careers.js';
import { readMusic } from './releases.js';

export const STREAM_PLAQUES = Object.freeze({ platinum: 1_000_000, diamond: 10_000_000 });
export const STREAM_BOOST_DAYS = 3;
const LEDGER_LIMIT = 8;
const CATCH_UP_WEEKS = 8;
const BOOST_LIMIT = 256;
const CATALOGUE_LIMIT = 256;
const ID_PATTERN = /^[a-z0-9][a-z0-9_:-]{0,79}$/i;
const CLIP_PATTERN = /^director-[a-z0-9][a-z0-9-]{0,63}$/;
const RIVALS = Object.freeze({
  music: [
    ['uptown-afterhours', 'Afterhours', 'Nova Lane', 310_000],
    ['blue-707', 'Blue 707', 'Echo Park Unit', 245_000],
    ['way-back', 'Way Back', 'Laney on the Block', 128_000],
  ],
  videos: [
    ['skyline-cut', 'Skyline Cut', 'KJ Film Club', 104_000],
    ['backroom-session', 'Backroom Session', 'Mila Makes Cuts', 98_000],
    ['city-silhouettes', 'City Silhouettes', 'Meridian Lens Club', 34_000],
  ],
});

const validId = id => typeof id === 'string' && ID_PATTERN.test(id);
const validClip = id => typeof id === 'string' && CLIP_PATTERN.test(id);
const boundedInt = (n, min, max, fallback = min) => Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : fallback;
const validDay = d => Number.isInteger(d) && d >= 1 && d <= 1_000_000;
const cityDay = (save, day) => boundedInt(day ?? save?.world?.day, 1, 1_000_000);
const cityHour = (save, hour) => {
  const h = hour ?? save?.world?.hour;
  return Number.isFinite(h) ? Math.max(0, Math.min(23.999, h)) : 0;
};
const weekOf = day => Math.floor((day - 1) / 7) + 1;

function seedFor(id) {
  let hash = 2166136261;
  for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function upsertDistinct(input, valid, key, limit) {
  const rows = new Map();
  if (Array.isArray(input)) for (const row of input.slice(0, limit)) {
    if (valid(row) && !rows.has(key(row))) rows.set(key(row), row);
  }
  return rows;
}

export function readStream(save) {
  const raw = save?.world?.act3Stream;
  return {
    settledWeek: boundedInt(raw?.settledWeek, 0, weekOf(1_000_000)),
    lifetimePaid: boundedInt(raw?.lifetimePaid, 0, Number.MAX_SAFE_INTEGER),
    boosts: [...upsertDistinct(raw?.boosts,
      row => validClip(row?.clipId) && validId(row.trackId) && validDay(row.day),
      row => row.clipId, BOOST_LIMIT).values()].map(({ clipId, trackId, day }) => ({ clipId, trackId, day })),
    firstSeen: [...upsertDistinct(raw?.firstSeen,
      row => validClip(row?.clipId) && validDay(row.day),
      row => row.clipId, CATALOGUE_LIMIT).values()].map(({ clipId, day }) => ({ clipId, day })),
    ledger: [...upsertDistinct(raw?.ledger, row => Number.isInteger(row?.week) && row.week > 0 &&
      row.week < weekOf(1_000_000) && Number.isSafeInteger(row.credits) && row.credits > 0,
    row => row.week, LEDGER_LIMIT).values()].map(({ week, credits }) => ({ week, credits })).sort((a,b) => a.week - b.week),
  };
}

function catalogue(save, state, day) {
  const known = new Map(state.firstSeen.map(({ clipId, day }) => [clipId, day]));
  const tracks = upsertDistinct(readMusic(save).tracks, t => t.status === 'released' && t.release && validId(t.id)
    && typeof t.title === 'string' && validDay(t.release.day), t => t.id, CATALOGUE_LIMIT);
  return {
    music: [...tracks.values()].filter(track => track.release.day <= day).map(track => {
      const seed = seedFor(track.id);
      const grade = boundedInt(track.percent ?? track.accuracy, 0, 100);
      const share = boundedInt(track.release.rate, 0, 100, track.release.channel === 'independent' ? 100 : 0);
      return { id: track.id, title: track.title, day: track.release.day, seed, share,
        base: 25_000 + seed % 23_000 + 290 * grade, kind: 'music' };
    }),
    videos: normalizeGramState(save?.world?.act2Gram).clips.map(clip => {
      const seed = seedFor(clip.id);
      return { id: clip.id, title: clip.title, day: known.get(clip.id) ?? day, seed, base: 9_000 + seed % 19_000, kind: 'video' };
    }).filter(video => video.day <= day),
  };
}

function intersectDays(start, end, low, high) {
  return Math.max(0, Math.min(end, high) - Math.max(start, low) + 1);
}

const promotes = (boost, row) => (row.kind === 'video' ? boost.clipId : boost.trackId) === row.id;

function chartPlays(row, boosts, start, end) {
  const elapsed = intersectDays(start, end, row.day, end);
  const relevant = boosts.filter(b => promotes(b, row));
  // Multiple clips may promote a master over its lifetime, but overlapping
  // campaign days still count as only one viral boost.
  const viralDays = new Set();
  for (const b of relevant) {
    for (let d = b.day; d < b.day + STREAM_BOOST_DAYS; d++) {
      if (d >= Math.max(start, row.day) && d <= end) viralDays.add(d);
    }
  }
  return elapsed * row.base + viralDays.size * Math.round(row.base * 0.8);
}

function relativeNow(row, boosts, day, hour, sample) {
  const minute = Math.floor(hour * 30);
  const band = seedFor(String(row.seed + day * 721 + minute + sample * 1049)) % 37;
  const primeTime = Math.max(0.18, 1 - Math.abs(hour - 20) / 23);
  const viral = boosts.some(b => promotes(b, row) &&
    day >= b.day && day < b.day + STREAM_BOOST_DAYS);
  return Math.max(1, Math.round(row.base / 500 * primeTime * (0.85 + band / 100) * (viral ? 1.8 : 1)));
}

function ranking(rows, kind, boosts, day, hour, artist, sample) {
  const ownerRows = rows.map(row => {
    const plays = chartPlays(row, boosts, Math.max(1, day - 6), day);
    const lifetime = chartPlays(row, boosts, row.day, day);
    const plaque = lifetime >= STREAM_PLAQUES.diamond ? 'Diamond' : lifetime >= STREAM_PLAQUES.platinum ? 'Platinum' : null;
    return {
      id: row.id, title: row.title, artist, owned: true, plays, lifetime, plaque,
      now: relativeNow(row, boosts, day, hour, sample),
    };
  });
  const peerRows = RIVALS[kind].map(([id, title, artist, base]) => ({
    id, title, artist, owned: false, plays: base + seedFor(id + day) % Math.floor(base / 7), now: 0,
  }));
  return [...ownerRows, ...peerRows].sort(
    (a,b) => b.plays - a.plays || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  ).map((row, index) => ({ ...row, rank: index + 1 }));
}

export function streamView(save, { day, hour, sample = 0 } = {}) {
  const today = cityDay(save, day);
  const now = cityHour(save, hour);
  const week = weekOf(today);
  const state = readStream(save);
  const { music, videos } = catalogue(save, state, today);
  const artist = typeof save?.profile?.name === 'string' && save.profile.name.trim() ? save.profile.name : 'Jordan';
  const tick = boundedInt(sample, 0, 100_000);
  const tracks = ranking(music, 'music', state.boosts, today, now, artist, tick);
  const clips = ranking(videos, 'videos', state.boosts, today, now, artist, tick);
  return {
    day: today, week, nextPayoutDay: week * 7 + 1,
    listeners: tracks.reduce((sum, row) => sum + row.now, 0),
    viewers: clips.reduce((sum, row) => sum + row.now, 0),
    tracks, clips, lifetimePaid: state.lifetimePaid,
    ledger: [...state.ledger].reverse(),
    promos: state.boosts.map(boost => ({ ...boost, active: today >= boost.day && today < boost.day + STREAM_BOOST_DAYS,
      endsDay: boost.day + STREAM_BOOST_DAYS - 1 })),
  };
}

function fail(save, reason) { return { ok: false, save, reason }; }

function writeState(save, state, at) {
  return { ...save, world: { ...save.world, act3Stream: state }, modified: at };
}

export function streamAction(save, kind, payload = {}, { day, at = Date.now() } = {}) {
  if (!save || typeof save !== 'object') return fail(save, 'Start a career before opening TGG Stream.');
  const today = cityDay(save, day);
  const state = readStream(save);
  const { music, videos } = catalogue(save, state, today);
  const known = new Set(state.firstSeen.map(row => row.clipId));
  const newClips = videos.filter(video => !known.has(video.id)).map(({ id }) => ({ clipId: id, day: today }));
  const firstSeen = [...state.firstSeen, ...newClips].slice(-CATALOGUE_LIMIT);
  if (kind === 'boost') {
    const { clipId, trackId } = payload || {};
    if (!videos.some(video => video.id === clipId) || !music.some(track => track.id === trackId)) {
      return fail(save, 'Choose one of your published TGG Gram clips and a released track.');
    }
    if (state.boosts.some(boost => boost.clipId === clipId)) return fail(save, 'This clip already ran a promotion.');
    if (state.boosts.length >= BOOST_LIMIT) return fail(save, 'This career’s promotion log is full.');
    if (state.boosts.some(boost => boost.trackId === trackId && boost.day <= today && today < boost.day + STREAM_BOOST_DAYS)) {
      return fail(save, 'That track already has a viral boost. Try another release or wait until it ends.');
    }
    const boost = { clipId, trackId, day: today };
    return { ok: true, save: writeState(save, { ...state, firstSeen, boosts: [...state.boosts, boost] }, at),
      line: 'Viral TGG Gram boost is live for three city days.' };
  }
  if (kind !== 'collect') return fail(save, 'That TGG Stream action is unavailable.');
  const closedWeek = weekOf(today) - 1;
  if (closedWeek <= state.settledWeek || (!music.length && !videos.length)) {
    if (!newClips.length) return fail(save, 'No new weekly streaming payout is due.');
    return { ok: true, save: writeState(save, { ...state, firstSeen }, at), line: 'TGG Stream catalogue updated.', credits: 0 };
  }
  const receipts = [];
  let credits = 0;
  const fromWeek = Math.max(state.settledWeek + 1, closedWeek - CATCH_UP_WEEKS + 1);
  for (let week = fromWeek; week <= closedWeek; week++) {
    const start = (week - 1) * 7 + 1;
    const end = week * 7;
    const plays = music.reduce((sum, row) => sum + chartPlays(row, state.boosts, start, end) * row.share / 100, 0);
    const views = videos.reduce((sum, row) => sum + chartPlays(row, state.boosts, start, end), 0);
    const payout = Math.floor(plays / 10_000 + views / 16_000);
    if (!payout) continue;
    credits += payout;
    receipts.push({ week, credits: payout });
  }
  const active = credits ? applyCareerRewards(save, { cash: credits, at }) : save;
  const next = writeState(active, { ...state, firstSeen, settledWeek: closedWeek,
    lifetimePaid: Math.min(Number.MAX_SAFE_INTEGER, state.lifetimePaid + credits),
    ledger: [...state.ledger, ...receipts].slice(-LEDGER_LIMIT) }, at);
  return { ok: true, save: next, credits,
    line: credits ? 'Weekly TGG Stream payout: +' + credits.toLocaleString('en-US') + ' career credits.' : 'No credits earned this streaming week.' };
}
