/**
 * TGG World — the career booking board.
 *
 * The board is a thin layer over the existing career, venue and phone save
 * blocks. It never invents a second wallet, reputation ladder or save format:
 * an accepted offer routes into the venue's normal activity, and completion
 * only records booking history, venue followers and career history.
 *
 * Offers refresh once per city day. A received offer expires at the next
 * rollover; an accepted offer that was not played becomes a failed commitment.
 * One booking is allowed per day, so the Crown-versus-Festival choice is real.
 */
import { characterById } from './data/cast.js';
import { promoterTerms } from './promoters.js';
import { readStudioBooking, studioBookingCard, studioBookingOptions } from './studio-booking.js';
import { readCareer, rankFor, readFlags } from './careers.js';
import {
  VENUES,
  isVenueOpen,
  readVenueState,
  venueActivityOutcome,
  venueById,
  venueHoursLabel,
} from './venues.js';
import { pushAlert } from './phone.js';
import {
  arrivalMemory,
  readRelationships,
  recordBookingMissed,
  recordBookingPlayed,
  relationshipFor,
} from './relationships.js';

export const BOOKING_VENUE_IDS = ['the-crown', 'neon-room', 'meridian-festival', 'the-vault'];

/** The board rolls over after the late rooms close, not at midnight. */
export const BOOKING_NIGHT_CUTOFF = 6;

const STATUSES = new Set(['received', 'accepted', 'declined', 'expired', 'completed', 'failed']);

