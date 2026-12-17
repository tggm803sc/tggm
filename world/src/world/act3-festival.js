/** Act III: a local career's festival lineup, stage plans and three-song receipt. */
import { applyCareerRewards } from './careers.js';
import { MOGUL_ARTISTS, readMogul } from './mogul-empire.js';
import { STADIUM_LIGHTS, STADIUM_PYRO, stadiumConfig } from './stadium-tour.js';

const record = value => value != null && typeof value === 'object' && !Array.isArray(value);
const own = (array, id) => array.find(row => row.id === id);
const fail = reason => ({ ok: false, reason });
const freezeRows = rows => Object.freeze(rows.map(Object.freeze));

export const FESTIVAL_CITIES = freezeRows([
  { id: 'charlotte', label: 'Charlotte', venue: 'Trade Street Festival Grounds', detail: 'Brick stages beneath the Queen City skyline.' },
  { id: 'hollywood', label: 'Hollywood', venue: 'Sunset Backlot Festival Grounds', detail: 'A hilltop backlot with the lights of the city below.' },
]);
export const FESTIVAL_STAGES = freezeRows([
  { id: 'foundry', label: 'Foundry Stage', slot: '6:30 PM' },
  { id: 'skyline', label: 'Skyline Stage', slot: '8:00 PM' },
]);
export const FESTIVAL_LIGHTS = STADIUM_LIGHTS;
export const FESTIVAL_PYRO = STADIUM_PYRO;
export const FESTIVAL_INPUTS = freezeRows([
  { id: 'wash', key: '1', label: 'Bring up wash' },
  { id: 'verse', key: '2', label: 'Carry the verse' },
  { id: 'crowd', key: '3', label: 'Call to crowd' },
]);
const freezeSongs = rows => freezeRows(rows.map(row => ({ ...row,
  notes: Object.freeze(row.notes), cues: Object.freeze(row.cues) })));
export const FESTIVAL_SONGS = freezeSongs([
  { id: 'streetlights', title: 'Streetlights On Trade', tempo: 92, notes: [48, 55, 60, 58, 53, 55, 63, 60],
    cues: ['wash', 'verse', 'verse', 'crowd'], texture: 'warm keys and pocket drums' },
  { id: 'open-way', title: 'The Open Way', tempo: 112, notes: [45, 52, 57, 60, 62, 60, 57, 52],
    cues: ['crowd', 'wash', 'crowd', 'verse'], texture: 'bright synth and halftime bass' },
  { id: 'we-made-it', title: 'We Made It Home', tempo: 100, notes: [50, 57, 62, 65, 67, 65, 62, 69],
    cues: ['verse', 'crowd', 'wash', 'crowd'], texture: 'rising chords and finale call' },
]);
export const FESTIVAL_CUE_WINDOW_MS = 2150;
const MIN_SIGNED_ARTISTS = FESTIVAL_STAGES.length;
const ALL_CUES = FESTIVAL_SONGS.reduce((count, song) => count + song.cues.length, 0);

function signedArtists(save) {
  const ids = new Set(readMogul(save).roster.filter(row => row.status === 'signed').map(row => row.id));
  return MOGUL_ARTISTS.filter(row => ids.has(row.id));
}

function readPlan(value, signed = MOGUL_ARTISTS) {
  if (!record(value) || !own(FESTIVAL_CITIES, value.city) || !Array.isArray(value.lineup) ||
      value.lineup.length > MOGUL_ARTISTS.length) return null;
  const config = stadiumConfig(value.config);
  if (!config) return null;
  const seen = new Set();
  const lineup = [];
  for (const entry of value.lineup) {
    if (!record(entry) || seen.has(entry.artistId) || !own(signed, entry.artistId) || !own(FESTIVAL_STAGES, entry.stageId)) return null;
    seen.add(entry.artistId);
    lineup.push({ artistId: entry.artistId, stageId: entry.stageId });
  }
  return { city: value.city, config, lineup };
}
const coversBothStages = plan => FESTIVAL_STAGES.every(stage => plan?.lineup.some(row => row.stageId === stage.id));

function readSong(value, index) {
  const song = FESTIVAL_SONGS[index];
  if (!song || !record(value) || value.id !== song.id || !Number.isInteger(value.hits) ||
      value.hits < 0 || value.hits > song.cues.length || typeof value.assisted !== 'boolean') return null;
  return { id: song.id, hits: value.hits, cues: song.cues.length, assisted: value.assisted };
}

export function scoreFestivalSong(songId, responses, assisted = false) {
  const song = own(FESTIVAL_SONGS, songId);
  if (!song || typeof assisted !== 'boolean' || !Array.isArray(responses) || responses.length !== song.cues.length) return null;
  let hits = 0;
  for (let index = 0; index < song.cues.length; index++) {
    const answer = responses[index];
    if (answer === null) continue;
    if (!record(answer) || !own(FESTIVAL_INPUTS, answer.input) ||
        !Number.isFinite(answer.elapsedMs) || answer.elapsedMs < 0 || answer.elapsedMs > Number.MAX_SAFE_INTEGER) return null;
    if ((assisted || answer.elapsedMs <= FESTIVAL_CUE_WINDOW_MS) && answer.input === song.cues[index]) hits++;
  }
  return { id: songId, hits, cues: song.cues.length, assisted };
}

