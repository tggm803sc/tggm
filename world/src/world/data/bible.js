/**
 * TGG World — official creative direction.
 *
 * This is the single source of truth the AI Director Department reads when it
 * generates the bible, storyline, missions and storyboards. It is data, not
 * decoration: every downstream artifact is derived from these records.
 */

export const WORLD_TITLE = 'TGG World';

export const CREATIVE_BRIEF = {
  id: 'brief-tgg-world',
  title: WORLD_TITLE,
  projectType: 'Open-world entertainment-industry life and career simulator',
  logline:
    'A broke creative lands in Meridian with one contact, one crate and one night to prove the city’s sound belongs to the world.',
  elevator:
    'TGG World is a third-person, open-city career simulator about making it in the entertainment industry. You build a life, a sound and a name — one session, one show and one deal at a time.',
  pillars: [
    {
      id: 'life-is-the-campaign',
      title: 'Your life is the campaign',
      detail:
        'Money, energy, reputation and relationships are the real difficulty curve. Every job choice spends one of them.',
    },
    {
      id: 'city-remembers',
      title: 'The city remembers',
      detail:
        'Meridian tracks what you release, who you betray and which rooms you have earned. NPCs reference your history.',
    },
    {
      id: 'creation-is-gameplay',
      title: 'Creation is gameplay',
      detail:
        'Sessions, sets, shoots and releases use the studio tools as mechanics — not menu choices that resolve themselves.',
    },
    {
      id: 'cinematic-grounding',
      title: 'Cinematic, grounded, warm',
      detail:
        'Handheld camera language, sodium street light and diegetic music. Presentation borrowed from film, not from menus.',
    },
  ],
  audience: 'Players 16+ who want a music and entertainment career fantasy with real authorship.',
  ratingTarget: 'ESRB T / PEGI 12 — language, suggestive themes, simulated gambling references',
  platforms: ['PC (Windows, macOS)', 'Android (phones and tablets)', 'Scalable WebGL build'],
  performanceTargets: {
    pc: { resolution: 'up to 1440p', fps: 60, shadows: true, crowdDensity: 'high', drawDistance: 220 },
    mobile: { resolution: 'up to 1080p', fps: 30, shadows: false, crowdDensity: 'low', drawDistance: 130 },
  },
  comparables: [
    { title: 'GTA', borrow: 'living city, cinematic third-person traversal, diegetic radio' },
    { title: 'The Sims', borrow: 'life systems, money and needs as story pressure' },
    { title: 'NBA 2K', borrow: 'career presentation, broadcast framing, progression theatre' },
  ],
  identity:
    'Meridian is not a crime sandbox. The fantasy is authorship: the city signs the world, and you are trying to be one of the signatures. Racing, crews and meets exist on the edges of the map and the edges of the story.',
  scopeGuardrails: [
    'The opening chapter is about arrival, a first session and a first release — not street racing.',
    'Street racing, customization and crews are chapter-two content at the earliest.',
    'Every story deliverable must map to a playable scene or a production task.',
  ],
  careers: ['artist', 'producer', 'dj', 'actor', 'creator', 'entrepreneur', 'promoter'],
};