const TRACKS = {
  'the-crown': {
    venueId: 'the-crown',
    action: 'perform',
    npcId: 'ivy-sloane',
    cap: 1800,
    followFactor: 0.5,
    rankBonus: 140,
    tiers: [
      {
        title: 'Crown main room support',
        role: 'Support',
        line: 'Ivy has a support slot in the main room. The balcony is already full.',
        successLine: 'Ivy keeps the house lights low for one more beat. The room held.',
        declineLine: 'Ivy takes the support slot off the board. No hard feelings in this room.',
        failLine: 'Ivy watched the room leave. The next Crown offer will be harder to get.',
        requirement: 'Open after a room credit or 20 reputation',
      },
      {
        title: 'Crown main room set',
        role: 'Featured',
        line: 'Ivy puts you in the main room while the balcony is still full.',
        successLine: 'The Crown room stays for the last chorus. Ivy is already taking notes.',
        declineLine: 'Ivy moves the slot to the next name on the board.',
        failLine: 'The slot closed early. Ivy does not put the same room back on the table.',
        requirement: 'Rank, reputation or a prior room',
      },
      {
        title: 'THE CROWN headline',
        role: 'Headliner',
        line: 'Ivy has the full room and your name above the line.',
        successLine: 'The room belongs to the name on the poster. Ivy has the next one ready.',
        declineLine: 'Ivy keeps the headline for the next name who can fill it.',
        failLine: 'The headline was yours and the room noticed. Ivy will remember.',
        requirement: 'Crown headliner or a proven run',
      },
    ],
  },
  'neon-room': {
    venueId: 'neon-room',
    action: 'set',
    npcId: 'nia-bellamy',
    cap: 400,
    followFactor: 0.18,
    rankBonus: 26,
    tiers: [
      {
        title: 'Midnight support set',
        role: 'Support',
        audienceBase: 80,
        followingBase: 24,
        line: 'Nia puts you on before the midnight slot. Four tracks, no filler.',
        successLine: 'The room stayed past one. Nia is already writing your name on the next list.',
        declineLine: 'Nia crosses the set off. The room stays open for the next name.',
        failLine: 'The room emptied before the last track. Nia noticed.',
        requirement: 'New names welcome',
      },
      {
        title: 'Neon Room late set',
        role: 'Featured',
        audienceBase: 160,
        followingBase: 52,
        line: 'Nia moves you after the DJ. The room stays past the last train.',
        successLine: 'The back bar stopped talking. Nia calls that a win.',
        declineLine: 'Nia gives the late set to the next name in the queue.',
        failLine: 'The late set never found the room. Nia marks the night down.',
        requirement: 'Rank, reputation or a prior room',
      },
      {
        title: 'Neon Room headline',
        role: 'Headliner',
        audienceBase: 300,
        followingBase: 96,
        line: 'Nia gives you the room, the door and the line above the poster.',
        successLine: 'The queue reached the corner. Nia has your next room already.',
        declineLine: 'Nia holds the headline for another night.',
        failLine: 'The room was yours and it did not fill. Nia will not ask twice.',
        requirement: 'Crown headliner or a proven run',
      },
    ],
  },
  'meridian-festival': {
    venueId: 'meridian-festival',
    action: 'perform',
    npcId: 'nia-bellamy',
    cap: 2000,
    followFactor: 0.4,
    rankBonus: 180,
    tiers: [
      {
        title: 'Meridian Festival · support slot',
        role: 'Support',
        audienceBase: 420,
        followingBase: 160,
        line: 'Nia has a support slot on the second stage. The field is already moving.',
        successLine: 'The field stayed through the rain. Nia puts your name on the board.',
        declineLine: 'Nia opens the slot to the next name.',
        failLine: 'The field moved on. Nia does not chase a room that did not stay.',
        requirement: 'A Crown headline, a festival gate or 30 reputation',
      },
      {
        title: 'Meridian Festival · tent set',
        role: 'Featured',
        audienceBase: 900,
        followingBase: 340,
        line: 'Nia gives you the tent while the main stage changes over.',
        successLine: 'The tent was full before the first drop. The field heard it from the gate.',
        declineLine: 'Nia keeps the tent for the next name.',
        failLine: 'The tent never filled. The festival board remembers.',
        requirement: 'A Crown headline, a festival gate or 30 reputation',
      },
      {
        title: 'Meridian Festival · main stage',
        role: 'Headliner',
        audienceBase: 1600,
        followingBase: 700,
        line: 'Nia puts you on the main stage with the field already inside.',
        successLine: 'The field stayed past the last train. Nia says the night is yours.',
        declineLine: 'Nia keeps the main stage for the closing night.',
        failLine: 'The main stage went quiet early. The next offer will be smaller.',
        requirement: 'Crown headliner or a proven run',
      },
    ],
  },
  'the-vault': {
    venueId: 'the-vault',
    action: 'pitch',
    npcId: 'rome-castellanos',
    cap: 180,
    followFactor: 0.12,
    rankBonus: 14,
    tiers: [
      {
        title: 'Vault industry showcase',
        role: 'Showcase',
        audienceBase: 80,
        followingBase: 38,
        line: 'Rome has the members room and the booths are already full.',
        successLine: 'Rome watched the whole set from the door and never checked his phone.',
        declineLine: 'Rome gives the room to the next name on his list.',
        failLine: 'The booths emptied early. Rome remembers the room, not the excuse.',
        requirement: 'A played Neon set, a producer credit or Rome’s trust',
      },
      {
        title: 'Vault late set',
        role: 'Featured',
        audienceBase: 130,
        followingBase: 58,
        line: 'Rome moves you after the dinner service, when the room turns industry.',
        successLine: 'The back booths stopped talking. In this room that is a standing ovation.',
        declineLine: 'Rome keeps the late slot for a name he owes.',
        failLine: 'The late room never turned. Rome marks the night down.',
        requirement: 'Rome knows your name',
      },
      {
        title: 'Vault close',
        role: 'Headliner',
        audienceBase: 175,
        followingBase: 92,
        line: 'Rome gives you the close, the booth list and the room after everyone signs.',
        successLine: 'Rome closed the bar and let the room stay. Nobody asked who you were.',
        declineLine: 'Rome holds the close for another night.',
        failLine: 'The room was yours and it emptied. Rome will not ask twice.',
        requirement: 'A Crown headline or a standing with Rome',
      },
    ],
  },
};

function normalizeDay(value) {
  if (value == null) return null;
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === '') return null;
  const number = Number(raw);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : null;
}

/** A 01:00 set belongs to the previous night, not the new city day. */
export function bookingNight(day, hour) {
  const current = normalizeDay(day) || 1;
  const value = Number(hour);
  if (!Number.isFinite(value)) return current;
  const normalized = ((value % 24) + 24) % 24;
  return normalized < BOOKING_NIGHT_CUTOFF ? Math.max(1, current - 1) : current;
}

function normalizeOffer(raw) {
  if (!raw || !raw.id || !raw.venueId || !TRACKS[raw.venueId]) return null;
  return {
    ...raw,
    status: STATUSES.has(raw.status) ? raw.status : 'received',
    day: normalizeDay(raw.day) || 0,
  };
}

/** Read the board without mutating the save. */
export function readBookings(save) {
  const raw = save?.world?.bookings || {};
  return {
    day: normalizeDay(raw.day) || 0,
    offers: Array.isArray(raw.offers) ? raw.offers.map(normalizeOffer).filter(Boolean) : [],
    history: Array.isArray(raw.history) ? raw.history.map(normalizeOffer).filter(Boolean).slice(-24) : [],
  };
}

