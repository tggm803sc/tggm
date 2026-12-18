/**
 * TGG World — the seven careers.
 *
 * Each career is a track: a home venue, the work you do there, four ranks with
 * rising pay and a perk at each step. Career work is real: it happens at the
 * venue's work station, pays through the career multiplier, awards career XP,
 * and only advances one rank at a time.
 *
 * The Day 4 decisions still matter here. Story flags act as leverage: they move
 * the pay and XP of the careers they belong to, they unlock a second venue's
 * work, and a few ranks are gated behind the decision that earns them.
 *
 * Pure data + pure rules. The session asks this module what work is available;
 * `main.js` persists the returned save.
 */
import { CAREERS } from './data/bible.js';
import { levelForXp } from './avatar-config.js';
import { hostIdForVenue, recordBookingPlayed } from './relationships.js';
import { isVenueOpen, venueById } from './venues.js';

const RANK = (name, xp, pay, perk, requires = null) => ({ name, xp, pay, perk, requires });

/** The first earned rank opens the career's Act 4 festival room. */
export const CAREER_FESTIVAL_XP = 120;

/**
 * What a story flag is still worth at work. `pay` is a fraction of the rank's
 * pay added (or taken away); `xp` is flat career XP per day of work.
 */
export const CAREER_LEVERAGE = [
  {
    flag: 'independent',
    label: 'Independent',
    careers: ['artist', 'dj', 'producer', 'creator'],
    pay: 0.2,
    xp: 2,
  },
  {
    flag: 'crown-deal',
    label: 'Crown money',
    careers: ['artist', 'dj', 'producer'],
    pay: -0.15,
  },
  {
    flag: 'vault-encore',
    label: 'The Vault encore',
    careers: ['artist', 'dj', 'promoter'],
    pay: 0.15,
    xp: 1,
  },
  {
    flag: 'harborline-equity',
    label: 'Harborline equity',
    careers: ['entrepreneur', 'producer'],
    pay: 0.2,
  },
  {
    flag: 'flats-card',
    label: 'Flats card run',
    careers: ['promoter', 'actor'],
    pay: 0.15,
  },
  {
    flag: 'split-even',
    label: 'Even split',
    careers: ['artist', 'producer'],
    pay: 0.15,
    xp: 2,
  },
  {
    flag: 'depot-crew',
    label: 'Depot crew credit',
    careers: ['producer', 'promoter'],
    pay: 0.1,
    xp: 1,
  },
  {
    flag: 'hall-press',
    label: 'Meridian Sound benefit',
    careers: ['artist', 'producer', 'promoter'],
    pay: 0.2,
    xp: 2,
  },
  {
    flag: 'signature-own',
    label: 'Master owner',
    careers: ['artist', 'producer'],
    pay: 0.25,
    xp: 3,
  },
  {
    flag: 'signature-share',
    label: 'Open catalogue',
    careers: ['artist', 'dj', 'promoter'],
    pay: 0.2,
    xp: 2,
  },
  {
    flag: 'crown-headliner',
    label: 'Crown headliner',
    careers: ['artist', 'dj', 'promoter'],
    pay: 0.25,
    xp: 2,
  },
];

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
      RANK('Headliner', 320, 1.8, 'Your name goes above the line on the poster.', {
        label: 'a room of your own',
        flags: ['independent', 'vault-encore'],
        hint: 'Leave Crown’s envelope or play the Vault encore.',
      }),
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
      RANK('Guest slot', 320, 1.9, 'Other cities start asking.', {
        label: 'The Vault’s ask-back',
        flags: ['vault-encore'],
        hint: 'Play the encore at The Vault.',
      }),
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
      RANK('Owner', 700, 2.4, 'The room answers to you.', {
        label: 'Harborline paper',
        flags: ['harborline-equity', 'harborline-control'],
        hint: 'Take equity or control in the Harborline deal.',
      }),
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

/**
 * Work a decision opens at a second room. It sits on that venue's work station
 * ahead of the ordinary shift, so a flag can hand you a better night than the
 * door — once per day, in the room it happens in.
 */
