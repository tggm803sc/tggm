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
import { newestReleased, readMusic } from './releases.js';
import { emptyVenueState, isVenueOpen, readVenueState, venueById } from './venues.js';

export const CROWN_CAPACITY = 1800;
export const CROWN_SET_SECONDS = 16;
/** A Crown set is three songs at most: enough to show range, short enough to hold. */
export const CROWN_SETLIST_MAX = 3;
export const CROWN_COLD_ROOM = 'crown-cold-room';
export const CROWN_RETURN_OFFER = 'crown-return-offer';
export const CROWN_GUARANTEE = 250;
const CROWN_CUE_SECONDS = 1.7;
export const CROWN_CUES = [
  { at: 3.1, label: 'First drop' },
  { at: 7.4, label: 'Middle run' },
  { at: 11.7, label: 'Last chorus' },
];

const CROWN_FORMATS = {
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
  },
  {
    id: 'list',
    label: 'Lean on the guest list',
    fill: 0.8,
    energy: 68,
    reputation: 3,
    quality: 1.12,
  },
  {
    id: 'cap',
    label: 'Cap the room at 900',
    fill: 0.62,
    limit: 900,
    energy: 82,
    reputation: 1,
    quality: 1.28,
  },
];

const DOORS_BY_ID = new Map(CROWN_DOOR_OPTIONS.map((option) => [option.id, option]));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * What a player can actually put on the Crown stage: masters already released
 * through Northside or independently. Unreleased work has no public life yet.
 */
export function crownSetlistOptions(save) {
  const newest = newestReleased(save);
  return readMusic(save)
    .tracks.filter((track) => track.status === 'released')
    .map((track) => ({
      id: track.id,
      title: track.title,
      percent: Math.max(0, Number(track.percent) || 0),
      audience: Math.max(0, Number(track.audience) || 0),
      gradeLabel: track.gradeLabel || 'Mastered',
      channel: track.release?.channel || null,
      newest: !!newest && newest.id === track.id,
    }));
}

/** Validate a chosen setlist against the released catalogue. */
export function crownSetlistCheck(save, trackIds = []) {
  const ids = [...new Set((Array.isArray(trackIds) ? trackIds : []).map(String))];
  if (!ids.length) return { ok: false, reason: 'Pick at least one released master for the set.' };
  if (ids.length > CROWN_SETLIST_MAX) {
    return { ok: false, reason: `A Crown set is ${CROWN_SETLIST_MAX} songs. Trim it.` };
  }
  const options = new Map(crownSetlistOptions(save).map((track) => [track.id, track]));
  const tracks = [];
  for (const id of ids) {
    const track = options.get(id);
    if (!track) return { ok: false, reason: 'Only released masters can be played at The Crown.' };
    tracks.push(track);
  }
  return { ok: true, tracks };
}

/**
 * Lay a setlist over the room's sixteen seconds. Each song gets one cue near
 * its own drop, so three songs are three moments, not one mash.
 */
export function crownPerformanceTimeline(tracks = []) {
  const list = Array.isArray(tracks) ? tracks.slice(0, CROWN_SETLIST_MAX) : [];
  const count = Math.max(1, list.length);
  const each = CROWN_SET_SECONDS / count;
  const songs = list.map((track, index) => ({
    ...track,
    index,
    start: index * each,
    end: (index + 1) * each,
    cue: index * each + each * 0.55,
    window: Math.min(1.1, Math.max(0.6, each * 0.3)),
  }));
  return { songs, seconds: CROWN_SET_SECONDS, each };
}

/** The cue the player can hit right now, or null between songs. */
export function crownCueAt(songs, seconds) {
  const list = Array.isArray(songs) ? songs : [];
  for (const song of list) {
    if (seconds >= song.cue - song.window && seconds <= song.cue + song.window) {
      return { song, songIndex: song.index, offset: seconds - song.cue, accuracy: 1 - Math.abs(seconds - song.cue) / song.window };
    }
  }
  return null;
}

/** Which song is under the playhead. */
export function crownSongAt(songs, seconds) {
  const list = Array.isArray(songs) ? songs : [];
  return list.find((song) => seconds >= song.start && seconds < song.end) || null;
}

/** Scoring is shared with the Live Circuit so every room speaks the same numbers. */
export function crownSetQuality(show, songs) {
  return setlistQuality(show, songs);
}

export function crownCrowdRating(quality, momentum) {
  return crowdRating(quality, momentum);
}

