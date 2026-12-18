import { studioMoodletBonus } from './moodlets.js';
/**
 * Bedroom producer career.
 *
 * The first playable slice of the music career: buy the gear you can afford,
 * make a beat on a 16-step grid, record a take, collaborate with a neighbour,
 * play a local set, and put the finished take out as a release. Releases go
 * through the existing `addRelease` writer, so the Sound Studio's master list
 * and this career are the same list — there is no second release catalog.
 *
 * All randomness is seeded, so a beat made from a given seed is the same beat in
 * the browser, in a test and after a reload.
 */
import { readSlice, writeSlice } from './life-save.js';
import { addRelease } from '../save.js';
import { readApartment, NEIGHBORS } from './apartments.js';
import { readEducation } from './education.js';

export const GEAR = Object.freeze([
  { id: 'laptop', name: 'Second-hand laptop', slot: 'computer', price: 0, quality: 1, included: true, blurb: 'It runs one plugin at a time if you are patient.' },
  { id: 'headphones', name: 'Closed-back headphones', slot: 'monitoring', price: 120, quality: 1, blurb: 'The earpads are replacement. The cable is not.' },
  { id: 'interface', name: 'Two-channel interface', slot: 'input', price: 260, quality: 2, blurb: 'Two inputs, one of them quiet.' },
  { id: 'midi', name: '25-key MIDI keyboard', slot: 'controller', price: 220, quality: 2, blurb: 'Small enough for a desk, big enough for chords.' },
  { id: 'mic', name: 'Large-diaphragm microphone', slot: 'microphone', price: 340, quality: 2, blurb: 'Needs a quiet room and a stand you do not have yet.' },
  { id: 'monitors', name: 'Pair of nearfields', slot: 'monitoring', price: 480, quality: 3, blurb: 'The room is still the weak link.' },
  { id: 'treatment', name: 'Foam and a heavy curtain', slot: 'room', price: 300, quality: 2, blurb: 'Not a studio. Closer than it was.' },
  { id: 'preamp', name: 'Single-channel preamp', slot: 'input', price: 620, quality: 3, blurb: 'Makes one microphone sound like a better microphone.' },
]);

export const BEAT_STYLES = Object.freeze([
  { id: 'boom-bap', label: 'Boom bap', bpm: 88, key: 'A minor', swing: 0.18, blurb: 'Dusty drums, one sampled chord, room to rap.' },
  { id: 'trap-soul', label: 'Trap soul', bpm: 140, key: 'F minor', swing: 0, blurb: 'Rolling hats, sub bass, a vocal chopped to a texture.' },
  { id: 'quiet-storm', label: 'Quiet storm', bpm: 72, key: 'D major', swing: 0.1, blurb: 'Rhodes, brushed drums, a slow chord change.' },
  { id: 'drill', label: 'Drill', bpm: 142, key: 'G minor', swing: 0, blurb: 'Sliding 808s and a pattern that leans forward.' },
  { id: 'house', label: 'House', bpm: 124, key: 'C minor', swing: 0.04, blurb: 'Four on the floor, offbeat hats, no apologies.' },
  { id: 'lo-fi', label: 'Lo-fi', bpm: 78, key: 'E minor', swing: 0.22, blurb: 'Tape hiss, a lazy kick, and a bar that repeats.' },
]);

export const RANKS = Object.freeze([
  { xp: 0, label: 'Bedroom beginner' },
  { xp: 180, label: 'Bedroom producer' },
  { xp: 450, label: 'Local feature' },
  { xp: 900, label: 'Opening act' },
  { xp: 1600, label: 'Studio regular' },
  { xp: 2600, label: 'Name in the scene' },
  { xp: 4200, label: 'Headliner' },
]);

const LANES = ['kick', 'snare', 'hat', 'keys'];

/** A tiny deterministic generator. Kept local so the career does not depend on the adventure dice. */
function rngFrom(seed) {
  let state = (Number(seed) || 1) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0xffffffff;
  };
}