export const CAREER_SIDE_WORK = [
  {
    id: 'vault-encore-slot',
    flag: 'vault-encore',
    careers: ['artist'],
    venueId: 'the-vault',
    verb: 'play the encore slot',
    work: 'Play the encore slot',
    detail: 'They asked you back after the set. One hour, no soundcheck.',
    pay: 180,
    xp: 8,
  },
  {
    id: 'harborline-station-night',
    flag: 'harborline-signed',
    careers: ['promoter'],
    venueId: 'the-current',
    verb: 'run Harborline’s station night',
    work: 'Run the station night',
    detail: 'Harborline bought the airtime; you bring the room.',
    pay: 200,
    xp: 8,
  },
  {
    id: 'crown-house-shift',
    flag: 'crown-signed',
    careers: ['artist', 'producer', 'promoter', 'dj'],
    venueId: 'the-crown',
    verb: 'take the Crown house shift',
    work: 'Take the Crown house shift',
    detail: 'Ivy keeps one house shift open for people the label owes a favour.',
    pay: 240,
    xp: 10,
  },
  {
    id: 'crown-headline-set',
    flag: 'crown-headliner',
    careers: ['artist', 'dj', 'promoter'],
    venueId: 'the-crown',
    verb: 'play the Crown headline booking',
    work: 'Play the Crown headline booking',
    detail: 'Ivy kept the main room for the name that filled it. One set, full share.',
    pay: 420,
    xp: 16,
  },
  {
    id: 'depot-rehearsal-slot',
    flag: 'depot-crew',
    careers: ['producer'],
    venueId: 'west-depot',
    verb: 'take the depot rehearsal slot',
    work: 'Take the depot slot',
    detail: 'The crew that credited you keeps room one open on Tuesdays.',
    pay: 160,
    xp: 8,
  },
];

const SIDE_BY_ID = new Map(CAREER_SIDE_WORK.map((work) => [work.id, work]));

export function careerTrack(careerId) {
  return TRACK_BY_ID.get(careerId) || null;
}

export function careerLabel(careerId) {
  return CAREERS.find((career) => career.id === careerId)?.label || 'Unassigned';
}

/** Story flags from a save, without assuming the story block exists. */
export function readFlags(save) {
  return save?.world?.story?.flags || {};
}

/** Read the career block from a save without mutating it. */
export function readCareer(save) {
  const stored = save?.world?.career || {};
  const careerId = stored.careerId || save?.profile?.careerId || null;
  const track = careerTrack(careerId);
  const sideDay = stored.sideDay && typeof stored.sideDay === 'object' ? { ...stored.sideDay } : {};
  return {
    careerId,
    xp: Math.max(0, Number(stored.xp) || 0),
    gigs: Math.max(0, Number(stored.gigs) || 0),
    lastWorkDay: stored.lastWorkDay ?? null,
    // The title banked at the last day of work, so a rank released by a story
    // flag is still announced (and paid) on the next day rather than silently.
    storedRankIndex: Number.isInteger(stored.rankIndex) ? stored.rankIndex : null,
    sideDay,
    history: Array.isArray(stored.history) ? stored.history.slice(-12) : [],
    track,
    label: careerLabel(careerId),
  };
}

/**
 * Every other career the player has worked, keyed by id. The career being
 * played right now lives in `world.career`; this bank holds the ones waiting.
 */
export function readCareerBank(save) {
  const raw = save?.world?.careers;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  Object.entries(raw).forEach(([id, block]) => {
    if (!block || typeof block !== 'object' || !careerTrack(id)) return;
    out[id] = { ...block, careerId: id };
  });
  return out;
}

/** One career block in the shape `world.career` stores, with nothing lost. */
function careerBlock(careerId, stored = {}) {
  const map = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {});
  return {
    // Additive, career-specific state must survive switching even if an older
    // build has not rendered these fields yet.
    ...stored,
    careerId,
    xp: Math.max(0, Number(stored.xp) || 0),
    gigs: Math.max(0, Number(stored.gigs) || 0),
    rankIndex: Number.isInteger(stored.rankIndex) ? stored.rankIndex : null,
    lastWorkDay: stored.lastWorkDay ?? null,
    sideDay: map(stored.sideDay),
    completedGigs: map(stored.completedGigs),
    lastGigDay: map(stored.lastGigDay),
    milestones: Array.isArray(stored.milestones) ? stored.milestones.slice() : [],
    unlocks: Array.isArray(stored.unlocks) ? stored.unlocks.slice() : [],
    attempts: Number(stored.attempts) || 0,
    failures: Number(stored.failures) || 0,
    lastOutcome: stored.lastOutcome || null,
    history: Array.isArray(stored.history) ? stored.history.slice() : [],
  };
}

