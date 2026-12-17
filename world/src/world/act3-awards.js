/** The Crownlight Music Awards use the existing World chart and city clock.
 * Receipts are career data, never public medals, and never debit or pay cash. */
import { mogulChart } from './mogul-empire.js';
import { readMusic } from './releases.js';

export const AWARDS_YEAR_DAYS = 365;
export const AWARDS_CUES = Object.freeze([
  'Lead vocal', 'Crowd response', 'Hold the harmony', 'Breakdown', 'Final chorus', 'Last note',
]);
export const AWARDS_SPEECHES = Object.freeze({
  team: Object.freeze({ label: 'Thank the team', quote: 'To the engineers and everyone who stayed for one more take: this is yours too.' }),
  city: Object.freeze({ label: 'Shout out Chester', quote: 'Chester, I heard you through every room I played. Take this one home with me.' }),
  independent: Object.freeze({ label: 'Celebrate the work', quote: 'We made the record we wanted to hear. I hope this gives somebody else a reason to start.' }),
});
const AWARDS = Object.freeze({
  'best-new-artist': 'Best New Artist',
  'album-of-the-year': 'Album of the Year',
});
const MAX_RECEIPTS = 128;
const isYear = year => Number.isSafeInteger(year) && year >= 1 && year <= 2740;

export function act3AwardsYear(day) {
  return Number.isSafeInteger(day) && day >= 1 && day <= 1e6 ? Math.floor((day - 1) / AWARDS_YEAR_DAYS) + 1 : null;
}

export function readAct3Awards(save) {
  const raw = save?.world?.act3Awards;
  const records = Array.isArray(raw?.records) ? raw.records.filter(row =>
    isYear(row?.year) && Array.isArray(row.awards) &&
    row.awards.every(id => Object.hasOwn(AWARDS, id)),
  ) : [];
  const unique = [...new Map(records.map(row => [row.year, row])).values()].sort((a, b) => a.year - b.year);
  const lastYear = Math.max(isYear(raw?.lastYear) ? raw.lastYear : 0, unique.at(-1)?.year || 0);
  return {
    lastYear,
    firstWin: raw?.firstWin === true || unique.some(row => row.awards.includes('best-new-artist')),
    records: unique.slice(-MAX_RECEIPTS),
  };
}

/** No separate chart or fictitious streams: nominations use rank and score
 * from the shared chart, limited to releases from the current game year. */
export function act3AwardsView(save, { day } = {}) {
  const year = act3AwardsYear(day);
  const state = readAct3Awards(save);
  const tracks = new Map(readMusic(save).tracks
    .filter(track => track.release?.day <= day && act3AwardsYear(track.release?.day) === year)
    .map(track => ['career:' + track.id, track]));
  const unique = new Set();
  const chart = mogulChart(save).chart.filter(row => {
    if (row.source !== 'career' || !tracks.has(row.id) || unique.has(row.id)) return false;
    unique.add(row.id);
    return true;
  }).map(row => ({ id: tracks.get(row.id).id, title: row.title, rank: row.rank, score: row.score }));
  const nominee = chart[0] || null;
  // The game records masters, not an album object. A collection of three
  // genuinely charting masters is the ceremony's named album entry.
  const songs = chart.slice(0, 3);
  const album = songs.length === 3 ? {
    title: `${save.profile?.name || 'Jordan'} · Year ${year} Collection`,
    tracks: songs,
    score: Math.round(songs.reduce((sum, track) => sum + track.score, 0) / songs.length),
  } : null;
  const latest = state.records.at(-1) || null;
  const reason = !year ? 'The city calendar is unavailable.' : year <= state.lastYear
    ? 'This year’s ceremony is already in your career history.'
    : !nominee ? 'Put a released master on the chart this year to earn a gala invitation.' : '';
  const eligible = [];
  if (nominee?.rank <= 5 && nominee.score >= 85 && !state.firstWin) eligible.push('best-new-artist');
  if (album && nominee.rank <= 3 && album.score >= 90) eligible.push('album-of-the-year');
  return {
    year, canEnter: !reason && Boolean(save?.profile), reason, chart, nominee, album, latest,
    wins: state.records.flatMap(row => row.awards.map(id => ({ year: row.year, id, label: AWARDS[id] }))),
    priorBestNew: state.firstWin, eligible, awardLabels: AWARDS,
  };
}

/** Called only from the career owner. No replaying expired entries, accepting
 * on an advanced city year, or settling based on a client-supplied chart. */
export function settleAct3Awards(save, attempt, { day, at = Date.now() } = {}) {
  const view = act3AwardsView(save, { day });
  const fail = reason => ({ ok: false, reason, save });
  if (!view.canEnter) return fail(view.reason || 'A career is required.');
  if (attempt?.year !== view.year || !view.chart.some(track => track.id === attempt.trackId)) {
    return fail('The invitation changed. Open the awards again for the current chart.');
  }
  if (!Array.isArray(attempt.hits) || attempt.hits.length !== AWARDS_CUES.length ||
      !Array.from(attempt.hits).every(hit => typeof hit === 'boolean') ||
      typeof attempt.speech !== 'string' || !Object.hasOwn(AWARDS_SPEECHES, attempt.speech)) {
    return fail('Finish the headline set and choose your closing words.');
  }
  const state = readAct3Awards(save);
  const hits = attempt.hits.filter(Boolean).length;
  const awards = hits >= 3 ? view.eligible : [];
  const headliner = view.chart.find(track => track.id === attempt.trackId);
  const receipt = {
    year: view.year, day, trackId: headliner.id, title: headliner.title, hits, awards,
    chartRank: view.nominee.rank, chartScore: view.nominee.score,
    album: awards.includes('album-of-the-year') ? view.album.title : null,
    speech: attempt.speech, at,
  };
  const next = {
    ...save,
    world: {
      ...save.world,
      act3Awards: {
        lastYear: view.year,
        firstWin: state.firstWin || awards.includes('best-new-artist'),
        records: [...state.records, receipt].slice(-MAX_RECEIPTS),
      },
    },
    modified: at,
  };
  return { ok: true, save: next, receipt, line: awards.length
    ? `Year ${view.year} · ${awards.map(id => AWARDS[id]).join(' and ')} awarded.`
    : `Year ${view.year} · headline set recorded in your career.` };
}