export const CAREERS = [
  {
    id: 'artist',
    label: 'Music Artist',
    tagline: 'Write it, cut it, own it.',
    description:
      'You perform and write. Your voice is the product, and the city either repeats your hook or it does not.',
    startingSkills: { performance: 3, writing: 2, production: 1, business: 0 },
    startingCash: 850,
    startingReputation: 6,
    firstOpportunity: 'Open mic at The Vault',
    strength: 'Fastest reputation gain from releases and live shows.',
    weakness: 'Studio time costs money you do not have yet.',
  },
  {
    id: 'producer',
    label: 'Music Producer',
    tagline: 'Build the room, then fill it.',
    description:
      'You make the sound other people live inside. Session work pays now; owning the masters pays later.',
    startingSkills: { performance: 1, writing: 1, production: 3, business: 1 },
    startingCash: 1100,
    startingReputation: 4,
    firstOpportunity: 'Maya Osei’s empty session slot',
    strength: 'Session income and studio access earlier than any other career.',
    weakness: 'Recognition arrives slower than the records you make.',
  },
  {
    id: 'dj',
    label: 'DJ',
    tagline: 'One room, one hour, no second chance.',
    description:
      'You read a crowd and move it. Residencies compound; a bad set follows you for months.',
    startingSkills: { performance: 2, writing: 0, production: 2, business: 1 },
    startingCash: 900,
    startingReputation: 5,
    firstOpportunity: 'Opening slot at The Vault',
    strength: 'Live income and nightlife contacts.',
    weakness: 'Daylight economy is closed to you until you produce an original.',
  },
  {
    id: 'actor',
    label: 'Actor & Filmmaker',
    tagline: 'The city is a set. Cast yourself.',
    description:
      'You work in front of and behind the camera. Auditions pay badly until one role changes the arithmetic.',
    startingSkills: { performance: 3, writing: 1, production: 0, business: 1 },
    startingCash: 950,
    startingReputation: 5,
    firstOpportunity: 'Lena Park’s pick-up shoot',
    strength: 'Story missions open film sets, crew and festival routes.',
    weakness: 'Long gaps between paydays.',
  },
  {
    id: 'creator',
    label: 'Content Creator',
    tagline: 'Ship every day or disappear.',
    description:
      'You build an audience with a phone and a point of view. Reach is fast, durability is not.',
    startingSkills: { performance: 2, writing: 1, production: 1, business: 1 },
    startingCash: 700,
    startingReputation: 8,
    firstOpportunity: 'Juno Reyes’ collab week',
    strength: 'Starts with an audience and cheap promotion.',
    weakness: 'Reputation decays faster without output.',
  },
  {
    id: 'entrepreneur',
    label: 'Entertainment Entrepreneur',
    tagline: 'Own the room you are standing in.',
    description:
      'You build companies, not just songs. Capital is your instrument and contracts are your chord changes.',
    startingSkills: { performance: 0, writing: 0, production: 1, business: 3 },
    startingCash: 2600,
    startingReputation: 3,
    firstOpportunity: 'Ade Okonkwo’s Harborline pitch',
    strength: 'Starts with capital and can buy access.',
    weakness: 'No creative credibility until you attach your name to a real release.',
  },
  {
    id: 'promoter',
    label: 'Event Promoter',
    tagline: 'Fill the room before the doors open.',
    description:
      'You turn nights into money. Every favour is a ticket, every no-show is a debt.',
    startingSkills: { performance: 1, writing: 0, production: 0, business: 3 },
    startingCash: 1300,
    startingReputation: 6,
    firstOpportunity: 'Rome Castellanos’ Friday slot',
    strength: 'Cash flow from live events and a contact in every venue.',
    weakness: 'One cancelled night can wipe the bank account.',
  },
];

export const BACKGROUNDS = [
  {
    id: 'hometown-hero',
    label: 'Hometown Hero',
    district: 'old-meridian',
    blurb: 'You grew up here, left, and came back with a suitcase and a promise.',
    bonus: '+8 reputation in Old Meridian, free couch to sleep on',
    effects: { reputation: 8, cash: 0, energy: 10 },
  },
  {
    id: 'trust-fund',
    label: 'Trust Fund Escapee',
    district: 'crown-heights',
    blurb:
      'The family name is on a Crown Heights building. You left to get out from under it, and came back with an allowance you are still trying to refuse.',
    bonus: '+$1,500 starting cash, Crown Heights doors open',
    effects: { reputation: -3, cash: 1500, energy: 0 },
  },
  {
    id: 'graft',
    label: 'Third Shift',
    district: 'harborline',
    blurb:
      'You worked every hourly job in this city, left when the shifts stopped adding up, and came back knowing what a night actually costs.',
    bonus: '+15 energy, cheaper vehicle upkeep',
    effects: { reputation: 2, cash: 250, energy: 15 },
  },
  {
    id: 'prodigy',
    label: 'Conservatory Dropout',
    district: 'studio-row',
    blurb:
      'You left for the conservatory, came back with ears, debt and no patience for a room that cannot hear the problem.',
    bonus: '+2 starting production skill, free first studio hour',
    effects: { reputation: 3, cash: -100, energy: 0, skill: 'production' },
  },
  {
    id: 'outsider',
    label: 'The Long Way Back',
    district: 'runway',
    blurb:
      'You grew up here, left for somewhere that never fit, and came back the long way. The city remembers the kid; the industry does not.',
    bonus: '+1 contact in every district, no current reputation',
    effects: { reputation: -5, cash: 400, energy: 20, contacts: 3 },
  },
];

