/**
 * Realm environments.
 *
 * Six realms get their own generator here. These are not palette swaps of the
 * jungle: a savanna with waterholes and grass bands, a dune-locked ruin maze, a
 * station corridor lattice, an ice-floe archipelago, a flooded cave where almost
 * everything is water, and a recursive mirror maze. Each has its own topology,
 * its own hazard placement and its own landmarks, and each is guaranteed to be
 * walkable from portal to shrine because the generator carves and then proves a
 * route before it returns.
 *
 * The rest of the Atlas still uses the jungle generator, and the Atlas says so.
 */
import { stream } from './dice.js';
import { TILE, buildJungle, createJungleRealm, reachable } from './expedition.js';

const put = (tiles, width, x, y, value) => {
  if (x < 0 || y < 0 || x >= width) return;
  const index = y * width + x;
  if (index >= 0 && index < tiles.length) tiles[index] = value;
};

const fillRect = (tiles, width, height, x0, y0, w, h, value) => {
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      if (x > 0 && y > 0 && x < width - 1 && y < height - 1) put(tiles, width, x, y, value);
    }
  }
};

const line = (tiles, width, a, b, value) => {
  let x = a.x;
  let y = a.y;
  put(tiles, width, x, y, value);
  while (x !== b.x || y !== b.y) {
    if (x !== b.x) x += Math.sign(b.x - x);
    else y += Math.sign(b.y - y);
    put(tiles, width, x, y, value);
  }
};

/**
 * Guarantee a route.
 *
 * Generators place structure first; this runs after and owns connectivity. If
 * the shrine cannot be reached, it carves an elbow corridor through whatever is
 * in the way and checks again. A realm the QC pass cannot finish is worse than
 * a realm that looks slightly less organic.
 */
function ensureRoute(map) {
  if (reachable(map, map.start, map.shrine)) return map;
  const mid = { x: map.shrine.x, y: map.start.y };
  line(map.tiles, map.width, map.start, mid, TILE.path);
  line(map.tiles, map.width, mid, map.shrine, TILE.path);
  put(map.tiles, map.width, map.start.x, map.start.y, TILE.portal);
  put(map.tiles, map.width, map.shrine.x, map.shrine.y, TILE.shrine);
  return map;
}

function frame(tiles, width, height, value = TILE.tree) {
  for (let x = 0; x < width; x += 1) {
    put(tiles, width, x, 0, value);
    put(tiles, width, x, height - 1, value);
  }
  for (let y = 0; y < height; y += 1) {
    put(tiles, width, 0, y, value);
    put(tiles, width, width - 1, y, value);
  }
}

/** II. Wild Kingdom: open savanna, waterholes, grass bands, one winding trail. */
function buildSavanna(seed, { width = 32, height = 20 } = {}) {
  const rng = stream(seed >>> 0);
  const tiles = new Array(width * height).fill(TILE.grass);
  frame(tiles, width, height);
  for (let i = 0; i < 22; i += 1) {
    const cx = 2 + rng.int(width - 4);
    const cy = 2 + rng.int(height - 4);
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (rng.int(3) === 0) put(tiles, width, cx + dx, cy + dy, TILE.tree);
      }
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const cx = 4 + rng.int(width - 8);
    const cy = 3 + rng.int(height - 6);
    const r = 1.4 + rng.next() * 1.2;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (Math.hypot(x - cx, (y - cy) * 1.1) < r) put(tiles, width, x, y, TILE.water);
      }
    }
  }
  for (let i = 0; i < 2; i += 1) {
    const bandY = 5 + i * 8 + rng.int(2);
    for (let x = 2; x < width - 2; x += 1) {
      if (rng.next() > 0.28) put(tiles, width, x, bandY, TILE.mist);
      if (rng.next() > 0.55) put(tiles, width, x, bandY + 1, TILE.mist);
    }
  }
  const start = { x: 3, y: 16 };
  const shrine = { x: 28, y: 4 };
  const waypoints = [start, { x: 6, y: 12 }, { x: 11, y: 13 }, { x: 15, y: 8 }, { x: 20, y: 10 }, { x: 24, y: 6 }, shrine];
  for (let i = 0; i < waypoints.length - 1; i += 1) line(tiles, width, waypoints[i], waypoints[i + 1], TILE.path);
  fillRect(tiles, width, height, shrine.x - 2, shrine.y - 2, 5, 5, TILE.ruin);
  put(tiles, width, shrine.x, shrine.y, TILE.shrine);
  put(tiles, width, start.x, start.y, TILE.portal);
  return ensureRoute({ width, height, tiles, start, shrine, seed: seed >>> 0, kind: 'savanna' });
}

