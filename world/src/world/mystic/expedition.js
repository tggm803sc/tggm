/**
 * Expedition Engine + Procedural World Engine + Adventure Physics.
 *
 * One realm slice, generated from a seed: a jungle grid with trees and water that
 * block, a mist band that raises threat, a shrine that holds the cooperative
 * lock, and the portal you came in by, which is the only way out. Movement is
 * tile-based physics — the explorer only ever stands on a walkable tile, and the
 * same rules run in the browser, the tests and the QC pass.
 */
import { stream } from './dice.js';
import { createPuzzle } from './puzzle.js';
import { companionFor, heroById } from './companion.js';

export const TILE = { grass: 0, tree: 1, water: 2, mist: 3, shrine: 4, portal: 5, ruin: 6, path: 7 };
export const SOLID = new Set([TILE.tree, TILE.water]);

export const MAP_WIDTH = 30;
export const MAP_HEIGHT = 20;

const START = { x: 3, y: 16 };
const SHRINE = { x: 25, y: 4 };

export function buildJungle(seed, { width = MAP_WIDTH, height = MAP_HEIGHT } = {}) {
  const rng = stream(seed >>> 0);
  const tiles = new Array(width * height).fill(TILE.grass);

  const set = (x, y, value) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    tiles[y * width + x] = value;
  };

  // A treeline around the clearing and scattered trunks inside it.
  for (let x = 0; x < width; x += 1) {
    set(x, 0, TILE.tree);
    set(x, height - 1, TILE.tree);
  }
  for (let y = 0; y < height; y += 1) {
    set(0, y, TILE.tree);
    set(width - 1, y, TILE.tree);
  }
  for (let i = 0; i < Math.floor(width * height * 0.11); i += 1) {
    const x = 1 + rng.int(width - 2);
    const y = 1 + rng.int(height - 2);
    if (Math.hypot(x - START.x, y - START.y) < 3) continue;
    if (Math.hypot(x - SHRINE.x, y - SHRINE.y) < 5) continue;
    set(x, y, TILE.tree);
  }

  // A pond on one side, a mist band across the middle.
  const pond = { x: 5 + rng.int(4), y: 5 + rng.int(4), r: 2.6 };
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const distance = Math.hypot(x - pond.x, (y - pond.y) * 1.2);
      if (distance < pond.r && tiles[y * width + x] === TILE.grass) set(x, y, TILE.water);
    }
  }
  const mistX = 15 + rng.int(3);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const distance = Math.hypot((x - mistX) * 0.7, (y - 10) * 1.4);
      if (distance < 3.2 && tiles[y * width + x] === TILE.grass) set(x, y, TILE.mist);
    }
  }

  // A worn path from the trailhead to the shrine ruins.
  let px = START.x;
  let py = START.y - 1;
  while (py > SHRINE.y + 2) {
    set(px, py, TILE.path);
    py -= 1;
    if (rng.int(3) === 0) {
      const step = rng.int(2) === 0 ? 1 : -1;
      if (px + step > 2 && px + step < width - 2) px += step;
    }
  }
  while (px < SHRINE.x) {
    set(px, py, TILE.path);
    px += 1;
  }

  // The shrine court: walkable ruins around a stone altar.
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      if (Math.hypot(dx, dy) < 3) set(SHRINE.x + dx, SHRINE.y + dy, TILE.ruin);
    }
  }
  set(SHRINE.x, SHRINE.y, TILE.shrine);
  set(START.x, START.y, TILE.portal);

  // Keep both ends of the journey clear of trunks.
  for (const point of [START, SHRINE]) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = point.x + dx;
        const y = point.y + dy;
        if (tiles[y * width + x] === TILE.tree) set(x, y, TILE.grass);
      }
    }
  }

  return { width, height, tiles, start: { ...START }, shrine: { ...SHRINE }, seed: seed >>> 0 };
}

export function tileAt(map, x, y) {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return TILE.tree;
  return map.tiles[Math.floor(y) * map.width + Math.floor(x)];
}

export function isWalkable(map, x, y) {
  return !SOLID.has(tileAt(map, x, y));
}

