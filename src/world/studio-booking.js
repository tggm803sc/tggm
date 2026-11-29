/**
 * TGG World — the Studio 808 booking desk.
 *
 * The studio already had an hourly room, a console activity and a shift; what it
 * did not have was a way to *buy* the room. This is that desk: a pure function
 * over a save that charges the player's existing wallet, pays career XP through
 * the existing ladder, and records the appointment in the venue block the save
 * already stores for Studio 808.
 *
 * It deliberately invents no second wallet, venue or mission system. The only
 * new record is `world.venues['studio-808'].booking`, and the outcome is real:
 * the booking clears the day's activity lock, so the console session can be cut
 * again that night, which is what paying for the room buys.
 */
import { isVenueOpen, readVenueState, venueById, venueHoursLabel } from './venues.js';
import { applyCareerRewards, awardCareerXp, readCareer } from './careers.js';

export const STUDIO_BOOKING_VENUE = 'studio-808';

/** The two ways the desk sells a room. Rates are in the same dollars as a gig. */
export const STUDIO_BOOKING_OPTIONS = [
  {
    id: 'studio-two-hours',
    hours: 2,
    cost: 180,
    xp: 60,
    careerXp: 40,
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
    label: 'The night · $420',
    response: 'The whole night. Maya will leave the keys on the desk.',
    line: 'The night is yours after eleven. Maya leaves the console warm and the keys on the desk.',
  },
];

export function studioBookingOption(id) {
  return STUDIO_BOOKING_OPTIONS.find((option) => option.id === id) || null;
}

/** Where the desk stands on the pavement, from the venue's own record. */
export function studioBookingDesk() {
  return venueById(STUDIO_BOOKING_VENUE)?.booking || null;
}

/** The booking held for a given night, and whether the desk can sell another. */
export function readStudioBooking(save, { day = 1, hour = 22 } = {}) {
  const venue = venueById(STUDIO_BOOKING_VENUE);
  const state = readVenueState(save, STUDIO_BOOKING_VENUE);
  const booking = state.booking && typeof state.booking === 'object' ? state.booking : null;
  const bookedToday = !!booking && booking.day === day;
  return {
    venue,
    state,
    booking: bookedToday ? booking : null,
    bookedToday,
    open: venue ? isVenueOpen(venue, hour) : false,
    hoursLabel: venue ? venueHoursLabel(venue) : '',
    cash: Number(save?.profile?.cash) || 0,
    appointments: state.appointments || 0,
  };
}

/**
 * What the desk says when the player walks up to it. `action` is what the
 * interaction should do: `book` opens the sheet, `booked` reports the held slot.
 */
export function studioBookingPrompt(save, { day = 1, hour = 22 } = {}) {
  const read = readStudioBooking(save, { day, hour });
  if (!read.open) {
    return {
      action: 'closed',
      label: `Studio 808 booking desk · closed · doors ${read.hoursLabel}`,
      read,
    };
  }
  if (read.bookedToday) {
    return {
      action: 'booked',
      label: `Press E to check the room sheet · ${read.booking.label}`,
      read,
    };
  }
  const cheapest = STUDIO_BOOKING_OPTIONS[0];
  if (read.cash < cheapest.cost) {
    return {
      action: 'short',
      label: `Studio 808 booking desk · $${cheapest.cost} for two hours · you have $${read.cash}`,
      read,
    };
  }
  return {
    action: 'book',
    label: `Press E to book Studio 808 · from $${cheapest.cost} · ${read.hoursLabel}`,
    read,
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

  const option = studioBookingOption(optionId);
  if (!option) return { ok: false, reason: 'That rate is not on the sheet.' };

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

  return {
    ok: true,
    save: next,
    state,
    booking,
    venueId: STUDIO_BOOKING_VENUE,
    cash: -option.cost,
    xp: option.xp,
    careerXp: readCareer(save).careerId ? option.careerXp : 0,
    line: option.line,
    label: option.label,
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
