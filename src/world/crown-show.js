/**
 * THE CROWN — a playable live show, not a second economy.
 *
 * The room's demand comes from the same reputation and career XP the rest of
 * Midtown uses, the settlement writes the same venue state and career block,
 * and the headliner unlock feeds the existing career leverage and side-work
 * systems. This module is pure so the session can run the show and tests can
 * settle one without WebGL.
 */
import { applyCareerRewards, rankFor, readCareer, readFlags } from './careers.js';
import { emptyVenueState, isVenueOpen, readVenueState, venueById } from './venues.js';

export const CROWN_CAPACITY = 1800;
export const CROWN_SET_SECONDS = 16;
export const CROWN_CUE_SECONDS = 1.7;
export const CROWN_CUES = [
  { at: 3.1, label: 'First drop' },
  { at: 7.4, label: 'Middle run' },
  { at: 11.7, label: 'Last chorus' },
];

export const CROWN_FORMATS = {
  artist: {
    id: 'crown-sessions',
    title: 'THE CROWN SESSIONS',
    bill: 'Nia Bellamy · special guest · live band',
    line: 'The room stayed for the song they had never heard.',
    price: 42,
  },
  dj: {
    id: 'crown-after-dark',
    title: 'CROWN AFTER DARK',
    bill: 'Main room · late set · no support',
    line: 'The floor did not sit down once.',
    price: 48,
  },
  producer: {
    id: 'crown-listening',
    title: 'THE CROWN LISTENING',
    bill: 'Nia Bellamy · live band · one side',
    line: 'Eighteen hundred people listened to a whole side without talking.',
    price: 40,
  },
  promoter: {
    id: 'crown-presents',
    title: 'CROWN PRESENTS',
    bill: 'Nia Bellamy · Keon Mercer · one night',
    line: 'The bill held, the room filled, and the door cleared its number.',
    price: 38,
  },
  default: {
    id: 'meridian-nights',
    title: 'MERIDIAN NIGHTS',
    bill: 'The Crown house band · special guests',
    line: 'The room found the chorus before the band did.',
    price: 36,
  },
};

export const CROWN_DOOR_OPTIONS = [
  {
    id: 'open',
    label: 'Open every door',
    fill: 1,
    energy: 48,
    reputation: 1,
    quality: 1,
    detail: 'The biggest room, the least control.',
  },
  {
    id: 'list',
    label: 'Lean on the guest list',
    fill: 0.8,
    energy: 68,
    reputation: 3,
    quality: 1.12,
    detail: 'Industry in the room, a few empty sightlines.',
  },
  {
    id: 'cap',
    label: 'Cap the room at 900',
    fill: 0.62,
    energy: 82,
    reputation: 1,
    quality: 1.28,
    detail: 'A tighter room that came for the set.',
  },
];

const DOORS_BY_ID = new Map(CROWN_DOOR_OPTIONS.map((option) => [option.id, option]));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function crownShowFormat(careerId) {
  return CROWN_FORMATS[careerId] || CROWN_FORMATS.default;
}

/**
 * What the room can sell tonight. A signed Crown artist gets the label's
 * mailing list; a name with reputation fills more of the floor without it.
 */
export function crownShowPlan(save, { day, hour } = {}) {
  const venue = venueById('the-crown');
  const dayValue = day == null || day === '' ? null : Number(day);
  if (dayValue == null || !Number.isFinite(dayValue)) {
    return { status: 'invalid-day', venue, script: null };
  }
  if (hour != null && !isVenueOpen(venue, hour)) {
    return { status: 'closed', venue, day: dayValue };
  }
  const state = readVenueState(save, 'the-crown');
  if (state.lastShowDay === dayValue || state.lastActivityDay === dayValue) {
    return { status: 'locked', venue, day: dayValue, state };
  }
  const career = readCareer(save);
  const flags = readFlags(save);
  const rank = rankFor(career.track, career.xp, flags);
  const reputation = Math.max(0, Number(save?.profile?.reputation) || 0);
  const careerXp = Math.max(0, Number(career.xp) || 0);
  const demand = clamp(
    Math.round(
      380 +
        reputation * 42 +
        careerXp * 1.1 +
        (rank.index || 0) * 160 +
        (flags['crown-signed'] ? 240 : 0) +
        (flags['crown-headliner'] ? 320 : 0),
    ),
    380,
    CROWN_CAPACITY,
  );
  const format = crownShowFormat(career.track?.id || null);
  return {
    status: 'ready',
    venue,
    day: dayValue,
    format,
    careerId: career.track?.id || null,
    rank: rank.rank?.name || 'Open mic',
    rankIndex: rank.index || 0,
    reputation,
    careerXp,
    signed: !!flags['crown-signed'],
    headliner: !!flags['crown-headliner'],
    demand,
    capacity: CROWN_CAPACITY,
    price: format.price,
    state,
  };
}

export function crownDoorStrategy(id) {
  return DOORS_BY_ID.get(id) || CROWN_DOOR_OPTIONS[0];
}

/**
 * The doors decision turns demand into a real ticket count. A cap sells fewer
 * tickets but buys a better room; the full house pays more but starts colder.
 */
export function crownShowDoors(plan, strategyId = 'open') {
  const strategy = crownDoorStrategy(strategyId);
  const sold = Math.min(plan.capacity, Math.round(plan.demand * strategy.fill));
  const ticketRevenue = sold * plan.price;
  return {
    strategy,
    sold,
    capacity: plan.capacity,
    ticketRevenue,
    energy: strategy.energy,
    houseCut: Math.round(ticketRevenue * 0.22),
  };
}

