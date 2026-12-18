import { WEST_END_RETAIL } from './data/retail-shops.js';
/**
 * TGG World — enterable Midtown venues.
 *
 * Pure data plus the outcome rules for each venue activity. The interior
 * builder reads the geometry hints; the session reads the interaction points;
 * the save layer stores `world.venues[venueId]`, so walking out and back in
 * (or reloading) keeps what the player did.
 */

import { UPTOWN_VENUES, uptownDoor, UPTOWN_PROMOTER_DESK } from './uptown-club-catalog.js';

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
  shows: 0,
  attendance: 0,
  following: 0,
  bestAttendance: 0,
  ticketRevenue: 0,
  encores: 0,
  lastShowDay: null,
  lastShow: null,
  appointments: 0,
  sessions: 0,
  speeches: 0,
  walks: 0,
  lastShiftDay: null,
  lastActivityDay: null,
  lastActivityNight: null,
  lastOutcome: null,
};

const styleShop = ({id,name,kind,entrance,worker,opportunity:blurb}) => ({
  id, name, kind, blurb, entrance,
  exit:{x:0,z:8.1,radius:2.3}, spawn:{x:0,z:6.2,heading:Math.PI},
  activity:{id:'street-shop',x:0,z:-3,radius:2.3,prompt:'browse the counter'},
  npc:{id:worker.toLowerCase(),name:worker,role:'Shopkeeper',position:{x:4,z:-3}, heading:0,
    barks:[blurb]},
});
export const VENUES = [
  ...WEST_END_RETAIL.map(styleShop),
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
    extraNpcs: [
      {
        id: 'zara-kade',
        name: 'Zara',
        role: 'Programme director · The Current',
        position: { x: 7.2, z: 0.8 },
        heading: -2.2,
        barks: ['The clip is the biggest thing this station has held all year.', 'I know what it’s worth.'],
      },
      {
        id: 'imani-rowe',
        name: 'Imani',
        role: 'Radio intern · sister',
        position: { x: 7.4, z: 3.8 },
        heading: -2.4,
        barks: ['My story’s smaller. It’s also true.', 'Post the clip and I’ll still be here.'],
      },
    ],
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
    extraNpcs: [
      {
        id: 'keon-mercer',
        name: 'Keon',
        role: 'Actor · reads at four',
        position: { x: 7.2, z: 2.8 },
        heading: -2.3,
        barks: ['I’ve had the scene six weeks.', 'I’d rather owe you.'],
      },
    ],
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
    extraNpcs: [
      {
        id: 'deuce-hamilton',
        name: 'Deuce',
        role: 'A&R · corner booth',
        position: { x: 7.4, z: 4.2 },
        heading: -2.2,
        barks: ['A job, not a favour.', 'I’ve read the second page. That’s the whole qualification.'],
      },
    ],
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
    extraNpcs: [
      {
        id: 'keon-mercer',
        name: 'Keon',
        role: 'Counter · back to the room',
        position: { x: -4.4, z: 0.6 },
        heading: 0.9,
        barks: ['The Flats don’t care because nobody’s watching.', 'I’d rather lose to you than win against nobody.'],
      },
      {
        id: 'dre-whitfield',
        name: 'Dre',
        role: 'Tailgate · wrist strapped',
        position: { x: 7.2, z: 3.2 },
        heading: -2.2,
        barks: ['I’ll be back before she wakes up.', 'The wrist is from loading the car. That’s the version I’d tell.'],
      },
      {
        id: 'tariq-vaughn',
        name: 'Tariq',
        role: 'Tow truck · Route 9',
        position: { x: -7.4, z: 3.4 },
        heading: 2.3,
        barks: ['I’m not asking what happened.', 'I’ve covered for you twice since you got back.'],
      },
    ],
  },
  {
    id: 'harborline',
    name: 'Harborline',
    kind: 'pier',
    blurb: 'Venue group · pier rooms · sponsorship desks',
    entrance: { x: 40, z: 134 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    sceneId: 'scene-harborline',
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
    extraNpcs: [
      {
        id: 'marisol-vega',
        name: 'Marisol',
        role: 'Community hall · the keys',
        position: { x: 7.2, z: 3.4 },
        heading: -2.1,
        barks: ['It has a hall now. It’s just cold.', 'I’m telling you what the keys weigh.'],
      },
    ],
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
  {
    id: 'voss-office',
    name: 'Voss’s Office',
    kind: 'executive',
    blurb: 'Crown Heights · eleventh floor · distribution, rotation, the top slot',
    entrance: { x: -40, z: 136 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'offer', x: 0, z: 2.8, radius: 2.6, prompt: 'hear the Crown offer' },
    schedule: { open: 9, close: 20 },
    shift: { label: 'Eleventh-floor desk', pay: 110, reputation: 3, x: -8.2, z: 4.6, radius: 2.4, prompt: 'cover the eleventh-floor desk' },
    npc: {
      id: 'harlan-voss',
      name: 'Voss',
      role: 'President · Crown Records',
      position: { x: 4.6, z: -2.2 },
      heading: -1.2,
      barks: [
        'You signed well. I want that on the record before we say anything else.',
        'Take the week. The festival needs a headline. So does your career.',
      ],
    },
    extraNpcs: [
      {
        id: 'deuce-hamilton',
        name: 'Deuce',
        role: 'A&R · Crown Records',
        position: { x: 7.4, z: 4.2 },
        heading: -2.2,
        barks: [
          'It’s not a buyout. It’s a window.',
          'Deuce is honest in rooms where honesty is free. This is not one of them.',
        ],
      },
    ],
  },
  {
    id: 'meridian-festival',
    name: 'Meridian Festival',
    kind: 'festival',
    blurb: 'Old Meridian yard · two stages · one week · the last twenty minutes',
    entrance: { x: -48, z: 158 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'perform', x: 0, z: -4, radius: 2.8, prompt: 'play the festival stage' },
    schedule: { open: 16, close: 2 },
    shift: { label: 'Gate crew', pay: 100, reputation: 3, x: -8.2, z: 4.6, radius: 2.4, prompt: 'join the gate crew' },
    npc: {
      id: 'nia-bellamy',
      name: 'Nia',
      role: 'Artist · festival bill',
      position: { x: 4.6, z: 1.2 },
      heading: -0.8,
      barks: [
        'The field is getting wet and the north side is already leaving.',
        'Twenty minutes, one working stage, and four thousand people who came for something.',
      ],
    },
    extraNpcs: [
      {
        id: 'keon-mercer',
        name: 'Keon',
        role: 'Artist · guest laminate',
        position: { x: 7.2, z: 0.2 },
        heading: -2.2,
        barks: ['I would rather you gave it to me than they did.', 'In front of everybody who stayed.'],
      },
      {
        id: 'juno-reyes',
        name: 'Juno',
        role: 'Stream · phone up',
        position: { x: 7.4, z: 3.8 },
        heading: -2.5,
        barks: ['The fence is my shot. I’ve already framed it.', 'This is the stage that doesn’t exist yet.'],
      },
      {
        id: 'lena-park',
        name: 'Lena',
        role: 'Film · printed schedule',
        position: { x: -7.4, z: 3.2 },
        heading: 2.6,
        barks: ['The film starts at nine whether the stage is ready or not.', 'I’m not waiting for a crane.'],
      },
      {
        id: 'rae-sloane',
        name: 'Rae',
        role: 'Flats crew · the gate',
        position: { x: -3.6, z: 5.2 },
        heading: 2.8,
        barks: ['Two turnstiles and a queue that knows the words.', 'It’s how the queue works.'],
      },
      {
        id: 'dee-marchetti',
        name: 'Dee',
        role: 'Crew · invoice',
        position: { x: 2.4, z: 5.2 },
        heading: -2.8,
        barks: ['Fourteen people and one invoice.', 'The gate money clears after the headline.'],
      },
      {
        id: 'imani-rowe',
        name: 'Imani',
        role: 'Stream · sister',
        position: { x: 5.4, z: 4.4 },
        heading: -2.4,
        barks: ['The stream’s at ninety-one thousand.', 'It’s good for the stream.'],
      },
      {
        id: 'harlan-voss',
        name: 'Voss',
        role: 'Crown · site office',
        position: { x: -7.6, z: -1.2 },
        heading: 1.4,
        barks: ['Page four is a formality.', 'It’s a protection. For both of us.'],
      },
      {
        id: 'zara-kade',
        name: 'Zara',
        role: '91.7 The Current · simulcast',
        position: { x: 7.6, z: -1.4 },
        heading: -1.4,
        barks: ['Page four says the station can pull the simulcast.', 'That’s not a formality. That’s a leash.'],
      },
    ],
  },
  {
    id: 'nadine-salon',
    name: 'Nadine’s Salon',
    kind: 'salon',
    blurb: 'Old Meridian · one chair down · the letter on the counter',
    entrance: { x: -72, z: 136 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'appointment', x: 0, z: -1.2, radius: 2.6, prompt: 'take the empty chair' },
    schedule: { open: 9, close: 19 },
    shift: { label: 'Open the salon', pay: 85, reputation: 2, x: -8.2, z: 4.6, radius: 2.4, prompt: 'open the salon' },
    npc: {
      id: 'nadine-rowe',
      name: 'Nadine',
      role: 'Owner · Nadine’s Salon',
      position: { x: 4.4, z: 1.4 },
      heading: -0.8,
      barks: [
        'They offered me the building. Not the lease. The building.',
        'I want to cut hair in a room that’s mine until I’m done cutting hair.',
      ],
    },
    extraNpcs: [
      {
        id: 'imani-rowe',
        name: 'Imani',
        role: 'Radio intern · sister',
        position: { x: 7.2, z: 3.4 },
        heading: -2.1,
        barks: [
          'There’s a tuition page open on my laptop and I’ve been closing it every time you walk in.',
          'I can defer a year.',
        ],
      },
    ],
  },
  {
    id: 'studio-808',
    name: 'Studio 808',
    kind: 'studio',
    blurb: 'Studio Row · control room · the room is not for sale',
    entrance: { x: -124, z: -115 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'session', x: 0, z: -6.2, radius: 2.8, prompt: 'cut the midnight session' },
    schedule: { open: 19, close: 4 },
    // The desk out on the pavement: the room can be bought by the hour without
    // walking into it first. Its coordinates match the frontage built by
    // `game/studio-row.js`.
    booking: { x: -117.4, z: -113.2, radius: 2.6, label: 'Studio 808 booking desk' },
    shift: { label: 'Console assistant', pay: 90, reputation: 2, x: -6.8, z: 5, radius: 2.4, prompt: 'assist the session' },
    npc: {
      id: 'maya-osei',
      name: 'Maya',
      role: 'Producer · Studio 808',
      position: { x: 4.4, z: 1.4 },
      heading: -0.75,
      barks: [
        'You can buy a room. You can’t buy this one.',
        'Bring the work here. The room stays a room.',
      ],
    },
    extraNpcs: [
      {
        id: 'nia-bellamy',
        name: 'Nia',
        role: 'Artist · the split paperwork',
        position: { x: 7.2, z: 3.4 },
        heading: -2.1,
        barks: ['Half of it is mine. Neither of us can sell it without the other.', 'The blank line is for you.'],
      },
    ],
  },
  {
    id: 'meridian-hall',
    name: 'Meridian Community Hall',
    kind: 'hall',
    blurb: 'Old Meridian · rezoning hearing · forty folding chairs',
    entrance: { x: -96, z: 133 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'speak', x: 0, z: -5.2, radius: 2.7, prompt: 'take the three minutes' },
    schedule: { open: 18, close: 23 },
    shift: { label: 'Set out the chairs', pay: 70, reputation: 2, x: -8.2, z: 4.6, radius: 2.4, prompt: 'set out the chairs' },
    npc: {
      id: 'marisol-vega',
      name: 'Marisol',
      role: 'Casting director · on the letter',
      position: { x: 4.4, z: 1.4 },
      heading: -0.75,
      barks: [
        'You’ve got three minutes. So does everybody.',
        'Say the hall. It has a name.',
      ],
    },
    extraNpcs: [
      {
        id: 'nadine-rowe',
        name: 'Nadine',
        role: 'Third row · coat still on',
        position: { x: 7.2, z: 3.4 },
        heading: -2.2,
        barks: ['Don’t say “community space.” Say the hall.', 'I’m not staying. I’m listening.'],
      },
    ],
  },
  {
    id: 'meridian-block',
    name: 'The Block',
    kind: 'block',
    blurb: 'Old Meridian · hoarding, kerb and the poster from Act 1',
    entrance: { x: -112, z: 158 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'walk', x: 0, z: -4.8, radius: 2.8, prompt: 'walk the block' },
    schedule: { open: 17, close: 2 },
    shift: { label: 'Clear the hoarding', pay: 75, reputation: 2, x: -8.2, z: 4.6, radius: 2.4, prompt: 'clear the hoarding' },
    npc: {
      id: 'keon-mercer',
      name: 'Keon',
      role: 'On the car hood · not his car',
      position: { x: 5.2, z: 1.4 },
      heading: -0.9,
      barks: ['So you’re buying the block.', 'It needs somebody who stayed.'],
    },
    extraNpcs: [
      {
        id: 'nia-bellamy',
        name: 'Nia',
        role: 'On the kerb · cup she is not drinking',
        position: { x: -6.8, z: 3.0 },
        heading: 2.4,
        barks: ['The block doesn’t need a saviour.', 'It needs both. That’s the annoying part.'],
      },
    ],
  },
  {
    id: 'pier-12',
    name: 'Pier 12',
    kind: 'pier',
    blurb: 'Harborline · the end of the pier · seven o’clock, rain, one lamp',
    entrance: { x: 88, z: 164 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'last-call', x: 0, z: -6.2, radius: 2.8, prompt: 'take the last call at the rail' },
    schedule: { open: 18, close: 2 },
    shift: { label: 'Pier crew', pay: 100, reputation: 3, x: -8.2, z: 4.6, radius: 2.4, prompt: 'stack the festival barriers' },
    npc: {
      id: 'harlan-voss',
      name: 'Voss',
      role: 'President · Crown Records',
      position: { x: 4.4, z: 1.4 },
      heading: -0.75,
      barks: [
        'You’ve had a week. I’ve had the same week. Say the sentence.',
        'The envelope is still sealed, which is either discipline or cowardice.',
      ],
    },
    extraNpcs: [
      {
        id: 'maya-osei',
        name: 'Maya',
        role: 'Producer · witness',
        position: { x: -4.6, z: 2.2 },
        heading: 1.1,
        barks: ['Don’t answer the question he asked.', 'I look well when I’m not signing.'],
      },
    ],
  },
  {
    id: 'the-crown',
    name: 'THE CROWN',
    kind: 'crown',
    blurb: 'Midtown · main room · 1,800 cap · the top of Meridian',
    entrance: { x: 20, z: 180 },
    exit: { x: 0, z: 15.4, radius: 1.9 },
    spawn: { x: 0, z: 12.1, heading: Math.PI },
    activity: { id: 'perform', x: 0, z: -2, radius: 2.8, prompt: 'run tonight’s Crown show' },
    schedule: { open: 19, close: 4 },
    shift: { label: 'Crown floor shift', pay: 115, reputation: 3, x: 13, z: 8, radius: 2.4, prompt: 'work the Crown floor' },
    npc: {
      id: 'ivy-sloane',
      name: 'Ivy',
      role: 'Venue director · the main room',
      position: { x: 5, z: 7 },
      heading: -0.6,
      barks: [
        'Doors at eight. The room is already here; the room is always here.',
        'Voss took the royal box. You take the stage. Try not to confuse the two.',
        'The Crown does not sell the night. It sells the room the night happened in.',
      ],
    },
    extraNpcs: [
      {
        id: 'nia-bellamy',
        name: 'Nia',
        role: 'Artist · on the bill',
        position: { x: 8, z: -2 },
        heading: -0.7,
        barks: ['The LED is lying about the capacity. It always does.', 'Play the one they have not heard. Let the room decide.'],
      },
      {
        id: 'harlan-voss',
        name: 'Voss',
        role: 'President · Crown Records',
        position: { x: -16.2, z: -4.2 },
        heading: 1.0,
        barks: ['The box is not for watching. It is for being seen not watching.', 'This room was built to make a contract look like an ovation.'],
      },
      {
        id: 'dee-marchetti',
        name: 'Dee',
        role: 'Crew chief · stage right',
        position: { x: 3.2, z: -15.2 },
        heading: 0.9,
        barks: ['Cue three is the one that pays. Do not be late.', 'The room can hear the load-out from here. Keep it quiet.'],
      },
    ],
  },
  {
    id: 'salt-flats',
    name: 'The Salt Flats',
    kind: 'flats',
    blurb: 'Route 9 · the pit and the straight · one mile of salt',
    entrance: { x: -80, z: -116 },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    activity: { id: 'run', x: 0, z: -6.0, radius: 2.8, prompt: 'run the straight' },
    schedule: { open: 20, close: 6 },
    shift: { label: 'Salt crew', pay: 95, reputation: 2, x: -8.2, z: 4.6, radius: 2.4, prompt: 'join the salt crew' },
    npc: {
      id: 'rae-sloane',
      name: 'Rae',
      role: 'Flats crew · the gate',
      position: { x: 4.4, z: 1.4 },
      heading: -0.75,
      barks: [
        'One run. The straight, not the loop. No traffic, no cameras, one condition.',
        'The Flats don’t care. That’s the nicest thing about them.',
      ],
    },
    extraNpcs: [
      {
        id: 'dre-whitfield',
        name: 'Dre',
        role: 'Helmet · wrong size',
        position: { x: -4.6, z: 2.2 },
        heading: 1.1,
        barks: ['I’m driving.', 'The surface is the whole run.'],
      },
      {
        id: 'keon-mercer',
        name: 'Keon',
        role: 'Rival · his name on a car',
        position: { x: 7.4, z: 3.4 },
        heading: -2.3,
        barks: ['You’re always early on the corner.', 'It’s my channel. I paid for it.'],
      },
    ],
  },
  {
    id: 'east-lofts',
    name: 'East Lofts',
    kind: 'flats',
    blurb: 'Brick lofts over Meridian · kitchen, living, bedroom, mezzanine',
    entrance: { x: 124, z: -32 },
    exit: { x: 0, z: -17, radius: 2.3 },
    spawn: { x: 0, z: -15.5, heading: 0 },
    sceneId: 'scene-east-lofts',
    schedule: { open: 0, close: 24 },
    shift: null,
    activity: { id: 'loft', x: 0, z: 2, radius: 2.8, prompt: 'Settle into the loft' },
    npc: null,
    extraNpcs: [],
  },
  {
    id: 'east-tower',
    name: 'East End Tower',
    kind: 'office',
    blurb: 'Glass high-rise · bank lobby · florist · offices',
    entrance: { x: 102, z: 23 },
    exit: { x: 0, z: -20, radius: 2.3 },
    spawn: { x: 0, z: -18.5, heading: 0 },
    sceneId: 'scene-east-tower',
    schedule: { open: 8, close: 20 },
    shift: null,
    activity: { id: 'tower', x: 0, z: -2, radius: 2.8, prompt: 'Enter the tower lobby' },
    npc: null,
    extraNpcs: [],
  },
  {
    id: 'west-annex',
    name: 'West Annex',
    kind: 'warehouse',
    blurb: 'Industrial warehouse · loading docks, pallet racks, mezzanine office',
    entrance: { x: -124, z: 78 },
    exit: { x: 0, z: -24, radius: 2.3 },
    spawn: { x: 0, z: -22.5, heading: 0 },
    sceneId: 'scene-west-annex',
    schedule: { open: 6, close: 18 },
    shift: null,
    activity: { id: 'annex', x: 0, z: -6, radius: 2.8, prompt: 'Use the workbench' },
    npc: null,
    extraNpcs: [],
  },
  ...UPTOWN_VENUES.map(club=>({
    id:club.id, name:club.name, kind:'club',
    blurb:club.id==='uptown-arena'?'Charlotte Uptown · live shows and Rooftop VIP Lounge':'Uptown Charlotte · late-night residency',
    entrance:uptownDoor(club),
    exit:{x:0,z:8.1,radius:2.3}, spawn:{x:0,z:6.2,heading:Math.PI},
    activity:{id:'residency',x:0,z:-3.25,radius:1.7,prompt:club.id==='uptown-arena'?'take the Uptown Arena stage':'take the residency stage'},
    schedule:{open:club.open,close:club.close},
    npc:{id:club.promoterId,name:club.promoter,role:'Uptown club promoter',
      position:{x:UPTOWN_PROMOTER_DESK.x+.65,z:UPTOWN_PROMOTER_DESK.z-.88},heading:-.7,barks:club.hosts},
  })),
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
  'voss-office': {
    offer: {
      counter: 'briefings',
      cash: 180,
      reputation: 4,
      xp: 90,
      line: 'The offer is on the table. Voss wrote the number down and did not correct it.',
    },
  },
  'meridian-festival': {
    perform: {
      counter: 'sets',
      cash: 260,
      reputation: 4,
      xp: 120,
      line: 'Festival set closed. The field stayed through the rain.',
    },
  },
  'nadine-salon': {
    appointment: {
      counter: 'appointments',
      cash: 110,
      reputation: 3,
      xp: 70,
      line: 'The chair is empty. Nadine let you take it, which is the whole conversation.',
    },
  },
  'studio-808': {
    session: {
      counter: 'sessions',
      cash: 140,
      reputation: 3,
      xp: 90,
      line: 'The session cut clean. Maya left the console warm for the next one.',
    },
  },
  'meridian-hall': {
    speak: {
      counter: 'speeches',
      cash: 90,
      reputation: 4,
      xp: 80,
      line: 'Three minutes used. The council asked one question and wrote down the answer.',
    },
  },
  'meridian-block': {
    walk: {
      counter: 'walks',
      cash: 80,
      reputation: 3,
      xp: 70,
      line: 'Walked the block after closing. Two people said the same thing in different directions.',
    },
  },
  'salt-flats': {
    run: {
      counter: 'sets',
      cash: 160,
      reputation: 4,
      xp: 110,
      line: 'Straight logged. The salt took the paint and gave back a time.',
    },
  },
  'pier-12': {
    'last-call': {
      counter: 'briefings',
      cash: 200,
      reputation: 5,
      xp: 120,
      line: 'The last call taken at the rail. The envelope is a decision now.',
    },
  },
  'the-crown': {
    perform: {
      counter: 'sets',
      cash: 320,
      reputation: 6,
      xp: 150,
      line: 'Crown main room played. Eighteen hundred people stayed for the song they did not know.',
    },
  },
  'east-lofts': {
    session: {
      counter: 'sales',
      cash: 120,
      reputation: 3,
      xp: 80,
      line: 'Loft session sold one record and a story about the brick.',
    },
  },
  'east-tower': {
    interview: {
      counter: 'interviews',
      cash: 100,
      reputation: 4,
      xp: 85,
      line: 'Tower interview aired. The floor below stayed quiet for it.',
    },
  },
  'west-annex': {
    rehearse: {
      counter: 'rehearsals',
      cash: 130,
      reputation: 3,
      xp: 75,
      line: 'Annex rehearsal run clean. The dock crew left the room standing.',
    },
  },
};

export function venueById(id) {
  return VENUES.find((venue) => venue.id === id) || null;
}

/**
 * The room a set belongs to.
 *
 * An interior knows its own venue. A set played from the street (the Neon
 * Room's booth during "Play It for the City") does not, so it falls back to the
 * venue the mission books — otherwise the room has no host and the sequencer
 * credits the set to a default name that never worked there.
 */
export function venueForSet({ interior = null, venueId = null, missionVenueId = null } = {}) {
  return interior || venueById(venueId) || venueById(missionVenueId) || null;
}

/** The existing protected payout for one venue activity, without applying it. */
export function venueActivityOutcome(venueId, action) {
  const outcome = OUTCOMES[venueId]?.[action];
  return outcome ? { ...outcome } : null;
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
export function applyVenueAction(venueId, state, action, { day = null, hour = null, night = null } = {}) {
  const venue = venueById(venueId);
  const base = { ...emptyVenueState(), ...(state || {}) };
  const table = OUTCOMES[venueId];
  const outcome = table?.[action];
  const rawDay = typeof day === 'string' ? day.trim() : day;
  const activityDay = rawDay == null || rawDay === '' ? null : Number(rawDay);
  const activityNight = night == null || night === '' || !Number.isFinite(Number(night)) ? null : Number(night);
  if (!venue || !outcome) return null;
  if (activityDay == null || !Number.isFinite(activityDay)) return null;
  if (hour != null && !isVenueOpen(venue, hour)) return null;
  if (base.lastActivityDay === activityDay) return null;
  // The night guard is the one a show running past midnight is measured by.
  if (activityNight != null && Number(base.lastActivityNight) === activityNight) return null;
  return {
    state: {
      ...base,
      [outcome.counter]: (base[outcome.counter] || 0) + 1,
      lastActivityDay: activityDay,
      ...(activityNight != null ? { lastActivityNight: activityNight } : {}),
      lastOutcome: { venueId, action, at: Date.now(), line: outcome.line },
    },
    cash: outcome.cash,
    reputation: outcome.reputation,
    xp: outcome.xp,
    line: outcome.line,
  };
}
