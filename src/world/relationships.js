/**
 * TGG World — industry relationships.
 *
 * Hosts remember the rooms they put you in. This is not a second reputation
 * ladder: nothing here pays, ranks or unlocks on its own. It records who booked
 * you, what happened, and turns that into a standing the booking board, the
 * opportunity board and the venue hosts can read. The existing reputation,
 * career XP and story flags stay the only progression currencies.
 *
 * One record per host lives in `world.relationships`: shows, misses and the
 * night they last saw you. Everything else on this page — the level, the next
 * unlock, the contact history and the greeting — is derived from that record
 * plus the opportunity, booking and phone history the save already keeps.
 */

/** The people who can open a room, and how they are addressed. */
export const INDUSTRY_HOSTS = {
  'ivy-sloane': { name: 'Ivy Sloane', venueId: 'the-crown', room: 'the main room' },
  'nia-bellamy': { name: 'Nia Bellamy', venueId: 'neon-room', room: 'the late room' },
  'rome-castellanos': { name: 'Rome Castellanos', venueId: 'the-vault', room: 'the members room' },
  'harlan-voss': { name: 'Harlan Voss', venueId: 'the-crown', room: 'the label room' },
  'maya-osei': { name: 'Maya Osei', venueId: 'studio-808', room: 'the live room' },
  'skye-adeyemi': { name: 'Skye Adeyemi', venueId: 'the-current', room: 'the studio floor' },
  'marisol-vega': { name: 'Marisol Vega', venueId: 'vega-casting', room: 'the casting room' },
};

/**
 * The levels a host moves through as their memory of you grows. `trust` is the
 * score: every played night adds one, every missed commitment takes one away.
 */
export const RELATIONSHIP_LEVELS = [
  { at: 0, label: 'New name', unlock: 'First post from this host' },
  { at: 1, label: 'Known', unlock: 'Repeat posts from this host' },
  { at: 2, label: 'Trusted', unlock: 'Bigger rooms · +10% job pay' },
  { at: 4, label: 'Family', unlock: 'Encore offers · +20% job pay' },
];

const STANDINGS = RELATIONSHIP_LEVELS;

/** What a host says when you walk into their room, per level of standing. */
const HOST_VOICE = {
  'nia-bellamy': {
    venueIds: ['neon-room', 'meridian-festival'],
    newName: 'Door list is open under your name. Do not make me come find you.',
    known: 'You played here once and the back bar stayed. The booth is warm.',
    trusted: 'I know what you do in this room. That is why it is yours again.',
    family: 'The room is yours before the doors. Just leave the last track for the floor.',
    cold: 'The last set did not happen. I am still holding the door for you anyway.',
  },
  'rome-castellanos': {
    venueIds: ['the-vault'],
    newName: 'Members room is through the second door. Numbers first, names after.',
    known: 'You closed once and the booths stayed quiet. I remember the quiet.',
    trusted: 'I do not check the door list when you are on it. That is the whole compliment.',
    family: 'The close is yours until you give it back. Do not make me regret the keys.',
    cold: 'The booth was paid for and empty. I do not book ghosts twice without a reason.',
  },
  'ivy-sloane': {
    venueIds: ['the-crown'],
    newName: 'Main room is dark until the house opens. Walk it, learn where the sightlines are.',
    known: 'You held the room once. I wrote your name on the next board before the lights came up.',
    trusted: 'I put you in front of a full house because the room answered. It still does.',
    family: 'The headline is yours. I will keep the balcony for the people who came to see you.',
    cold: 'The room was yours and the floor emptied. I do not hand the same night back twice.',
  },
  'maya-osei': {
    venueIds: ['studio-808'],
    newName: 'Room is booked by the hour. You are not on the clock yet.',
    known: 'You delivered last time. The console is warm and the coffee is worse.',
    trusted: 'I do not check the gain when you are in the booth now. That is a sentence I do not say.',
    family: 'The room is yours. Just leave the desk the way you found it and the tape labelled.',
    cold: 'The beat pack never landed. I am still waiting on that one, and I remember the date.',
  },
  'skye-adeyemi': {
    venueIds: ['the-current'],
    newName: 'Segment is nine minutes. Talk like a person and we will both survive it.',
    known: 'You said something true on air last time. The phones did not stop.',
    trusted: 'I book you before I book the news now. Do not make that a mistake.',
    family: 'The midnight slot is yours. Say whatever you need to say and I will keep the mic open.',
    cold: 'You were booked and the mic stayed cold. I filled nine minutes with traffic.',
  },
  'marisol-vega': {
    venueIds: ['vega-casting'],
    newName: 'Casting Thursday. Do not wear the van clothes.',
    known: 'You showed up and read it straight. That is rarer than talent in this town.',
    trusted: 'I put you in the room before the shortlist exists. You have earned the early call.',
    family: 'The hall is yours when you need it. You are one of the names I answer at night.',
    cold: 'You said you would be there and the chair stayed empty. I remember who shows up.',
  },
};