function crowdRating(quality, momentum) {
  if (quality >= 78 && momentum >= 70) return 'electric';
  if (quality >= 60) return 'loud';
  if (quality >= 42) return 'warm';
  return 'polite';
}

const CROWD_LINES = {
  electric: 'The floor is a single body. The last chorus comes back at you louder than the monitors.',
  loud: 'The room takes the hook and keeps it after the bar ends.',
  warm: 'The crowd stays with the set. Polite at the top, singing by the last song.',
  polite: 'The room listens. The bar is busier than the front row.',
};

/**
 * A setlist show is scored from the players' timing, the masters' own quality,
 * the audience those records already reached, and the room's momentum. A strong
 * record cannot save a missed set, and a sharp set cannot invent an audience.
 */
function setlistQuality(show, songs) {
  const list = Array.isArray(songs) ? songs : [];
  const averagePercent = list.reduce((sum, song) => sum + (Number(song.percent) || 0), 0) / Math.max(1, list.length);
  const reach = Math.min(100, Math.sqrt(list.reduce((sum, song) => sum + (Number(song.audience) || 0), 0)) * 2.2);
  const accuracy = clamp(Number(show.accuracy) || 0, 0, 1);
  const momentum = clamp(Number(show.energy) || 0, 0, 100);
  return clamp(Math.round(momentum * 0.4 + averagePercent * 0.28 + accuracy * 22 + reach * 0.1), 0, 100);
}

function crownShowFormat(careerId) {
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
    return { status: 'invalid-day' };
  }
  if (hour != null && !isVenueOpen(venue, hour)) {
    return { status: 'closed', day: dayValue };
  }
  const state = readVenueState(save, 'the-crown');
  if (state.lastShowDay === dayValue || state.lastActivityDay === dayValue) {
    return { status: 'locked', day: dayValue };
  }
  const career = readCareer(save);
  const flags = readFlags(save);
  const rank = rankFor(career.track, career.xp, flags);
  const reputation = Math.max(0, Number(save?.profile?.reputation) || 0);
  const careerXp = Math.max(0, Number(career.xp) || 0);
  // A cold room follows a weak night until a real one clears it: the same room,
  // fewer people through the door, not a ban.
  const coldRoom = !!flags[CROWN_COLD_ROOM];
  const followUp = !!flags[CROWN_RETURN_OFFER];
  const demand = clamp(
    Math.round(
      380 +
        reputation * 42 +
        careerXp * 1.1 +
        (rank.index || 0) * 160 +
        (flags['crown-signed'] ? 240 : 0) +
        (flags['crown-headliner'] ? 320 : 0) -
        (coldRoom ? 220 : 0),
    ),
    280,
    CROWN_CAPACITY,
  );
  const format = crownShowFormat(career.track?.id || null);
  return {
    status: 'ready',
    day: dayValue,
    format,
    careerId: career.track?.id || null,
    rank: rank.rank?.name || 'Open mic',
    demand,
    capacity: CROWN_CAPACITY,
    price: format.price,
    coldRoom,
    followUp,
    guarantee: followUp ? CROWN_GUARANTEE : 0,
    setlist: crownSetlistOptions(save),
  };
}

function crownDoorStrategy(id) {
  return DOORS_BY_ID.get(id) || CROWN_DOOR_OPTIONS[0];
}

/**
 * The doors decision turns demand into a real ticket count. A cap sells fewer
 * tickets but buys a better room; the full house pays more but starts colder.
 */
export function crownShowDoors(plan, strategyId = 'open') {
  const strategy = crownDoorStrategy(strategyId);
  // A cold room is felt at the door even when the list says sold out.
  const cold = plan.coldRoom ? 0.82 : 1;
  const sold = Math.min(plan.capacity, strategy.limit ?? plan.capacity, Math.round(plan.demand * strategy.fill * cold));
  const ticketRevenue = sold * plan.price;
  return {
    strategy,
    sold,
    capacity: plan.capacity,
    ticketRevenue,
    energy: strategy.energy,
  };
}

/** The legacy three-cue window under the playhead, or null between cues. */
function legacyCueIndex(seconds) {
  return CROWN_CUES.findIndex((cue) => seconds >= cue.at && seconds <= cue.at + CROWN_CUE_SECONDS);
}

