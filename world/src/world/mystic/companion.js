/**
 * Companion AI.
 *
 * Offline single-player comes first, so every adventure has a partner who is a
 * person with a job rather than a stat buff: they read locks, calm creatures,
 * carry what you cannot, and keep talking. They are deterministic, so the same
 * seed gives the same companion behaviour in a replay.
 */
import { stream } from './dice.js';

export const COMPANIONS = {
  amara: {
    id: 'amara',
    name: 'Amara Osei',
    role: 'Keeper of Names',
    skill: 'reads the lock',
    line: 'Say the name of the place and it has to answer.',
  },
  kito: {
    id: 'kito',
    name: 'Kito Vane',
    role: 'Pathfinder',
    skill: 'finds the short way',
    line: 'Trails are just arguments with the ground. I win those.',
  },
  sable: {
    id: 'sable',
    name: 'Sable Quinn',
    role: 'Beast-Tongue',
    skill: 'calms creatures',
    line: 'Nothing in this world wants to hurt you. Most of it is just startled.',
  },
  orin: {
    id: 'orin',
    name: 'Orin Tal',
    role: 'Star-Cartographer',
    skill: 'reads the sky',
    line: 'If I can see it, I can draw a way through it.',
  },
  vale: {
    id: 'vale',
    name: 'Vale Mercer',
    role: 'Quiet Hand',
    skill: 'opens what is shut',
    line: 'Doors are only proud until someone is patient.',
  },
};

/** Which companion joins this realm for this hero, deterministically. */
export function companionFor(realm, characterId = 'warden', seed = 0) {
  const pool = (realm?.companions || []).filter((id) => id !== characterId);
  const choices = pool.length ? pool : Object.keys(COMPANIONS);
  const index = (seed >>> 0) % choices.length;
  const id = choices[index] || 'amara';
  return { ...COMPANIONS[id], realmId: realm?.id || null };
}

/** Opening banter, varied by a counter so a replay is not word-for-word. */
export function companionLine(companion, beat = 'arrive') {
  const lines = {
    arrive: `${companion.line}`,
    hazard: `The ${'mist'} is breathing. Stay low, stay loud.`,
    puzzle: `Four rings. I will tell you which one is lying.`,
    seal: `Take it. It has been waiting to be carried.`,
    escape: `Portal's behind us. Do not look back at the shrine.`,
  };
  return lines[beat] || companion.line;
}

/**
 * Companion AI step for the wildlife engine: a Beast-Tongue companion calms the
 * nearest creature every few seconds; anyone else shouts a warning, which buys
 * distance instead of calm.
 */
export function companionStep(companion, { creatures = [], player = { x: 0, y: 0 } } = {}) {
  if (!creatures.length) return { action: 'idle', text: null };
  let nearest = null;
  let best = Infinity;
  for (const creature of creatures) {
    const distance = Math.hypot(creature.x - player.x, creature.y - player.y);
    if (distance < best) {
      best = distance;
      nearest = creature;
    }
  }
  if (!nearest || best > 6) return { action: 'idle', text: null };
  if (companion.id === 'sable') return { action: 'calm', targetId: nearest.id, text: `${companion.name} settles the ${nearest.kind}.` };
  return { action: 'warn', targetId: nearest.id, text: `${companion.name}: ${nearest.kind} at ${Math.round(best)} paces.` };
}

/** Deterministic opening hero roster; the save's own avatar can stand in. */
export const HEROES = [
  {
    id: 'warden',
    name: 'The Warden',
    ability: 'holds the line',
    bonus: 'threat',
    text: 'Starts each realm with one less threat.',
  },
  {
    id: 'trailblazer',
    name: 'The Trailblazer',
    ability: 'moves first',
    bonus: 'stamina',
    text: 'Carries more stamina through the jungle.',
  },
  {
    id: 'songkeeper',
    name: 'The Songkeeper',
    ability: 'answers the lock',
    bonus: 'hint',
    text: 'The companion reads the lock sooner.',
  },
];

export function heroById(id) {
  return HEROES.find((row) => row.id === id) || null;
}
