/**
 * Slice 3: the fictional Tru Go Getta label, score room and tour ledger.
 * Implements the Agency's explicit handoffs, the Film Playbook's locked
 * picture/cue-sheet/clearance model, and VenueOS-style resource intervals.
 * Uses one in-game career document; never touches real Agency/VenueOS data.
 */
import { applyCareerRewards } from './careers.js';
import { readTrackVideoHype } from './surreal-video.js';
import { applyInternationalTourProjection } from './international-tour.js';

export const MOGUL_ARTISTS = Object.freeze([
  Object.freeze({ id: 'echo-vale', name: 'Echo Vale', genre: 'Alt R&B', note: 'A glassy harmony stack and a strong first verse.', title: 'Afterimage', motif: 'glass' }),
  Object.freeze({ id: 'marlo-flint', name: 'Marlo Flint', genre: 'Southern rap', note: 'A clipped flow over the last train rhythm.', title: 'Night Freight', motif: 'rail' }),
  Object.freeze({ id: 'june-circuit', name: 'June Circuit', genre: 'Electronic soul', note: 'Patient chords and a restless drum pocket.', title: 'Soft Current', motif: 'soft' }),
]);

export const MOGUL_VENUES = Object.freeze([
  Object.freeze({ id: 'neon-room', name: 'The Neon Room · local showcase', startHour: 21, hours: 2, fee: 70, basePay: 170, repGate: 0 }),
  Object.freeze({ id: 'the-crown', name: 'The Crown · arena show', startHour: 20, hours: 3, fee: 240, basePay: 630, repGate: 12 }),
]);

export const MOGUL_FILM = Object.freeze({
  id: 'last-light', title: 'Last Light on Trade Street', pictureVersion: 'Original picture lock v1',
  cues: Object.freeze([
    Object.freeze({ at: 0, label: 'Exterior · a light blinks on' }),
    Object.freeze({ at: 4, label: 'Interior · a voice mail goes unanswered' }),
    Object.freeze({ at: 8, label: 'Street · Jordan finally steps outside' }),
  ]),
});

export const MOGUL_MOTIFS = Object.freeze({
  glass: Object.freeze({ label: 'Glass keys', notes: Object.freeze([60, 67, 70, 74]), wave: 'sine' }),
  rail: Object.freeze({ label: 'Low rail pulse', notes: Object.freeze([43, 43, 46, 50]), wave: 'triangle' }),
  soft: Object.freeze({ label: 'Soft lift', notes: Object.freeze([53, 57, 60, 65]), wave: 'sine' }),
});

const MAX_AGENDA = 96;
const fail = (reason) => ({ ok: false, reason });
const artistById = (id) => MOGUL_ARTISTS.find((artist) => artist.id === id);
const venueById = (id) => MOGUL_VENUES.find((venue) => venue.id === id);
const absolute = (day, hour) => (day - 1) * 24 + hour;
const overlaps = (a, b, c, d) => a < d && c < b;
const slotsFor = (start) => ({ day: Math.floor(start / 24) + 1, hour: start % 24 });
const inStudioHours = (hour) => hour >= 19 || hour < 4;
const stamp = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const clockValue = ({ day, hour }) => Number.isSafeInteger(day) && day >= 1 && day <= 1e6 &&
  Number.isFinite(hour) && hour >= 0 && hour < 24 ? absolute(day, hour) : null;

export function readMogul(save) {
  const raw = save?.world?.mogul || {};
  return {
    roster: Array.isArray(raw.roster) ? raw.roster.filter((entry) => entry && artistById(entry.id)) : [],
    agenda: Array.isArray(raw.agenda) ? raw.agenda.filter((entry) => entry && typeof entry.id === 'string' &&
      ['session', 'score', 'tour'].includes(entry.kind) &&
      Number.isFinite(entry.start) && Number.isFinite(entry.end) && entry.end > entry.start) : [],
    releases: Array.isArray(raw.releases) ? raw.releases.filter((entry) => entry && typeof entry.id === 'string' &&
      typeof entry.title === 'string' && Object.hasOwn(MOGUL_MOTIFS, entry.motif)) : [],
    film: raw.film?.id === MOGUL_FILM.id ? raw.film : null,
  };
}