function withBookings(save, state, at = Date.now()) {
  return {
    ...save,
    world: { ...(save.world || {}), bookings: { ...state, updatedAt: at } },
    modified: at,
  };
}

function bookingContext(save, day) {
  const career = readCareer(save);
  const flags = readFlags(save);
  const rank = rankFor(career.track, career.xp, flags);
  const state = readBookings(save);
  const entries = [...state.history, ...state.offers];
  const completedFor = (venueId) =>
    entries.filter((entry) => entry.status === 'completed' && entry.venueId === venueId).length;
  const following = VENUES.reduce((sum, venue) => sum + (readVenueState(save, venue.id).following || 0), 0);
  const failedRecent = entries.filter(
    (entry) => entry.status === 'failed' && entry.day >= day - 2 && entry.day <= day,
  ).length;
  return {
    day,
    flags,
    rankIndex: rank.index || 0,
    rankName: rank.rank?.name || 'Off the ladder',
    careerId: career.careerId || null,
    trustFor: (venueId) => relationshipFor(save, TRACKS[venueId]?.npcId).trust,
    careerXp: career.xp,
    reputation: Math.max(0, Number(save?.profile?.reputation) || 0),
    following,
    failedRecent,
    completedFor,
  };
}

function crownEligible(ctx) {
  return (
    ctx.rankIndex >= 1 ||
    ctx.reputation >= 20 ||
    ctx.following >= 300 ||
    ctx.completedFor('neon-room') >= 1 ||
    ctx.completedFor('the-crown') >= 1 ||
    !!ctx.flags['crown-headliner']
  );
}

function vaultEligible(ctx) {
  return (
    ctx.completedFor('neon-room') >= 1 ||
    ctx.completedFor('the-crown') >= 1 ||
    ctx.reputation >= 30 ||
    ctx.rankIndex >= 1 ||
    ctx.trustFor('the-vault') >= 1 ||
    (['producer', 'dj'].includes(ctx.careerId) && ctx.careerXp >= 60)
  );
}

function festivalEligible(ctx) {
  return (
    !!ctx.flags['festival-open'] ||
    !!ctx.flags['crown-headliner'] ||
    ctx.reputation >= 30 ||
    ctx.careerXp >= 240 ||
    ctx.following >= 800 ||
    ctx.completedFor('the-crown') >= 1
  );
}

function tierIndex(track, ctx) {
  if (ctx.failedRecent > 0) return 0;
  let tier = 0;
  if (
    ctx.rankIndex >= 1 ||
    ctx.reputation >= 14 ||
    ctx.following >= 250 ||
    ctx.completedFor(track.venueId) >= 1
  ) {
    tier = 1;
  }
  if (
    !!ctx.flags['crown-headliner'] ||
    ctx.completedFor('the-crown') >= 1 ||
    ctx.rankIndex >= 2 ||
    ctx.reputation >= 45 ||
    ctx.following >= 1200
  ) {
    tier = 2;
  }
  // A host who keeps putting you in the room opens the bigger one before the
  // raw numbers would. This is memory, not a second progression ladder.
  const trust = ctx.trustFor(track.venueId);
  if (trust >= 2) tier = Math.max(tier, 1);
  if (trust >= 4) tier = Math.max(tier, 2);
  return tier;
}

function lockedReason(track, ctx) {
  if (ctx.failedRecent > 0 && track.venueId !== 'neon-room') {
    return 'One missed night. The room wants a make-good first.';
  }
  if (track.venueId === 'the-crown' && !crownEligible(ctx)) {
    return 'Ivy needs a room credit: headline Neon or reach 20 reputation.';
  }
  if (track.venueId === 'meridian-festival' && !festivalEligible(ctx)) {
    return 'Nia opens the field after a Crown headline, a festival gate, or 30 reputation.';
  }
  if (track.venueId === 'the-vault' && !vaultEligible(ctx)) {
    return 'Rome opens the members room after a Neon set, a producer credit, or a night he remembers.';
  }
  return null;
}

function npcFor(track, tier, ctx) {
  // Voss fronts the label's smaller Crown slot. Ivy keeps the headline, so the
  // bigger room is visibly Ivy's booking after a successful Crown night.
  if (track.venueId === 'the-crown' && tier < 2 && ctx.flags['crown-deal']) {
    return characterById('harlan-voss') || characterById(track.npcId);
  }
  return characterById(track.npcId);
}

