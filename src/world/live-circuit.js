/**
 * TGG World — the Live Circuit.
 *
 * The booking board already decides which rooms are open, who offers them and
 * what a missed night costs. This module adds the part a board cannot: playing
 * the booked room. A circuit night takes a released setlist, is scored by the
 * same Crown engine, pays the promoter's guarantee plus a quality share, and
 * closes the booking exactly once with a performance record that reloads.
 *
 * Support slots ride the same pipe: an accepted slot at a room becomes tonight's
 * bill, but it is paid and closed as a support slot rather than a board booking.
 * The night is passed to settlement explicitly, so a set that runs past midnight
 * still closes the slot it was scheduled for.
 *
 * There is no second wallet and no second booking list: settlement goes through
 * `applyCareerRewards` and `completeBooking` (or `closeSupportOffer`), and the
 * promoter's memory is the venue relationship that booking completion writes.
 */
import { bookingNight, completeBooking, readBookings } from './bookings.js';
import { applyCareerRewards, rankFor, readCareer, readFlags } from './careers.js';
import { crownCrowdRating, crownSetlistCheck, crownSetQuality } from './crown-show.js';
import { newestReleased, readMusic } from './releases.js';
import { applySceneNight, sceneFit, sceneSummary } from './scenes.js';
import { promoterTerms } from './promoters.js';
import { closeSupportOffer, acceptedSupportFor, supportOfferById, supportSummary } from './support-slots.js';
import { readVenueState, venueById } from './venues.js';
import { promoterStanding, promoterStandings, readLiveCircuit, withLiveCircuit } from './live-circuit-state.js';

export { readLiveCircuit, promoterStanding } from './live-circuit-state.js';

/** Venues whose booking is played as a live set rather than a generic activity. */
export const CIRCUIT_VENUE_IDS = ['neon-room', 'the-vault', 'meridian-festival'];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const amount = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

export function isCircuitVenue(venueId) {
  return CIRCUIT_VENUE_IDS.includes(venueId);
}

function supportBooking(offer) {
  return {
    id: offer.id,
    support: true,
    supportOfferId: offer.id,
    venueId: offer.venueId,
    venueName: offer.venueName,
    action: 'perform',
    role: offer.slot,
    title: offer.title,
    day: offer.night,
    tier: 0,
    following: offer.following,
    audience: offer.audience,
    guarantee: offer.guarantee,
    threshold: offer.threshold,
    promoterName: offer.promoterName,
    artistName: offer.artistName,
  };
}

/** Tonight's accepted bill at a room: a board booking first, then a support slot. */
export function circuitBookingFor(save, { venueId, day, hour } = {}) {
  if (!isCircuitVenue(venueId)) return null;
  const state = readBookings(save);
  const currentDay = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  if (currentDay && state.day === currentDay) {
    const booking = state.offers.find(
      (offer) => offer.status === 'accepted' && offer.day === currentDay && offer.venueId === venueId,
    );
    if (booking) return booking;
  }
  const support = acceptedSupportFor(save, { venueId, day, hour });
  return support ? supportBooking(support) : null;
}

/**
 * The contract as it stands right now: promoter, set size, guarantee and the
 * score the room expects. A support slot adds the headliner and the unfamiliar
 * crowd; a board booking uses the promoter's tier.
 */
