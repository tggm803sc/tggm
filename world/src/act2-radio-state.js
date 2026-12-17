export const ACT2_CYPHER_SPOTS = Object.freeze([
  Object.freeze({ id: 'chester', sceneId: 'scene-neighborhood', x: 54, z: 20.8, radius: 1.5, label: 'Chester Park Cypher' }),
  Object.freeze({ id: 'charlotte', sceneId: 'scene-district', x: -82.5, z: 23, radius: 1.5, label: 'Charlotte West End Cypher' }),
]);

const freeze = Object.freeze;
export const RADIO_CITIES = freeze({
  chester: freeze({
    label: 'Chester', frequency: '91.7 FM', show: 'Park Bench Radio', dj: 'DJ Cedar',
    opponent: 'Cee Lantern', bpm: 96, color: '#b9ed86', minor: [45, 48, 52, 43],
    tracks: freeze([
      ['Porch Light Bounce', 'DJ Cedar', 'Windows down, Chester. This one is for the Main Street ride home.'],
      ['Blacktop in July', 'Cee Lantern', 'Fresh cut from the park circle. The snare comes in late on purpose.'],
      ['Exit 78 After Dark', 'The Cedar Collective', 'Keep it local. The park cypher is rolling on the south side tonight.'],
    ]),
    rounds: freeze([
      ['The porch lights come up when this whole block sings.', 'Ground it', 'Run it back', 'Go big', 0],
      ['I left a little space. Let’s see what you put in it.', 'Hold back', 'Flip the rhyme', 'Close it out', 1],
      ['Last verse, no rush. What’s your promise to the block?', 'Chase a trend', 'Repeat the hook', 'Bring it home', 2],
    ]),
  }),
  charlotte: freeze({
    label: 'Charlotte', frequency: '104.5 FM', show: 'West End After Hours', dj: 'DJ Vela',
    opponent: 'Metro June', bpm: 112, color: '#aabbff', minor: [40, 43, 47, 50],
    tracks: freeze([
      ['Queen City Halftime', 'DJ Vela', 'West End, stay close. This bass line is holding up the whole block.'],
      ['Blue Line Blink', 'Metro June', 'From the queue outside the showcase: a sharp little cut with room to breathe.'],
      ['Skyline Switch', 'Midnight Platforms', 'Same city, new pocket. Meet the next voices at the West End circle.'],
    ]),
    rounds: freeze([
      ['You see that skyline? Every window has a different story.', 'Stay quiet', 'Name your block', 'Double the tempo', 1],
      ['The train goes past but I’m still right here on the beat.', 'Ride the pocket', 'Rush the rhyme', 'Switch subjects', 0],
      ['My whole crew showed up. What are you leaving them with?', 'Call it finished', 'Take the spotlight', 'Pass the mic', 2],
    ]),
  }),
});
export const RADIO_SLOT_MS = 20_000;
export const CYPHER_ROUNDS = 3;
export const CYPHER_CUES = 8;
const CUES_BY_CITY = freeze({
  chester: freeze([[0, 1, 0, 2, 1, 0, 2, 1], [1, 0, 2, 0, 2, 1, 1, 0], [2, 1, 0, 1, 2, 2, 0, 1]]),
  charlotte: freeze([[2, 0, 1, 2, 2, 1, 0, 2], [0, 2, 0, 1, 2, 1, 0, 1], [1, 0, 2, 1, 0, 2, 1, 2]]),
});
export const CYPHER_TOKENS = freeze(['Flow', 'Flip', 'Finish']);
const asCity = (value) => Object.hasOwn(RADIO_CITIES, value) ? value : 'chester';
const count = (value, max = 9999) => Number.isFinite(value) ? Math.max(0, Math.min(max, Math.trunc(value))) : 0;
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const IDs = /^(chester|charlotte)-[0-9]{1,18}$/;
const CLAPS = /^(chester|charlotte):[0-9]{1,18}$/;
const ownId = (value) => typeof value === 'string' && IDs.test(value);
const absoluteTime = (value) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