function audienceFor(track, tier, ctx) {
  if (track.venueId === 'the-crown') {
    return Math.min(
      track.cap,
      Math.round(
        380 +
          ctx.reputation * 42 +
          ctx.careerXp * 1.1 +
          ctx.rankIndex * 160 +
          (ctx.flags['crown-headliner'] ? 320 : 0),
      ),
    );
  }
  return Math.min(
    track.cap,
    Math.round(
      tier.audienceBase +
        ctx.following * track.followFactor +
        ctx.rankIndex * track.rankBonus +
        ctx.completedFor(track.venueId) * 24,
    ),
  );
}

function buildOffer(track, tierIndexValue, ctx, at) {
  const tier = track.tiers[tierIndexValue];
  const npc = npcFor(track, tierIndexValue, ctx);
  const venue = venueById(track.venueId);
  // Promoter terms are additive to the existing offer: the board still shows
  // the venue's own payout table, and the live set shows what the set must be.
  const terms = promoterTerms(track.venueId, tierIndexValue);
  const outcome = track.venueId === 'the-crown' ? null : venueActivityOutcome(track.venueId, track.action);
  const following =
    track.venueId === 'the-crown'
      ? 0
      : Math.max(
          12,
          Math.round(
            tier.followingBase +
              ctx.following * 0.06 +
              ctx.rankIndex * 8 +
              ctx.completedFor(track.venueId) * 10,
          ),
        );
  return {
    id: `${track.venueId}-${ctx.day}-${tierIndexValue}`,
    venueId: track.venueId,
    venueName: venue?.name || track.venueId,
    action: track.action,
    day: ctx.day,
    tier: tierIndexValue,
    title: tier.title,
    role: tier.role,
    npcId: npc?.id || track.npcId,
    npcName: npc?.name || 'Booking desk',
    npcLine: tier.line,
    successLine: tier.successLine,
    declineLine: tier.declineLine,
    failLine: tier.failLine,
    requirement: tier.requirement,
    promoterName: terms?.promoter.name || npc?.name || null,
    promoterRole: terms?.promoter.role || null,
    guarantee: terms?.guarantee ?? null,
    conditions: terms?.line || null,
    minSongs: terms?.minSongs ?? null,
    maxSongs: terms?.maxSongs ?? null,
    scoreToClear: terms?.threshold ?? null,
    status: 'received',
    createdAt: at,
    windowLabel: `${venueHoursLabel(venue)} · one booking a night`,
    payoutLabel:
      track.venueId === 'the-crown'
        ? 'Door and career share settle at the room'
        : outcome
          ? `$${outcome.cash} · +${outcome.reputation} rep · +${outcome.xp} XP`
          : 'The room settles at the desk',
    audience: audienceFor(track, tier, ctx),
    following,
  };
}

function buildOffers(ctx) {
  return BOOKING_VENUE_IDS.map((venueId) => {
    const track = TRACKS[venueId];
    const reason = lockedReason(track, ctx);
    if (reason) return null;
    return buildOffer(track, tierIndex(track, ctx), ctx, Date.now());
  }).filter(Boolean);
}

function appendCareerHistory(save, entry, at) {
  const raw = save?.world?.career || {};
  const history = [...(Array.isArray(raw.history) ? raw.history : []), entry].slice(-16);
  return {
    ...save,
    world: { ...(save.world || {}), career: { ...raw, history } },
    modified: at,
  };
}

function bookingAlert(save, title, body, at) {
  return pushAlert(save, {
    kind: 'booking',
    title,
    body,
    section: 'bookings',
    at,
  });
}

/**
 * Close an offer that was not played: a missed commitment becomes career
 * history and an alert, an unanswered offer only expires.
 */
function closeOffer(save, offer, status, at, historyKind = 'booking-missed') {
  const closed = { ...offer, status, closedAt: at };
  let next = save;
  if (status === 'failed' && offer.status === 'accepted') {
    next = appendCareerHistory(
      next,
      {
        kind: historyKind,
        bookingId: offer.id,
        venueId: offer.venueId,
        action: offer.action,
        title: offer.title,
        day: offer.day,
        at,
        following: 0,
      },
      at,
    );
    next = bookingAlert(
      next,
      `${offer.npcName} · missed booking`,
      `${offer.venueName} · ${offer.title}. ${offer.failLine}`,
      at,
    );
  } else if (status === 'expired' && offer.status === 'received') {
    next = bookingAlert(
      next,
      `${offer.npcName} · offer expired`,
      `${offer.venueName} · ${offer.title} passed without an answer.`,
      at,
    );
  }
  return { save: next, offer: closed };
}

