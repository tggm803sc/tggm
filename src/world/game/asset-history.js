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
 * 1. An import is facts about a delivery, and facts do not change. The first
 *    successful mount of `assetId@version` writes that version's entry —
 *    package digest, manifest digest, delivered chain, root, level count — and
 *    nothing rewrites it afterwards. Mounting the same version on another chain
 *    is a new *mount*, not a new delivery, so it moves `current` and leaves the
 *    entry alone. A rollback likewise moves `current` rather than relabelling the
 *    version it returns to.
 * 2. Idempotent: the same version, digest, chain and result changes nothing.
 * 3. A different package digest for an already imported `assetId@version` is a
 *    conflict and is refused — that would be silently replacing a delivery.
 * 4. `previous` names the version the active mount replaced, so a rollback has
 *    something to go back to and the swap is reversible.
 * 5. Every attempt is kept in a bounded `attempts` list, so a failure is visible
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

/**
 * Slice 2 wrote the import facts directly on `current`/`previous` and let a later
 * mount overwrite `chain` and `result`. Those documents are still in players'
 * storage, so they are promoted rather than discarded: their facts become the
 * frozen `import` record and the mount fields are kept as they were read.
 */
function normalizePointer(pointer) {
  if (!pointer || typeof pointer !== 'object') return null;
  if (pointer.import && typeof pointer.import === 'object') return pointer;
  const { import: _ignored, ...facts } = pointer;
  return {
    version: facts.version,
    selection: facts.selection || 'current',
    chain: facts.chain ?? null,
    qualityProfile: facts.qualityProfile ?? null,
    result: facts.result || IMPORTED,
    at: facts.at ?? null,
    import: { ...facts },
  };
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
  const assets = {};
  for (const [assetId, record] of Object.entries(parsed.assets)) {
    if (!record || typeof record !== 'object') continue;
    assets[assetId] = {
      current: normalizePointer(record.current),
      previous: normalizePointer(record.previous),
      versions: (Array.isArray(record.versions) ? record.versions : []).map((entry) => ({ ...entry })),
    };
  }
  return { ...emptyHistory(), ...parsed, assets, attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [] };
}

/** A mount with the frozen delivery facts attached, so one object answers both. */
function pointerFor(facts, { selection, chain, profile, result, at }) {
  return {
    version: facts.version,
    selection,
    // How it was mounted now, which can differ from the chain it was delivered on.
    chain: chain ?? facts.chain ?? null,
    qualityProfile: profile ?? facts.qualityProfile ?? null,
    result,
    at,
    import: { ...facts },
  };
}

function sameMount(left, right) {
  if (!left || !right) return false;
  return (
    left.version === right.version &&
    left.selection === right.selection &&
    left.chain === right.chain &&
    left.qualityProfile === right.qualityProfile &&
    left.result === right.result
  );
}

