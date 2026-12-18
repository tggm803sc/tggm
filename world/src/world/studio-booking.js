/**
 * TGG World — the Studio 808 room sheet.
 *
 * The studio already had an hourly room, a console activity and a shift; what it
 * did not have was a way to *buy* the room, or a reason for buying it to pay
 * better than walking in. This module is that sheet.
 *
 * One record drives everything: `world.venues['studio-808'].booking`. The desk on
 * the pavement sells into it, the phone's booking board reads it, and the console
 * session pays the booked rate out of it before closing the slot. There is no
 * second wallet, venue, booking list or currency — only the venue block the save
 * already stores, plus the ordinary cash/reputation/XP ladders.
 *
 * Lifecycle: `booked` (paid, console unlocked) → `played` (take cut, rate paid,
 * slot closed) → the next night sells again.
 */
import { labelStudioConflict } from './mogul-empire.js';
import { isVenueOpen, readVenueState, venueById, venueHoursLabel } from './venues.js';
import { applyCareerRewards, awardCareerXp, readCareer } from './careers.js';
import { consumeNorthsideSession, northsideSession } from './label-deal.js';

export const STUDIO_BOOKING_VENUE = 'studio-808';

/** The two ways the desk sells a room, and what the take pays on top of the table. */
export const STUDIO_BOOKING_OPTIONS = [
  {
    id: 'studio-two-hours',
    hours: 2,
    cost: 180,
    xp: 60,
    careerXp: 40,
    bonus: { cash: 150, reputation: 2, xp: 70 },
    label: 'Two hours · $180',
    response: 'Two hours on Room One. I will write your name against it.',
    line: 'Two hours on the sheet. The desk takes the cash and puts your name against Room One.',
  },
  {
    id: 'studio-night',
    hours: 6,
    cost: 420,
    xp: 140,
    careerXp: 90,
    bonus: { cash: 340, reputation: 3, xp: 150 },
    label: 'The night · $420',
    response: 'The whole night. Maya will leave the keys on the desk.',
    line: 'The night is yours after eleven. Maya leaves the console warm and the keys on the desk.',
  },
];

export const NORTHSIDE_SESSION_ID = 'northside-session';

/**
 * The room a signed deal buys: two hours the label pays for. It is not on the
 * paid sheet and cannot be bought twice; it exists to turn the signing into a
 * second master instead of a second invoice.
 */
export const NORTHSIDE_SESSION_OPTION = {
  id: NORTHSIDE_SESSION_ID,
  hours: 2,
  cost: 0,
  xp: 60,
  careerXp: 40,
  bonus: { cash: 150, reputation: 2, xp: 70 },
  label: 'Northside session · covered',
  response: 'Northside is paying for this one. Bring the take in clean.',
  line: 'The label covers Room One. The desk writes "Northside" where your money would go.',
};

export function studioBookingOption(id) {
  if (id === NORTHSIDE_SESSION_ID) return NORTHSIDE_SESSION_OPTION;
  return STUDIO_BOOKING_OPTIONS.find((option) => option.id === id) || null;
}

/** What the desk can sell tonight: the two paid rates, plus the covered room when a deal owes one. */
export function studioBookingOptions(save) {
  const covered = northsideSession(save);
  return covered.available ? [NORTHSIDE_SESSION_OPTION, ...STUDIO_BOOKING_OPTIONS] : [...STUDIO_BOOKING_OPTIONS];
}

/** Where the desk stands on the pavement, from the venue's own record. */
export function studioBookingDesk() {
  return venueById(STUDIO_BOOKING_VENUE)?.booking || null;
}

/** The one read of the room sheet: desk, phone board and payout all use it. */
export function readStudioBooking(save, { day = 1, hour = 22 } = {}) {
  const venue = venueById(STUDIO_BOOKING_VENUE);
  const state = readVenueState(save, STUDIO_BOOKING_VENUE);
  const raw = state.booking && typeof state.booking === 'object' ? state.booking : null;
  const booking = raw && raw.day === day ? raw : null;
  return {
    venue,
    state,
    booking,
    option: booking ? studioBookingOption(booking.optionId) : null,
    bookedToday: !!booking,
    played: !!booking && booking.status === 'played',
    open: venue ? isVenueOpen(venue, hour) : false,
    hoursLabel: venue ? venueHoursLabel(venue) : '',
    cash: Number(save?.profile?.cash) || 0,
    appointments: state.appointments || 0,
    covered: northsideSession(save),
  };
}

