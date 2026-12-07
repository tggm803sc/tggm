/**
 * Life save slice.
 *
 * `world.life` is one namespace for the ordinary-life systems added in this
 * batch: the apartment lease, the Chester–Charlotte travel record, the World
 * Atlas discoveries, education, the bedroom producer career and city activities.
 *
 * It exists so there is exactly one writer for those systems. Modules read a
 * slice through `readSlice` and write it through `writeSlice`; none of them
 * touches `world.entry`, `world.garage`, `world.mystic` or `progress`. The
 * adventure layer keeps its own `world.mystic` owner (see mystic/save.js) and
 * the entertainment registry only points at it.
 */

export const LIFE_VERSION = 1;

/** The empty block. Every field is additive, so an old save reads fine. */
export function defaultLife() {
  return {
    version: LIFE_VERSION,
    stage: 'family-home',
    apartment: null,
    travel: null,
    atlas: null,
    education: null,
    producer: null,
    activities: null,
    createdAt: null,
    lastAction: null,
  };
}

export function readLife(save) {
  const raw = save?.world?.life;
  const base = defaultLife();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    version: LIFE_VERSION,
    apartment: raw.apartment && typeof raw.apartment === 'object' ? raw.apartment : null,
    travel: raw.travel && typeof raw.travel === 'object' ? raw.travel : null,
    atlas: raw.atlas && typeof raw.atlas === 'object' ? raw.atlas : null,
    education: raw.education && typeof raw.education === 'object' ? raw.education : null,
    producer: raw.producer && typeof raw.producer === 'object' ? raw.producer : null,
    activities: raw.activities && typeof raw.activities === 'object' ? raw.activities : null,
  };
}

export function writeLife(save, life, at = Date.now()) {
  if (!save) return save;
  const current = readLife(save);
  return {
    ...save,
    world: {
      ...(save.world || {}),
      life: {
        ...current,
        ...life,
        version: LIFE_VERSION,
        createdAt: current.createdAt || at,
        lastAction: { at, action: life?.lastAction?.action || current.lastAction?.action || null },
      },
    },
    modified: at,
  };
}

/**
 * Read one system's slice with its own defaults.
 *
 * The default object is cloned shallowly, which is enough for these flat-ish
 * records and keeps a caller from mutating the module's frozen default.
 */
export function readSlice(save, key, makeDefault = () => ({})) {
  const life = readLife(save);
  const stored = life[key];
  const base = makeDefault();
  if (Array.isArray(base)) return Array.isArray(stored) ? [...stored] : base;
  if (!stored || typeof stored !== 'object') return base;
  return { ...base, ...stored };
}

/** Write one slice and stamp the action, leaving every other slice alone. */
export function writeSlice(save, key, value, action = null, at = Date.now()) {
  const life = readLife(save);
  return writeLife(
    save,
    {
      ...life,
      [key]: value,
      lastAction: { at, action: action || life.lastAction?.action || null },
    },
    at,
  );
}

/** Where the player lives now: `family-home` or `first-apartment`. */
export function readLifeStage(save) {
  const life = readLife(save);
  if (life.stage) return life.stage;
  return save?.world?.entry?.stage === 'charlotte' ? 'first-apartment' : 'family-home';
}

export function setLifeStage(save, stage, at = Date.now()) {
  const life = readLife(save);
  return writeLife(save, { ...life, stage }, at);
}

export function lifeSummary(save) {
  const life = readLife(save);
  return {
    stage: readLifeStage(save),
    apartment: life.apartment || null,
    education: life.education || null,
    producer: life.producer || null,
    atlas: life.atlas || null,
    travel: life.travel || null,
    activities: life.activities || null,
    lastAction: life.lastAction || null,
  };
}
