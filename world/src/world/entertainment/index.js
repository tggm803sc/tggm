/**
 * Shared optional-entertainment module interface.
 *
 * Mystic Realms established the pattern: an adventure owns its own save slice,
 * can be opened voluntarily, and returns the player to the world without
 * changing their career. This registry generalises that pattern so fighting,
 * sports, music, life-simulation and adventure titles can plug in later without
 * each inventing a save system.
 *
 * The registry owns exactly one thing: which module is currently open, and where
 * to return to. Every module keeps owning its own state (`world.mystic` today),
 * named by `stateKey`; the registry never copies or rewrites it.
 */
import { readMystic, mysticSummary } from '../mystic/save.js';

export const ENTERTAINMENT_VERSION = 1;

/**
 * Module descriptors.
 *
 * `status: 'playable'` means there is an open handler and a real save slice.
 * `registered` means the franchise is on the shelf but not built — the UI says
 * so rather than showing a dead button.
 */
export const MODULES = Object.freeze([
  {
    id: 'mystic-realms',
    title: 'Mystic Realms 2027',
    subtitle: 'The Atlas of Echoes',
    franchise: 'adventure',
    status: 'playable',
    stateKey: 'world.mystic',
    stateOwner: '../mystic/save.js',
    entry: { scene: 'scene-family-home', artifact: 'atlas-of-echoes' },
    returnScene: 'scene-family-home',
    summary: (save) => mysticSummary(save),
    openHint: 'Read the Atlas on the coffee table, or open it from Life & World.',
    build: 1,
  },
  {
    id: 'meridian-studio',
    title: 'Sound Studio',
    subtitle: 'Console sessions and masters',
    franchise: 'music',
    status: 'playable',
    stateKey: 'releases',
    stateOwner: '../save.js',
    entry: { scene: 'scene-studio', artifact: null },
    returnScene: 'scene-district',
    summary: (save) => ({ releases: Array.isArray(save?.releases) ? save.releases.length : 0 }),
    openHint: 'The studio lives in the city; the bedroom career is in Life & World.',
    build: 0,
  },
  {
    id: 'crown-fighting',
    title: 'Crown Fighting',
    subtitle: 'Registered franchise',
    franchise: 'fighting',
    status: 'registered',
    stateKey: null,
    stateOwner: null,
    entry: null,
    returnScene: null,
    summary: () => ({ registered: true }),
    openHint: 'Registered in the universe; not built yet.',
  },
  {
    id: 'city-sports',
    title: 'TGG Sports',
    subtitle: 'Registered franchise',
    franchise: 'sports',
    status: 'registered',
    stateKey: null,
    stateOwner: null,
    entry: null,
    returnScene: null,
    summary: () => ({ registered: true }),
    openHint: 'Registered in the universe; not built yet.',
  },
  {
    id: 'life-sim',
    title: 'Life Simulation',
    subtitle: 'Registered franchise',
    franchise: 'life-sim',
    status: 'registered',
    stateKey: null,
    stateOwner: null,
    entry: null,
    returnScene: null,
    summary: () => ({ registered: true }),
    openHint: 'Registered in the universe; not built yet.',
  },
]);

export function defaultEntertainment() {
  return {
    version: ENTERTAINMENT_VERSION,
    activeId: null,
    openedAt: null,
    lastReturn: null,
    history: [],
    sessions: 0,
  };
}

function readRaw(save) {
  const raw = save?.world?.entertainment;
  const base = defaultEntertainment();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    version: ENTERTAINMENT_VERSION,
    history: Array.isArray(raw.history) ? raw.history : [],
  };
}

export function readEntertainment(save) {
  return readRaw(save);
}

export function writeEntertainment(save, patch, at = Date.now()) {
  if (!save) return save;
  const current = readRaw(save);
  return {
    ...save,
    world: {
      ...(save.world || {}),
      entertainment: { ...current, ...patch, version: ENTERTAINMENT_VERSION, updatedAt: at },
    },
    modified: at,
  };
}

export function moduleById(id) {
  return MODULES.find((row) => row.id === id) || null;
}

export function playableModules() {
  return MODULES.filter((row) => row.status === 'playable' && row.entry);
}

/**
 * Open a module.
 *
 * It records the open module and the scene to return to. It does not touch the
 * module's own state: the Atlas keeps writing `world.mystic` through its own
 * writer, which is the only way one module's progress can be saved twice.
 */
export function enterModule(save, id, { scene = null, at = Date.now() } = {}) {
  const module = moduleById(id);
  if (!module) return { ok: false, reason: 'Unknown entertainment module.', save };
  if (module.status !== 'playable') return { ok: false, reason: `${module.title} is registered, not built.`, save };
  const entertainment = readRaw(save);
  const returnScene = scene || module.returnScene || 'scene-family-home';
  const next = writeEntertainment(
    save,
    {
      activeId: id,
      openedAt: at,
      sessions: entertainment.sessions + 1,
      history: [...entertainment.history, { id, at, returnScene }].slice(-20),
      ...(entertainment.lastReturn ? {} : { lastReturn: { scene: returnScene, at } }),
    },
    at,
  );
  return { ok: true, save: next, module, returnScene, line: `Opened · ${module.title}` };
}

export function leaveModule(save, { scene = null, at = Date.now() } = {}) {
  const entertainment = readRaw(save);
  if (!entertainment.activeId) return { ok: true, save, already: true, scene: scene || 'scene-family-home' };
  const module = moduleById(entertainment.activeId);
  const returnScene = scene || module?.returnScene || entertainment.lastReturn?.scene || 'scene-family-home';
  const next = writeEntertainment(
    save,
    { activeId: null, lastReturn: { scene: returnScene, at } },
    at,
  );
  return { ok: true, save: next, module, scene: returnScene, line: `Returned to TGG World${module ? ` · ${module.title} closed` : ''}` };
}

export function activeModule(save) {
  const entertainment = readRaw(save);
  const module = entertainment.activeId ? moduleById(entertainment.activeId) : null;
  return { ...entertainment, module };
}

/** The shelf the Life & World hub shows: built modules first, then registered. */
export function entertainmentShelf(save) {
  const entertainment = readRaw(save);
  return {
    ...entertainment,
    modules: MODULES.map((row) => ({
      id: row.id,
      title: row.title,
      subtitle: row.subtitle,
      franchise: row.franchise,
      status: row.status,
      stateKey: row.stateKey,
      openHint: row.openHint,
      summary: row.summary ? row.summary(save) : null,
      active: entertainment.activeId === row.id,
    })),
  };
}
