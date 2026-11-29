/**
 * TGG World — World-side runtime import history.
 *
 * What the game actually mounted, in its own storage key, so it can be read and
 * rolled back without touching a career save. A save records player progress; an
 * asset import is production state, and mixing them would make a rollback look
 * like a career edit and break `validateSave` for older builds.
 *
 * Rules:
 *
 * 1. Idempotent: re-importing the same asset version with the same package
 *    digest and chain changes nothing.
 * 2. A different package digest for an already imported `assetId@version` is a
 *    conflict and is refused — that would be silently replacing a delivery.
 * 3. `previous` is kept so a runtime rollback has something to go back to, and a
 *    rollback is recorded as such instead of pretending to be a fresh import.
 * 4. Every attempt is kept in a bounded `attempts` list, so a failure is visible
 *    without polluting the versions a rollback may target.
 */
import { defaultStorage } from '../save.js';

export const ASSET_HISTORY_FORMAT = 'tgg.world.asset-history.v1';
export const ASSET_HISTORY_KEY = 'tgg-world:asset-history:v1';
export const ATTEMPT_LIMIT = 20;

export const IMPORTED = 'imported';
export const ROLLED_BACK = 'rolled-back';
export const REJECTED = 'rejected';

function emptyHistory() {
  return { format: ASSET_HISTORY_FORMAT, updatedAt: null, assets: {}, attempts: [] };
}

function read(storage, key) {
  const raw = storage?.getItem(key);
  if (!raw) return emptyHistory();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyHistory();
  }
  if (parsed?.format !== ASSET_HISTORY_FORMAT || typeof parsed.assets !== 'object' || parsed.assets === null) {
    return emptyHistory();
  }
  return { ...emptyHistory(), ...parsed, attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [] };
}

/**
 * A history bound to one storage adapter. Pass `storage: memoryStorage()` in a
 * test; in the game the default is localStorage when it works.
 */
export function createAssetHistory({ storage = defaultStorage(), key = ASSET_HISTORY_KEY, now = () => new Date().toISOString() } = {}) {
  let state = read(storage, key);

  function persist() {
    try {
      storage.setItem(key, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  function asset(assetId) {
    return state.assets[assetId] || { current: null, versions: [] };
  }

  function findVersion(assetId, version) {
    return asset(assetId).versions.find((entry) => entry.version === version) || null;
  }

  function pushAttempt(attempt) {
    state.attempts = [attempt, ...state.attempts].slice(0, ATTEMPT_LIMIT);
  }

  /** The record shape every entry keeps, so a rollback can be verified. */
  function entryFor({ assetId, version, packageSha256, manifestSha256, profile, chain, root, levels, result }) {
    return {
      assetId,
      version,
      packageSha256: packageSha256 ?? null,
      manifestSha256: manifestSha256 ?? null,
      qualityProfile: profile ?? null,
      chain: chain ?? null,
      root: root ?? null,
      levels: Number.isFinite(levels) ? levels : null,
      result,
      at: now(),
    };
  }

  return {
    get key() {
      return key;
    },

    list() {
      return Object.values(state.assets).map((record) => ({
        ...record,
        versions: record.versions.map((entry) => ({ ...entry })),
        current: record.current ? { ...record.current } : null,
        previous: record.previous ? { ...record.previous } : null,
      }));
    },

    attempts() {
      return state.attempts.map((attempt) => ({ ...attempt }));
    },

    forAsset(assetId) {
      const record = asset(assetId);
      return {
        assetId,
        current: record.current ? { ...record.current } : null,
        previous: record.previous ? { ...record.previous } : null,
        versions: record.versions.map((entry) => ({ ...entry })),
      };
    },

    /**
     * Record an import attempt. Returns `{ ok, changed, duplicate, conflict }`
     * and never throws: an unrecognised record is refused, not written.
     */
    record({
      assetId,
      version,
      packageSha256 = null,
      manifestSha256 = null,
      profile = null,
      chain = null,
      root = null,
      levels = null,
      result = IMPORTED,
    } = {}) {
      if (!assetId || !version) {
        return { ok: false, changed: false, message: 'An asset id and version are required.' };
      }
      if (result !== IMPORTED && result !== ROLLED_BACK) {
        return { ok: false, changed: false, message: `Unknown import result ${result}.` };
      }

      const record = asset(assetId);
      const existing = record.versions.find((entry) => entry.version === version);
      if (existing && packageSha256 && existing.packageSha256 && existing.packageSha256 !== packageSha256) {
        const message = `${assetId}@${version} is already imported with package ${existing.packageSha256}; deliver a new version instead.`;
        pushAttempt({ ...entryFor({ assetId, version, packageSha256, manifestSha256, profile, chain, result: 'rejected' }), reason: 'conflict' });
        persist();
        return { ok: false, changed: false, conflict: true, message };
      }

      // Idempotent: the same version, digest and chain already imported.
      if (existing && existing.chain === chain && existing.result !== 'rejected' && record.current?.version === version) {
        return { ok: true, changed: false, duplicate: true, entry: { ...existing } };
      }

      const entry = entryFor({ assetId, version, packageSha256, manifestSha256, profile, chain, root, levels, result });
      const versions = existing
        ? record.versions.map((candidate) => (candidate.version === version ? { ...candidate, ...entry } : candidate))
        : [...record.versions, entry];
      const previous = record.current && record.current.version !== version ? record.current : record.previous ?? null;
      state.assets = {
        ...state.assets,
        [assetId]: { current: entry, previous, versions },
      };
      state.updatedAt = entry.at;
      pushAttempt({ assetId, version, chain, qualityProfile: profile, result, at: entry.at });
      persist();
      return { ok: true, changed: true, entry: { ...entry }, previous: previous ? { ...previous } : null };
    },

    /** Record a refused mount without pretending the asset was imported. */
    reject({ assetId, version = null, chain = null, profile = null, reason = 'rejected' } = {}) {
      const at = now();
      pushAttempt({ assetId, version, chain, qualityProfile: profile, result: 'rejected', reason, at });
      state.updatedAt = at;
      persist();
      return { ok: true, changed: true };
    },

    /**
     * The version a rollback would target: the last successful import that is not
     * the current one. The ledger names the delivery; this names what the game
     * itself mounted, so a rollback can be checked against both.
     */
    previous(assetId) {
      const record = asset(assetId);
      if (record.previous?.result !== 'rejected') return record.previous ? { ...record.previous } : null;
      return record.versions.filter((entry) => entry.result !== 'rejected' && entry.version !== record.current?.version).at(-1) ?? null;
    },

    clear() {
      state = emptyHistory();
      persist();
      return { ok: true };
    },

    /** A storage adapter that never persists, for tests. */
    reset() {
      return this.clear();
    },
  };
}

/** In-memory adapter, so a test or a blocked storage cannot leak state. */
export function memoryHistoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}