function finaleReceipt(plan, songs, at) {
  const hits = songs.reduce((sum, song) => sum + song.hits, 0);
  return { plan, songs, hits, cues: ALL_CUES, hype: Math.round(hits / ALL_CUES * 100), at };
}

export function readFestival(save) {
  const raw = save?.world?.act3Festival;
  const artists = signedArtists(save);
  const plan = readPlan(raw?.plan, artists);
  const sequence = Number.isSafeInteger(raw?.sequence) && raw.sequence > 0 ? raw.sequence : 0;
  const receipts = {};
  for (const { id } of FESTIVAL_CITIES) {
    const stored = raw?.receipts?.[id];
    const pastPlan = readPlan(stored?.plan);
    if (pastPlan?.city !== id || !coversBothStages(pastPlan) || !Array.isArray(stored.songs) ||
        stored.songs.length !== FESTIVAL_SONGS.length || !Number.isFinite(stored.at)) continue;
    const songs = Array.from(stored.songs, readSong);
    if (songs.every(Boolean)) receipts[id] = finaleReceipt(pastPlan, songs, stored.at);
  }
  let active = null;
  const activePlan = readPlan(raw?.active?.plan, artists);
  if (activePlan && coversBothStages(activePlan) && !receipts[activePlan.city] &&
      sequence > 0 && raw.active.id === `festival:${activePlan.city}:${sequence}` && Array.isArray(raw.active.songs) &&
      raw.active.songs.length < FESTIVAL_SONGS.length) {
    const songs = Array.from(raw.active.songs, readSong);
    if (songs.every(Boolean)) active = { id: raw.active.id, plan: activePlan, songs };
  }
  return { plan, active, receipts, sequence };
}

export function festivalView(save) {
  const state = readFestival(save);
  const artists = signedArtists(save);
  const eligible = artists.length >= MIN_SIGNED_ARTISTS;
  const performer = typeof save?.profile?.name === 'string' ? save.profile.name.trim().slice(0, 48) || 'Jordan' : 'Jordan';
  const ready = Boolean(state.plan && coversBothStages(state.plan) && !state.receipts[state.plan.city]);
  return { ...state, artists, performer, eligible, ready, available: Boolean(save?.profile) };
}

export function applyFestivalAction(save, kind, options = {}, context = {}) {
  if (!save?.profile) return fail('Start a career before booking the festival.');
  const now = context.at ?? Date.now();
  if (!Number.isFinite(now) || now < 0) return fail('The festival clock is unavailable.');
  if (!record(options)) return fail('Choose a valid festival action.');
  const state = readFestival(save);
  const artists = signedArtists(save);
  const done = (data, line, rewards) => {
    const updated = { ...save, world: { ...save.world, act3Festival: data }, modified: now };
    return {
      ok: true,
      save: rewards ? applyCareerRewards(updated, { ...rewards, at: now }) : updated,
      line,
    };
  };
  if (kind === 'configure') {
    if (state.active) return fail('Finish or discard the active show before changing the lineup.');
    const plan = readPlan(options, artists);
    if (!plan) return fail('Choose a listed city, stage rig and signed artists without duplicate bookings.');
    if (state.receipts[plan.city]) return fail('You already headlined this city. Choose the other festival ground.');
    return done({ ...state, plan }, coversBothStages(plan)
      ? 'Festival plan saved. Both stages have a signed act.' : 'Draft saved. Book a signed act on each stage to unlock the finale.');
  }
  if (kind === 'begin') {
    if (state.active) return fail('The show has already started. Resume the next song.');
    if (!coversBothStages(state.plan) || state.receipts[state.plan?.city]) return fail('Save a signed lineup covering both stages first.');
    if (options.city !== state.plan.city) return fail('The selected festival changed. Reopen its stage.');
    if (!Number.isSafeInteger(state.sequence + 1)) return fail('The festival show counter is full.');
    const sequence = state.sequence + 1;
    return done({ ...state, sequence, active: { id: `festival:${state.plan.city}:${sequence}`, plan: state.plan, songs: [] } },
      'You’re on the bill. Start your first song when ready.');
  }
  if (kind === 'abandon') {
    if (state.active?.id !== options.showId || !state.active) return fail('There is no matching unfinished show.');
    return done({ ...state, active: null }, 'Unfinished show discarded. Your lineup is still saved.');
  }
  if (kind !== 'song') return fail('Unknown festival action.');
  const active = state.active;
  if (!active || active.id !== options.showId) return fail('Resume an active festival before filing a song.');
  const nextSong = FESTIVAL_SONGS[active.songs.length];
  if (nextSong.id !== options.songId) return fail('Play the next song in set order.');
  const receipt = scoreFestivalSong(nextSong.id, options.responses, options.assisted);
  if (!receipt) return fail('Finish every cue before filing the song.');
  const songs = [...active.songs, receipt];
  if (songs.length < FESTIVAL_SONGS.length) return done({ ...state, active: { ...active, songs } }, 'Song saved. Resume the next song here or after Continue.');
  const final = finaleReceipt(active.plan, songs, now);
  const reputation = 2 + Math.floor(final.hits / 3);
  return done({ ...state, active: null, receipts: { ...state.receipts, [active.plan.city]: final } },
    `Festival filed · ${final.hits}/${final.cues} cues · +${reputation} reputation.`,
    { reputation, xp: 45 + final.hits * 5 });
}