/** The live board entry for an offer id, or the reason it cannot be acted on. */
function liveOffer(save, { id, day, hour }) {
  const currentDay = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  const state = readBookings(save);
  if (!currentDay || state.day !== currentDay) {
    return { error: 'The booking board has not refreshed for today.' };
  }
  const offer = state.offers.find((entry) => entry.id === id);
  if (!offer) return { error: 'That offer is no longer on the board.' };
  return { currentDay, state, offer };
}

/**
 * Refresh the board for a new city day. The first call after a day changes
 * closes yesterday's offers, records missed commitments, then generates today's
 * eligible opportunities.
 */
export function ensureBookings(save, { day, hour, at = Date.now() } = {}) {
  const currentDay = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  if (!currentDay) return { save, changed: false, board: null };
  const state = readBookings(save);
  if (state.day === currentDay) {
    return { save, changed: false, board: bookingBoard(save, { night: currentDay, hour }) };
  }

  let next = save;
  const history = [...state.history];
  if (state.day > 0) {
    state.offers.forEach((offer, index) => {
      const status = offer.status === 'accepted' ? 'failed' : offer.status === 'received' ? 'expired' : null;
      if (!status) {
        history.push({ ...offer, closedAt: at + index });
        return;
      }
      const closed = closeOffer(next, offer, status, at + index);
      next = closed.save;
      history.push(closed.offer);
    });
  }

  const base = withBookings(next, {
    day: currentDay,
    offers: [],
    history: history.slice(-24),
  }, at);
  const ctx = bookingContext(base, currentDay);
  const offers = buildOffers(ctx).map((offer, index) => ({ ...offer, createdAt: at + index }));
  next = withBookings(base, { day: currentDay, offers, history: history.slice(-24) }, at);
  offers.forEach((offer, index) => {
    next = bookingAlert(
      next,
      `${offer.npcName} · booking offer`,
      `${offer.venueName} · ${offer.title}. ${offer.npcLine}`,
      at + index + history.length,
    );
  });
  return {
    save: next,
    changed: true,
    board: bookingBoard(next, { night: currentDay, hour }),
  };
}

/** Accept one offer. One accepted or played booking is allowed per city day. */
export function acceptBooking(save, { id, day, hour, at = Date.now() } = {}) {
  const live = liveOffer(save, { id, day, hour });
  if (live.error) return { ok: false, reason: live.error };
  const { currentDay, state, offer } = live;
  if (offer.status === 'accepted') {
    return { ok: true, save, offer, board: bookingBoard(save, { night: currentDay, hour }) };
  }
  if (offer.status !== 'received') {
    return { ok: false, reason: `That offer is already ${offer.status}.` };
  }
  if (state.offers.some((entry) => entry.status === 'accepted')) {
    return { ok: false, reason: 'One booking a night. Finish or miss the room you already took.' };
  }
  if (state.offers.some((entry) => entry.status === 'completed' || entry.status === 'failed')) {
    return { ok: false, reason: 'You already played a booking today. The next board is tomorrow.' };
  }
  const accepted = { ...offer, status: 'accepted', acceptedAt: at };
  const next = withBookings(
    save,
    { ...state, offers: state.offers.map((entry) => (entry.id === id ? accepted : entry)) },
    at,
  );
  return {
    ok: true,
    save: bookingAlert(
      next,
      `${accepted.npcName} · booking confirmed`,
      `${accepted.venueName} · ${accepted.title}. ${accepted.windowLabel}.`,
      at,
    ),
    offer: accepted,
    board: bookingBoard(next, { night: currentDay, hour }),
  };
}

/** The offer this venue is holding for tonight, once the artist accepted it. */
export function acceptedBookingFor(save, { venueId, day, hour } = {}) {
  const currentDay = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  const state = readBookings(save);
  if (!currentDay || state.day !== currentDay) return null;
  return (
    state.offers.find((offer) => offer.status === 'accepted' && offer.venueId === venueId) || null
  );
}

/** What the host says when the artist walks in for tonight's room. */
export function arrivalLine(offer) {
  if (!offer) return null;
  const room = Number(offer.audience || 0).toLocaleString('en-US');
  const role = String(offer.role || 'slot').toLowerCase();
  if (offer.venueId === 'the-crown') {
    return `Night ${offer.day} — ${role}, main room, ${room} in the house and your name on the board. I kept this one for you; the floor is already filling.`;
  }
  if (offer.venueId === 'neon-room') {
    return `Night ${offer.day}, ${role} set, ${room} expected through that door. Tonight you are not on the list — you are the list.`;
  }
  return `Night ${offer.day}. ${offer.role}, ${room} on the field. The gate has your name and the pit is already moving.`;
}