export function circuitGig(save, { venueId, day, hour } = {}) {
  const booking = circuitBookingFor(save, { venueId, day, hour });
  if (!booking) return { ok: false, reason: 'No accepted booking at this room tonight.' };
  const standing = promoterStanding(save, venueId);

  if (booking.support) {
    const offer = supportOfferById(save, booking.supportOfferId);
    if (!offer || offer.status !== 'accepted') {
      return { ok: false, reason: 'That support slot is no longer on the bill.' };
    }
    return {
      ok: true,
      booking,
      support: offer,
      promoter: { id: offer.promoterId, name: offer.promoterName },
      guarantee: offer.guarantee,
      minSongs: offer.minSongs,
      maxSongs: offer.maxSongs,
      threshold: offer.threshold,
      conditions: offer.conditions,
      headliner: offer.artistName,
      headlinerLine: offer.headlinerLine,
      line: offer.line,
      standing,
    };
  }

  const terms = promoterTerms(venueId, booking.tier);
  if (!terms) return { ok: false, reason: 'This room has no promoter terms.' };
  return {
    ok: true,
    booking,
    promoter: terms.promoter,
    guarantee: terms.guarantee + standing.trust * 20,
    minSongs: Math.min(3, terms.minSongs),
    maxSongs: Math.min(3, terms.maxSongs),
    threshold: terms.threshold,
    conditions: terms.line,
    headliner: null,
    headlinerLine: null,
    line: terms.line,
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
  if (gig.support?.newestRequired) {
    const newest = newestReleased(save);
    if (newest && !checked.tracks.some((track) => track.id === newest.id)) {
      return {
        ok: false,
        reason: `${gig.headliner}'s bill asks for your newest release, “${newest.title}”, in the set.`,
      };
    }
  }
  return { ok: true, tracks: checked.tracks, gig };
}

function addVenueFollowing(save, venueId, count, at) {
  if (!count) return save;
  const venueState = readVenueState(save, venueId);
  return {
    ...save,
    world: {
      ...(save.world || {}),
      venues: {
        ...(save.world?.venues || {}),
        [venueId]: { ...venueState, following: (venueState.following || 0) + count },
      },
    },
    modified: at,
  };
}

/** The room remembers the night it hosted a show, not just the calendar day. */
function markVenueNight(save, { venueId, night, at }) {
  const bookedNight = Number(night) || null;
  const venueState = readVenueState(save, venueId);
  if (!bookedNight || venueState.lastActivityNight === bookedNight) return save;
  return {
    ...save,
    world: {
      ...(save.world || {}),
      venues: {
        ...(save.world?.venues || {}),
        [venueId]: { ...venueState, lastActivityNight: bookedNight },
      },
    },
    modified: at,
  };
}

/**
 * Settle a played circuit night. Returns null when the bill is not accepted,
 * when the night is already closed, or when the same booking already has a
 * performance record — the belt-and-braces side of exactly-once payouts.
 */
export function applyCircuitShow(save, { venueId, bookingId = null, show, at = Date.now() } = {}) {
  if (!save || !show) return null;
  // Resolve the bill from the night's board, not from a second passed-in day.
  const booking = circuitBookingFor(save, { venueId, day: save?.world?.day, hour: save?.world?.hour });
  if (!booking || (bookingId && booking.id !== bookingId)) return null;
  const state = readLiveCircuit(save);
  const performanceId = `circuit-${booking.id}`;
  if (state.history.some((record) => record.id === performanceId)) return null;

  const offer = booking.support ? supportOfferById(save, booking.supportOfferId) : null;
  if (booking.support && (!offer || offer.status !== 'accepted')) return null;
  const terms = booking.support
    ? {
        promoter: { id: offer.promoterId, name: offer.promoterName },
        threshold: offer.threshold,
        guarantee: offer.guarantee,
        line: offer.conditions,
      }
    : promoterTerms(venueId, booking.tier);
  if (!terms) return null;

  const standing = promoterStanding(save, venueId);
  const songs = (Array.isArray(show.songs) ? show.songs : []).slice(0, 3);
  if (!songs.length) return null;
  const baseQuality = crownSetQuality(show, songs);
  const momentum = clamp(amount(show.energy), 0, 100);
  const fit = sceneFit(save, venueId, {
    songs,
    energy: momentum,
    accuracy: amount(show.accuracy),
    quality: baseQuality,
  });
  // A scene's taste is context, not a replacement for the engine: the bounded
  // fit bonus sits on top of the same Crown quality and is reported to the player.
  const quality = clamp(Math.round(baseQuality + fit.bonus), 0, 100);
  const rating = crownCrowdRating(quality, momentum);
  const success = quality >= terms.threshold;
  const guarantee = success
    ? booking.support
      ? offer.guarantee
      : terms.guarantee + standing.trust * 20
    : 0;
  const bonus = success ? Math.round(quality * (booking.support ? 1.5 : 2)) : 0;
  const cash = guarantee + bonus;
  const reputation = success ? 4 + Math.round(quality / 25) : 0;
  const careerXp = success ? 30 + Math.round(quality * 0.4) : 5;
  const xp = success ? 40 + Math.round(quality * 0.5) : 8;
  const followers = success ? (booking.support ? offer.following : booking.following) : 0;
  const setlist = songs.map((song) => ({
    id: song.id,
    title: song.title,
    percent: Number(song.percent) || 0,
    audience: Number(song.audience) || 0,
  }));

  const result = {
    id: performanceId,
    bookingId: booking.id,
    support: !!booking.support,
    supportOfferId: booking.support ? offer.id : null,
    headliner: booking.support ? offer.artistName : null,
    venueId,
    venueName: booking.venueName,
    title: booking.title,
    promoter: terms.promoter.name,
    promoterId: terms.promoter.id,
    day: booking.day,
    setlist,
    score: quality,
    baseScore: baseQuality,
    scene: { fit: fit.fit, bonus: fit.bonus, label: fit.label },
    crowd: {
      rating,
      label: rating[0].toUpperCase() + rating.slice(1),
      momentum,
      line: booking.support ? offer.headlinerLine : terms.line,
    },
    threshold: terms.threshold,
    success,
    guarantee,
    bonus,
    cash,
    reputation,
    careerXp,
    xp,
    followers,
  };

  let next;
  let closedOffer = null;
  if (booking.support) {
    const closed = closeSupportOffer(save, {
      id: offer.id,
      success,
      quality,
      cash,
      following: followers,
      at,
    });
    if (!closed) return null;
    next = addVenueFollowing(closed.save, venueId, followers, at);
  } else {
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
      result: { ...result, sold: booking.audience, following: followers },
      at,
    });
    if (!closed?.ok) return null;
    next = closed.save;
    closedOffer = closed.offer;
  }
  // One show a night: the room's own activity belongs to the same scheduled
  // night, so a set that runs past midnight cannot reopen the room at 02:00.
  next = markVenueNight(next, { venueId, night: booking.day, at });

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
          kind: booking.support ? 'support' : 'live-circuit',
          venueId,
          title: booking.title,
          day: booking.day,
          score: quality,
          success,
          rank: rank.rank?.name || '',
          at,
        },
      ].slice(-12),
      lastOutcome: {
        kind: success ? 'success' : 'failed',
        venueId,
        action: 'perform',
        day: booking.day,
        at,
        line: terms.line,
        cash,
        careerXp,
      },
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
    followers,
    at,
  };
  next = withLiveCircuit(
    next,
    { promoters: promoterState, history: [...state.history, record].slice(-24) },
    at,
  );
  // The room remembers the night, win or lose. THE CROWN keeps its own records.
  next = applySceneNight(next, {
    venueId,
    night: booking.day,
    quality,
    threshold: terms.threshold,
    success,
    momentum,
    setlist,
    at,
  });
  return {
    save: next,
    result: record,
    booking: booking.support ? { ...offer, status: success ? 'completed' : 'failed' } : closedOffer,
  };
}

/** Phone/jobs summary: promoter standing, the scenes and tonight's support bill. */
export function circuitSummary(save) {
  const state = readLiveCircuit(save);
  const standings = promoterStandings(save);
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
        ? { id: booking.id, title: booking.title, day: booking.day, tier: booking.tier, support: !!booking.support }
        : null,
    };
  });
  return {
    venues,
    scenes: sceneSummary(save),
    support: supportSummary(save, { standing: standings }),
    last: state.history.at(-1) || null,
    count: state.history.length,
  };
}