export function createWildlife(map, seed, count = 5) {
  const rng = stream((seed ^ 0x5bd1e995) >>> 0);
  const kinds = ['capuchin', 'tapir', 'quetzal', 'peccary', 'beetle'];
  const creatures = [];
  for (let i = 0; i < count; i += 1) {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 60; tries += 1) {
      x = 2 + rng.int(map.width - 4);
      y = 2 + rng.int(map.height - 4);
      if (isWalkable(map, x, y)) break;
    }
    creatures.push({
      id: `wild-${i}`,
      kind: kinds[i % kinds.length],
      x,
      y,
      homeX: x,
      homeY: y,
      phase: rng.next() * Math.PI * 2,
      mood: 'wary',
    });
  }
  return creatures;
}

/**
 * Wildlife Engine: creatures drift around a home tile and keep their distance.
 * A calm creature neither raises threat nor blocks the explorer.
 */
export function stepWildlife(creatures, player, { dt = 0.1, threat = 0 } = {}) {
  let raised = 0;
  const next = creatures.map((creature) => {
    const phase = creature.phase + dt * 0.6;
    const x = creature.homeX + Math.cos(phase) * 1.6;
    const y = creature.homeY + Math.sin(phase * 0.8) * 1.2;
    const distance = Math.hypot(x - player.x, y - player.y);
    let mood = creature.mood === 'calm' ? 'calm' : 'wary';
    if (mood !== 'calm' && distance < 2.2) {
      mood = 'startled';
      raised += 1;
    }
    return { ...creature, x, y, phase, mood };
  });
  return { creatures: next, raised, threat: Math.min(12, threat + raised * 0.5) };
}

export function createJungleRealm({ realm, seed, heroId = 'warden', playerName = null, stamina = 100, map: providedMap = null }) {
  // A realm with its own topology passes its generated map in; the jungle
  // generator is the default, not the only world.
  const map = providedMap || buildJungle(seed);
  const hero = heroById(heroId);
  const companion = companionFor(realm, heroId, seed);
  const startStamina = hero?.bonus === 'stamina' ? stamina + 25 : stamina;
  return {
    realmId: realm.id,
    realm,
    seed: seed >>> 0,
    map,
    hero: hero || heroById('warden'),
    companion,
    playerName,
    player: { x: map.start.x + 0.5, y: map.start.y + 0.5, stamina: startStamina, maxStamina: startStamina },
    phase: 'explore',
    threat: hero?.bonus === 'threat' ? 1 : 0,
    hazard: { id: realm.hazard.id, name: realm.hazard.name, active: false, level: 0 },
    puzzle: null,
    seal: { ...realm.seal, taken: false },
    wildlife: createWildlife(map, seed),
    environment: map.kind || 'jungle',
    steps: 0,
    log: [`The portal opens on ${realm.title}.`, companion.line],
  };
}

/**
 * Adventure Physics: one tile a step, blocked by trunks and water, stamina spent
 * per step, mist counted the moment it is entered. Everything returns a new
 * state; nothing mutates.
 */
export function moveExpedition(state, dx, dy) {
  if (state.phase === 'seal' || state.phase === 'return') {
    return { state, events: [{ type: 'settled' }] };
  }
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  if (!isWalkable(state.map, nx, ny)) {
    return { state, events: [{ type: 'blocked' }] };
  }
  const tile = tileAt(state.map, nx, ny);
  const stamina = Math.max(0, state.player.stamina - (tile === TILE.mist ? 2.2 : 0.6));
  let next = {
    ...state,
    player: { ...state.player, x: nx, y: ny, stamina },
    steps: state.steps + 1,
    log: state.log,
  };
  const events = [{ type: 'move', x: nx, y: ny }];

  const wildlife = stepWildlife(state.wildlife, next.player, { dt: 0.25, threat: state.threat });
  next = { ...next, wildlife: wildlife.creatures, threat: wildlife.threat };

  if (tile === TILE.mist && !next.hazard.active) {
    next = {
      ...next,
      hazard: { ...next.hazard, active: true, level: next.hazard.level + 1 },
      threat: Math.min(12, next.threat + 2),
      phase: 'hazard',
    };
    events.push({ type: 'hazard', hazard: next.hazard, text: `${next.hazard.name} closes over you.` });
  }

  if (tile === TILE.shrine) {
    next = { ...next, phase: 'shrine' };
    events.push({ type: 'shrine', text: 'A stone altar. Four rings turn in the air above it.' });
  }

  if (stamina <= 0) {
    next = { ...next, phase: 'exhausted' };
    events.push({ type: 'exhausted', text: 'Out of breath. The jungle waits.' });
  }

  return { state: next, events };
}