/**
 * Host recognition on arrival: the venue acknowledges the specific room, role
 * and night once, and a host who has booked you before says so. A second
 * walk-in is an ordinary night, and leaving to fetch the van does not make the
 * host repeat themselves.
 */
export function greetBookingArrival(save, { venueId, day, hour, at = Date.now() } = {}) {
  const offer = acceptedBookingFor(save, { venueId, day, hour });
  if (!offer) return null;
  if (offer.greetedAt) return { ok: true, offer, line: null, save };
  const state = readBookings(save);
  const greeted = { ...offer, greetedAt: at };
  const next = withBookings(
    save,
    { ...state, offers: state.offers.map((entry) => (entry.id === offer.id ? greeted : entry)) },
    at,
  );
  const memory = arrivalMemory(relationshipFor(save, offer.npcId));
  const line = memory ? `${arrivalLine(offer)} ${memory}` : arrivalLine(offer);
  return { ok: true, offer: greeted, line, save: next };
}

/**
 * What the street should show for tonight's booked rooms: the event playback
 * the district uses for queues, signage and lights. Read-only.
 */
export function districtEvents(save, { day, hour } = {}) {
  const currentDay = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  const state = readBookings(save);
  if (!currentDay || state.day !== currentDay) return [];
  return state.offers
    .filter((offer) => offer.status === 'accepted')
    .map((offer) => ({
      venueId: offer.venueId,
      venueName: offer.venueName,
      entrance: venueById(offer.venueId)?.entrance || null,
      label: `${offer.role.toUpperCase()} · NIGHT ${offer.day} · ${Number(offer.audience || 0).toLocaleString('en-US')} INSIDE`,
      room: Number(offer.audience) || 0,
    }));
}

/** Pass on an offer. Passing is not a missed commitment. */
export function declineBooking(save, { id, day, hour, at = Date.now() } = {}) {
  const live = liveOffer(save, { id, day, hour });
  if (live.error) return { ok: false, reason: live.error };
  const { currentDay, state, offer } = live;
  if (offer.status !== 'received') {
    return { ok: false, reason: `That offer is already ${offer.status}.` };
  }
  const declined = { ...offer, status: 'declined', declinedAt: at };
  const next = withBookings(
    save,
    { ...state, offers: state.offers.map((entry) => (entry.id === id ? declined : entry)) },
    at,
  );
  return {
    ok: true,
    save: bookingAlert(
      next,
      `${declined.npcName} · offer passed`,
      `${declined.venueName} · ${declined.title}. ${declined.declineLine}`,
      at,
    ),
    offer: declined,
    board: bookingBoard(next, { night: currentDay, hour }),
  };
}

/**
 * Complete the accepted booking whose venue/action was just played. Called by
 * the existing venue payout path after it has already paid cash, rep and XP.
 * Booking completion only adds followers, history and the NPC response.
 */
export function completeBooking(
  save,
  { venueId, action, id, day, hour, night = null, success = true, result = null, at = Date.now() } = {},
) {
  // `night` is for callers that already know which night they played (a booking
  // carry-over past midnight); everything else derives it from the city clock.
  const currentDay = normalizeDay(night) || bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  const state = readBookings(save);
  if (!currentDay || state.day !== currentDay) return null;
  const offer = state.offers.find(
    (entry) =>
      entry.status === 'accepted' &&
      entry.day === currentDay &&
      (id ? entry.id === id : entry.venueId === venueId && entry.action === action),
  );
  if (!offer) return null;

  if (!success) {
    const closed = closeOffer(save, offer, 'failed', at, 'booking-failed');
    const next = recordBookingMissed(
      withBookings(
        closed.save,
        { ...state, offers: state.offers.map((entry) => (entry.id === offer.id ? closed.offer : entry)) },
        at,
      ),
      { npcId: offer.npcId, venueId: offer.venueId, night: currentDay, at },
    );
    return { ok: true, status: 'failed', save: next, offer: closed.offer, following: 0 };
  }

  const completed = { ...offer, status: 'completed', completedAt: at, closedAt: at };
  let next = withBookings(
    save,
    { ...state, offers: state.offers.map((entry) => (entry.id === offer.id ? completed : entry)) },
    at,
  );
  if (offer.venueId !== 'the-crown' && offer.following > 0) {
    const venueState = readVenueState(next, offer.venueId);
    next = {
      ...next,
      world: {
        ...(next.world || {}),
        venues: {
          ...(next.world?.venues || {}),
          [offer.venueId]: {
            ...venueState,
            following: (venueState.following || 0) + offer.following,
          },
        },
      },
      modified: at,
    };
  }
  next = appendCareerHistory(
    next,
    {
      kind: 'booking',
      bookingId: offer.id,
      venueId: offer.venueId,
      action: offer.action,
      title: offer.title,
      day: currentDay,
      at,
      following: offer.following,
    },
    at,
  );
  const report = bookingReport(completed, next, result, at);
  const reported = { ...completed, report };
  next = withBookings(
    next,
    { ...state, offers: state.offers.map((entry) => (entry.id === offer.id ? reported : entry)) },
    at,
  );
  next = bookingAlert(
    next,
    `${offer.npcName} · booking played`,
    `${offer.venueName} · ${offer.title}. ${offer.successLine}${
      report.followers ? ` +${report.followers} followers` : ''
    }`,
    at,
  );
  next = recordBookingPlayed(next, {
    npcId: offer.npcId,
    venueId: offer.venueId,
    night: currentDay,
    at,
  });
  return {
    ok: true,
    status: 'completed',
    save: next,
    offer: reported,
    following: report.followers,
    report,
  };
}