/**
 * A history bound to one storage adapter. Pass `storage: memoryHistoryStorage()`
 * in a test; in the game the default is localStorage when it works.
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
    return state.assets[assetId] || { current: null, previous: null, versions: [] };
  }

  function findVersion(assetId, version) {
    return asset(assetId).versions.find((entry) => entry.version === version) || null;
  }

  function pushAttempt(attempt) {
    const [last] = state.attempts;
    if (
      last &&
      last.assetId === attempt.assetId &&
      last.version === attempt.version &&
      last.chain === attempt.chain &&
      last.result === attempt.result &&
      last.reason === attempt.reason
    ) {
      return;
    }
    state.attempts = [attempt, ...state.attempts].slice(0, ATTEMPT_LIMIT);
  }

  /** The frozen facts of one delivery. Written once, never rewritten. */
  function factsFor({ assetId, version, packageSha256, manifestSha256, profile, chain, root, levels }) {
    return {
      assetId,
      version,
      packageSha256: packageSha256 ?? null,
      manifestSha256: manifestSha256 ?? null,
      qualityProfile: profile ?? null,
      chain: chain ?? null,
      root: root ?? null,
      levels: Number.isFinite(levels) ? levels : null,
      result: IMPORTED,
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
        current: record.current ? { ...record.current, import: { ...record.current.import } } : null,
        previous: record.previous ? { ...record.previous, import: { ...record.previous.import } } : null,
      }));
    },

    attempts() {
      return state.attempts.map((attempt) => ({ ...attempt }));
    },

    forAsset(assetId) {
      const record = asset(assetId);
      return {
        assetId,
        current: record.current ? { ...record.current, import: { ...record.current.import } } : null,
        previous: record.previous ? { ...record.previous, import: { ...record.previous.import } } : null,
        versions: record.versions.map((entry) => ({ ...entry })),
      };
    },

    /**
     * Record a mount. Returns `{ ok, changed, duplicate, conflict }` and never
     * throws: an unrecognised record is refused, not written.
     *
     * `result` describes this mount (`imported` or `rolled-back`); it never
     * rewrites the result of the delivery it mounts.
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
      selection = null,
    } = {}) {
      if (!assetId || !version) {
        return { ok: false, changed: false, message: 'An asset id and version are required.' };
      }
      if (result !== IMPORTED && result !== ROLLED_BACK) {
        return { ok: false, changed: false, message: `Unknown import result ${result}.` };
      }

      const record = asset(assetId);
      const existing = record.versions.find((entry) => entry.version === version) || null;
      if (existing && packageSha256 && existing.packageSha256 && existing.packageSha256 !== packageSha256) {
        const message = `${assetId}@${version} is already imported with package ${existing.packageSha256}; deliver a new version instead.`;
        const at = now();
        pushAttempt({
          assetId,
          version,
          chain,
          qualityProfile: profile,
          result: REJECTED,
          reason: 'conflict',
          at,
        });
        state.updatedAt = at;
        persist();
        return { ok: false, changed: false, conflict: true, message };
      }

      // The facts are the delivery's; a re-mount reuses them untouched.
      const facts = existing || factsFor({ assetId, version, packageSha256, manifestSha256, profile, chain, root, levels });
      const at = now();
      const selectionFor = selection ?? (record.current?.version === version ? record.current.selection : 'current');
      const pointer = pointerFor(facts, { selection: selectionFor, chain, profile, result, at });

      // Idempotent: this exact mount is already what the record says.
      if (existing && sameMount(record.current, pointer)) {
        return { ok: true, changed: false, duplicate: true, entry: { ...pointer, import: { ...facts } } };
      }

      // Whatever this mount replaced is the rollback target, including when the
      // mount is itself a rollback: then the newer version becomes the target.
      const previous =
        record.current && record.current.version !== version
          ? { ...record.current, selection: 'previous', import: { ...record.current.import } }
          : record.previous
            ? { ...record.previous }
            : null;

      state.assets = {
        ...state.assets,
        [assetId]: {
          current: pointer,
          previous,
          versions: existing ? record.versions : [...record.versions, { ...facts }],
        },
      };
      state.updatedAt = at;
      pushAttempt({
        assetId,
        version,
        chain: pointer.chain,
        qualityProfile: pointer.qualityProfile,
        result,
        at,
        ...(existing && result === IMPORTED ? { reason: 'remount' } : {}),
      });
      persist();
      const { import: _facts, ...rest } = pointer;
      return { ok: true, changed: true, entry: rest, previous: previous ? { ...previous } : null };
    },

    /** Record a refused mount without pretending the asset was imported. */
    reject({ assetId, version = null, chain = null, profile = null, reason = 'rejected', detail = null } = {}) {
      const at = now();
      pushAttempt({ assetId, version, chain, qualityProfile: profile, result: REJECTED, reason, detail, at });
      state.updatedAt = at;
      persist();
      return { ok: true, changed: true };
    },

    /**
     * The version a rollback would target: the delivery the active mount
     * replaced. The ledger names the delivery; this names what the game itself
     * mounted, so a rollback can be checked against both.
     */
    previous(assetId) {
      const record = asset(assetId);
      if (!record.previous) return null;
      return { ...record.previous.import, selection: 'previous', mountedChain: record.previous.chain };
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