function normalizeEntry(raw) {
  return {
    shows: Math.max(0, Number(raw?.shows) || 0),
    misses: Math.max(0, Number(raw?.misses) || 0),
    lastNight: Number(raw?.lastNight) || 0,
    lastAt: Number(raw?.lastAt) || 0,
    lastVenueId: raw?.lastVenueId || null,
  };
}

export function readRelationships(save) {
  const raw = save?.world?.relationships;
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  Object.entries(raw).forEach(([id, entry]) => {
    if (entry && typeof entry === 'object') out[id] = normalizeEntry(entry);
  });
  return out;
}

/** One host's memory, with the standing and the next unlock that memory earns. */
export function relationshipFor(save, npcId) {
  if (!npcId) {
    return {
      npcId: null,
      name: 'Booking desk',
      shows: 0,
      misses: 0,
      trust: 0,
      standing: 'New name',
      levelIndex: 0,
      score: 0,
      percent: 0,
      next: { ...RELATIONSHIP_LEVELS[1], remaining: 1 },
    };
  }
  const entry = readRelationships(save)[npcId] || normalizeEntry(null);
  const trust = Math.max(0, entry.shows - entry.misses);
  let levelIndex = 0;
  STANDINGS.forEach((step, index) => {
    if (trust >= step.at) levelIndex = index;
  });
  const level = STANDINGS[levelIndex];
  const next = STANDINGS[levelIndex + 1] || null;
  const span = next ? next.at - level.at : 1;
  const percent = next ? Math.max(0, Math.min(100, Math.round(((trust - level.at) / span) * 100))) : 100;
  return {
    npcId,
    name: INDUSTRY_HOSTS[npcId]?.name || 'Booking desk',
    ...entry,
    trust,
    score: trust,
    standing: level.label,
    level: level.label,
    levelIndex,
    percent,
    next: next ? { ...next, remaining: Math.max(0, next.at - trust) } : null,
  };
}

function writeEntry(save, npcId, entry, at) {
  if (!npcId) return save;
  return {
    ...save,
    world: {
      ...(save.world || {}),
      relationships: {
        ...(save.world?.relationships || {}),
        [npcId]: { ...entry, lastAt: at },
      },
    },
    modified: at,
  };
}

/** A played booking is a night the host can point at later. */
export function recordBookingPlayed(save, { npcId, venueId, night, at = Date.now() } = {}) {
  if (!npcId) return save;
  const entry = relationshipFor(save, npcId);
  return writeEntry(
    save,
    npcId,
    { shows: entry.shows + 1, misses: entry.misses, lastNight: night || 0, lastVenueId: venueId || null },
    at,
  );
}

/** A missed commitment is remembered too, and costs standing. */
export function recordBookingMissed(save, { npcId, venueId, night, at = Date.now() } = {}) {
  if (!npcId) return save;
  const entry = relationshipFor(save, npcId);
  return writeEntry(
    save,
    npcId,
    { shows: entry.shows, misses: entry.misses + 1, lastNight: night || 0, lastVenueId: venueId || null },
    at,
  );
}

/**
 * Everything one host remembers, drawn from the history the save already
 * keeps: opportunities worked or dropped, booking nights played or missed, and
 * the messages and calls in the phone. Read-only; nothing is duplicated here.
 */