/** The rooms this night made reachable, with the rule that opened them. */
function openedBy(offer, after) {
  const flags = readFlags(after);
  const opened = [];
  if (offer.venueId === 'neon-room') {
    opened.push({
      venueId: 'the-crown',
      venueName: 'THE CROWN',
      line: 'A played room credit is your way onto Ivy’s board.',
    });
  }
  if (offer.venueId === 'the-crown') {
    opened.push({
      venueId: 'meridian-festival',
      venueName: 'MERIDIAN FESTIVAL',
      line: flags['crown-headliner']
        ? 'Headliner status opens the field gate.'
        : 'A played Crown night opens the field gate.',
    });
    if (flags['crown-headliner']) {
      opened.push({
        venueId: 'the-crown',
        venueName: 'THE CROWN',
        line: 'Ivy moves the headline tier onto the next board.',
      });
    }
  }
  if (offer.venueId === 'meridian-festival' && flags['crown-headliner']) {
    opened.push({
      venueId: 'the-crown',
      venueName: 'THE CROWN',
      line: 'The field keeps the Crown headline tier open.',
    });
  }
  return opened;
}

/**
 * What the show changed and why the next room opened. Numbers come from the
 * settlement or activity table that already paid, so the report never pays or
 * counts anything a second time.
 */
function bookingReport(offer, after, result, at) {
  const paid = result || {};
  const room = Math.round(Number(paid.sold ?? offer.audience) || 0);
  const followers = Math.round(Number(paid.following ?? offer.following) || 0);
  return {
    at,
    day: offer.day,
    venueId: offer.venueId,
    venueName: offer.venueName,
    title: offer.title,
    role: offer.role,
    line: offer.successLine,
    room,
    followers,
    changes: [
      { label: 'Room', value: room.toLocaleString('en-US') },
      { label: 'Cash', value: `$${Math.round(Number(paid.cash) || 0).toLocaleString('en-US')}` },
      { label: 'Reputation', value: `+${Math.round(Number(paid.reputation) || 0)}` },
      { label: 'Career XP', value: `+${Math.round(Number(paid.careerXp ?? paid.xp) || 0)}` },
      { label: 'Followers', value: followers ? `+${followers.toLocaleString('en-US')}` : '—' },
    ],
    opened: openedBy(offer, after),
  };
}

function bookingStatusLabel(status) {
  return (
    {
      received: 'Offer',
      accepted: 'Booked',
      declined: 'Passed',
      expired: 'Expired',
      completed: 'Played',
      failed: 'Missed',
    }[status] || 'Offer'
  );
}

function offerView(offer, activeId, playedToday) {
  return {
    ...offer,
    statusLabel: bookingStatusLabel(offer.status),
    canAccept: offer.status === 'received' && !activeId && !playedToday,
    canPass: offer.status === 'received',
    canGo: offer.status === 'accepted',
  };
}

