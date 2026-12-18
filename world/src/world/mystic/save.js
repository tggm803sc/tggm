/**
 * Mystic save layer.
 *
 * Adventure progress lives inside the ordinary TGG World save under
 * `world.mystic`, so a reload restores both lives at once: the career keeps its
 * stage, its car and its Moving Day ticks, and the Atlas keeps its seals, its
 * run history and any run that is still open. Nothing here touches missions.
 */

import { REALMS } from './atlas.js';

export const MYSTIC_VERSION = 1;
export function defaultMystic() {
  return {
    version: MYSTIC_VERSION,
    seals: [],
    runs: {},
    active: null,
    totalRuns: 0,
    lastRealmId: null,
    discoveredAt: null,
  };
}

export function readMystic(save) {
  const stored = save?.world?.mystic;
  if (!stored || typeof stored !== 'object') return defaultMystic();
  return {
    ...defaultMystic(),
    ...stored,
    seals: Array.isArray(stored.seals) ? [...new Set(stored.seals)] : [],
    runs: stored.runs && typeof stored.runs === 'object' ? { ...stored.runs } : {},
  };
}

export function writeMystic(save, mystic) {
  if (!save) return save;
  return {
    ...save,
    world: { ...(save.world || {}), mystic: { ...mystic, version: MYSTIC_VERSION } },
    modified: Date.now(),
  };
}

/** The Atlas was opened: remember that it is a discovered artifact, not a menu. */
export function markDiscovered(save) {
  const mystic = readMystic(save);
  if (mystic.discoveredAt) return save;
  return writeMystic(save, { ...mystic, discoveredAt: Date.now() });
}

/** A run is open: the realm, seed, hero and board state are all resumable. */
export function openRun(save, { realmId, seed, characterId, board }) {
  const mystic = readMystic(save);
  const active = {
    realmId,
    seed: seed >>> 0,
    characterId,
    startedAt: Date.now(),
    board,
    phase: 'board',
  };
  return writeMystic(save, { ...mystic, active, lastRealmId: realmId, runs: { ...mystic.runs } });
}

export function updateRun(save, patch) {
  const mystic = readMystic(save);
  if (!mystic.active) return save;
  return writeMystic(save, { ...mystic, active: { ...mystic.active, ...patch } });
}

/** Finished a realm: the seal, the run count and the cleared attempt land together. */
export function recordClear(save, { realmId, sealId, seed, characterId, threat = 0, steps = 0, assists = 0 }) {
  const mystic = readMystic(save);
  const seals = sealId && !mystic.seals.includes(sealId) ? [...mystic.seals, sealId] : [...mystic.seals];
  const runs = { ...mystic.runs, [realmId]: (mystic.runs[realmId] || 0) + 1 };
  return {
    save: writeMystic(save, {
      ...mystic,
      seals,
      runs,
      active: null,
      totalRuns: (mystic.totalRuns || 0) + 1,
      lastRealmId: realmId,
      lastClear: { realmId, sealId, seed, characterId, threat, steps, assists, at: Date.now() },
    }),
    seals,
  };
}

export function abandonRun(save) {
  const mystic = readMystic(save);
  return writeMystic(save, { ...mystic, active: null });
}

export function mysticSummary(save) {
  const mystic = readMystic(save);
  return {
    seals: mystic.seals.length,
    // The Atlas is the count: twelve originals plus the 2027 expansions. A
    // separate hard-coded 12 would say a player is finished while realms remain.
    totalSeals: REALMS.length,
    runs: mystic.totalRuns || 0,
    active: mystic.active,
    lastRealmId: mystic.lastRealmId,
    discovered: Boolean(mystic.discoveredAt),
  };
}