/** The cue window under the playhead, or null between cues. */
export function crownCueAt(seconds) {
  return (
    CROWN_CUES.findIndex((cue) => seconds >= cue.at && seconds <= cue.at + CROWN_CUE_SECONDS) ??
    -1
  );
}

export function crownCueWindow(seconds) {
  const index = crownCueAt(seconds);
  return index >= 0 ? { index, ...CROWN_CUES[index] } : null;
}

/**
 * Settle the night and write the shared save: venue show history, followers,
 * career XP and the headliner flag that unlocks repeat bookings.
 */
export function applyCrownShow(save, { plan, show, encore = false, at = Date.now() } = {}) {
  if (!save || !plan || plan.status !== 'ready' || !show?.doors) return null;
  const venue = venueById('the-crown');
  const state = readVenueState(save, 'the-crown');
  if (state.lastShowDay === plan.day || state.lastActivityDay === plan.day) return null;

  const cues = clamp(Number(show.cues) || 0, 0, CROWN_CUES.length);
  const startEnergy = Number(show.doors.energy) || 0;
  const energy = clamp(Number(show.energy ?? startEnergy) + (encore ? 8 : 0), 0, 100);
  const quality = clamp(
    Math.round(energy + cues * 12 + (show.doors.strategy.quality - 1) * 32),
    0,
    100,
  );
  const sold = Math.max(0, Number(show.doors.sold) || 0);
  const ticketRevenue = sold * plan.price;
  const fee = Math.round(ticketRevenue * 0.26 + quality * 6);
  const bar = Math.round(sold * 5);
  const cash = fee + bar;
  const reputation = 5 + Math.round(quality / 25) + (show.doors.strategy.reputation || 0) + (encore ? 2 : 0);
  const xp = 150 + quality * 2 + (encore ? 80 : 0);
  const careerXp = plan.careerId ? 50 + Math.round(quality * 0.6) + (encore ? 30 : 0) : 0;
  const following = Math.round(sold * 0.55 + quality * 14 + (encore ? 120 : 0));
  const headliner = sold >= 1100 && quality >= 55 && !readFlags(save)['crown-headliner'];
  const close =
    encore && quality >= 55
      ? 'The encore lands. Ivy holds the house lights for eight more bars.'
      : quality >= 70
        ? plan.format.line
        : sold < 700
          ? 'The room is polite. The back bar is louder than the last chorus.'
          : 'The set holds. The room leaves singing the one they knew.';

  const nextVenue = {
    ...emptyVenueState(),
    ...state,
    shows: (state.shows || 0) + 1,
    sets: (state.sets || 0) + 1,
    attendance: (state.attendance || 0) + sold,
    following: (state.following || 0) + following,
    bestAttendance: Math.max(state.bestAttendance || 0, sold),
    ticketRevenue: (state.ticketRevenue || 0) + ticketRevenue,
    encores: (state.encores || 0) + (encore ? 1 : 0),
    lastShowDay: plan.day,
    lastActivityDay: plan.day,
    lastShow: {
      day: plan.day,
      at,
      format: plan.format.id,
      title: plan.format.title,
      sold,
      capacity: plan.capacity,
      ticketRevenue,
      following,
      quality,
      cues,
      encore: !!encore,
      headliner,
    },
    lastOutcome: { venueId: 'the-crown', action: 'perform', at, line: close },
  };

  const career = readCareer(save);
  const flags = { ...readFlags(save) };
  if (headliner) flags['crown-headliner'] = true;
  let nextCareer = save?.world?.career || {};
  let rankName = plan.rank;
  if (career.track) {
    const totalXp = career.xp + careerXp;
    const rank = rankFor(career.track, totalXp, flags);
    rankName = rank.rank?.name || plan.rank;
    nextCareer = {
      ...(save?.world?.career || {}),
      careerId: career.careerId,
      xp: totalXp,
      rankIndex: rank.index,
      gigs: (Number(save?.world?.career?.gigs) || 0) + 1,
      history: [
        ...(Array.isArray(save?.world?.career?.history) ? save.world.career.history : []),
        {
          kind: 'crown-show',
          title: plan.format.title,
          sold,
          quality,
          encore: !!encore,
          careerXp,
          rank: rankName,
          at,
        },
      ].slice(-12),
      lastOutcome: {
        kind: 'success',
        venueId: 'the-crown',
        action: 'perform',
        day: plan.day,
        at,
        line: close,
        careerXp,
        cash,
      },
    };
  }

  let next = applyCareerRewards(save, {
    cash,
    reputation,
    xp: Math.round(careerXp / 2),
    career: nextCareer,
    at,
  });
  next = {
    ...next,
    world: {
      ...(next.world || {}),
      venues: { ...(next.world?.venues || {}), 'the-crown': nextVenue },
      story: {
        ...(next.world?.story || {}),
        flags,
      },
    },
    modified: at,
  };

  return {
    save: next,
    result: {
      format: plan.format,
      sold,
      capacity: plan.capacity,
      ticketRevenue,
      cash,
      fee,
      bar,
      reputation,
      xp,
      careerXp,
      following,
      totalFollowing: nextVenue.following,
      quality,
      cues,
      encore: !!encore,
      headliner,
      rank: rankName,
      line: close,
    },
  };
}
