/**
 * TGG World — enterable Midtown venues.
 *
 * Pure data plus the outcome rules for each venue activity. The interior
 * builder reads the geometry hints; the session reads the interaction points;
 * the save layer stores `world.venues[venueId]`, so walking out and back in
 * (or reloading) keeps what the player did.
 */

export const VENUE_STATE_DEFAULTS = {
  visits: 0,
  sets: 0,
  interviews: 0,
  auditions: 0,
  deals: 0,
  lastOutcome: null,
};

export const VENUES = [
  {
    id: 'neon-room',
    name: 'The Neon Room',
    kind: 'club',
    blurb: 'Live venue · 400 cap · the midnight slot',
    entrance: { x: 40, z: -32 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'set', x: 0, z: -3.6, radius: 2.8, prompt: 'run the midnight set' },
    npc: {
      id: 'nia-bellamy',
      name: 'Nia',
      role: 'Artist · on the bill tonight',
      position: { x: 4.2, z: 1.6 },
      heading: -0.8,
      barks: [
        'House is full. Half of them are here for the bar, but they are here.',
        'Rome is watching from the door. Play like he is not.',
      ],
    },
  },
  {
    id: 'the-current',
    name: '91.7 The Current',
    kind: 'radio',
    blurb: 'Radio station · late-night rotation · live interviews',
    entrance: { x: -40, z: -32 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'interview', x: 0, z: -6.2, radius: 2.8, prompt: 'go on air' },
    npc: {
      id: 'skye-adeyemi',
      name: 'Skye',
      role: 'A&R · 91.7 The Current',
      position: { x: 4.4, z: 1.2 },
      heading: -0.7,
      barks: [
        'Two minutes to the top of the hour. Talk like a person, not a press release.',
        'The red light means live. The other light means somebody is listening.',
      ],
    },
  },
  {
    id: 'vega-casting',
    name: 'Vega Casting',
    kind: 'casting',
    blurb: 'Casting office · commercial and film calls',
    entrance: { x: 40, z: -8 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'audition', x: 0, z: -6.2, radius: 2.8, prompt: 'read for the part' },
    npc: {
      id: 'marisol-vega',
      name: 'Marisol',
      role: 'Casting director · Vega Casting',
      position: { x: 4.2, z: 1.4 },
      heading: -0.8,
      barks: [
        'They want a face that has been up all night. You qualify.',
        'Read it straight. The camera hates a performance.',
      ],
    },
  },
  {
    id: 'the-vault',
    name: 'The Vault',
    kind: 'vault',
    blurb: 'Members club · industry contacts · business deals',
    entrance: { x: -40, z: -8 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'pitch', x: 0, z: -6.2, radius: 2.8, prompt: 'pitch the room' },
    npc: {
      id: 'rome-castellanos',
      name: 'Rome',
      role: 'Owner · The Vault',
      position: { x: 4.4, z: 1.4 },
      heading: -0.75,
      barks: [
        'Members only unless you are somebody. Convince me you are somebody.',
        'A deal is a number and a promise. Bring both.',
      ],
    },
  },
];

const OUTCOMES = {
  'neon-room': {
    set: {
      counter: 'sets',
      cash: 180,
      reputation: 3,
      xp: 90,
      line: 'Set closed. The room stayed past one.',
    },
  },
  'the-current': {
    interview: {
      counter: 'interviews',
      cash: 90,
      reputation: 4,
      xp: 80,
      line: 'Interview aired. The switchboard lit up.',
    },
  },
  'vega-casting': {
    audition: {
      counter: 'auditions',
      cash: 120,
      reputation: 3,
      xp: 70,
      line: 'Callback booked. They want you on set Thursday.',
    },
  },
  'the-vault': {
    pitch: {
      counter: 'deals',
      cash: 220,
      reputation: 5,
      xp: 100,
      line: 'Deal shaken on. Rome remembers a straight answer.',
    },
  },
};

export function venueById(id) {
  return VENUES.find((venue) => venue.id === id) || null;
}

export function venueSceneId(id) {
  return `scene-venue-${id}`;
}

export function emptyVenueState() {
  return { ...VENUE_STATE_DEFAULTS };
}

/** Read the saved state for one venue without mutating the save. */
export function readVenueState(save, id) {
  return { ...VENUE_STATE_DEFAULTS, ...(save?.world?.venues?.[id] || {}) };
}

/** Count a visit; returns a new state object. */
export function markVenueVisit(state) {
  return { ...emptyVenueState(), ...state, visits: (state?.visits || 0) + 1 };
}

/**
 * Apply one activity outcome. Pure: the caller persists the result.
 * Unknown venues/actions return `null` so a bad call cannot silently pay out.
 */
export function applyVenueAction(venueId, state, action) {
  const base = { ...emptyVenueState(), ...(state || {}) };
  const table = OUTCOMES[venueId];
  const outcome = table?.[action];
  if (!outcome) return null;
  return {
    state: {
      ...base,
      [outcome.counter]: (base[outcome.counter] || 0) + 1,
      lastOutcome: { venueId, action, at: Date.now(), line: outcome.line },
    },
    cash: outcome.cash,
    reputation: outcome.reputation,
    xp: outcome.xp,
    line: outcome.line,
  };
}

/** One-line summary used by the phone and the venue prompt. */
export function venueSummary(venue, state) {
  const count = state?.sets || state?.interviews || state?.auditions || state?.deals || 0;
  const label = { set: 'sets', interview: 'interviews', audition: 'auditions', pitch: 'deals' }[venue?.activity?.id] || 'sessions';
  return count ? `${venue.name} · ${count} ${label}` : `${venue.name} · first visit`;
}
