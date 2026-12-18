/**
 * The Atlas of Echoes: the artifact that holds twelve realms.
 *
 * This file is the franchise registry. Every realm is original: invented name,
 * invented hazard, invented guardian, invented seal, invented cast. Nothing here
 * borrows characters, branding, dialogue, music or art from another property.
 *
 * A realm is data only. The board engine, the expedition engine and the QC pass
 * all read these rows, so adding a thirteenth realm is a data change, not a code
 * change.
 */

export const ATLAS = {
  id: 'atlas-of-echoes',
  title: 'Atlas of Echoes',
  subtitle: 'Twelve realms bound in one book',
  /** The book is found in the living room of the family home, not forced. */
  artifact: { room: 'living', label: 'Atlas of Echoes', prompt: 'Press E to read the Atlas' },
};

const realm = (row) => ({
  diceModifier: 0,
  ...row,
  board: row.board || ['start', 'trail', 'card', 'trail', 'hazard', 'trail', 'puzzle', 'camp', 'portal'],
});

export const REALMS = [
  realm({
    id: 'awakening',
    numeral: 'I',
    title: 'The Awakening',
    biome: 'jungle',
    tagline: 'The jungle remembers the first name ever spoken.',
    palette: { sky: '#0d2b23', ground: '#2f5d3a', foliage: '#1d7a4e', accent: '#e9c46a', haze: '#7fb8a4' },
    seal: { id: 'seal-awakening', name: 'Seal of First Light' },
    hazard: { id: 'hazard-mist', name: 'The Breathing Mist', effect: 'threat' },
    guardian: { id: 'guardian-thornbound', name: 'The Thornbound Warden', line: 'Name yourself, echo.' },
    companions: ['amara', 'kito'],
    deck: [
      { id: 'card-trail', title: 'Old Trail', text: 'A path that has waited years for feet.', threat: -1, hand: 'trail-token' },
      { id: 'card-rain', title: 'Warm Rain', text: 'The canopy drinks and the mist thickens.', threat: 2, hand: null },
      { id: 'card-drum', title: 'Distant Drum', text: 'Something keeps time deeper in.', threat: 1, hand: 'echo-chip' },
    ],
    unlock: { sealsRequired: 0 },
  }),
  realm({
    id: 'wild-kingdom',
    numeral: 'II',
    title: 'Wild Kingdom',
    biome: 'savanna',
    tagline: 'Every creature here knows your heartbeat already.',
    palette: { sky: '#2b1d10', ground: '#8c6b3f', foliage: '#b98b3e', accent: '#f4a261', haze: '#d9b382' },
    seal: { id: 'seal-wild', name: 'Seal of the Long Grass' },
    hazard: { id: 'hazard-stampede', name: 'The Stampede Line', effect: 'threat' },
    guardian: { id: 'guardian-maned', name: 'The Maned Keeper', line: 'Walk softly or do not walk.' },
    companions: ['kito', 'sable'],
    deck: [
      { id: 'card-herd', title: 'Herd Crossing', text: 'The grass parts for a thousand hooves.', threat: 1, hand: null },
      { id: 'card-spring', title: 'Hidden Spring', text: 'Cold water and a moment of quiet.', threat: -2, hand: 'water-skin' },
      { id: 'card-cub', title: 'A Lost Cub', text: 'It follows you now. It will not be left.', threat: 0, hand: 'cub' },
    ],
    unlock: { sealsRequired: 1 },
  }),
  realm({
    id: 'beyond-stars',
    numeral: 'III',
    title: 'Beyond the Stars',
    biome: 'void',
    tagline: 'The sky is a door left open by someone else.',
    palette: { sky: '#050a1c', ground: '#1b2340', foliage: '#4a5fa8', accent: '#9be7ff', haze: '#6f7fd0' },
    seal: { id: 'seal-stars', name: 'Seal of the Quiet Orbit' },
    hazard: { id: 'hazard-vacuum', name: 'The Thin Dark', effect: 'stamina' },
    guardian: { id: 'guardian-orbit', name: 'The Orbit Singer', line: 'You are late by a thousand years.' },
    companions: ['orin', 'vale'],
    deck: [
      { id: 'card-comet', title: 'Comet Shard', text: 'It hums a note you almost know.', threat: 0, hand: 'star-shard' },
      { id: 'card-drift', title: 'Long Drift', text: 'No ground, no sound, no up.', threat: 2, hand: null },
      { id: 'card-signal', title: 'Signal', text: 'Three pulses. Then three more.', threat: -1, hand: 'beacon' },
    ],
    unlock: { sealsRequired: 2 },
  }),
  realm({
    id: 'hollow-house',
    numeral: 'IV',
    title: 'The Hollow House',
    biome: 'house',
    tagline: 'The house has been waiting with the lights on.',
    palette: { sky: '#120b12', ground: '#3a2a31', foliage: '#6b4a55', accent: '#f2c14e', haze: '#8d6b7a' },
    seal: { id: 'seal-hollow', name: 'Seal of the Last Room' },
    hazard: { id: 'hazard-hollow', name: 'The Hollow Knock', effect: 'threat' },
    guardian: { id: 'guardian-keeper', name: 'The Keeper of Doors', line: 'You have been here before.' },
    companions: ['amara', 'vale'],
    deck: [
      { id: 'card-candle', title: 'One Candle', text: 'It burns without shortening.', threat: -1, hand: 'candle' },
      { id: 'card-knock', title: 'Three Knocks', text: 'The hallway lengthens.', threat: 2, hand: null },
      { id: 'card-photo', title: 'A Photograph', text: 'Everyone in it is facing away.', threat: 1, hand: 'photo' },
    ],
    unlock: { sealsRequired: 3 },
  }),
  realm({
    id: 'forgotten-island',
    numeral: 'V',
    title: 'Forgotten Island',
    biome: 'island',
    tagline: 'The tide keeps taking the map away.',
    palette: { sky: '#0a2733', ground: '#c2b280', foliage: '#2e8b6f', accent: '#ffd166', haze: '#7fc9c2' },
    seal: { id: 'seal-island', name: 'Seal of the Second Shore' },
    hazard: { id: 'hazard-tide', name: 'The Returning Tide', effect: 'stamina' },
    guardian: { id: 'guardian-reef', name: 'The Reef Choir', line: 'Sing back or sink.' },
    companions: ['kito', 'orin'],
    deck: [
      { id: 'card-driftwood', title: 'Driftwood', text: 'Someone carved a name into it.', threat: 0, hand: 'driftwood' },
      { id: 'card-squall', title: 'Squall', text: 'The island leans.', threat: 2, hand: null },
      { id: 'card-shell', title: 'Shell Choir', text: 'Hold it up and the wind answers.', threat: -2, hand: 'shell' },
    ],
    unlock: { sealsRequired: 4 },
  }),
  realm({
    id: 'city-of-gold',
    numeral: 'VI',
    title: 'City of Gold',
    biome: 'city',
    tagline: 'Everything that shines here is counting something.',
    palette: { sky: '#1c1206', ground: '#7a5a1e', foliage: '#c9982f', accent: '#ffe28a', haze: '#c9a24a' },
    seal: { id: 'seal-gold', name: 'Seal of the Quiet Vault' },
    hazard: { id: 'hazard-glitter', name: 'Gold Fever', effect: 'threat' },
    guardian: { id: 'guardian-mint', name: 'The Mint Warden', line: 'Weigh your hands.' },
    companions: ['sable', 'vale'],
    deck: [
      { id: 'card-coin', title: 'A Single Coin', text: 'It is warm and it is heavier than it should be.', threat: 1, hand: 'coin' },
      { id: 'card-market', title: 'Night Market', text: 'Trade a secret for a way through.', threat: -1, hand: 'map-fragment' },
      { id: 'card-collapse', title: 'Tunnel Collapse', text: 'The city closes a door behind you.', threat: 2, hand: null },
    ],
    unlock: { sealsRequired: 5 },
  }),
  realm({
    id: 'temple-of-time',
    numeral: 'VII',
    title: 'Temple of Time',
    biome: 'temple',
    tagline: 'The stairs go up into yesterday.',
    palette: { sky: '#101828', ground: '#4a4a55', foliage: '#6d7d94', accent: '#a8d8ff', haze: '#8b9bb4' },
    seal: { id: 'seal-time', name: 'Seal of the Still Hour' },
    hazard: { id: 'hazard-loop', name: 'The Closed Loop', effect: 'threat' },
    guardian: { id: 'guardian-clock', name: 'The Hour Keeper', line: 'You have already answered.' },
    companions: ['orin', 'amara'],
    deck: [
      { id: 'card-gear', title: 'A Loose Gear', text: 'It fits a machine the size of a city.', threat: 0, hand: 'gear' },
      { id: 'card-rewind', title: 'A Step Backwards', text: 'You undo one bad choice. The temple notices.', threat: 1, hand: null },
      { id: 'card-second', title: 'Borrowed Second', text: 'Spend it and time pays you.', threat: -2, hand: 'second' },
    ],
    unlock: { sealsRequired: 6 },
  }),
  realm({
    id: 'tiny-world',
    numeral: 'VIII',
    title: 'Tiny World',
    biome: 'garden',
    tagline: 'You are the size of a seed and everything is polite about it.',
    palette: { sky: '#0f2418', ground: '#3d6b3a', foliage: '#6fbf5f', accent: '#ffd6a5', haze: '#9fd6a0' },
    seal: { id: 'seal-tiny', name: 'Seal of the Small Door' },
    hazard: { id: 'hazard-dew', name: 'The Dew Flood', effect: 'stamina' },
    guardian: { id: 'guardian-beetle', name: 'The Beetle Parliament', line: 'State your business, giant.' },
    companions: ['kito', 'sable'],
    deck: [
      { id: 'card-leaf', title: 'A Leaf Boat', text: 'It seats exactly one.' , threat: 0, hand: 'leaf' },
      { id: 'card-dew', title: 'Dewfall', text: 'A river arrives from above.', threat: 2, hand: null },
      { id: 'card-ant', title: 'An Ant Named Later', text: 'It remembers the way back.', threat: -1, hand: 'ant' },
    ],
    unlock: { sealsRequired: 7 },
  }),
  realm({
    id: 'lost-dimensions',
    numeral: 'IX',
    title: 'Lost Dimensions',
    biome: 'fold',
    tagline: 'The room has a side you were not shown.',
    palette: { sky: '#140a24', ground: '#3a2a5c', foliage: '#7a5fbd', accent: '#ff9be7', haze: '#9b7bd6' },
    seal: { id: 'seal-dimensions', name: 'Seal of the Fourth Wall' },
    hazard: { id: 'hazard-fold', name: 'The Fold', effect: 'threat' },
    guardian: { id: 'guardian-angle', name: 'The Angle That Waits', line: 'Mind the corner you are standing in.' },
    companions: ['orin', 'vale'],
    deck: [
      { id: 'card-corner', title: 'A Spare Corner', text: 'Fold it into a door.', threat: -1, hand: 'corner' },
      { id: 'card-mirror', title: 'Mirror Step', text: 'You meet yourself leaving.', threat: 1, hand: null },
      { id: 'card-chalk', title: 'Chalk Line', text: 'It stays where you drew it, mostly.', threat: 0, hand: 'chalk' },
    ],
    unlock: { sealsRequired: 8 },
  }),
  realm({
    id: 'world-party',
    numeral: 'X',
    title: 'World Party',
    biome: 'festival',
    tagline: 'Twelve nations, one drum line, no curfew.',
    palette: { sky: '#2a1030', ground: '#6d2a6a', foliage: '#d94f8a', accent: '#ffd166', haze: '#e07aa8' },
    seal: { id: 'seal-party', name: 'Seal of the Last Dance' },
    hazard: { id: 'hazard-crowd', name: 'The Crowd Wave', effect: 'threat' },
    guardian: { id: 'guardian-drummer', name: 'The First Drummer', line: 'Keep the beat and you keep your name.' },
    companions: ['amara', 'sable'],
    deck: [
      { id: 'card-lantern', title: 'Paper Lantern', text: 'Write a wish; it will be read aloud.', threat: -1, hand: 'lantern' },
      { id: 'card-stampede', title: 'Crowd Surge', text: 'The street moves without you.', threat: 2, hand: null },
      { id: 'card-ribbon', title: 'Winning Ribbon', text: 'Someone else’s luck, lent to you.', threat: 0, hand: 'ribbon' },
    ],
    unlock: { sealsRequired: 9 },
  }),
  realm({
    id: 'expedition',
    numeral: 'XI',
    title: 'Expedition',
    biome: 'tundra',
    tagline: 'The map ends where the white begins.',
    palette: { sky: '#0d1b26', ground: '#c9d6dd', foliage: '#8fa9b8', accent: '#7fd4ff', haze: '#dbe9ef' },
    seal: { id: 'seal-expedition', name: 'Seal of the White Line' },
    hazard: { id: 'hazard-cold', name: 'The Long Cold', effect: 'stamina' },
    guardian: { id: 'guardian-cairn', name: 'The Cairn Keeper', line: 'Add a stone or take one.' },
    companions: ['vale', 'kito'],
    deck: [
      { id: 'card-rope', title: 'Good Rope', text: 'The kind that holds.', threat: -1, hand: 'rope' },
      { id: 'card-whiteout', title: 'Whiteout', text: 'The world loses its edges.', threat: 2, hand: null },
      { id: 'card-flare', title: 'Flare', text: 'Red light on white ground.', threat: 0, hand: 'flare' },
    ],
    unlock: { sealsRequired: 10 },
  }),
  realm({
    id: 'infinite-worlds',
    numeral: 'XII',
    title: 'Infinite Worlds',
    biome: 'multiverse',
    tagline: 'Every realm you finished is still playing somewhere.',
    palette: { sky: '#050914', ground: '#24304f', foliage: '#5b7bd5', accent: '#b8f2ff', haze: '#7f9be0' },
    seal: { id: 'seal-infinite', name: 'Seal of the Open Book' },
    hazard: { id: 'hazard-echo', name: 'Echo Storm', effect: 'threat' },
    guardian: { id: 'guardian-book', name: 'The Book Itself', line: 'Turn the page, then.' },
    companions: ['amara', 'orin'],
    deck: [
      { id: 'card-page', title: 'A Loose Page', text: 'It describes this moment, slightly wrong.', threat: 0, hand: 'page' },
      { id: 'card-storm', title: 'Echo Storm', text: 'Every choice you did not make arrives at once.', threat: 3, hand: null },
      { id: 'card-thread', title: 'Golden Thread', text: 'Follow it back to a place you know.', threat: -2, hand: 'thread' },
    ],
    unlock: { sealsRequired: 11 },
  }),
  // ---- The 2027 expansions: six realms with their own topology -------------
  realm({
    id: 'forgotten-sands',
    numeral: 'XIII',
    title: 'The Forgotten Sands',
    biome: 'desert',
    tagline: 'The rooms were buried on purpose, and the doors still work.',
    palette: { sky: '#2a1c0c', ground: '#b58a4e', foliage: '#8c6733', accent: '#ffcf7a', haze: '#d8b078' },
    seal: { id: 'seal-sands', name: 'Seal of the Buried Door' },
    hazard: { id: 'hazard-heat', name: 'The Heat Shimmer', effect: 'stamina' },
    guardian: { id: 'guardian-sand', name: 'The Sand-Chamber Keeper', line: 'Every room you enter was already yours.' },
    companions: ['amara', 'sable'],
    deck: [
      { id: 'card-sand', title: 'A Handful of Sand', text: 'It is warmer than the air.', threat: 0, hand: 'sand' },
      { id: 'card-door', title: 'A Door in the Dune', text: 'It was not there a moment ago.', threat: -1, hand: 'door' },
      { id: 'card-dry', title: 'Dry Throat', text: 'The water is a room away and the room is lost.', threat: 2, hand: null },
    ],
    unlock: { sealsRequired: 0 },
    expansion: true,
  }),
  realm({
    id: 'outer-reach',
    numeral: 'XIV',
    title: 'The Outer Reach',
    biome: 'station',
    tagline: 'The hull is a map. The vacuum is the margin.',
    palette: { sky: '#04070f', ground: '#2a3242', foliage: '#5f7a94', accent: '#8fe9ff', haze: '#59738a' },
    seal: { id: 'seal-reach', name: 'Seal of the Far Airlock' },
    hazard: { id: 'hazard-vacuum', name: 'The Thin Dark', effect: 'stamina' },
    guardian: { id: 'guardian-reactor', name: 'The Reactor Choir', line: 'You are standing in the part that keeps us alive.' },
    companions: ['orin', 'vale'],
    deck: [
      { id: 'card-manifest', title: 'Cargo Manifest', text: 'Your name is on it, dated tomorrow.', threat: 0, hand: 'manifest' },
      { id: 'card-breach', title: 'Breach Alarm', text: 'Two decks away and closing.', threat: 2, hand: null },
      { id: 'card-airlock', title: 'Airlock Key', text: 'One turn, then wait for the pressure.', threat: -2, hand: 'key' },
    ],
    unlock: { sealsRequired: 1 },
    expansion: true,
  }),
  realm({
    id: 'frozen-dominion',
    numeral: 'XV',
    title: 'Frozen Dominion',
    biome: 'ice',
    tagline: 'The water is patient and the ice is not.',
    palette: { sky: '#0a1722', ground: '#cfe3ee', foliage: '#8fb6cb', accent: '#9be8ff', haze: '#dcecf4' },
    seal: { id: 'seal-frozen', name: 'Seal of the Last Cairn' },
    hazard: { id: 'hazard-whiteout', name: 'The Whiteout', effect: 'stamina' },
    guardian: { id: 'guardian-floe', name: 'The Cairn Under the Ice', line: 'Add a stone. Then the storm will let you pass.' },
    companions: ['vale', 'kito'],
    deck: [
      { id: 'card-stone', title: 'A Warm Stone', text: 'It should not be warm.', threat: -1, hand: 'stone' },
      { id: 'card-ice', title: 'Ice That Sings', text: 'It cracks in a rhythm you recognise.', threat: 1, hand: null },
      { id: 'card-line', title: 'A Rope to the Next Floe', text: 'Tied by someone who left it for you.', threat: -2, hand: 'rope' },
    ],
    unlock: { sealsRequired: 2 },
    expansion: true,
  }),
  realm({
    id: 'sunken-realm',
    numeral: 'XVI',
    title: 'The Sunken Realm',
    biome: 'flooded',
    tagline: 'The cave filled up and kept its shape.',
    palette: { sky: '#04161a', ground: '#1f4e4a', foliage: '#2f7a6b', accent: '#7fe8c9', haze: '#4f9c8d' },
    seal: { id: 'seal-sunken', name: 'Seal of the Dry Room' },
    hazard: { id: 'hazard-flood', name: 'The Rising Water', effect: 'stamina' },
    guardian: { id: 'guardian-tide', name: 'The Room That Stayed Dry', line: 'Breathe. Then tell me why you came.' },
    companions: ['kito', 'orin'],
    deck: [
      { id: 'card-air', title: 'A Pocket of Air', text: 'Enough for one more decision.', threat: -2, hand: 'air' },
      { id: 'card-current', title: 'A Cold Current', text: 'It knows a shorter way and will not share it.', threat: 2, hand: null },
      { id: 'card-lamp', title: 'A Waterproof Lamp', text: 'Someone left it burning.', threat: 0, hand: 'lamp' },
    ],
    unlock: { sealsRequired: 3 },
    expansion: true,
  }),
  realm({
    id: 'hollow-realm',
    numeral: 'XVII',
    title: 'The Hollow Realm',
    biome: 'maze',
    tagline: 'A perfect maze with one room at the centre.',
    palette: { sky: '#100a10', ground: '#3b2f39', foliage: '#6b5364', accent: '#f4b8d0', haze: '#8b6d80' },
    seal: { id: 'seal-hollow-realm', name: 'Seal of the Centre Room' },
    hazard: { id: 'hazard-knock', name: 'The Hollow Knock', effect: 'threat' },
    guardian: { id: 'guardian-centre', name: 'The Room at the Centre', line: 'You took the long way. Everyone does.' },
    companions: ['amara', 'vale'],
    deck: [
      { id: 'card-mirror', title: 'A Mirror That Waits', text: 'You are one step behind yourself.', threat: 1, hand: 'mirror' },
      { id: 'card-knock', title: 'Three Knocks', text: 'They come from the room you just left.', threat: 2, hand: null },
      { id: 'card-thread', title: 'A Thread Through the Maze', text: 'It goes both ways.', threat: -2, hand: 'thread' },
    ],
    unlock: { sealsRequired: 4 },
    expansion: true,
  }),
];

export const REALM_IDS = REALMS.map((row) => row.id);

export function realmById(id) {
  return REALMS.find((row) => row.id === id) || null;
}

/** Realms the Atlas will open, in order, given how many seals are already held. */
export function unlockedRealms(seals = []) {
  const count = new Set(seals || []).size;
  return REALMS.filter((row) => count >= (row.unlock?.sealsRequired ?? 0));
}

export function nextLockedRealm(seals = []) {
  const count = new Set(seals || []).size;
  return REALMS.find((row) => count < (row.unlock?.sealsRequired ?? 0)) || null;
}

/** The full Atlas record the artifact shows: realms, seals, progress. */
export function atlasSummary(mystic = {}) {
  const seals = mystic?.seals || [];
  const runs = mystic?.runs || {};
  return REALMS.map((row) => ({
    id: row.id,
    numeral: row.numeral,
    title: row.title,
    biome: row.biome,
    tagline: row.tagline,
    palette: row.palette,
    sealName: row.seal.name,
    hazardName: row.hazard.name,
    unlocked: seals.length >= (row.unlock?.sealsRequired ?? 0),
    completed: seals.includes(row.seal.id),
    runs: runs[row.id] || 0,
  }));
}