/**
 * What the desk says when the player walks up to it. `action` is what the
 * interaction should do: `book` opens the sheet, `booked` reports the held slot,
 * `played` reports tonight's finished take.
 */
export function studioBookingPrompt(save, { day = 1, hour = 22 } = {}) {
  const read = readStudioBooking(save, { day, hour });
  if (!read.open) {
    return { action: 'closed', label: `Studio 808 booking desk · closed · doors ${read.hoursLabel}`, read };
  }
  if (read.played) {
    return { action: 'played', label: `Room played tonight · ${read.booking.label} · ${read.booking.qualityLabel || 'take cut'}`, read };
  }
  if (read.bookedToday) {
    return { action: 'booked', label: `Press E to check the room sheet · ${read.booking.label}`, read };
  }
  if (read.covered?.available) {
    return {
      action: 'book',
      label: 'Press E to book Studio 808 · the Northside session is covered',
      read,
    };
  }
  const cheapest = STUDIO_BOOKING_OPTIONS[0];
  if (read.cash < cheapest.cost) {
    return { action: 'short', label: `Studio 808 booking desk · $${cheapest.cost} for two hours · you have $${read.cash}`, read };
  }
  return {
    action: 'book',
    label: `Press E to book Studio 808 · from $${cheapest.cost} · ${read.hoursLabel}`,
    read,
  };
}

/**
 * The same booking as the phone's booking board shows it, or null with no room
 * held tonight. This is a read of the record above, not a second list.
 */
export function studioBookingCard(save, { day = 1, hour = 22 } = {}) {
  const read = readStudioBooking(save, { day, hour });
  if (!read.booking) return null;
  const option = read.option;
  return {
    id: `${STUDIO_BOOKING_VENUE}-${read.booking.day}`,
    venueId: STUDIO_BOOKING_VENUE,
    venueName: 'Studio 808',
    day: read.booking.day,
    status: read.played ? 'played' : 'booked',
    statusLabel: read.played ? 'Recorded' : 'Room held',
    title: `Room One · ${option?.label || read.booking.label}`,
    detail: `${read.booking.hours} hours · $${read.booking.cost} paid`,
    payoutLabel: read.played
      ? `+$${read.booking.record?.cash ?? 0} on the take`
      : option
        ? `+$${option.bonus.cash} on the take`
        : '',
    qualityLabel: read.played ? read.booking.qualityLabel || '' : '',
    line: read.played
      ? 'The take is cut. The room is closed to you until tomorrow night.'
      : 'Walk in and cut the session at the console. The desk pays the booked rate on the take.',
  };
}

/**
 * Buy a room. Returns a save the caller persists, or the reason the desk said no.
 *
 * Refusals are ordinary: the door hours, the price, and one slot per night. A
 * successful booking charges cash, awards global and career XP through the
 * existing ladders, clears the day's venue-activity lock and records the slot.
 */
