/**
 * TGG World — the seven careers.
 *
 * Each career is a track: a home venue, the work you do there, four ranks with
 * rising pay and a perk at each step. Career work is real: it happens at the
 * venue's activity ring, pays through the career multiplier, awards career XP,
 * and only advances one rank at a time.
 *
 * Pure data + pure rules. The session asks this module what work is available;
 * `main.js` persists the returned save.
 */
import { CAREERS } from './data/bible.js';
import { isVenueOpen, readVenueState, venueById } from './venues.js';

const RANK = (name, xp, pay, perk) => ({ name, xp, pay, perk });

export const CAREER_TRACKS = [
  {
    id: 'artist',
    homeVenueId: 'neon-room',
    verb: 'play your own set',
    work: 'Run your set',
    detail: 'Two originals and one cover. Your name on the door.',
    basePay: 220,
    ranks: [
      RANK('Open mic', 0, 1, 'You can hold a room for twenty minutes.'),
      RANK('Support act', 120, 1.35, 'Support slots pay a guarantee, not a split.'),
      RANK('Headliner', 320, 1.8, 'Your name goes above the line on the poster.'),
      RANK('Name on the bill', 700, 2.4, 'Promoters call you instead of the other way round.'),
    ],
  },
  {
    id: 'producer',
    homeVenueId: 'the-vault',
    verb: 'run a session for a paying artist',
    work: 'Run a session',
    detail: 'Somebody else’s song, your name in the credits.',
    basePay: 260,
    ranks: [
      RANK('Beat maker', 0, 1, 'You sell beats out of a folder.'),
      RANK('Session producer', 120, 1.3, 'Artists book hours, not favours.'),
      RANK('Credited producer', 320, 1.75, 'Your credit opens studio doors.'),
      RANK('Executive producer', 700, 2.3, 'You pick the artists now.'),
    ],
  },
  {
    id: 'dj',
    homeVenueId: 'the-vault',
    verb: 'take the late slot',
    work: 'Take the late slot',
    detail: 'Three hours, one room, no repeats.',
    basePay: 240,
    ranks: [
      RANK('Warm-up', 0, 1, 'You play the room before it is full.'),
      RANK('Resident', 120, 1.4, 'A monthly residency and a steady door split.'),
      RANK('Guest slot', 320, 1.9, 'Other cities start asking.'),
      RANK('Room mover', 700, 2.5, 'The room arrives when you do.'),
    ],
  },
  {
    id: 'actor',
    homeVenueId: 'vega-casting',
    verb: 'read for the paid part',
    work: 'Read for the part',
    detail: 'Callback, then a shoot day that actually pays.',
    basePay: 250,
    ranks: [
      RANK('Extra', 0, 1, 'You are in the frame, briefly.'),
      RANK('Callback', 120, 1.35, 'Casting remembers your name.'),
      RANK('Principal', 320, 1.85, 'Speaking roles and a trailer credit.'),
      RANK('Lead', 700, 2.4, 'The poster is mostly your face.'),
    ],
  },
  {
    id: 'creator',
    homeVenueId: 'the-current',
    verb: 'record the segment',
    work: 'Record the segment',
    detail: 'One take, one angle, posted before the hour ends.',
    basePay: 200,
    ranks: [
      RANK('First post', 0, 1, 'You have an audience of dozens.'),
      RANK('Segment', 120, 1.3, 'The station gives you airtime.'),
      RANK('Series', 320, 1.75, 'Brands start sending offers.'),
      RANK('Platform', 700, 2.3, 'Your channel is the distribution.'),
    ],
  },
  {
    id: 'entrepreneur',
    homeVenueId: 'the-vault',
    verb: 'close the room deal',
    work: 'Close a deal',
    detail: 'A number, a signature, and something you now own.',
    basePay: 320,
    ranks: [
      RANK('Hustler', 0, 1, 'You own a name and a phone.'),
      RANK('Operator', 120, 1.3, 'You own a night, not a venue.'),
      RANK('Partner', 320, 1.8, 'Contracts arrive before you ask.'),
      RANK('Owner', 700, 2.4, 'The room answers to you.'),
    ],
  },
  {
    id: 'promoter',
    homeVenueId: 'neon-room',
    verb: 'run the door and the night',
    work: 'Run the night',
    detail: 'List, door, bar split. If the room is empty, that is on you.',
    basePay: 280,
    ranks: [
      RANK('Flyer run', 0, 1, 'You can fill a hundred-cap room.'),
      RANK('Night promoter', 120, 1.35, 'Venues give you a Friday.'),
      RANK('Series promoter', 320, 1.85, 'Your night has a name people know.'),
      RANK('Market maker', 700, 2.4, 'You decide what the city hears.'),
    ],
  },
];

const TRACK_BY_ID = new Map(CAREER_TRACKS.map((track) => [track.id, track]));

export function careerTrack(careerId) {
  return TRACK_BY_ID.get(careerId) || null;
}

export function careerLabel(careerId) {
  return CAREERS.find((career) => career.id === careerId)?.label || 'Unassigned';
}