function withMogul(save, data, at, rewards) {
  const next = { ...save, world: { ...save.world, mogul: data }, modified: at };
  return rewards ? applyCareerRewards(next, { ...rewards, at }) : next;
}

export function labelStudioConflict(save, { day, hour, hours } = {}) {
  const start = clockValue({ day, hour });
  if (start == null || !Number.isFinite(hours) || hours <= 0) return null;
  return readMogul(save).agenda.find((entry) => entry.space === 'studio-808' &&
    entry.status !== 'cancelled' && overlaps(start, start + hours, entry.start, entry.end)) || null;
}

function legacyStudioWindow(save) {
  const booking = save?.world?.venues?.['studio-808']?.booking;
  const start = booking && clockValue({ day: booking.day, hour: booking.hour });
  if (start == null || !Number.isFinite(booking.hours) || booking.hours <= 0) return null;
  return { start, end: start + booking.hours };
}

function scheduleConflict(save, state, applicant) {
  if (applicant.space === 'studio-808') {
    const legacy = legacyStudioWindow(save);
    if (legacy && overlaps(applicant.start, applicant.end, legacy.start, legacy.end)) {
      return 'Studio 808 has a room booking during that window.';
    }
  }
  const conflict = state.agenda.find((entry) => entry.status !== 'cancelled' &&
    (entry.space === applicant.space || Boolean(entry.artistId && entry.artistId === applicant.artistId) ||
      (entry.kind === 'score' && applicant.kind === 'score')) &&
    overlaps(applicant.start, applicant.end, entry.start, entry.end));
  return conflict ? 'That room or artist is already booked for part of this window.' : null;
}

function makeEntry({ kind, artistId = null, space, start, hours, ...details }) {
  return {
    id: [kind, space, start, artistId].filter(Boolean).join(':'),
    kind, artistId, space, start, end: start + hours, status: 'booked', ...details,
    ...slotsFor(start),
  };
}