export const APPEARANCE_OPTIONS = {
  bodyTypes: [
    { id: 'slim', label: 'Slim', build: 0.86, height: 1.74 },
    { id: 'athletic', label: 'Athletic', build: 1.0, height: 1.78 },
    { id: 'broad', label: 'Broad', build: 1.18, height: 1.8 },
    { id: 'compact', label: 'Compact', build: 1.05, height: 1.63 },
    { id: 'lean', label: 'Lean', build: 0.75, height: 1.82 },
    { id: 'curvy', label: 'Curvy', build: 1.1, height: 1.68 },
    { id: 'tall', label: 'Tall', build: 0.9, height: 1.88 },
    { id: 'stocky', label: 'Stocky', build: 1.25, height: 1.65 },
  ],
  skinTones: [
    { id: 'porcelain', label: 'Porcelain', color: '#f5e6d3' },
    { id: 'pale', label: 'Pale', color: '#e8d4c0' },
    { id: 'sand', label: 'Sand', color: '#d8a878' },
    { id: 'light', label: 'Light', color: '#c99668' },
    { id: 'amber', label: 'Amber', color: '#b97a4e' },
    { id: 'olive', label: 'Olive', color: '#a88458' },
    { id: 'tan', label: 'Tan', color: '#967048' },
    { id: 'umber', label: 'Umber', color: '#8a5334' },
    { id: 'mahogany', label: 'Mahogany', color: '#6d3e24' },
    { id: 'espresso', label: 'Espresso', color: '#543d2e' },
    { id: 'deep-brown', label: 'Deep Brown', color: '#3d2b1f' },
    { id: 'dark', label: 'Dark', color: '#2a1e15' },
  ],
  hairStyles: [
    { id: 'crop', label: 'Crop', shape: 'cap' },
    { id: 'fade', label: 'Fade', shape: 'fade' },
    { id: 'buzz', label: 'Buzz Cut', shape: 'buzz' },
    { id: 'crew', label: 'Crew Cut', shape: 'crop' },
    { id: 'pixie', label: 'Pixie', shape: 'pixie' },
    { id: 'undercut', label: 'Undercut', shape: 'undercut' },
    { id: 'bob', label: 'Bob', shape: 'bob' },
    { id: 'lob', label: 'Long Bob', shape: 'bob' },
    { id: 'textured-crop', label: 'Textured Crop', shape: 'crop' },
    { id: 'side-part', label: 'Side Part', shape: 'part' },
    { id: 'shag', label: 'Shag', shape: 'shag' },
    { id: 'curls', label: 'Curls', shape: 'curls' },
    { id: 'waves', label: 'Waves', shape: 'waves' },
    { id: 'straight-long', label: 'Straight Long', shape: 'long' },
    { id: 'wavy-long', label: 'Wavy Long', shape: 'long' },
    { id: 'curly-long', label: 'Curly Long', shape: 'long' },
    { id: 'locs', label: 'Locs', shape: 'locs' },
    { id: 'braids', label: 'Box Braids', shape: 'braids' },
    { id: 'cornrows', label: 'Cornrows', shape: 'cornrows' },
    { id: 'twist-out', label: 'Twist Out', shape: 'twist' },
    { id: 'frohawk', label: 'Frohawk', shape: 'frohawk' },
    { id: 'bun', label: 'Bun', shape: 'bun' },
    { id: 'ponytail', label: 'High Ponytail', shape: 'ponytail' },
    { id: 'bald', label: 'Bald', shape: 'none' },
  ],
  hairColors: [
    { id: 'black', label: 'Black', color: '#14100d' },
    { id: 'dark-brown', label: 'Dark Brown', color: '#2d1b14' },
    { id: 'brown', label: 'Brown', color: '#4a2f1c' },
    { id: 'light-brown', label: 'Light Brown', color: '#7a5c3e' },
    { id: 'auburn', label: 'Auburn', color: '#6d2f1e' },
    { id: 'copper', label: 'Copper', color: '#b87333' },
    { id: 'blonde', label: 'Blonde', color: '#c9a15f' },
    { id: 'dark-blonde', label: 'Dark Blonde', color: '#a68a5e' },
    { id: 'platinum', label: 'Platinum', color: '#f0e8d8' },
    { id: 'silver', label: 'Silver', color: '#b9bcc4' },
    { id: 'white', label: 'White', color: '#e8eef0' },
    { id: 'red', label: 'Red', color: '#c41e3a' },
    { id: 'strawberry', label: 'Strawberry Blonde', color: '#e8a88a' },
    { id: 'teal', label: 'Teal', color: '#1f6f6a' },
    { id: 'blue', label: 'Blue', color: '#2d5fa3' },
    { id: 'pink', label: 'Pink', color: '#e88ac4' },
    { id: 'purple', label: 'Purple', color: '#7a4aa3' },
    { id: 'green', label: 'Green', color: '#3a7d44' },
  ],
  outfits: [
    { id: 'street', label: 'Street Layer', top: '#2a2f3a', bottom: '#1b1f27', shoes: '#e6e8ec', accent: '#7cf6c9' },
    { id: 'studio', label: 'Studio Fit', top: '#d9d4c6', bottom: '#2b2b30', shoes: '#3a3a42', accent: '#f0a35e' },
    { id: 'stage', label: 'Stage Fit', top: '#121216', bottom: '#212127', shoes: '#e8e8ee', accent: '#d94f8a' },
    { id: 'suit', label: 'Business Cut', top: '#232a38', bottom: '#191e28', shoes: '#101216', accent: '#8fb6ff' },
    { id: 'workwear', label: 'Workwear', top: '#4d5b46', bottom: '#2f382c', shoes: '#5a4a36', accent: '#e8c76a' },
    { id: 'chester-canvas', label: 'Chester Canvas', top: '#836a49', bottom: '#343c4a', shoes: '#bdb4a7', accent: '#b48b4a' },
    { id: 'studio-noir', label: 'Studio Noir', top: '#24212b', bottom: '#34313d', shoes: '#202128', accent: '#bca679' },
    { id: 'green-room', label: 'Green Room', top: '#713d48', bottom: '#282b31', shoes: '#d2c6b9', accent: '#c38a72' },
    { id: 'night-drive', label: 'Night Drive', top: '#436277', bottom: '#242b39', shoes: '#303743', accent: '#8cc1c9' },
  ],
  accessories: [
    { id: 'none', label: 'None' },
    { id: 'chain', label: 'Chain' },
    { id: 'glasses', label: 'Glasses' },
    { id: 'sunglasses', label: 'Sunglasses' },
    { id: 'cap', label: 'Cap' },
    { id: 'beanie', label: 'Beanie' },
    { id: 'phones', label: 'Headphones' },
    { id: 'watch', label: 'Watch' },
    { id: 'necklace', label: 'Necklace' },
    { id: 'earrings', label: 'Earrings' },
    { id: 'backpack', label: 'Backpack' },
  ],
};