export function normalizeAct2Radio(value) {
  const previous = value && typeof value === 'object' ? value : {};
  const scores = {};
  for (const city of Object.keys(RADIO_CITIES)) {
    const old = previous.cities?.[city] ?? {};
    const plays = count(old.plays);
    scores[city] = {
      plays, wins: count(old.wins, plays), best: count(old.best, 138),
      lastScore: count(old.lastScore, 138), lastOpponent: count(old.lastOpponent, 138),
    };
  }
  const seen = Array.isArray(previous.reacts) ? previous.reacts : [];
  // High-water marks make replay of an old match impossible even after many seasons.
  const lastSerial = Object.fromEntries(Object.keys(RADIO_CITIES).map(id => [
    id, Number.isSafeInteger(previous.lastSerial?.[id]) ? Math.max(0, previous.lastSerial[id]) : 0,
  ]));
  return { station: asCity(previous.station), cities: scores, lastSerial,
    reacts: [...new Set(seen.filter(id => typeof id === 'string' && CLAPS.test(id)))].slice(-24),
    hype: count(previous.hype),
  };
}

export function tuneAct2Radio(state, cityId) {
  return { ...normalizeAct2Radio(state), station: asCity(cityId) };
}

function cleanTitle(text) {
  return typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64) : '';
}

export function getAct2Broadcast(cityId, nowMs = Date.now(), releases = []) {
  const city = asCity(cityId);
  const spec = RADIO_CITIES[city];
  const released = Array.isArray(releases) ? releases.slice(0, 6).map(row => cleanTitle(row?.title)).filter(Boolean) : [];
  const records = released.length
    ? [...spec.tracks, ...new Set(released)].map(row => Array.isArray(row) ? row
      : [row, 'Jordan', 'A local career release has entered rotation. You’re hearing a new station arrangement.'])
    : spec.tracks;
  const now = absoluteTime(nowMs);
  const slot = Math.floor(now / RADIO_SLOT_MS);
  const index = (slot + (city === 'charlotte' ? 1 : 0)) % records.length;
  const [title, artist, commentary] = records[index];
  const elapsedMs = now % RADIO_SLOT_MS;
  return { id: `${city}:${slot}`, city, dj: spec.dj, show: spec.show, frequency: spec.frequency,
    title, artist, commentary, durationMs: RADIO_SLOT_MS, elapsedMs, bpm: spec.bpm,
    notes: spec.minor.map(note => note + index % 4), audioSeed: index };
}

export function reactToAct2Broadcast(value, broadcast) {
  const state = normalizeAct2Radio(value);
  const id = broadcast?.id;
  if (typeof id !== 'string' || !CLAPS.test(id) || state.reacts.includes(id)) return { ok: false, state };
  return { ok: true, state: { ...state, hype: count(state.hype + 1), reacts: [...state.reacts, id].slice(-24) } };
}

export function createAct2Cypher(cityId, nowMs = Date.now(), crew = null) {
  const city = asCity(cityId);
  const serial = Math.max(1, absoluteTime(nowMs));
  return { id: `${city}-${serial}`, city, round: 0, parts: [], hits: {}, mistakes: 0,
    lastMistake: -Infinity, choice: null, stage: 'bars',
    ...(crew?.hype === true || crew?.security === true ? { crew: { hype: crew.hype === true, security: crew.security === true }, shieldSpent: false } : {}) };
}

export function act2CypherCues(battle) {
  const city = asCity(battle?.city);
  const round = Number.isInteger(battle?.round) ? Math.max(0, Math.min(CYPHER_ROUNDS - 1, battle.round)) : 0;
  const interval = Math.round(60_000 / RADIO_CITIES[city].bpm);
  const pattern = CUES_BY_CITY[city][round];
  return pattern.map((token, index) => ({ token, at: interval * (1 + index), index }));
}

export function act2CypherBarsDuration(battle) {
  return act2CypherCues(battle).at(-1).at + 380;
}