/** Read the career block from a save without mutating it. */
export function readCareer(save) {
  const stored = save?.world?.career || {};
  const careerId = stored.careerId || save?.profile?.careerId || null;
  const track = careerTrack(careerId);
  return {
    careerId,
    xp: Math.max(0, Number(stored.xp) || 0),
    gigs: Math.max(0, Number(stored.gigs) || 0),
    lastWorkDay: stored.lastWorkDay ?? null,
    history: Array.isArray(stored.history) ? stored.history.slice(-12) : [],
    track,
    label: careerLabel(careerId),
  };
}

export function rankFor(track, xp) {
  if (!track) return { index: 0, rank: null, next: null, percent: 0 };
  const value = Math.max(0, Number(xp) || 0);
  let index = 0;
  track.ranks.forEach((rank, i) => {
    if (value >= rank.xp) index = i;
  });
  const rank = track.ranks[index];
  const next = track.ranks[index + 1] || null;
  const span = next ? next.xp - rank.xp : 0;
  const percent = next ? Math.min(100, Math.round(((value - rank.xp) / Math.max(1, span)) * 100)) : 100;
  return { index, rank, next, percent };
}

/**
 * What the player's own career offers right now. `available` is false when the
 * venue is shut, the day's work is done, or the career is not one of the seven.
 */
export function careerWork(save, { hour, day } = {}) {
  const career = readCareer(save);
  const track = career.track;
  if (!track) return { ...career, venue: null, available: false, reason: 'No career track' };
  const venue = venueById(track.homeVenueId);
  const open = venue ? isVenueOpen(venue, hour ?? save?.world?.hour ?? 23) : false;
  const today = day ?? save?.world?.day ?? 1;
  const workedToday = career.lastWorkDay != null && career.lastWorkDay === today;
  const { index, rank, next, percent } = rankFor(track, career.xp);
  return {
    ...career,
    venue,
    rank,
    rankIndex: index,
    nextRank: next,
    percent,
    pay: Math.round(track.basePay * (rank?.pay || 1)),
    available: !!venue && open && !workedToday,
    open,
    workedToday,
    reason: !open ? `Closed · doors ${venue?.schedule ? `${String(venue.schedule.open).padStart(2, '0')}:00` : ''}` : workedToday ? 'Done for today' : '',
  };
}

function careerBlock(save) {
  return { ...readCareer(save) };
}

/**
 * Persist the career block and pay one day of work.
 * Returns null when the work is not allowed, so a bad call cannot pay out.
 */
export function applyCareerWork(save, { venueId, hour, day, at = Date.now() } = {}) {
  const state = careerWork(save, { hour, day });
  if (!state.available || !state.track || !state.venue) return null;
  // The work only pays where it happens: a caller standing in another room
  // cannot bank the career's pay from across the city.
  if (venueId && venueId !== state.venue.id) return null;
  const gained = Math.round(12 + state.rankIndex * 6);
  const xp = state.xp + gained;
  const { index, rank } = rankFor(state.track, xp);
  const tierUp = index > state.rankIndex;
  const block = {
    careerId: state.careerId,
    xp,
    gigs: state.gigs + 1,
    lastWorkDay: day ?? save?.world?.day ?? 1,
    history: [
      ...(state.history || []),
      {
        at,
        venueId: state.venue.id,
        rank: rank?.name || '',
        pay: state.pay,
        careerXp: gained,
      },
    ].slice(-12),
  };
  const profile = {
    ...save.profile,
    cash: Math.max(0, (save.profile?.cash || 0) + state.pay),
    reputation: Math.max(0, (save.profile?.reputation || 0) + (tierUp ? 4 : 2)),
    xp: Math.max(0, (save.profile?.xp || 0) + Math.round(gained / 2)),
  };
  return {
    save: {
      ...save,
      profile,
      world: { ...(save.world || {}), career: block },
      modified: at,
    },
    cash: state.pay,
    reputation: tierUp ? 4 : 2,
    xp: Math.round(gained / 2),
    careerXp: gained,
    tierUp,
    rank: rank?.name || '',
    line: tierUp
      ? `${state.track.work}: paid, and you move up to ${rank?.name}.`
      : `${state.track.work}: paid. Career +${gained} XP.`,
  };
}

/** Rows for the phone: career card plus the seven tracks. */
export function careerRows(save, { hour } = {}) {
  const work = careerWork(save, { hour });
  const rows = CAREER_TRACKS.map((track) => {
    const venue = venueById(track.homeVenueId);
    const yours = track.id === work.careerId;
    const xp = yours ? work.xp : 0;
    const { rank } = rankFor(track, xp);
    return {
      id: track.id,
      label: careerLabel(track.id),
      venueId: track.homeVenueId,
      venue: venue?.name || '',
      work: track.work,
      detail: track.detail,
      yours,
      rank: rank?.name || '',
      pay: yours ? work.pay : track.basePay,
      state: yours ? (work.available ? 'available' : work.workedToday ? 'done' : 'closed') : 'other',
    };
  });
  return { work, rows, label: work.label, track: work.track };
}