export function seedFor(text) {
  let hash = 2166136261;
  const value = String(text || 'tgg');
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function gearById(id) {
  return GEAR.find((row) => row.id === id) || null;
}

export function ownedGear(save) {
  const producer = readProducer(save);
  return producer.gear.map((id) => gearById(id)).filter(Boolean);
}

export function gearQuality(save) {
  const owned = ownedGear(save);
  if (!owned.length) return 1;
  return owned.reduce((sum, row) => sum + row.quality, 0) / owned.length;
}

export function defaultProducer() {
  return {
    gear: ['laptop'],
    beats: [],
    takes: [],
    releases: [],
    collabs: [],
    shows: [],
    xp: 0,
    sessions: 0,
    lastBeat: null,
    startedAt: null,
  };
}

export function readProducer(save) {
  return readSlice(save, 'producer', defaultProducer);
}

export function writeProducer(save, patch, action = null) {
  return writeSlice(save, 'producer', { ...readProducer(save), ...patch }, action);
}

/**
 * Make a beat.
 *
 * The pattern is 16 steps over four lanes, seeded from the style, the take
 * number and the player's name, so it is reproducible and personal without
 * being random noise. Quality is the gear average plus the style's own weight;
 * better gear does not make a better idea, it makes a clearer one.
 */
export function makeBeat(save, { styleId = 'boom-bap', seed = null, at = Date.now() } = {}) {
  const style = BEAT_STYLES.find((row) => row.id === styleId);
  if (!style) return { ok: false, reason: 'Unknown style.', save };
  const producer = readProducer(save);
  const takeNumber = producer.beats.length + 1;
  const resolvedSeed = seed == null ? seedFor(`${save?.profile?.name || 'producer'}:${styleId}:${takeNumber}`) : seed;
  const rng = rngFrom(resolvedSeed);
  const pattern = {};
  for (const lane of LANES) {
    pattern[lane] = Array.from({ length: 16 }, () => false);
  }
  for (let step = 0; step < 16; step += 1) {
    if (step % 4 === 0) pattern.kick[step] = true;
    if (step % 8 === 4) pattern.snare[step] = true;
    if (step % 2 === 0) pattern.hat[step] = rng() > 0.22;
    if (step % 4 === 0 || rng() > 0.72) pattern.keys[step] = true;
  }
  // The style's signature: where it puts its extra kick or its leaning snare.
  if (style.id === 'house') pattern.kick = pattern.kick.map((_, index) => index % 4 === 0);
  if (style.id === 'drill') pattern.kick = pattern.kick.map((on, index) => on || index === 6 || index === 14);
  if (style.id === 'lo-fi') pattern.snare = pattern.snare.map((on, index) => on || index === 11);
  const quality = Math.round((gearQuality(save) + (style.swing > 0.15 ? 0.4 : 0.2)) * 10) / 10;
  const beat = {
    id: `beat-${takeNumber}-${resolvedSeed.toString(36).slice(0, 5)}`,
    title: `${style.label} ${String(takeNumber).padStart(2, '0')}`,
    styleId: style.id,
    bpm: style.bpm,
    key: style.key,
    pattern,
    quality,
    seed: resolvedSeed >>> 0,
    at,
  };
  const next = writeProducer(
    save,
    { beats: [...producer.beats, beat].slice(-40), lastBeat: beat.id },
    'beat',
    at,
  );
  return { ok: true, save: next, beat, line: `Beat · ${beat.title} · ${style.bpm} BPM · ${beat.key}` };
}

export function beatById(save, id) {
  const producer = readProducer(save);
  return producer.beats.find((row) => row.id === id) || null;
}

/** Take the beat and sing or play over it. The score decides what it unlocks. */
export function recordTake(save, { beatId = null, collaboratorId = null, seed = null, at = Date.now() } = {}) {
  const producer = readProducer(save);
  const beat = beatById(save, beatId || producer.lastBeat) || producer.beats[producer.beats.length - 1] || null;
  if (!beat) return { ok: false, reason: 'Make a beat before recording a take.', save };
  if (collaboratorId) {
    const met = readApartment(save).met;
    const person = NEIGHBORS.find((row) => row.id === collaboratorId);
    if (!person) return { ok: false, reason: 'Nobody by that name lives here.', save };
    if (!met.includes(collaboratorId)) return { ok: false, reason: `Meet ${person.name} before asking for a session.`, save };
    const collabs = [...producer.collabs];
    if (!collabs.includes(collaboratorId)) collabs.push(collaboratorId);
    producer.collabs = collabs;
  }
  const resolvedSeed = seed == null ? seedFor(`${beat.id}:${producer.takes.length}:${collaboratorId || 'solo'}`) : seed;
  const rng = rngFrom(resolvedSeed);
  const collabBonus = collaboratorId ? 1.4 : 0;
  const score = Math.round(Math.min(100, beat.quality * 12 + rng() * 22 + collabBonus * 4));
  const take = {
    id: `take-${producer.takes.length + 1}-${resolvedSeed.toString(36).slice(0, 5)}`,
    title: `${beat.title} · take ${producer.takes.filter((row) => row.beatId === beat.id).length + 1}`,
    beatId: beat.id,
    bpm: beat.bpm,
    pattern: beat.pattern,
    collaboratorId,
    score,
    seed: resolvedSeed >>> 0,
    at,
  };
  const bonus = studioMoodletBonus(save);
  const xp = Math.round(30 + score * 0.8 + (collaboratorId ? 25 : 0)) + bonus;
  const next = writeProducer(
    save,
    {
      takes: [...producer.takes, take].slice(-60),
      sessions: producer.sessions + 1,
      xp: producer.xp + xp,
      collabs: producer.collabs,
    },
    'take',
    at,
  );
  return {
    ok: true,
    save: next,
    take,
    xp,
    line: `Take scored ${score}/100 · +${xp} producer XP${bonus ? ' · +' + bonus + ' from moodlets' : ''}${collaboratorId ? ' · collaboration' : ''}`,
  };
}

export function buyGear(save, id, at = Date.now()) {
  const gear = gearById(id);
  if (!gear) return { ok: false, reason: 'That is not in the gear list.', save };
  const producer = readProducer(save);
  if (producer.gear.includes(id)) return { ok: true, save, already: true, line: `${gear.name} is already in the room.` };
  const education = readEducation(save);
  const discount = education.graduated.includes('trade') ? 0.15 : 0;
  const price = Math.round(gear.price * (1 - discount));
  const cash = Math.round(Number(save?.profile?.cash) || 0);
  if (price > cash) return { ok: false, reason: `${gear.name} costs $${price}. You have $${cash}.`, save };
  const next = writeProducer(
    { ...save, profile: { ...save.profile, cash: cash - price } },
    { gear: [...producer.gear, id] },
    'gear',
    at,
  );
  return { ok: true, save: next, gear, price, line: `${gear.name} · -$${price}${discount ? ' · trade discount' : ''}` };
}

export function collaborate(save, { neighborId, at = Date.now() } = {}) {
  const person = NEIGHBORS.find((row) => row.id === neighborId);
  if (!person) return { ok: false, reason: 'Nobody by that name lives here.', save };
  const apartment = readApartment(save);
  if (!apartment.met.includes(neighborId)) {
    return { ok: false, reason: `Meet ${person.name} first.`, save };
  }
  const producer = readProducer(save);
  if (producer.collabs.includes(neighborId)) {
    return { ok: true, save, already: true, person, line: `${person.name} is already on a session with you.` };
  }
  const next = writeProducer(save, { collabs: [...producer.collabs, neighborId] }, 'collab', at);
  return { ok: true, save: next, person, line: `${person.name} · ${person.lines.studio}` };
}

/** A local set. The room pays in cash and reputation, and remembers a bad night. */
export function performLocal(save, { venueId = 'blue-hour', at = Date.now() } = {}) {
  const producer = readProducer(save);
  if (!producer.takes.length) return { ok: false, reason: 'You need a take before a set.', save };
  const best = producer.takes.reduce((top, take) => (take.score > top.score ? take : top), producer.takes[0]);
  const score = Math.round(best.score * 0.7 + Math.min(30, producer.takes.length * 4));
  const paid = Math.round(40 + score * 1.6);
  const reputation = Math.max(1, Math.round(score / 12));
  const show = { id: `show-${producer.shows.length + 1}`, venueId, score, paid, reputation, at };
  const next = writeProducer(
    {
      ...save,
      profile: {
        ...save.profile,
        cash: Math.round(Number(save.profile?.cash) || 0) + paid,
        reputation: Math.round(Number(save.profile?.reputation) || 0) + reputation,
      },
    },
    { shows: [...producer.shows, show].slice(-30), xp: producer.xp + 40 },
    'show',
    at,
  );
  return {
    ok: true,
    save: next,
    show,
    line: `Set at ${venueId} · ${score}/100 · +$${paid} · +${reputation} rep`,
  };
}

/**
 * Release a take.
 *
 * The release is written by the existing `addRelease` owner, then linked from
 * the producer career. One master list, not two.
 */
export function releaseTake(save, { takeId = null, at = Date.now() } = {}) {
  const producer = readProducer(save);
  const take = producer.takes.find((row) => row.id === takeId) || producer.takes[producer.takes.length - 1];
  if (!take) return { ok: false, reason: 'Nothing recorded to release.', save };
  if (producer.releases.some((row) => row.takeId === take.id)) {
    return { ok: true, save, already: true, line: 'That take is already out.' };
  }
  const released = addRelease(save, {
    title: take.title,
    bpm: take.bpm,
    pattern: take.pattern,
    notes: `Bedroom producer · take score ${take.score}`,
  });
  if (!released.ok) return { ok: false, reason: released.message || 'Release failed.', save };
  const next = writeProducer(
    released.save,
    { releases: [...producer.releases, { takeId: take.id, releaseId: released.release.id, at }] },
    'release',
    at,
  );
  return {
    ok: true,
    save: next,
    release: released.release,
    line: `Released · ${released.release.title} · the world can hear it`,
  };
}

export function rankFor(xp) {
  let rank = RANKS[0];
  for (const row of RANKS) if (xp >= row.xp) rank = row;
  const next = RANKS.find((row) => row.xp > xp) || null;
  return {
    ...rank,
    next,
    toNext: next ? next.xp - xp : 0,
    progress: next ? (xp - rank.xp) / (next.xp - rank.xp) : 1,
  };
}

export function producerSummary(save) {
  const producer = readProducer(save);
  const rank = rankFor(producer.xp);
  return {
    ...producer,
    rank,
    gearRows: GEAR.map((row) => ({ ...row, owned: producer.gear.includes(row.id) })),
    quality: Math.round(gearQuality(save) * 10) / 10,
    bestTake: producer.takes.reduce((top, take) => (!top || take.score > top.score ? take : top), null),
    collabPeople: producer.collabs.map((id) => NEIGHBORS.find((row) => row.id === id)).filter(Boolean),
    nextGear: GEAR.find((row) => !producer.gear.includes(row.id) && row.price > 0) || null,
  };
}