export function applyMogulAction(save, action, options = {}, context = {}) {
  if (!save?.profile) return fail('Start a career before opening the label.');
  const now = clockValue(context);
  if (now == null) return fail('The city clock is not available.');
  const at = context.at ?? Date.now();
  const state = readMogul(save);
  const artist = artistById(options.artistId);
  const member = state.roster.find((entry) => entry.id === artist?.id);
  const done = (data, line, rewards) => ({ ok: true, save: withMogul(save, data, at, rewards), line });
  const noCapacity = () => state.agenda.length >= MAX_AGENDA && !state.agenda.some((entry) => entry.status !== 'booked' && entry.end < now);
  // Only trim expired and already-closed entries. Never turn a paid receipt
  // into an eligible booking or drop an event with a live claim.
  const append = (entry) => {
    const agenda = [...state.agenda, entry];
    if (agenda.length > MAX_AGENDA) agenda.splice(agenda.findIndex((row) => row.status !== 'booked' && row.end < now), 1);
    return agenda;
  };
  if (action === 'scout' || action === 'sign') {
    if (!artist) return fail('That artist is not on the scouting board.');
    if (action === 'scout' && member) return fail('You already scouted that artist.');
    if (action === 'sign' && member?.status !== 'scouted') return fail('Scout the artist before signing.');
    const status = action === 'scout' ? 'scouted' : 'signed';
    const roster = [...state.roster.filter((entry) => entry.id !== artist.id), { id: artist.id, status, at }];
    return done({ ...state, roster }, status === 'signed' ? `${artist.name} signed with Tru Go Getta.` : artist.note);
  }
  if (action === 'reserve-studio') {
    const isScore = options.purpose === 'score';
    if (!isScore && member?.status !== 'signed') return fail('Choose a signed artist.');
    if (isScore && state.film) return fail('The original film score is already mastered.');
    if (isScore && state.agenda.some((entry) => entry.kind === 'score' && entry.status === 'booked' && entry.end > now)) {
      return fail('A score room is already reserved.');
    }
    if (!isScore && state.releases.some((entry) => entry.id === artist.id)) return fail('That artist’s debut is already out.');
    const start = clockValue(options);
    if (start == null || !Number.isInteger(options.hour) || now >= start + 1 || start > now + 7 * 24 ||
        !inStudioHours(options.hour)) return fail('Choose a one-hour slot during Studio 808 opening hours.');
    if (noCapacity()) return fail('The label calendar is full.');
    const entry = makeEntry({
      kind: isScore ? 'score' : 'session', artistId: isScore ? null : artist.id, space: 'studio-808', start, hours: 1,
    });
    if (state.agenda.some((item) => item.id === entry.id)) return fail('That exact booking is already on the calendar.');
    const conflict = scheduleConflict(save, state, entry);
    if (conflict) return fail(conflict);
    return done({ ...state, agenda: append(entry) }, `Studio 808 reserved · Day ${entry.day}, ${String(entry.hour).padStart(2, '0')}:00.`);
  }
  if (action === 'book-tour') {
    const venue = venueById(options.venueId);
    if (!venue || member?.status !== 'signed') return fail('Choose a signed artist and a listed venue.');
    if ((save.profile.reputation || 0) < venue.repGate) return fail(`Build ${venue.repGate} reputation before booking the arena.`);
    const day = options.day;
    const start = clockValue({ day, hour: venue.startHour });
    if (start == null || start <= now || start > now + 7 * 24) return fail('Choose a future show in the next seven days.');
    if (noCapacity()) return fail('The label calendar is full.');
    const entry = makeEntry({
      kind: 'tour', artistId: artist.id, space: venue.id, start, hours: venue.hours, paid: null,
    });
    if (state.agenda.some((item) => item.id === entry.id)) return fail('That exact booking is already on the calendar.');
    const conflict = scheduleConflict(save, state, entry);
    if (conflict) return fail(conflict);
    if ((save.profile.cash || 0) < venue.fee) return fail(`The room deposit is $${venue.fee}.`);
    return done({ ...state, agenda: append(entry) }, `Booked ${venue.name} · $${venue.fee} deposit paid.`, { cash: -venue.fee });
  }
  const entry = state.agenda.find((item) => item.id === options.id);
  if (!entry) return fail('That booking is not on this career’s calendar.');
  if (entry.status !== 'booked') return fail('That booking has already closed.');
  const close = (details) => state.agenda.map((item) => item.id === entry.id ? { ...item, ...details } : item);
  if (action === 'cancel-booking') {
    if (entry.kind === 'tour') return fail('Confirmed shows cannot be refunded; do not double-settle.');
    return done({ ...state, agenda: close({ status: 'cancelled' }) }, 'Studio reservation cancelled.');
  }
  if (action === 'master-session' || action === 'master-score') {
    if (!context.atStudioDesk) return fail('Go to the Studio 808 console to cut this session.');
    if (entry.start > now || now >= entry.end) return fail('The scheduled studio hour is not active.');
    if (action === 'master-session' && entry.kind === 'session') {
      const signed = artistById(entry.artistId);
      if (!signed || state.releases.some((release) => release.id === signed.id)) return fail('This debut is already out.');
      const releases = [...state.releases, {
        id: signed.id, title: signed.title, artist: signed.name, motif: signed.motif,
        score: 50 + state.roster.filter((row) => row.status === 'signed').length * 5,
        publishedAt: at, source: 'label',
      }];
      return done({ ...state, agenda: close({ status: 'mastered' }), releases }, `“${signed.title}” released to the Meridian chart.`, { reputation: 4, xp: 45 });
    }
    if (action === 'master-score' && entry.kind === 'score' && !state.film) {
      if (!Array.isArray(options.cues) || options.cues.length !== MOGUL_FILM.cues.length ||
          !options.cues.every((motif) => typeof motif === 'string' && Object.hasOwn(MOGUL_MOTIFS, motif))) {
        return fail('Assign one original motif to each locked-picture cue.');
      }
      const film = { id: MOGUL_FILM.id, cues: [...options.cues], at, clearance: 'Original procedural score' };
      const releases = [...state.releases, {
        id: MOGUL_FILM.id, title: MOGUL_FILM.title, artist: 'Jordan', motif: film.cues[0],
        score: 68, publishedAt: at, source: 'film',
      }];
      return done({ ...state, agenda: close({ status: 'mastered' }), film, releases },
        'Score mastered and released · three cues on the cue sheet.', { reputation: 6, xp: 70 });
    }
    return fail('That booking does not match this recording task.');
  }
  if (action === 'settle-tour') {
    if (entry.kind !== 'tour') return fail('This is not a tour show.');
    if (now < entry.end) return fail('The show has not finished yet.');
    const venue = venueById(entry.space);
    if (!venue) return fail('That venue is not on the local bill.');
    const debut = state.releases.find((release) => release.id === entry.artistId);
    const payout = venue.basePay + (debut ? 45 : 0);
    const rep = venue.repGate ? 6 : 3;
    return done({ ...state, agenda: close({ status: 'settled', paid: { id: entry.id, cash: payout, reputation: rep, at } }) },
      `Show settled once · +$${payout} · +${rep} reputation.`, { cash: payout, reputation: rep, xp: 35 });
  }
  return fail('Unknown label action.');
}

