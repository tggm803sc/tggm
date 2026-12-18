/**
 * TGG World — the promoters who put names on rooms.
 *
 * These are existing people, not a new cast: Nia runs the Neon Room midnight
 * slot, Rome owns The Vault, Keon fronts the festival bill, Ivy holds The Crown.
 * Each promoter has terms per tier, so the same room asks for a different set
 * and pays a different guarantee depending on how far the career has come.
 */

export const LIVE_PROMOTERS = {
  'neon-room': {
    id: 'nia-bellamy',
    name: 'Nia Bellamy',
    role: 'Midnight promoter · The Neon Room',
    venueId: 'neon-room',
    note: 'Books the room cold and pays on the door. Two songs is a set; one is a soundcheck.',
    tiers: [
      { guarantee: 180, minSongs: 2, maxSongs: 3, threshold: 38, line: 'Two released songs. The floor decides before 1am.' },
      { guarantee: 320, minSongs: 2, maxSongs: 3, threshold: 42, line: 'Two or three songs. The late crowd is already in.' },
      { guarantee: 520, minSongs: 3, maxSongs: 3, threshold: 50, line: 'Three songs, headline slot. Nia wants the full set.' },
    ],
  },
  'the-vault': {
    id: 'rome-castellanos',
    name: 'Rome Castellanos',
    role: 'Owner · The Vault',
    venueId: 'the-vault',
    note: 'Members room, no phones. The set is judged by people who have heard everything.',
    tiers: [
      { guarantee: 320, minSongs: 3, maxSongs: 3, threshold: 45, line: 'Three songs. No phones, no backing track.' },
      { guarantee: 520, minSongs: 3, maxSongs: 3, threshold: 50, line: 'Three songs, the corner booth is listening.' },
      { guarantee: 760, minSongs: 3, maxSongs: 3, threshold: 55, line: 'A full Vault set. Rome wants the room held.' },
    ],
  },
  'meridian-festival': {
    id: 'keon-mercer',
    name: 'Keon Mercer',
    role: 'Festival promoter · Meridian',
    venueId: 'meridian-festival',
    note: 'Daylight, four thousand people, twenty minutes. Two songs and no second chances.',
    tiers: [
      { guarantee: 900, minSongs: 2, maxSongs: 3, threshold: 50, line: 'Two songs on the second stage. The field is already moving.' },
      { guarantee: 1200, minSongs: 2, maxSongs: 3, threshold: 55, line: 'Two songs on the main stage. The north side is watching.' },
      { guarantee: 1800, minSongs: 3, maxSongs: 3, threshold: 60, line: 'Three songs, sunset slot. The field belongs to whoever holds it.' },
    ],
  },
  'the-crown': {
    id: 'ivy-sloane',
    name: 'Ivy Sloane',
    role: 'Venue director · The Crown',
    venueId: 'the-crown',
    note: 'The Crown runs its own doors and settlement. Ivy books the room, not a guarantee.',
    tiers: [{ guarantee: 0, minSongs: 1, maxSongs: 3, threshold: 0, line: 'Doors, set, encore, settlement at the room.' }],
  },
};

export function promoterFor(venueId) {
  return LIVE_PROMOTERS[venueId] || null;
}

export function promoterTerms(venueId, tier = 0) {
  const promoter = promoterFor(venueId);
  if (!promoter) return null;
  const index = Math.min(promoter.tiers.length - 1, Math.max(0, Math.floor(Number(tier) || 0)));
  return { promoter, ...promoter.tiers[index] };
}

/** The line a promoter writes when an offer goes out. */
export function promoterOfferLine(venueId, tier = 0) {
  const terms = promoterTerms(venueId, tier);
  return terms ? `${terms.promoter.name} · ${terms.line}` : '';
}