export function bookStudioRoom(save, { optionId, day = 1, hour = 22, at = Date.now() } = {}) {
  const venue = venueById(STUDIO_BOOKING_VENUE);
  if (!save?.profile) return { ok: false, reason: 'No career to book a room for.' };
  if (!venue) return { ok: false, reason: 'Studio 808 is not in the world.' };
  if (!isVenueOpen(venue, hour)) {
    return { ok: false, reason: `The desk is closed · doors ${venueHoursLabel(venue)}` };
  }

  const covered = optionId === NORTHSIDE_SESSION_ID ? northsideSession(save) : null;
  if (covered && !covered.available) return { ok: false, reason: covered.reason };
  const option = studioBookingOption(optionId);
  if (!option) return { ok: false, reason: 'That rate is not on the sheet.' };
  if (labelStudioConflict(save, { day, hour, hours: option.hours })) {
    return { ok: false, reason: 'The label has reserved Studio 808 during that window.' };
  }

  const read = readStudioBooking(save, { day, hour });
  if (read.bookedToday) {
    return { ok: false, reason: `The room is already booked · ${read.booking.label}`, booking: read.booking };
  }
  const cash = Number(save.profile.cash) || 0;
  if (cash < option.cost) {
    return { ok: false, reason: `The desk needs $${option.cost}. You have $${cash}.` };
  }

  const booking = {
    optionId: option.id,
    label: option.label,
    hours: option.hours,
    cost: option.cost,
    day,
    hour,
    status: 'booked',
    covered: !!covered,
    paidAt: at,
  };
  const state = {
    ...read.state,
    appointments: (read.state.appointments || 0) + 1,
    // The room has been paid for, so the console's once-a-day lock is lifted:
    // this is the mechanical difference between looking at the room and hiring it.
    lastActivityDay: null,
    booking,
    lastOutcome: { venueId: STUDIO_BOOKING_VENUE, action: 'booking', at, line: option.line },
  };

  let next = {
    ...save,
    world: {
      ...(save.world || {}),
      venues: { ...(save.world?.venues || {}), [STUDIO_BOOKING_VENUE]: state },
    },
  };
  next = applyCareerRewards(next, { cash: -option.cost, xp: option.xp, at });
  next = awardCareerXp(next, option.careerXp, { at });
  if (covered) next = consumeNorthsideSession(next, { at }).save;

  return {
    ok: true,
    save: next,
    state,
    booking,
    venueId: STUDIO_BOOKING_VENUE,
    cash: -option.cost,
    xp: option.xp,
    careerXp: readCareer(save).careerId ? option.careerXp : 0,
    bonus: option.bonus,
    line: option.line,
    label: option.label,
    covered: !!covered,
  };
}

/**
 * Pay the booked rate on a finished session.
 *
 * Takes the venue table's own result and returns it with the booked bonus folded
 * in, the slot marked `played` and the take on the record. The venue state
 * travels with the result, so the caller's existing save path persists the
 * closed slot — no second write. No take means no bonus: the rate is paid for
 * work in the room, not for walking into it.
 */
export function applyBookedRate(result, { day = null, hour = null, take = null } = {}) {
  const booking = result?.state?.booking;
  if (!take || !booking || booking.status === 'played') return result;
  if (day != null && booking.day !== day) return result;
  const option = studioBookingOption(booking.optionId);
  if (!option) return result;

  const scale = Math.max(0.3, Math.min(1.35, Number(take.payMultiplier) || 0.3));
  const cash = Math.round(option.bonus.cash * scale);
  const reputation = Math.max(1, Math.round(option.bonus.reputation * scale));
  const xp = Math.round(option.bonus.xp * scale);
  const takeRecord = {
    grade: take.grade,
    percent: take.percent,
    accuracy: take.accuracy,
    beatLabel: take.beatLabel,
    mixLabel: take.mixLabel,
  };
  const record = {
    day: booking.day,
    hour: hour ?? null,
    optionId: option.id,
    label: option.label,
    hours: booking.hours,
    quality: take.quality,
    qualityLabel: take.gradeLabel,
    cash,
    reputation,
    xp,
    line: take.lines.join(' '),
    take: takeRecord,
    at: Date.now(),
  };

  return {
    ...result,
    cash: result.cash + cash,
    reputation: result.reputation + reputation,
    xp: result.xp + xp,
    line: `${result.line} ${record.line} The booked room pays $${cash} on the take.`,
    state: {
      ...result.state,
      booking: {
        ...booking,
        status: 'played',
        playedAt: record.at,
        playedHour: hour ?? null,
        quality: take.quality,
        qualityLabel: take.gradeLabel,
        record,
      },
      sessions: (result.state.sessions || 0) + 1,
      lastSession: record,
    },
    bookedRate: { record, cash, reputation, xp, quality: take.quality, qualityLabel: take.gradeLabel, label: option.label, take },
  };
}

/** Clear today's slot (used by the QA hook and by a night rollover test). */
export function clearStudioBooking(save, { at = Date.now() } = {}) {
  const state = readVenueState(save, STUDIO_BOOKING_VENUE);
  if (!state.booking) return save;
  return {
    ...save,
    world: {
      ...(save.world || {}),
      venues: {
        ...(save.world?.venues || {}),
        [STUDIO_BOOKING_VENUE]: { ...state, booking: null, lastOutcome: { venueId: STUDIO_BOOKING_VENUE, action: 'booking-cleared', at, line: '' } },
      },
    },
  };
}
