/**
 * TGG World — the Live Circuit.
 *
 * The booking board already decides which rooms are open, who offers them and
 * what a missed night costs. This module adds the part a board cannot: playing
 * the booked room. A circuit night takes a released setlist, is scored by the
 * same Crown engine, pays the promoter's guarantee plus a quality share, and
 * closes the booking exactly once with a performance record that reloads.
 *
 * There is no second wallet and no second booking list: settlement goes through
 * `applyCareerRewards` and `completeBooking`, and the promoter's memory is the
 * venue relationship that booking completion already writes.
 */
import { bookingNight, completeBooking, readBookings } from './bookings.js';
import { applyCareerRewards, rankFor, readCareer, readFlags } from './careers.js';
import { crownCrowdRating, crownSetQuality, crownSetlistCheck } from './crown-show.js';
import { promoterTerms } from './promoters.js';
import { readVenueState, venueById } from './venues.js';

/** Venues whose booking is played as a live set rather than a generic activity. */
export const CIRCUIT_VENUE_IDS = ['neon-room', 'the-vault', 'meridian-festival'];

export function isCircuitVenue(venueId) {
  return CIRCUIT_VENUE_IDS.includes(venueId);
}

export function readLiveCircuit(save) {
  const raw = save?.world?.liveCircuit || {};
  const promoters = raw.promoters && typeof raw.promoters === 'object' ? raw.promoters : {};
  return {
    promoters,
    history: Array.isArray(raw.history) ? raw.history.slice(-24) : [],
  };
}

export function promoterStanding(save, venueId) {
  const state = readLiveCircuit(save);
  const raw = state.promoters[venueId] || {};
  return {
    shows: Math.max(0, Number(raw.shows) || 0),
    misses: Math.max(0, Number(raw.misses) || 0),
    trust: Math.max(0, Math.min(5, Number(raw.trust) || 0)),
    lastDay: Number(raw.lastDay) || null,
    lastQuality: raw.lastQuality == null ? null : Number(raw.lastQuality) || 0,
  };
}

/** Today's accepted booking for a room, if there is one. */
export function circuitBookingFor(save, { venueId, day, hour } = {}) {
  if (!isCircuitVenue(venueId)) return null;
  const state = readBookings(save);
  const currentDay = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  if (!currentDay || state.day !== currentDay) return null;
  return (
    state.offers.find(
      (offer) => offer.status === 'accepted' && offer.day === currentDay && offer.venueId === venueId,
    ) || null
  );
}

/**
 * The contract as it stands right now: promoter, set size, guarantee and the
 * score the room expects. The board's tier chooses the terms.
 */
export function circuitGig(save, { venueId, day, hour } = {}) {
  const booking = circuitBookingFor(save, { venueId, day, hour });
  if (!booking) return { ok: false, reason: 'No accepted booking at this room tonight.' };
  const terms = promoterTerms(venueId, booking.tier);
  if (!terms) return { ok: false, reason: 'This room has no promoter terms.' };
  const standing = promoterStanding(save, venueId);
  return {
    ok: true,
    booking,
    promoter: terms.promoter,
    guarantee: terms.guarantee + standing.trust * 20,
    minSongs: Math.min(3, terms.minSongs),
    maxSongs: Math.min(3, terms.maxSongs),
    threshold: terms.threshold,
    conditions: terms.line,
    standing,
  };
}

export function circuitSetlistCheck(save, { venueId, trackIds = [] } = {}) {
  const gig = circuitGig(save, { venueId });
  if (!gig.ok) return gig;
  const checked = crownSetlistCheck(save, trackIds);
  if (!checked.ok) return checked;
  if (checked.tracks.length < gig.minSongs) {
    return { ok: false, reason: `${gig.promoter.name} booked a ${gig.minSongs}-song set. Add another released master.` };
  }
  if (checked.tracks.length > gig.maxSongs) {
    return { ok: false, reason: `${gig.promoter.name} caps this set at ${gig.maxSongs} songs.` };
  }
  return { ok: true, tracks: checked.tracks, gig };
}

function withLiveCircuit(save, state, at) {
  return {
    ...save,
    world: {
      ...(save.world || {}),
      liveCircuit: { promoters: state.promoters, history: state.history, updatedAt: at },
    },
    modified: at,
  };
}

/**
 * Settle a played circuit night. Returns null when the booking is not accepted,
 * when the night is already closed, or when the same booking already has a
 * performance record — the belt-and-braces side of exactly-once payouts.
 */