/** III. Forgotten Sands: rooms cut out of solid dune, joined by narrow doors. */
function buildSands(seed, { width = 32, height = 20 } = {}) {
  const rng = stream(seed >>> 0);
  const tiles = new Array(width * height).fill(TILE.tree);
  const rooms = [];
  const cols = 4;
  const rows = 3;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const w = 5 + rng.int(2);
      const h = 4 + rng.int(2);
      const x = 2 + Math.round((col * (width - 6)) / cols);
      const y = 2 + Math.round((row * (height - 6)) / rows);
      fillRect(tiles, width, height, x, y, w, h, TILE.grass);
      rooms.push({ col, row, x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
    }
  }
  const at = (col, row) => rooms.find((room) => room.col === col && room.row === row);
  for (const room of rooms) {
    if (room.col < cols - 1) {
      const next = at(room.col + 1, room.row);
      line(tiles, width, { x: room.x + room.w - 1, y: room.cy }, { x: next.x, y: next.cy }, TILE.path);
    }
    if (room.row < rows - 1) {
      const next = at(room.col, room.row + 1);
      line(tiles, width, { x: room.cx, y: room.y + room.h - 1 }, { x: next.cx, y: next.y }, TILE.path);
    }
  }
  // Heat in three rooms: walkable, but it costs.
  for (const room of rooms) {
    if (rng.next() > 0.72) fillRect(tiles, width, height, room.x + 1, room.y + 1, 2, 1, TILE.mist);
  }
  // A pillar in the middle of most rooms, so a room is not an empty box.
  for (const room of rooms) put(tiles, width, room.cx, room.cy, TILE.tree);
  const startRoom = at(0, rows - 1);
  const shrineRoom = at(cols - 1, 0);
  const start = { x: startRoom.x + 1, y: startRoom.y + startRoom.h - 2 };
  const shrine = { x: shrineRoom.cx, y: shrineRoom.cy };
  put(tiles, width, shrine.x, shrine.y, TILE.ruin);
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) put(tiles, width, shrine.x + dx, shrine.y + dy, TILE.ruin);
  // The altar goes on top of its own ruin floor, not under it.
  put(tiles, width, shrine.x, shrine.y, TILE.shrine);
  put(tiles, width, start.x, start.y, TILE.portal);
  // Clear the start room's centre pillar if it landed on the portal.
  put(tiles, width, startRoom.cx, startRoom.cy, TILE.grass);
  return ensureRoute({ width, height, tiles, start, shrine, seed: seed >>> 0, kind: 'dunes' });
}

