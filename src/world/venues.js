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
  meals: 0,
  sales: 0,
  briefings: 0,
  rehearsals: 0,
  shifts: 0,
  lastShiftDay: null,
  lastActivityDay: null,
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
    schedule: { open: 21, close: 5 },
    shift: { label: 'Load-in shift', pay: 70, reputation: 2, x: -6.8, z: 5, radius: 2.4, prompt: 'take the load-in shift' },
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
    schedule: { open: 18, close: 2 },
    shift: { label: 'Call screening', pay: 60, reputation: 2, x: -6.8, z: 5, radius: 2.4, prompt: 'cover the phones' },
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
    schedule: { open: 9, close: 18 },
    shift: { label: 'Session runner', pay: 80, reputation: 2, x: -6.8, z: 5, radius: 2.4, prompt: 'run the session' },
    npc: {
      id: 'marisol-vega',
      name: 'Marisol',
      role: 'Casting director · community hall',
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
    schedule: { open: 20, close: 3 },
    shift: { label: 'Door shift', pay: 90, reputation: 3, x: -6.8, z: 5, radius: 2.4, prompt: 'work the door' },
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
  {
    id: 'meridian-diner',
    name: 'Meridian Diner',
    kind: 'diner',
    blurb: 'All-night diner · lunch rush · counter shifts',
    entrance: { x: -124, z: 52 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'serve', x: 0, z: -4.4, radius: 2.8, prompt: 'cover the lunch rush' },
    schedule: { open: 7, close: 22 },
    shift: { label: 'Breakfast prep', pay: 65, reputation: 2, x: -6.8, z: 5, radius: 2.4, prompt: 'prep the breakfast shift' },
    npc: {
      id: 'cass-rowan',
      name: 'Cass',
      role: 'Line cook · Meridian Diner',
      position: { x: 4.2, z: 1.5 },
      heading: -0.8,
      barks: [
        'Counter is three deep. Grab an apron or grab the door.',
        'Eggs are not a personality. Move faster than the toast.',
      ],
    },
  },
  {
    id: 'harborline',
    name: 'Harborline',
    kind: 'office',
    blurb: 'Venue group · pier rooms · sponsorship desks',
    entrance: { x: 40, z: 136 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'brief', x: 0, z: -6.2, radius: 2.8, prompt: 'pitch the pier brief' },
    schedule: { open: 9, close: 23 },
    shift: { label: 'Front desk shift', pay: 95, reputation: 3, x: -6.8, z: 5, radius: 2.4, prompt: 'cover the front desk' },
    npc: {
      id: 'ade-okonkwo',
      name: 'Ade',
      role: 'Venue group · Harborline',
      position: { x: 4.4, z: 1.4 },
      heading: -0.75,
      barks: [
        'The pier is a room with a water problem and a very good address.',
        'Bring me a number I can defend upstairs, not a number I have to sell.',
      ],
    },
  },
  {
    id: 'west-depot',
    name: 'West Depot',
    kind: 'warehouse',
    blurb: 'Rehearsal rooms · gear storage · load-in crews',
    entrance: { x: -124, z: -30 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'rehearse', x: 0, z: -6.2, radius: 2.8, prompt: 'run the rehearsal' },
    schedule: { open: 8, close: 22 },
    shift: { label: 'Gear haul', pay: 85, reputation: 2, x: -6.8, z: 5, radius: 2.4, prompt: 'haul the gear' },
    npc: {
      id: 'dee-marchetti',
      name: 'Dee',
      role: 'Rehearsal manager · West Depot',
      position: { x: 4.2, z: 1.5 },
      heading: -0.8,
      barks: [
        'Room two is booked until ten. Room one is booked until the lease ends.',
        'If it does not fit in the freight lift, it does not fit in the set.',
      ],
    },
  },
  {
    id: 'crown-records',
    name: 'Crown Records',
    kind: 'shop',
    blurb: 'Record shop · listening room · crate diggers',
    entrance: { x: 124, z: 134 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'session', x: 0, z: -5, radius: 2.8, prompt: 'run the listening session' },
    schedule: { open: 10, close: 21 },
    shift: { label: 'Counter shift', pay: 75, reputation: 2, x: -6.8, z: 5, radius: 2.4, prompt: 'work the counter' },
    npc: {
      id: 'otis-bram',
      name: 'Otis',
      role: 'Owner · Crown Records',
      position: { x: 4.3, z: 1.4 },
      heading: -0.75,
      barks: [
        'Listening room is open. Keep your phone off the counter.',
        'Everybody wants the first press. Nobody wants to file it.',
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
  'meridian-diner': {
    serve: {
      counter: 'meals',
      cash: 90,
      reputation: 2,
      xp: 60,
      line: 'Lunch rush handled. The counter cleared without a single plate on the floor.',
    },
  },
  'crown-records': {
    session: {
      counter: 'sales',
      cash: 110,
      reputation: 3,
      xp: 70,
      line: 'Listening session sold two records and one argument about the B-side.',
    },
  },
  harborline: {
    brief: {
      counter: 'briefings',
      cash: 200,
      reputation: 4,
      xp: 90,
      line: 'Pier brief pitched. Ade wrote the number down and did not correct it.',
    },
  },
  'west-depot': {
    rehearse: {
      counter: 'rehearsals',
      cash: 140,
      reputation: 3,
      xp: 80,
      line: 'Rehearsal run clean. The crew left the room standing.',
    },
  },
};

export function venueById(id) {
  return VENUES.find((venue) => venue.id === id) || null;
}

export function venueSceneId(id) {
  return `scene-venue-${id}`;
}

function padHour(hour) {
  return `${String(((Number(hour) % 24) + 24) % 24).padStart(2, '0')}:00`;
}

/** True when the venue's doors are open at this city hour (wraps midnight). */
export function isVenueOpen(venue, hour) {
  const open = venue?.schedule?.open;
  const close = venue?.schedule?.close;
  if (open == null || close == null) return true;
  const h = ((Number(hour ?? 0) % 24) + 24) % 24;
  return open < close ? h >= open && h < close : h >= open || h < close;
}

export function venueHoursLabel(venue) {
  if (venue?.schedule?.open == null) return 'Open all night';
  return `${padHour(venue.schedule.open)} – ${padHour(venue.schedule.close)}`;
}

/**
 * One paid shift, once per in-game day, only while the venue is open.
 * Pure: the caller persists `state` and pays the returned money.
 */
export function applyVenueShift(venueId, state, { day, hour } = {}) {
  const venue = venueById(venueId);
  if (!venue?.shift) return null;
  if (!isVenueOpen(venue, hour)) return null;
  const base = { ...emptyVenueState(), ...(state || {}) };
  if (base.lastShiftDay === day) return null;
  return {
    state: {
      ...base,
      shifts: (base.shifts || 0) + 1,
      lastShiftDay: day,
      lastOutcome: { venueId, action: 'shift', at: Date.now(), line: `${venue.shift.label} done. Paid at the desk.` },
    },
    cash: venue.shift.pay,
    reputation: venue.shift.reputation,
    xp: 20,
    line: `${venue.shift.label} done. Paid at the desk.`,
  };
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
export function applyVenueAction(venueId, state, action, { day = null, hour = null } = {}) {
  const venue = venueById(venueId);
  const base = { ...emptyVenueState(), ...(state || {}) };
  const table = OUTCOMES[venueId];
  const outcome = table?.[action];
  const rawDay = typeof day === 'string' ? day.trim() : day;
  const activityDay = rawDay == null || rawDay === '' ? null : Number(rawDay);
  if (!venue || !outcome) return null;
  if (activityDay == null || !Number.isFinite(activityDay)) return null;
  if (hour != null && !isVenueOpen(venue, hour)) return null;
  if (base.lastActivityDay === activityDay) return null;
  return {
    state: {
      ...base,
      [outcome.counter]: (base[outcome.counter] || 0) + 1,
      lastActivityDay: activityDay,
      lastOutcome: { venueId, action, at: Date.now(), line: outcome.line },
    },
    cash: outcome.cash,
    reputation: outcome.reputation,
    xp: outcome.xp,
    line: outcome.line,
  };
}