export function restoreStamina(state, amount = 100) {
  return {
    ...state,
    phase: state.phase === 'exhausted' ? 'explore' : state.phase,
    player: { ...state.player, stamina: Math.min(state.player.maxStamina, state.player.stamina + amount) },
  };
}

export function calmNearest(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const creature of state.wildlife) {
    const distance = Math.hypot(creature.x - state.player.x, creature.y - state.player.y);
    if (distance < bestDistance) {
      best = creature;
      bestDistance = distance;
    }
  }
  if (!best || bestDistance > 3.5) return { state, calmed: null };
  return {
    state: {
      ...state,
      wildlife: state.wildlife.map((creature) =>
        creature.id === best.id ? { ...creature, mood: 'calm' } : creature,
      ),
      log: [...state.log, `${state.companion.name} settles the ${best.kind}.`],
    },
    calmed: best,
  };
}

export function beginPuzzle(state, seed = state.seed) {
  if (state.puzzle?.solved) return state;
  if (state.puzzle) return state;
  return {
    ...state,
    phase: 'puzzle',
    puzzle: createPuzzle(seed ^ 0x9e3779b9),
    log: [...state.log, `${state.companion.name} reads the lock.`],
  };
}

export function takeSeal(state) {
  if (!state.puzzle?.solved) return { state, taken: false, text: 'The altar is still locked.' };
  const next = {
    ...state,
    seal: { ...state.seal, taken: true },
    phase: 'escape',
    log: [...state.log, `Seal recovered: ${state.seal.name}.`],
  };
  return { state: next, taken: true, text: `${state.seal.name} is in your hands.` };
}

export function atPortal(state) {
  return tileAt(state.map, state.player.x, state.player.y) === TILE.portal;
}

export function escapeRealm(state) {
  if (!state.seal.taken) return { state, escaped: false, text: 'The seal stays with the realm until you take it.' };
  if (!atPortal(state)) return { state, escaped: false, text: 'You need the portal you came in by.' };
  return {
    state: { ...state, phase: 'return', log: [...state.log, 'Through the portal. The realm closes behind you.'] },
    escaped: true,
    text: 'TGG World is waiting on the other side.',
  };
}

/** BFS used by the QC pass: proves the shrine and the portal are reachable. */
export function reachable(map, from, to) {
  const seen = new Set();
  const queue = [from];
  while (queue.length) {
    const point = queue.shift();
    const key = `${point.x},${point.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (point.x === to.x && point.y === to.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = Math.floor(point.x) + dx;
      const ny = Math.floor(point.y) + dy;
      if (isWalkable(map, nx, ny) && !seen.has(`${nx},${ny}`)) queue.push({ x: nx, y: ny });
    }
  }
  return false;
}

/** A shortest walkable route, used by QC and by the companion's "short way" hint. */
export function route(map, from, to) {
  const start = { x: Math.floor(from.x), y: Math.floor(from.y) };
  const goal = { x: Math.floor(to.x), y: Math.floor(to.y) };
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [{ point: start, path: [] }];
  while (queue.length) {
    const { point, path } = queue.shift();
    if (point.x === goal.x && point.y === goal.y) return path;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = point.x + dx;
      const ny = point.y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key) || !isWalkable(map, nx, ny)) continue;
      seen.add(key);
      queue.push({ point: { x: nx, y: ny }, path: [...path, { x: nx, y: ny }] });
    }
  }
  return null;
}