export const LORE = {
  city: {
    id: 'meridian',
    name: 'Meridian',
    nickname: 'The city that signs the world',
    population: '4.2 million',
    summary:
      'A river city built on a grid of old warehouses and new glass. Meridian exports sound: records, scores, shows and the people who make them. The airport runs all night because the deals do.',
    geography:
      'The Meridian River splits the city. Meridian International sits north-east on the floodplain; Studio Row and Old Meridian face each other across the water; Crown Heights climbs the south bank; Harborline runs the docks; the Salt Flats begin where the road stops being a road.',
    climate: 'Warm, wet springs; long sodium-lit nights; a week of fog in October that the whole city plans around.',
    sound:
      'Distant cargo planes, bass through concrete, river wind, tram bells, and a radio station everyone argues about.',
  },
  districts: [
    {
      id: 'runway',
      name: 'The Runway',
      role: 'Gateway',
      summary: 'Meridian International, cargo facilities, service roads and the first thing every arrival sees.',
      landmarks: ['Terminal B arrivals', 'Meridian Air Cargo', 'Hangar 4', 'Gate 9'],
      gameplay: 'Opening mission, cargo jobs, travel to other cities in later chapters.',
      palette: ['#0e1118', '#1c2433', '#f0a35e', '#7cf6c9'],
    },
    {
      id: 'studio-row',
      name: 'Studio Row',
      role: 'Creative home',
      summary: 'Converted print works full of rooms with good ceilings and bad wiring. Studio 808 is the third door.',
      landmarks: ['Studio 808', 'The Current 91.7 FM', 'Print House Rehearsal', 'Mastering Lab'],
      gameplay: 'Recording sessions, production, mixing, release prep, Maya’s storyline.',
      palette: ['#171319', '#3a2230', '#f0a35e', '#d94f8a'],
    },
    {
      id: 'the-vault',
      name: 'The Vault',
      role: 'Nightlife',
      summary: 'A bank vault turned club. The room decides careers in four-hour blocks.',
      landmarks: ['The Vault', 'Basement Bar', 'Neon Alley'],
      gameplay: 'DJ sets, live shows, promoters, crew recruitment.',
      palette: ['#0b0a12', '#241a3a', '#8f6cff', '#7cf6c9'],
    },
    {
      id: 'harborline',
      name: 'Harborline',
      role: 'Industry',
      summary: 'Docks, venues, offices. Money lives here and it wants a return.',
      landmarks: ['Harborline Group', 'Pier 12', 'The Warehouse'],
      gameplay: 'Business deals, venue ownership, entrepreneur storyline.',
      palette: ['#0a1114', '#1d3238', '#8fb6ff', '#e8c76a'],
    },
    {
      id: 'crown-heights',
      name: 'Crown Heights',
      role: 'Power',
      summary: 'Glass offices above the river. Crown Records owns three floors and most of the radio.',
      landmarks: ['Crown Records', 'The Terrace', 'Voss Residence'],
      gameplay: 'Label politics, contracts, antagonism, high-stakes choices.',
      palette: ['#0d0f14', '#2a3142', '#c9d6ff', '#e8c76a'],
    },
    {
      id: 'west-depot',
      name: 'West Depot',
      role: 'Production',
      summary: 'A freight annex on the west side of Midtown. Rehearsal rooms, gear cages and a lift that has never once been fixed on time.',
      landmarks: ['West Depot', 'Room One', 'The freight lift'],
      gameplay: 'Rehearsals, load-in work, crew deals and session prep.',
      palette: ['#101316', '#242a2e', '#8fb6c9', '#e0a35e'],
    },
    {
      id: 'salt-flats',
      name: 'The Salt Flats',
      role: 'Escape',
      summary: 'Where the road ends and the crews run. Not part of the opening story — it is waiting.',
      landmarks: ['Flats Straight', 'The Pit', 'Route 9 Diner'],
      gameplay: 'Street racing, customization, crews and meets (chapter two).',
      palette: ['#181410', '#3a2f22', '#f0a35e', '#d94f8a'],
    },
    {
      id: 'old-meridian',
      name: 'Old Meridian',
      role: 'Roots',
      summary: 'Row houses, community radio, the hall where everybody’s first show happened.',
      landmarks: ['Meridian Community Hall', 'Aunt Marisol’s kitchen', 'River Steps'],
      gameplay: 'Home base, community reputation, family storyline.',
      palette: ['#12100c', '#33291f', '#e8c76a', '#7cf6c9'],
    },
  ],
  factions: [
    {
      id: 'studio-808',
      series: 'Maya Osei’s independent collective',
      stance: 'ally',
      goal: 'Keep ownership and prove Meridian sound can travel without a major label.',
    },
    {
      id: 'crown-records',
      series: 'Major label',
      stance: 'rival',
      goal: 'Own the city’s catalog and the stations that play it.',
    },
    {
      id: 'the-vault',
      series: 'Nightlife institution',
      stance: 'neutral',
      goal: 'Keep the room full and the door relevant.',
    },
    {
      id: 'harborline-group',
      series: 'Venue and property capital',
      stance: 'neutral',
      goal: 'Buy the block before the block knows it is for sale.',
    },
    {
      id: 'air-cargo',
      series: 'Meridian Air Cargo crew',
      stance: 'ally',
      goal: 'Move freight, protect the crew, keep the airport running.',
    },
    {
      id: 'flats-crews',
      series: 'Salt Flats racing crews',
      stance: 'dormant',
      goal: 'Speed, respect, and a reason to be outside the city.',
    },
  ],
  timeline: [
    { year: '12 years ago', event: 'Maya Osei opens Studio 808 in a former print works on Studio Row.' },
    { year: '9 years ago', event: 'Crown Records buys 91.7 The Current and two smaller stations.' },
    { year: '5 years ago', event: 'Meridian International opens Terminal B; cargo traffic doubles.' },
    { year: '2 years ago', event: 'The Vault reopens in a disused bank; Skye Adeyemi becomes resident.' },
    { year: '14 months ago', event: 'Maya’s biggest artist signs to Crown Records and leaves the collective.' },
    { year: 'Tonight', event: 'You land at Meridian International with one contact and no session booked.' },
  ],
  glossary: [
    { term: '808', meaning: 'The drum machine, the room, and the promise that low end is not optional.' },
    { term: 'The Current', meaning: '91.7 FM. The station that decides what the city hears first.' },
    { term: 'A room', meaning: 'A confirmed session. In Meridian, having a room is having a career.' },
    { term: 'Masters', meaning: 'The recordings you own. The difference between a hit and a job.' },
  ],
};

