/**
 * TGG World — industry relationships.
 *
 * Hosts remember the rooms they put you in. This is not a second reputation
 * ladder: nothing here pays, ranks or unlocks on its own. It records who booked
 * you, what happened, and turns that into a standing the booking board and the
 * venue hosts can read. The existing reputation, career XP and story flags stay
 * the only progression currencies.
 */

/** The people who can open a room, and how they are addressed. */
export const INDUSTRY_HOSTS = {
  'ivy-sloane': { name: 'Ivy Sloane', venueId: 'the-crown', room: 'the main room' },
  'nia-bellamy': { name: 'Nia Bellamy', venueId: 'neon-room', room: 'the late room' },
  'rome-castellanos': { name: 'Rome Castellanos', venueId: 'the-vault', room: 'the members room' },
  'harlan-voss': { name: 'Harlan Voss', venueId: 'the-crown', room: 'the label room' },
};

const STANDINGS = [
  { at: 0, label: 'New name' },
  { at: 1, label: 'Known' },
  { at: 2, label: 'Trusted' },
  { at: 4, label: 'Family' },
];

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

/** One host's memory, with the standing that memory earns. */
export function relationshipFor(save, npcId) {
  if (!npcId) return { npcId: null, name: 'Booking desk', shows: 0, misses: 0, trust: 0, standing: 'New name' };
  const entry = readRelationships(save)[npcId] || normalizeEntry(null);
  const trust = Math.max(0, entry.shows - entry.misses);
  const standing = [...STANDINGS].reverse().find((step) => trust >= step.at)?.label || 'New name';
  return {
    npcId,
    name: INDUSTRY_HOSTS[npcId]?.name || 'Booking desk',
    ...entry,
    trust,
    standing,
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