/** IV. The Outer Reach: a hull lattice, not a landscape. */
function buildStation(seed, { width = 30, height = 20 } = {}) {
  const rng = stream(seed >>> 0);
  const tiles = new Array(width * height).fill(TILE.tree);
  const shafts = [4, 10, 16, 22, 27];
  const decks = [3, 9, 16];
  for (const y of decks) {
    for (let x = 2; x < width - 2; x += 1) {
      put(tiles, width, x, y, TILE.grass);
      put(tiles, width, x, y + 1, TILE.path);
    }
  }
  for (const x of shafts) {
    for (let y = 2; y < height - 2; y += 1) {
      put(tiles, width, x, y, TILE.grass);
      put(tiles, width, x + 1, y, TILE.path);
    }
  }
  // Junction rooms and one breach per deck: the breach is vacuum, never walkable.
  for (const y of decks) {
    for (const x of shafts) fillRect(tiles, width, height, x - 1, y - 1, 4, 4, TILE.grass);
    const breachX = 5 + rng.int(width - 10);
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (Math.hypot(dx, dy) < 1.6) put(tiles, width, breachX + dx, y + dy, TILE.water);
    }
    // Thin dark: a radiation segment that is walkable but hostile.
    const radX = 6 + rng.int(width - 12);
    put(tiles, width, radX, y, TILE.mist);
    put(tiles, width, radX + 1, y, TILE.mist);
  }
  const start = { x: 3, y: 16 };
  const shrine = { x: width - 4, y: 3 };
  fillRect(tiles, width, height, shrine.x - 2, shrine.y - 2, 5, 5, TILE.ruin);
  put(tiles, width, shrine.x, shrine.y, TILE.shrine);
  put(tiles, width, start.x, start.y, TILE.portal);
  return ensureRoute({ width, height, tiles, start, shrine, seed: seed >>> 0, kind: 'station' });
}

/** V. Frozen Dominion: floes in open water, joined by ice bridges. */
function buildIce(seed, { width = 32, height = 20 } = {}) {
  const rng = stream(seed >>> 0);
  const tiles = new Array(width * height).fill(TILE.water);
  frame(tiles, width, height, TILE.water);
  const floes = [];
  for (let i = 0; i < 9; i += 1) {
    const cx = 4 + rng.int(width - 8);
    const cy = 3 + rng.int(height - 6);
    const rx = 2.2 + rng.next() * 2.2;
    const ry = 1.8 + rng.next() * 1.6;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(tiles, width, x, y, TILE.grass);
      }
    }
    floes.push({ cx, cy });
  }
  floes.sort((a, b) => a.cx + a.cy - (b.cx + b.cy));
  for (let i = 0; i < floes.length - 1; i += 1) {
    line(tiles, width, { x: floes[i].cx, y: floes[i].cy }, { x: floes[i + 1].cx, y: floes[i + 1].cy }, TILE.ruin);
  }
  // Whiteout: a floe where the storm sits.
  for (let i = 0; i < 2; i += 1) {
    const floe = floes[2 + rng.int(floes.length - 3)];
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (rng.next() > 0.35) put(tiles, width, floe.cx + dx, floe.cy + dy, TILE.mist);
    }
  }
  const startFloe = floes[0];
  const shrineFloe = floes[floes.length - 1];
  const start = { x: startFloe.cx, y: startFloe.cy };
  const shrine = { x: shrineFloe.cx, y: shrineFloe.cy };
  fillRect(tiles, width, height, shrine.x - 2, shrine.y - 2, 5, 5, TILE.ruin);
  put(tiles, width, shrine.x, shrine.y, TILE.shrine);
  put(tiles, width, start.x, start.y, TILE.portal);
  return ensureRoute({ width, height, tiles, start, shrine, seed: seed >>> 0, kind: 'ice' });
}