export function relationshipRecord(save, npcId) {
  const relationship = relationshipFor(save, npcId);
  if (!npcId) {
    return {
      ...relationship,
      counts: { played: 0, missed: 0, passed: 0, due: 0, conversations: 0, calls: 0 },
      events: [],
      greeting: null,
    };
  }

  const events = [];
  const opportunities = save?.world?.opportunities;
  const opportunityEntries = [
    ...(Array.isArray(opportunities?.history) ? opportunities.history : []),
    ...(Array.isArray(opportunities?.offers) ? opportunities.offers : []),
  ];
  const seen = new Set();
  opportunityEntries.forEach((entry) => {
    if (!entry || entry.hostId !== npcId || seen.has(entry.id)) return;
    seen.add(entry.id);
    const kind =
      entry.status === 'completed'
        ? 'played'
        : entry.status === 'missed'
          ? 'missed'
          : entry.status === 'accepted'
            ? 'due'
            : entry.status === 'declined'
              ? 'passed'
              : null;
    if (!kind) return;
    events.push({
      id: `opportunity-${entry.id}`,
      kind,
      source: 'Opportunity',
      title: entry.title,
      venueId: entry.venueId,
      venueName: entry.venueName || INDUSTRY_HOSTS[npcId]?.room || '',
      night: entry.night || entry.day || 0,
      pay: entry.pay || 0,
      at: entry.completedAt || entry.closedAt || entry.acceptedAt || entry.postedAt || 0,
    });
  });

  const bookings = save?.world?.bookings;
  const bookingEntries = [...(Array.isArray(bookings?.history) ? bookings.history : []), ...(Array.isArray(bookings?.offers) ? bookings.offers : [])];
  const seenBookings = new Set();
  bookingEntries.forEach((entry) => {
    if (!entry || entry.npcId !== npcId || seenBookings.has(entry.id)) return;
    seenBookings.add(entry.id);
    const kind =
      entry.status === 'completed'
        ? 'played'
        : entry.status === 'failed'
          ? 'missed'
          : entry.status === 'accepted'
            ? 'due'
            : entry.status === 'declined' || entry.status === 'expired'
              ? 'passed'
              : null;
    if (!kind) return;
    events.push({
      id: `booking-${entry.id}`,
      kind,
      source: 'Booking',
      title: entry.title,
      venueId: entry.venueId,
      venueName: entry.venueName || INDUSTRY_HOSTS[npcId]?.room || '',
      night: entry.day || 0,
      pay: Number(String(entry.report?.changes?.find((change) => change.label === 'Cash')?.value || '').replace(/[^0-9]/g, '')) || 0,
      at: entry.completedAt || entry.closedAt || entry.acceptedAt || entry.createdAt || 0,
    });
  });

  const thread = save?.world?.phone?.threads?.find((entry) => entry.contactId === npcId);
  const conversations = (thread?.messages || []).filter((message) => message.from === 'me').length;
  const calls = (save?.world?.phone?.calls || []).filter((call) => call.contactId === npcId).length;
  if (conversations > 0) {
    const last = thread.messages.at(-1);
    events.push({
      id: `thread-${npcId}`,
      kind: 'talked',
      source: 'Phone',
      title: `${conversations} message${conversations === 1 ? '' : 's'} sent`,
      night: 0,
      at: last?.at || 0,
    });
  }
  if (calls > 0) {
    events.push({
      id: `calls-${npcId}`,
      kind: 'talked',
      source: 'Phone',
      title: `${calls} call${calls === 1 ? '' : 's'} logged`,
      night: 0,
      at: save?.world?.phone?.calls?.filter((call) => call.contactId === npcId).at(-1)?.at || 0,
    });
  }

  events.sort((a, b) => (b.at || 0) - (a.at || 0));
  const counts = {
    // The record is the score; the history is the timeline. A save written
    // before an entry was logged can carry one without the other, so report
    // the larger of the two rather than under-counting a host's memory.
    played: Math.max(relationship.shows, events.filter((event) => event.kind === 'played').length),
    missed: Math.max(relationship.misses, events.filter((event) => event.kind === 'missed').length),
    passed: events.filter((event) => event.kind === 'passed').length,
    due: events.filter((event) => event.kind === 'due').length,
    conversations,
    calls,
  };

  return {
    ...relationship,
    counts,
    events: events.slice(0, 6),
    greeting: hostGreeting(save, { hostId: npcId }),
  };
}

/** Short line for the booking board. */
export function relationshipLine(relationship) {
  if (!relationship) return null;
  if (relationship.shows === 0 && relationship.misses === 0) return `${relationship.name} · first offer`;
  const nights = relationship.shows + relationship.misses;
  return `${relationship.name} · ${relationship.standing} · ${nights} night${nights === 1 ? '' : 's'}`;
}

/**
 * The host's memory of one night, for the venue greeting. A host who has booked
 * you before says so; a host who has not is still reading your name off a board.
 */
export function arrivalMemory(relationship) {
  if (!relationship || relationship.shows === 0) return null;
  if (relationship.misses > 0 && relationship.misses >= relationship.shows) {
    return 'Last time the room did not fill. I put you back on anyway.';
  }
  if (relationship.trust >= 4) return 'Fourth time in this room. I do not need to check the door for you.';
  if (relationship.trust >= 2) return 'I know what you do in this room. That is why it is yours again.';
  return 'You played here once and the room stayed. I remember.';
}

/** Which host holds the door at a venue, when no NPC is given. */
export function hostIdForVenue(venueId) {
  if (!venueId) return null;
  const entry = Object.entries(HOST_VOICE).find(([, voice]) => voice.venueIds.includes(venueId));
  return entry ? entry[0] : null;
}

/**
 * The greeting a host gives when the player walks in. The level of standing
 * decides the line: a new name gets the door list, a trusted name gets the room
 * they remember, and a host whose last booking was missed says so.
 */
export function hostGreeting(save, { hostId = null, venueId = null } = {}) {
  const id = hostId && HOST_VOICE[hostId] ? hostId : hostIdForVenue(venueId);
  if (!id) return null;
  const voice = HOST_VOICE[id];
  const relationship = relationshipFor(save, id);
  const cold = relationship.misses > 0 && relationship.misses > relationship.shows;
  const key = cold
    ? 'cold'
    : relationship.trust >= 4
      ? 'family'
      : relationship.trust >= 2
        ? 'trusted'
        : relationship.trust >= 1
          ? 'known'
          : 'newName';
  return {
    hostId: id,
    name: relationship.name,
    standing: relationship.standing,
    trust: relationship.trust,
    key,
    recognised: relationship.trust > 0 || relationship.misses > 0,
    line: voice[key] || voice.newName,
  };
}