/** Read-only comparison of the same offers and room sheet the game uses. */
function compareTonight(save, groups, studio, day, hour) {
  const rows=groups.flatMap(({offer,venueId,venueName})=>{
    if(!offer||!['received','accepted'].includes(offer.status))return [];
    const track=TRACKS[venueId], venue=venueById(venueId);
    if(!track||!venue)return [];
    const songs=offer.minSongs ? `${offer.minSongs}${offer.maxSongs&&offer.maxSongs!==offer.minSongs?'–'+offer.maxSongs:''} released songs` : null;
    const score=offer.scoreToClear?`score ${offer.scoreToClear}+`:null;
    return [{venueId,venueName,title:offer.title,
      status:offer.status==='accepted'?'Booked':offer.canAccept?'Offer':'Cannot book another tonight',
      open:isVenueOpen(venue,hour),hours:venueHoursLabel(venue),capacity:track.cap,audience:offer.audience??null,
      setup:[songs,score].filter(Boolean).join(' · ')||venue.activity?.prompt||offer.requirement,
      payout:offer.payoutLabel,guarantee:Number.isFinite(offer.guarantee)?offer.guarantee:null}];
  });
  const room=readStudioBooking(save,{day,hour});
  if(!room.venue||!save?.profile)return rows;
  const base={venueId:room.venue.id,venueName:room.venue.name,open:room.open,hours:room.hoursLabel};
  rows.unshift(studio
    ? {...base,title:studio.title,status:studio.statusLabel,setup:studio.detail,payout:room.played?studio.payoutLabel:'Booking bonus depends on the finished take.'}
    : {...base,title:'Room One recording rates',status:room.open?'Check at the desk':'Desk closed',
      setup:studioBookingOptions(save).map(o=>`${o.hours}h · ${o.cost===0?'covered':'$'+o.cost}`).join(' / '),
      payout:'Room hire costs cash unless covered. The booking bonus varies by take.'});
  return rows;
}

/** View for the phone: one card per venue, with locked rooms explained. */
export function bookingBoard(save, { day, hour, night = null } = {}) {
  // `night` is for callers that already resolved the board night (an internal
  // hand-off at 02:00); passing that night back with the live hour would
  // normalise it a second time and show yesterday's board.
  const currentDay = normalizeDay(night) || bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  const state = readBookings(save);
  const offers = state.day === currentDay ? state.offers : [];
  const active = offers.find((offer) => offer.status === 'accepted') || null;
  const playedToday = offers.some((offer) => offer.status === 'completed' || offer.status === 'failed');
  const byVenue = new Map(offers.map((offer) => [offer.venueId, offer]));
  const ctx = bookingContext(save, currentDay);
  const groups = BOOKING_VENUE_IDS.map((venueId) => {
    const track = TRACKS[venueId];
    const venue = venueById(venueId);
    const offer = byVenue.get(venueId);
    const relationship = relationshipFor(save, track.npcId);
    if (offer) {
      return {
        state: 'offer',
        venueId,
        venueName: venue?.name || venueId,
        relationship,
        offer: offerView(offer, active?.id, playedToday),
      };
    }
    return {
      state: 'locked',
      venueId,
      venueName: venue?.name || venueId,
      blurb: venue?.blurb || '',
      relationship,
      reason: lockedReason(track, ctx) || 'No offer today.',
    };
  });
  const localHour=hour??save?.world?.hour;
  const studio=studioBookingCard(save,{day:currentDay,hour:localHour});
  return {
    day: currentDay,
    activeId: active?.id || null,
    playedToday,
    // The room the player bought at the Studio 808 desk, read from the venue
    // record the desk wrote: one booking story, two surfaces.
    studio,
    compare: compareTonight(save, groups, studio, currentDay, localHour),
    groups,
    summary: {
      rank: ctx.rankName,
      reputation: ctx.reputation,
      played: [...state.history, ...offers].filter((entry) => entry.status === 'completed').length,
      missed: [...state.history, ...offers].filter((entry) => entry.status === 'failed').length,
      booked: offers.filter((entry) => entry.status === 'accepted').length,
    },
    lastReport:
      [...offers, ...state.history]
        .filter((entry) => entry.status === 'completed' && entry.report)
        .sort((a, b) => (b.completedAt || b.closedAt || 0) - (a.completedAt || a.closedAt || 0))[0]?.report || null,
    history: state.history
      .slice()
      .reverse()
      .slice(0, 6)
      .map((entry) => ({
        ...entry,
        statusLabel: bookingStatusLabel(entry.status),
        venueName: venueById(entry.venueId)?.name || entry.venueId,
      })),
    reliability: ctx.failedRecent
      ? `${ctx.failedRecent} missed night${ctx.failedRecent === 1 ? '' : 's'} recently. Crown and the field are holding back.`
      : null,
  };
}