export function tapAct2Cypher(battle, token, elapsedMs) {
  if (battle?.stage !== 'bars' || !integer(token, 0, 2) || !Number.isFinite(elapsedMs)
      || elapsedMs < 0 || elapsedMs > act2CypherBarsDuration(battle)) return battle;
  const limit = battle.crew?.hype ? 275 : 235;
  const cue = act2CypherCues(battle).reduce((nearest, item) =>
    Math.abs(item.at - elapsedMs) <= limit && (!nearest || Math.abs(item.at - elapsedMs) < Math.abs(nearest.at - elapsedMs)) ? item : nearest, null);
  if (!cue) {
    if (elapsedMs - battle.lastMistake < 250) return battle;
    if (battle.crew?.security && !battle.shieldSpent) return { ...battle, shieldSpent: true, lastMistake: elapsedMs };
    return { ...battle, mistakes: Math.min(8, battle.mistakes + 1), lastMistake: elapsedMs };
  }
  if (Object.hasOwn(battle.hits, cue.index)) return battle;
  const points = cue.token !== token ? 0 : Math.abs(cue.at - elapsedMs) <= 100 ? 5 : 3;
  return { ...battle, hits: { ...battle.hits, [cue.index]: points } };
}

export function endAct2CypherBars(battle, elapsedMs) {
  if (battle?.stage !== 'bars' || elapsedMs < act2CypherBarsDuration(battle)) return battle;
  return { ...battle, stage: 'reply' };
}

export function answerAct2Cypher(battle, choice) {
  if (battle?.stage !== 'reply' || !integer(choice, 0, 2)) return battle;
  const city = RADIO_CITIES[asCity(battle.city)];
  const [, , , , favorite] = city.rounds[battle.round];
  const timing = Math.max(0, Object.values(battle.hits).reduce((sum, points) => sum + points, 0) - battle.mistakes * 2);
  const reply = choice === favorite ? 6 : 2;
  const rival = [29, 33, 35][battle.round] + (battle.city === 'charlotte' ? 3 : 0);
  const parts = [...battle.parts, { timing, reply, rival, choice }];
  if (parts.length === CYPHER_ROUNDS) return { ...battle, parts, stage: 'complete', choice };
  return { ...battle, parts, round: battle.round + 1, hits: {}, mistakes: 0,
    lastMistake: -Infinity, choice, stage: 'bars', ...(battle.crew ? { shieldSpent: false } : {}) };
}

export function settleAct2Cypher(value, battle) {
  const state = normalizeAct2Radio(value);
  if (battle?.stage !== 'complete' || !ownId(battle.id) || battle.city !== asCity(battle.city)
    || !battle.id.startsWith(battle.city + '-') || battle.parts?.length !== CYPHER_ROUNDS
    || !battle.parts.every(part => integer(part?.timing, 0, 40) && [2, 6].includes(part.reply) && integer(part.rival, 26, 40))) {
    return { ok: false, state };
  }
  const serial = Number(battle.id.slice(battle.city.length + 1));
  if (!Number.isSafeInteger(serial) || serial <= state.lastSerial[battle.city]) return { ok: false, state };
  const player = battle.parts.reduce((sum, part) => sum + part.timing + part.reply, 0);
  const opponent = battle.parts.reduce((sum, part) => sum + part.rival, 0);
  const verdict = player > opponent ? 'win' : player < opponent ? 'loss' : 'draw';
  const old = state.cities[battle.city];
  const city = { plays: count(old.plays + 1), wins: count(old.wins + Number(verdict === 'win')),
    best: Math.max(old.best, player), lastScore: player, lastOpponent: opponent };
  const hype = verdict === 'win' ? 3 : verdict === 'draw' ? 2 : 1;
  return { ok: true, player, opponent, verdict, hype, state: { ...state,
    cities: { ...state.cities, [battle.city]: city }, hype: count(state.hype + hype),
    lastSerial: { ...state.lastSerial, [battle.city]: serial },
  } };
}