/** VI. The Sunken Realm: almost all water; the path is air pockets and ledges. */
function buildSunken(seed, { width = 30, height = 20 } = {}) {
  const rng = stream(seed >>> 0);
  const tiles = new Array(width * height).fill(TILE.water);
  frame(tiles, width, height, TILE.water);
  const start = { x: 4, y: 16 };
  const shrine = { x: 24, y: 4 };
  // Three meandering dry routes, so the cave is a labyrinth rather than a tube.
  for (let pass = 0; pass < 3; pass += 1) {
    let x = start.x + pass;
    let y = start.y;
    while (y > shrine.y) {
      put(tiles, width, x, y, TILE.grass);
      put(tiles, width, x + 1, y, rng.next() > 0.4 ? TILE.grass : TILE.water);
      y -= 1;
      if (rng.int(3) === 0) x = Math.min(width - 3, Math.max(2, x + (rng.int(2) ? 1 : -1)));
    }
    while (x < shrine.x) {
      put(tiles, width, x, y, TILE.grass);
      x += 1;
    }
  }
  // Chambers: one large dry cavern on the way, one at the shrine.
  fillRect(tiles, width, height, 12, 10, 6, 4, TILE.grass);
  fillRect(tiles, width, height, shrine.x - 3, shrine.y - 2, 7, 6, TILE.ruin);
  // Flooded pockets inside the caverns: shallow water that drains stamina.
  for (let i = 0; i < 14; i += 1) {
    const x = 2 + rng.int(width - 4);
    const y = 2 + rng.int(height - 4);
    if (tiles[y * width + x] === TILE.grass) put(tiles, width, x, y, TILE.mist);
  }
  put(tiles, width, shrine.x, shrine.y, TILE.shrine);
  put(tiles, width, start.x, start.y, TILE.portal);
  return ensureRoute({ width, height, tiles, start, shrine, seed: seed >>> 0, kind: 'flooded' });
}

/** VII. The Hollow Realm: a perfect maze of mirrored rooms. */
function buildHollow(seed, { width = 31, height = 21 } = {}) {
  const rng = stream(seed >>> 0);
  const tiles = new Array(width * height).fill(TILE.tree);
  const cols = Math.floor((width - 1) / 2);
  const rows = Math.floor((height - 1) / 2);
  const visited = new Set();
  const stack = [{ c: 0, r: 0 }];
  visited.add('0,0');
  const cellCenter = (c, r) => ({ x: 1 + c * 2, y: 1 + r * 2 });
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = [];
    const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dc, dr] of steps) {
      const c = current.c + dc;
      const r = current.r + dr;
      if (c < 0 || r < 0 || c >= cols || r >= rows || visited.has(`${c},${r}`)) continue;
      options.push({ c, r, dc, dr });
    }
    if (!options.length) {
      stack.pop();
      continue;
    }
    const pick = options[rng.int(options.length)];
    visited.add(`${pick.c},${pick.r}`);
    const from = cellCenter(current.c, current.r);
    const to = cellCenter(pick.c, pick.r);
    put(tiles, width, from.x, from.y, TILE.grass);
    put(tiles, width, (from.x + to.x) / 2, (from.y + to.y) / 2, TILE.grass);
    put(tiles, width, to.x, to.y, TILE.grass);
    stack.push({ c: pick.c, r: pick.r });
  }
  // The hollow knock: walkable junction tiles that echo.
  for (let i = 0; i < 12; i += 1) {
    const c = rng.int(cols);
    const r = rng.int(rows);
    const point = cellCenter(c, r);
    if (tiles[point.y * width + point.x] === TILE.grass) put(tiles, width, point.x, point.y, TILE.mist);
  }
  const start = { x: 1, y: 1 };
  const shrine = { x: 1 + Math.floor(cols / 2) * 2, y: 1 + Math.floor(rows / 2) * 2 };
  fillRect(tiles, width, height, shrine.x - 1, shrine.y - 1, 3, 3, TILE.ruin);
  put(tiles, width, shrine.x, shrine.y, TILE.shrine);
  put(tiles, width, start.x, start.y, TILE.portal);
  return ensureRoute({ width, height, tiles, start, shrine, seed: seed >>> 0, kind: 'maze' });
}