export function crownCueWindow(seconds) {
  const index = legacyCueIndex(seconds);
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

  const songs = (Array.isArray(show.songs) ? show.songs : []).slice(0, CROWN_SETLIST_MAX);
  const hasSetlist = songs.length > 0;
  const cues = clamp(Number(show.cues) || 0, 0, hasSetlist ? songs.length : CROWN_CUES.length);
  const startEnergy = Number(show.doors.energy) || 0;
  const energy = clamp(Number(show.energy ?? startEnergy) + (encore ? 8 : 0), 0, 100);
  const quality = hasSetlist
    ? setlistQuality({ ...show, energy }, songs)
    : clamp(Math.round(energy + cues * 12 + (show.doors.strategy.quality - 1) * 32), 0, 100);
  const sold = Math.max(0, Number(show.doors.sold) || 0);
  const ticketRevenue = sold * plan.price;
  // The house takes the ticket money; the artist takes a fee, the bar and, on a
  // return night, the guarantee. A headline night is a milestone, not a fortune
  // or a follower printer — the room's scale has to match the rest of the city.
  const fee = Math.round(ticketRevenue * 0.03 + quality * 5);
  const bar = Math.round(sold * 0.5);
  const guarantee = plan.followUp && quality >= 55 ? CROWN_GUARANTEE : 0;
  const cash = fee + bar + guarantee;
  const reputation = 5 + Math.round(quality / 25) + (show.doors.strategy.reputation || 0) + (encore ? 2 : 0);
  const xp = 150 + quality * 2 + (encore ? 80 : 0) + songs.length * 25;
  const careerXp = plan.careerId ? 50 + Math.round(quality * 0.6) + (encore ? 30 : 0) : 0;
  const following = Math.round(sold * 0.03 + quality * 1.8 + songs.length * 4 + (encore ? 20 : 0));
  const rating = crowdRating(quality, energy);
  const crowd = {
    rating,
    label: rating[0].toUpperCase() + rating.slice(1),
    momentum: Math.round(energy),
    sold,
    capacity: plan.capacity,
    line: CROWD_LINES[rating],
  };
  const headliner =
    sold >= 1100 && quality >= 55 && (!hasSetlist || (Number(show.accuracy) || 0) >= 0.5) && !readFlags(save)['crown-headliner'];
  const close = hasSetlist
    ? crowd.line
    : encore && quality >= 55
      ? 'The encore lands. Ivy holds the house lights for eight more bars.'
      : quality >= 70
        ? plan.format.line
        : sold < 700
          ? 'The room is polite. The back bar is louder than the last chorus.'
          : 'The set holds. The room leaves singing the one they knew.';

  // One record per game day, written before any money moves. A reload or a
  // replayed call finds the record and settles nothing.
  const performanceId = `crown-show-${plan.day}`;
  const past = Array.isArray(save?.world?.performances?.records) ? save.world.performances.records : [];
  if (past.some((record) => record.id === performanceId)) return null;
  const setlistRecord = songs.map((song) => ({
    id: song.id,
    title: song.title,
    percent: Number(song.percent) || 0,
    audience: Number(song.audience) || 0,
  }));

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
      id: performanceId,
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
      setlist: setlistRecord,
      crowd,
    },
    lastOutcome: { venueId: 'the-crown', action: 'perform', at, line: close },
  };

  const career = readCareer(save);
  const flags = { ...readFlags(save) };
  if (headliner) flags['crown-headliner'] = true;
  // A weak night cools the room until a real one clears it; a strong night
  // earns the next invitation, and a return show spends the standing offer.
  if (quality < 42) flags[CROWN_COLD_ROOM] = true;
  else if (quality >= 60) delete flags[CROWN_COLD_ROOM];
  if (plan.followUp) delete flags[CROWN_RETURN_OFFER];
  if (quality >= 70) flags[CROWN_RETURN_OFFER] = true;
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
  const performance = {
    id: performanceId,
    venueId: 'the-crown',
    venue: 'THE CROWN',
    day: plan.day,
    at,
    format: plan.format.id,
    title: plan.format.title,
    setlist: setlistRecord,
    score: quality,
    crowd,
    earnings: cash,
    guarantee,
    ticketRevenue,
    followers: following,
    reputation,
    xp,
    careerXp,
    encore: !!encore,
    headliner,
  };

  next = {
    ...next,
    world: {
      ...(next.world || {}),
      venues: { ...(next.world?.venues || {}), 'the-crown': nextVenue },
      performances: {
        count: past.length + 1,
        records: [...past, performance].slice(-12),
      },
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
      id: performanceId,
      format: plan.format,
      sold,
      capacity: plan.capacity,
      cash,
      reputation,
      careerXp,
      following,
      quality,
      headliner,
      line: close,
      setlist: setlistRecord,
      crowd,
      guarantee,
      followUp: quality >= 70,
    },
  };
}