export function applyCircuitShow(save, { venueId, bookingId = null, show, at = Date.now() } = {}) {
  if (!save || !show) return null;
  const booking = circuitBookingFor(save, { venueId, day: save?.world?.day, hour: save?.world?.hour });
  if (!booking || (bookingId && booking.id !== bookingId)) return null;
  const state = readLiveCircuit(save);
  const performanceId = `circuit-${booking.id}`;
  if (state.history.some((record) => record.id === performanceId)) return null;

  const terms = promoterTerms(venueId, booking.tier);
  if (!terms) return null;
  const standing = promoterStanding(save, venueId);
  const songs = (Array.isArray(show.songs) ? show.songs : []).slice(0, 3);
  if (!songs.length) return null;
  const quality = crownSetQuality(show, songs);
  const momentum = Math.max(0, Math.min(100, Number(show.energy) || 0));
  const rating = crownCrowdRating(quality, momentum);
  const success = quality >= terms.threshold;
  const guarantee = success ? terms.guarantee + standing.trust * 20 : 0;
  const bonus = success ? Math.round(quality * 2) : 0;
  const cash = guarantee + bonus;
  const reputation = success ? 4 + Math.round(quality / 25) : 0;
  const careerXp = success ? 30 + Math.round(quality * 0.4) : 5;
  const xp = success ? 40 + Math.round(quality * 0.5) : 8;
  const setlist = songs.map((song) => ({
    id: song.id,
    title: song.title,
    percent: Number(song.percent) || 0,
    audience: Number(song.audience) || 0,
  }));

  const result = {
    id: performanceId,
    bookingId: booking.id,
    venueId,
    venueName: booking.venueName,
    title: booking.title,
    promoter: terms.promoter.name,
    promoterId: terms.promoter.id,
    day: booking.day,
    setlist,
    score: quality,
    crowd: { rating, label: rating[0].toUpperCase() + rating.slice(1), momentum, line: terms.line },
    threshold: terms.threshold,
    success,
    guarantee,
    bonus,
    cash,
    reputation,
    careerXp,
    xp,
    followers: success ? booking.following : 0,
  };

  // The booking layer owns followers, relationship memory and the closed
  // offer; it never pays cash, so the guarantee cannot double up.
  const closed = completeBooking(save, {
    venueId,
    action: booking.action,
    id: booking.id,
    day: booking.day,
    hour: save?.world?.hour,
    // The booking belongs to the night it was accepted for. A set that runs
    // past midnight is on the next city day, so pass the night explicitly
    // rather than letting the clock subtract a day a second time.
    night: booking.day,
    success,
    result: { ...result, sold: booking.audience, following: result.followers },
    at,
  });
  if (!closed?.ok) return null;

  let next = closed.save;
  const career = readCareer(next);
  const totalCareerXp = career.xp + careerXp;
  const rank = rankFor(career.track, totalCareerXp, readFlags(next));
  next = applyCareerRewards(next, {
    cash,
    reputation,
    xp,
    career: {
      ...(next?.world?.career || {}),
      careerId: career.careerId,
      xp: totalCareerXp,
      rankIndex: rank.index,
      gigs: (Number(next?.world?.career?.gigs) || 0) + 1,
      history: [
        ...(Array.isArray(next?.world?.career?.history) ? next.world.career.history : []),
        {
          kind: 'live-circuit',
          venueId,
          title: booking.title,
          day: booking.day,
          score: quality,
          success,
          rank: rank.rank?.name || '',
          at,
        },
      ].slice(-12),
      lastOutcome: { kind: success ? 'success' : 'failed', venueId, action: 'perform', day: booking.day, at, line: terms.line, cash, careerXp },
    },
    at,
  });

  const trust = success
    ? Math.min(5, standing.trust + (quality >= 60 ? 1 : 0))
    : Math.max(0, standing.trust - 1);
  const promoterState = {
    ...state.promoters,
    [venueId]: {
      shows: standing.shows + (success ? 1 : 0),
      misses: standing.misses + (success ? 0 : 1),
      trust,
      lastDay: booking.day,
      lastQuality: quality,
    },
  };
  const record = {
    ...result,
    followers: closed.following ?? result.followers,
    at,
  };
  next = withLiveCircuit(
    next,
    { promoters: promoterState, history: [...state.history, record].slice(-24) },
    at,
  );
  return { save: next, result: record, booking: closed.offer };
}

/** Phone/jobs summary: promoter standing plus the last circuit night. */
export function circuitSummary(save) {
  const state = readLiveCircuit(save);
  const venues = CIRCUIT_VENUE_IDS.map((venueId) => {
    const venue = venueById(venueId);
    const standing = promoterStanding(save, venueId);
    const booking = circuitBookingFor(save, { venueId });
    const promoter = promoterTerms(venueId, 0)?.promoter;
    return {
      venueId,
      venueName: venue?.name || venueId,
      promoterName: promoter?.name || null,
      following: readVenueState(save, venueId).following || 0,
      ...standing,
      booked: booking
        ? { id: booking.id, title: booking.title, day: booking.day, tier: booking.tier }
        : null,
    };
  });
  return { venues, last: state.history.at(-1) || null, count: state.history.length };
}