/**
 * The seven tracks as the phone lists them: the one being worked, plus the
 * ones banked or never started. Lifetime progress — cash, reputation, global
 * XP, bookings, contacts, relationships — is not a career field, so a switch
 * cannot touch it.
 */
export function careerRoster(save) {
  const active = readCareer(save);
  const bank = readCareerBank(save);
  const flags = readFlags(save);
  return CAREER_TRACKS.map((track) => {
    const isActive = track.id === active.careerId;
    const stored = isActive ? save?.world?.career || {} : bank[track.id] || {};
    const xp = isActive ? active.xp : Math.max(0, Number(stored.xp) || 0);
    const { index, rank, next, percent } = rankFor(track, xp, flags);
    return {
      id: track.id,
      label: careerLabel(track.id),
      detail: track.detail,
      work: track.work,
      venue: venueById(track.homeVenueId) || null,
      active: isActive,
      started: isActive || !!bank[track.id],
      xp,
      gigs: isActive ? active.gigs : Math.max(0, Number(stored.gigs) || 0),
      rank,
      rankIndex: index,
      nextRank: next,
      percent,
    };
  });
}

/**
 * Change careers the way a player would: from the phone, not a QA reset.
 *
 * The career being left is banked with its own XP, rank, gigs and loop state,
 * so coming back to it later resumes where it stopped. Cash, reputation, global
 * XP, bookings, contacts and relationships live on the profile and the world,
 * and stay exactly as they were.
 */
export function careerSwitchReason({ missionActive = false, venueActivity = false } = {}) {
  if (missionActive) return 'Finish the active mission before changing your primary career.';
  if (venueActivity) return 'Finish the active venue activity before changing your primary career.';
  return null;
}

export function switchCareer(save, careerId, { at = Date.now(), ...context } = {}) {
  const blocked=careerSwitchReason(context);
  if(blocked)return {ok:false,reason:blocked};
  if(!save?.profile)return {ok:false,reason:'Load a career first.'};
  const track = careerTrack(careerId);
  if (!track) return { ok: false, reason: 'That is not a career in this city.' };
  const active = readCareer(save);
  if (active.careerId === careerId) return { ok: false, reason: `You already work the ${active.label} track.` };
  const bank = readCareerBank(save);
  if (active.careerId) bank[active.careerId] = careerBlock(active.careerId, save?.world?.career || {});
  const incoming = careerBlock(careerId, bank[careerId] || {});
  delete bank[careerId];
  // Preserve the incoming track's real work history. The daily shift cap
  // checks both the active track and the bank; a switch is not a work event.
  return {
    ok: true,
    save: {
      ...save,
      profile: { ...save.profile, careerId, careerLabel: careerLabel(careerId) },
      world: { ...(save.world || {}), career: incoming, careers: bank },
      modified: at,
    },
    careerId,
    label: careerLabel(careerId),
    venueId: track.homeVenueId,
    from: active.careerId,
    fromLabel: active.label,
  };
}

/** The leverage a career currently holds from the story. */
export function careerLeverage(careerId, flags = {}) {
  return CAREER_LEVERAGE.filter((entry) => entry.careers.includes(careerId) && !!flags?.[entry.flag]);
}

export function requirementMet(requires, flags = {}) {
  if (!requires) return true;
  return (requires.flags || []).some((flag) => !!flags?.[flag]);
}

/**
 * Where the player stands on the ladder. A rank gated behind a decision you did
 * not make stops the climb there — XP keeps counting, the title does not move
 * until the flag is earned. `blocked` names the gate in the way.
 */
export function rankFor(track, xp, flags = {}) {
  if (!track) return { index: 0, rank: null, next: null, percent: 0, blocked: null };
  const value = Math.max(0, Number(xp) || 0);
  let index = 0;
  let blocked = null;
  for (let i = 0; i < track.ranks.length; i += 1) {
    const rank = track.ranks[i];
    if (value < rank.xp) break;
    if (!requirementMet(rank.requires, flags)) {
      blocked = { rank, requires: rank.requires };
      break;
    }
    index = i;
  }
  const rank = track.ranks[index];
  const next = track.ranks[index + 1] || null;
  const span = next ? next.xp - rank.xp : 0;
  const percent = next ? Math.min(100, Math.round(((value - rank.xp) / Math.max(1, span)) * 100)) : 100;
  return { index, rank, next, percent, blocked };
}

/**
 * What the player's own career offers right now. `available` is false when the
 * venue is shut, the day's work is done, or the career is not one of the seven.
 */