export const VISUAL_IDENTITY = {
  summary:
    'Sodium warmth against cold glass. Practical light sources, wet asphalt reflections, and a camera that behaves like a documentary crew that was invited in.',
  palette: [
    { name: 'Runway Night', hex: '#0e1118' },
    { name: 'Tarmac Amber', hex: '#f0a35e' },
    { name: 'Signal Mint', hex: '#7cf6c9' },
    { name: 'Vault Violet', hex: '#8f6cff' },
    { name: 'Crown Steel', hex: '#8fb6ff' },
  ],
  lighting: [
    'Key light is practical: sodium poles, hangar floods, console LEDs.',
    'Fill comes from the sky and the river, never from a studio softbox.',
    'Night exteriors keep 15% detail in shadow; faces stay readable at all times.',
  ],
  materials: [
    'Wet asphalt with broken specular streaks.',
    'Painted steel, scuffed concrete, laminated safety glass.',
    'Fabric that wrinkles: no plastic-looking wardrobe.',
  ],
  camera: [
    'Third-person handheld with 4% drift at walk, 1.5% at drive.',
    'Cutscenes use 35mm and 50mm equivalents; no anamorphic flares in the opening.',
    'Dialogue coverage favours over-the-shoulder and dirty singles.',
  ],
  ui: {
    voice: 'Diegetic where possible: phone, van dash, studio console.',
    type: 'Condensed grotesque for objectives; humanist sans for dialogue.',
    rule: 'Never cover the character’s face in a story beat.',
  },
};

export const AUDIO_IDENTITY = {
  summary:
    'The score is diegetic first: what the room is playing, what the van radio is playing, what the city is leaking through the walls.',
  stems: [
    { id: 'score', role: 'Adaptive score', detail: 'Three layers (arrival, pressure, release) cross-faded by mission tension.' },
    { id: 'ambience', role: 'Ambience', detail: 'Airport, cargo shed, tarmac, studio room tone — each a looping bed with one randomised detail.' },
    { id: 'sfx', role: 'SFX', detail: 'Van engine and door, cargo latch, footsteps by surface, phone haptics.' },
    { id: 'voice', role: 'Voice', detail: 'Placeholder VO for the opening, recorded by the Audio Director’s casting pass.' },
  ],
  mix: 'Dialogue at -6 LUFS short-term, music -12, ambience -22, SFX -14. Duck music 4 dB under dialogue.',
};

export function careerById(id) {
  return CAREERS.find((career) => career.id === id) || null;
}

export function backgroundById(id) {
  return BACKGROUNDS.find((background) => background.id === id) || null;
}

export function districtById(id) {
  return LORE.districts.find((district) => district.id === id) || null;
}