export function mogulChart(save) {
  const state = readMogul(save);
  const trackRows = Array.isArray(save?.world?.music?.tracks) ? save.world.music.tracks : [];
  const career = trackRows.filter((track) => track?.status === 'released' && typeof track.id === 'string' &&
    typeof track.title === 'string').map((track) => ({
    id: `career:${track.id}`, title: track.title, artist: save.profile?.name || 'Jordan',
    motif: ['glass', 'rail', 'soft'][[...track.id].reduce((n, char) => (n + char.charCodeAt(0)) % 3, 0)],
    // Video hype can tip the fictional chart, not streams, cash, or royalties.
    score: Math.max(0, Math.min(100, stamp(track.percent))) + Math.min(30, Math.floor(stamp(track.revenue?.gross) / 25))
      + Math.min(10, Math.floor(readTrackVideoHype(track) / 4)),
    publishedAt: stamp(track.release?.at), source: 'career',
  }));
  const reputation = Math.max(0, stamp(save?.profile?.reputation));
  const ranked = applyInternationalTourProjection(save, [...state.releases, ...career]).sort((a, b) =>
    stamp(b.score) - stamp(a.score) || stamp(b.publishedAt) - stamp(a.publishedAt) || a.id.localeCompare(b.id))
    .map((row, index) => ({ ...row, rank: index + 1 }));
  const chart = ranked.slice(0, 12);
  const latest = [...ranked].sort((a, b) => stamp(b.publishedAt) - stamp(a.publishedAt))[0] || null;
  const rotationSize = Math.min(ranked.length, 1 + Math.floor(reputation / 5), 4);
  // The station always spotlights the most recent release, then earns
  // more slots from the chart as Jordan's reputation rises.
  const rotation = latest ? [latest, ...ranked.filter((row) => row.id !== latest.id)].slice(0, rotationSize) : [];
  return { chart, latest, leader: chart[0] || null, rotation, reputation };
}

export function mogulView(save, context) {
  const state = readMogul(save);
  const now = clockValue(context);
  const upcoming = now == null ? [] : Array.from({ length: 72 }, (_, n) => Math.floor(now) + n)
    .map(slotsFor).filter(({ hour }) => inStudioHours(hour))
    .filter(({ day, hour }) => !labelStudioConflict(save, { day, hour, hours: 1 }) &&
      !scheduleConflict(save, state, { space: 'studio-808', start: absolute(day, hour), end: absolute(day, hour) + 1 }))
    .slice(0, 6);
  return { ...state, ...mogulChart(save), day: context.day, hour: context.hour, studioDesk: Boolean(context.atStudioDesk), now, upcoming };
}