export function careerWork(save, { hour, day } = {}) {
  const career = readCareer(save);
  const flags = readFlags(save);
  const track = career.track;
  if (!track) return { ...career, venue: null, available: false, reason: 'No career track', leverage: [] };
  const venue = venueById(track.homeVenueId);
  const open = venue ? isVenueOpen(venue, hour ?? save?.world?.hour ?? 23) : false;
  const today = day ?? save?.world?.day ?? 1;
  const workedToday = career.lastWorkDay === today ||
    Object.values(readCareerBank(save)).some(track => track.lastWorkDay === today);
  const { index, rank, next, percent, blocked } = rankFor(track, career.xp, flags);
  const leverage = careerLeverage(career.careerId, flags);
  const payBonus = leverage.reduce((sum, entry) => sum + (entry.pay || 0), 0);
  const xpBonus = leverage.reduce((sum, entry) => sum + (entry.xp || 0), 0);
  const reason = !open
    ? venue?.schedule
      ? `Closed · doors ${String(venue.schedule.open).padStart(2, '0')}:00`
      : 'Closed'
    : workedToday
      ? 'Done for today'
      : '';
  return {
    ...career,
    venue,
    rank,
    rankIndex: index,
    nextRank: next,
    percent,
    blocked,
    leverage,
    payBonus,
    xpBonus,
    pay: Math.max(0, Math.round(track.basePay * (rank?.pay || 1) * (1 + payBonus))),
    available: !!venue && open && !workedToday,
    open,
    workedToday,
    reason,
  };
}

/**
 * Flag-unlocked work at a second room. Returns every offer this career has,
 * each with the venue and whether it still pays today.
 */
export function sideWork(save, { venueId, hour, day } = {}) {
  const career = readCareer(save);
  const flags = readFlags(save);
  const today = day ?? save?.world?.day ?? 1;
  if (!career.careerId) return [];
  return CAREER_SIDE_WORK.filter(
    (entry) =>
      entry.careers.includes(career.careerId) &&
      !!flags[entry.flag] &&
      (!venueId || entry.venueId === venueId),
  ).map((entry) => {
    const venue = venueById(entry.venueId);
    const open = venue ? isVenueOpen(venue, hour ?? save?.world?.hour ?? 23) : false;
    const workedToday = career.sideDay[entry.id] === today;
    return {
      ...entry,
      venue,
      open,
      workedToday,
      available: !!venue && open && !workedToday,
      reason: !open ? 'Closed' : workedToday ? 'Done for today' : '',
    };
  });
}

/**
 * Award career XP from a story decision. This is deliberately the same career
 * block, ranks and flags as venue work; it does not create a second ladder or
 * a second reward path. Returns an unchanged save when no career is assigned.
 */
export function awardCareerXp(save, amount, { at = Date.now() } = {}) {
  const career = readCareer(save);
  if (!career.careerId || !career.track) return save;
  const gained = Math.max(0, Number(amount) || 0);
  if (!gained) return save;
  const xp = career.xp + gained;
  const flags = readFlags(save);
  const rank = rankFor(career.track, xp, flags);
  const history = [
    ...(Array.isArray(save?.world?.career?.history) ? save.world.career.history : []),
    { kind: 'story', xp: gained, rank: rank.rank?.name || '', at },
  ].slice(-12);
  return applyCareerRewards(save, {
    career: {
      ...(save?.world?.career || {}),
      careerId: career.careerId,
      xp,
      rankIndex: rank.index,
      history,
    },
    at,
  });
}

/**
 * Merge career rewards into the save once. Both the daily work path and the
 * three-gig career loops use this so cash, reputation, global XP and the level
 * display cannot drift apart.
 */
export function applyCareerRewards(save, { cash = 0, reputation = 0, xp = 0, career, at = Date.now() }) {
  const nextXp = Math.max(0, (save.profile?.xp || 0) + (Number(xp) || 0));
  return {
    ...save,
    profile: {
      ...save.profile,
      cash: Math.max(0, (save.profile?.cash || 0) + (Number(cash) || 0)),
      reputation: Math.max(0, (save.profile?.reputation || 0) + (Number(reputation) || 0)),
      xp: nextXp,
    },
    progress: { ...save.progress, level: levelForXp(nextXp).level, xp: nextXp },
    // A reward that does not mention the career must not erase it: the block
    // (XP, history, rank) survives unless the caller replaces it outright.
    world: { ...(save.world || {}), career: career ?? save.world?.career },
    modified: at,
  };
}