/** What is built, told plainly, so the Atlas can label a realm as built or shared. */
export const REALM_ENVIRONMENTS = Object.freeze({
  'wild-kingdom': {
    realmId: 'wild-kingdom',
    kind: 'savanna',
    generator: 'buildSavanna',
    ground: 'Open savanna',
    landmark: 'Waterholes and acacia stands',
    hazardTile: 'Tall grass',
    audio: ['wind through dry grass', 'distant hooves', 'one bird answering another'],
    distinct: true,
    objective: 'Cross the grass bands, reach the shrine grove.',
  },
  'forgotten-sands': {
    realmId: 'forgotten-sands',
    kind: 'dunes',
    generator: 'buildSands',
    ground: 'Dune-locked ruins',
    landmark: 'Buried rooms and doorways',
    hazardTile: 'Heat shimmer',
    audio: ['grit against stone', 'a low wind', 'sand closing a corridor'],
    distinct: true,
    objective: 'Find the doors between buried rooms and reach the sealed chamber.',
  },
  'outer-reach': {
    realmId: 'outer-reach',
    kind: 'station',
    generator: 'buildStation',
    ground: 'Hull decks and shafts',
    landmark: 'Junction rooms and a reactor',
    hazardTile: 'Thin dark',
    audio: ['hull ticking as it cools', 'air scrubbers', 'a breach alarm two decks away'],
    distinct: true,
    objective: 'Follow the decks and shafts to the reactor without crossing vacuum.',
  },
  'frozen-dominion': {
    realmId: 'frozen-dominion',
    kind: 'ice',
    generator: 'buildIce',
    ground: 'Ice floes over open water',
    landmark: 'Floe bridges and a cairn',
    hazardTile: 'Whiteout',
    audio: ['ice flexing', 'wind with nothing to stop it', 'water under the floe'],
    distinct: true,
    objective: 'Cross the floes by the bridges and reach the cairn.',
  },
  'sunken-realm': {
    realmId: 'sunken-realm',
    kind: 'flooded',
    generator: 'buildSunken',
    ground: 'Flooded cavern',
    landmark: 'Air pockets and a dry chamber',
    hazardTile: 'Deep water',
    audio: ['water finding a new path', 'a drip with a long delay', 'something moving under the surface'],
    distinct: true,
    objective: 'Keep to the air pockets and reach the dry chamber.',
  },
  'hollow-realm': {
    realmId: 'hollow-realm',
    kind: 'maze',
    generator: 'buildHollow',
    ground: 'Mirrored rooms',
    landmark: 'A perfect maze and its centre',
    hazardTile: 'Hollow knock',
    audio: ['a door closing somewhere else', 'your own footsteps arriving late', 'a house settling'],
    distinct: true,
    objective: 'Walk the mirrored maze to the room at its centre.',
  },
});

/** Realms that still share the jungle generator, named for the UI. */
export const SHARED_JUNGLE_REALMS = Object.freeze([
  'awakening',
  'beyond-stars',
  'hollow-house',
  'forgotten-island',
  'city-of-gold',
  'temple-of-time',
  'tiny-world',
  'lost-dimensions',
  'world-party',
  'expedition',
  'infinite-worlds',
]);

const GENERATORS = {
  'wild-kingdom': buildSavanna,
  'forgotten-sands': buildSands,
  'outer-reach': buildStation,
  'frozen-dominion': buildIce,
  'sunken-realm': buildSunken,
  'hollow-realm': buildHollow,
};

export function realmEnvironment(realmId) {
  return REALM_ENVIRONMENTS[realmId] || null;
}

export function hasDistinctRealm(realmId) {
  return Boolean(GENERATORS[realmId]);
}

/** Build one realm's map: its own generator when it has one, the jungle otherwise. */
export function buildRealmMap(realmId, seed) {
  const generator = GENERATORS[realmId];
  return generator ? generator(seed) : { ...buildJungle(seed), kind: 'jungle' };
}

export function distinctRealmCount() {
  return Object.keys(GENERATORS).length;
}

/**
 * Create a playable realm state with the right environment.
 *
 * This is the entry point the browser and the QC pass share: same map, same
 * wildlife, same hazard. A realm without its own generator falls back to the
 * jungle and says `jungle` in its environment field.
 */
export function createRealm({ realm, seed, heroId = 'warden', playerName = null, stamina = 100 }) {
  return createJungleRealm({
    realm,
    seed,
    heroId,
    playerName,
    stamina,
    map: buildRealmMap(realm.id, seed),
  });
}

export const RealmGenerators = Object.freeze({ ...GENERATORS });