/**
 * Credit one day of career work: pay, career XP, reputation, rank and history.
 * Home-venue days and flag-unlocked side work both settle here, so the two
 * paths cannot drift apart in what they pay or remember.
 */
function settleWork(save, career, { xp, pay, rankRep, history, sideDay, lastWorkDay, night, at }) {
  const flags = readFlags(save);
  const { index, rank } = rankFor(career.track, xp, flags);
  const before = career.storedRankIndex ?? rankFor(career.track, career.xp, flags).index;
  const tierUp = index > before;
  const reputation = tierUp ? 4 : rankRep;
  const careerXp = xp - career.xp;
  const nextCareer = {
    // Daily work updates the same rank ledger. Do not drop one-off gig
    // receipts, already claimed milestones or future track data on payday.
    ...(save?.world?.career || {}),
    careerId: career.careerId,
    xp,
    rankIndex: index,
    gigs: career.gigs + 1,
    lastWorkDay: lastWorkDay ?? career.lastWorkDay,
    sideDay: sideDay || career.sideDay,
    history: [...career.history, { ...history, rank: rank?.name || '', careerXp }].slice(-12),
  };
  const paid = applyCareerRewards(save, {
    cash: pay,
    reputation,
    xp: Math.round(careerXp / 2),
    career: nextCareer,
    at,
  });
  // Working a room is a night the host can point at, exactly like a booking:
  // the room remembers the shift, and two nights of work are what turn a
  // stranger into a name the host trusts.
  const hostId = hostIdForVenue(history.venueId);
  return {
    save: hostId
      ? recordBookingPlayed(paid, { npcId: hostId, venueId: history.venueId, night, at })
      : paid,
    cash: pay,
    reputation,
    xp: Math.round(careerXp / 2),
    careerXp,
    tierUp,
    rank: rank?.name || '',
  };
}

/**
 * Persist the career block and pay one day of work.
 * Returns null when the work is not allowed, so a bad call cannot pay out.
 */
export function applyCareerWork(save, { venueId, hour, day, night, at = Date.now() } = {}) {
  const state = careerWork(save, { hour, day });
  if (!state.available || !state.track || !state.venue) return null;
  // The work only pays where it happens: a caller standing in another room
  // cannot bank the career's pay from across the city.
  if (venueId && venueId !== state.venue.id) return null;
  const gained = 12 + state.rankIndex * 6 + (state.xpBonus || 0);
  const result = settleWork(save, state, {
    xp: state.xp + gained,
    pay: state.pay,
    rankRep: 2,
    lastWorkDay: day ?? save?.world?.day ?? 1,
    night,
    history: { at, venueId: state.venue.id, pay: state.pay, flags: state.leverage.map((entry) => entry.flag) },
    at,
  });
  return {
    ...result,
    line: result.tierUp
      ? `${state.track.work}: paid, and you move up to ${result.rank}.`
      : `${state.track.work}: paid. Career +${gained} XP.`,
  };
}

/**
 * Pay one day of flag-unlocked work at its own venue. Like career work it pays
 * once per day and only where it happens, so a flag cannot be farmed from home.
 */
export function applySideWork(save, { sideId, venueId, hour, day, night, at = Date.now() } = {}) {
  const offer = SIDE_BY_ID.get(sideId);
  if (!offer) return null;
  const state = sideWork(save, { venueId: offer.venueId, hour, day }).find((entry) => entry.id === sideId);
  if (!state?.available) return null;
  if (venueId && venueId !== state.venue.id) return null;
  const career = readCareer(save);
  const today = day ?? save?.world?.day ?? 1;
  const result = settleWork(save, career, {
    xp: career.xp + offer.xp,
    pay: offer.pay,
    rankRep: 1,
    sideDay: { ...career.sideDay, [offer.id]: today },
    night,
    history: { at, venueId: state.venue.id, pay: offer.pay, sideId: offer.id, flags: [offer.flag] },
    at,
  });
  return {
    ...result,
    line: result.tierUp
      ? `${offer.work}: paid, and you move up to ${result.rank}.`
      : `${offer.work}: paid. Career +${offer.xp} XP.`,
  };
}

/**
 * The single career surface the phone renders: label, track, today's work and
 * any work a decision unlocked in a second room.
 */
export function careerCard(save, { hour, day } = {}) {
  const work = careerWork(save, { hour, day });
  return { label: work.label, track: work.track, work, side: sideWork(save, { hour, day }) };
}
