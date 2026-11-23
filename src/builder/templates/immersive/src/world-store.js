/**
 * __PROJECT_NAME__ — local world storage.
 *
 * IndexedDB is the primary store because a complete world can include a
 * terrain document and binary assets. localStorage is a small fallback for
 * browsers or test environments where IndexedDB is unavailable.
 *
 * Assets are retained by reference: a binary is kept while any stored world
 * lists it in its asset manifest or points at it from a placement. Unreferenced
 * assets become cleanup candidates and are deleted only after a successful save
 * or world deletion, and only when every stored record could be read.
 */
import { decodeBase64, encodeBase64 } from './asset-store.js';
import {
  WORLD_ASSET_PREFIX,
  WORLD_STORAGE_PREFIX,
  normalizeWorldDocument,
  validateWorldDocument,
  worldAssetKey,
  worldStorageKey,
} from './world-document.js';

export const WORLD_DB_NAME = 'tgg-world';
export const WORLD_DB_VERSION = 1;
export const WORLD_STORE = 'worlds';
export const ASSET_STORE = 'assets';

function bytesOf(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return new Uint8Array();
}

function recordKey(slug, assetId) {
  return `${slug}:${assetId}`;
}

/**
 * Every asset id a world depends on: its declared asset manifest plus every
 * placement reference. Cleanup treats this as the source of truth instead of a
 * stored counter that interrupted writes could leave wrong.
 */
export function worldAssetReferences(document) {
  const ids = new Set();
  for (const asset of Array.isArray(document?.assets) ? document.assets : []) {
    const id = String(asset?.id ?? '').trim();
    if (id) ids.add(id);
  }
  for (const placement of Array.isArray(document?.placements) ? document.placements : []) {
    const id = String(placement?.assetId ?? '').trim();
    if (id) ids.add(id);
  }
  return ids;
}

/**
 * Ask the browser to protect this origin's storage from eviction. The result is
 * reported, never required: a declined or unsupported request must not fail a
 * save that already succeeded.
 */
export async function requestPersistentStorage({ storage = globalThis.navigator?.storage } = {}) {
  if (typeof storage?.persist !== 'function') return 'unavailable';
  try {
    return (await storage.persist()) === true ? 'granted' : 'best-effort';
  } catch {
    return 'unavailable';
  }
}

export function createWorldStore({
  slug = '__PROJECT_SLUG__',
  indexedDB = globalThis.indexedDB,
  localStorage = globalThis.localStorage,
  now = Date.now,
} = {}) {
  let dbPromise = null;

  function openDatabase() {
    if (!indexedDB) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    const attempt = new Promise((resolve, reject) => {
      let request;
      try {
        request = indexedDB.open(WORLD_DB_NAME, WORLD_DB_VERSION);
      } catch (error) {
        reject(error);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(WORLD_STORE)) db.createObjectStore(WORLD_STORE, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(ASSET_STORE)) db.createObjectStore(ASSET_STORE, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB open failed.'));
      request.onblocked = () => reject(new Error('IndexedDB is blocked by another tab.'));
    });
    dbPromise = attempt;
    // A blocked or private-mode open can succeed later, so a failed attempt must
    // not be cached: the next save or load retries instead of reusing it.
    attempt.catch(() => {
      if (dbPromise === attempt) dbPromise = null;
    });
    return attempt;
  }

  async function withStore(name, mode, operation) {
    const db = await openDatabase();
    if (!db) throw new Error('IndexedDB unavailable.');
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(name, mode);
      const store = transaction.objectStore(name);
      let result;
      try {
        result = operation(store);
      } catch (error) {
        reject(error);
        return;
      }
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB transaction failed.'));
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted.'));
    });
  }

  function storageKeys(prefix) {
    const keys = [];
    if (!localStorage || typeof localStorage.key !== 'function' || typeof localStorage.length !== 'number') return keys;
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (typeof key === 'string' && key.startsWith(prefix)) keys.push(key);
    }
    return keys;
  }

  async function readStoredWorlds() {
    const documents = [];
    const unreadable = [];
    let complete = true;
    if (indexedDB) {
      try {
        const records = await withStore(WORLD_STORE, 'readonly', (store) => new Promise((resolve, reject) => {
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
        }));
        for (const record of records) {
          if (record?.document) documents.push(record.document);
        }
      } catch {
        complete = false;
      }
    }
    if (localStorage) {
      try {
        for (const key of storageKeys(WORLD_STORAGE_PREFIX)) {
          try {
            documents.push(JSON.parse(localStorage.getItem(key)));
          } catch {
            unreadable.push(key);
          }
        }
      } catch {
        complete = false;
      }
    }
    return { documents, unreadable, complete };
  }

  async function readStoredAssets() {
    const records = [];
    let complete = true;
    if (indexedDB) {
      try {
        const stored = await withStore(ASSET_STORE, 'readonly', (store) => new Promise((resolve, reject) => {
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
        }));
        for (const record of stored) {
          records.push({
            assetId: String(record?.assetId || '').trim(),
            name: record?.name || 'Asset',
            kind: record?.kind || 'glb',
            byteLength: Number(record?.byteLength) || 0,
            databaseId: record?.id ?? null,
            storageKey: null,
          });
        }
      } catch {
        complete = false;
      }
    }
    if (localStorage) {
      try {
        for (const key of storageKeys(WORLD_ASSET_PREFIX)) {
          try {
            const record = JSON.parse(localStorage.getItem(key));
            records.push({
              assetId: String(record?.assetId || '').trim(),
              name: record?.name || 'Asset',
              kind: record?.kind || 'glb',
              byteLength: Number(record?.byteLength) || 0,
              databaseId: null,
              storageKey: key,
            });
          } catch {
            complete = false;
          }
        }
      } catch {
        complete = false;
      }
    }
    return { records, complete };
  }

  /**
   * Scan every stored world for asset references. A stored reference count
   * would go stale after an interrupted write, import or deletion, so the
   * documents themselves are the source of truth.
   */
  async function scanAssetUsage() {
    const worlds = await readStoredWorlds();
    const assets = await readStoredAssets();
    const referenced = new Set();
    for (const document of worlds.documents) {
      for (const assetId of worldAssetReferences(document)) referenced.add(assetId);
    }
    return {
      referenced: [...referenced].sort(),
      orphans: assets.records.filter((record) => record.assetId && !referenced.has(record.assetId)),
      complete: worlds.complete && assets.complete && worlds.unreadable.length === 0,
      unreadable: worlds.unreadable,
    };
  }

  /** Mark unreferenced assets as cleanup candidates without deleting them. */
  async function findOrphanAssets() {
    const scan = await scanAssetUsage();
    return {
      ok: true,
      complete: scan.complete,
      unreadable: scan.unreadable,
      referenced: scan.referenced,
      orphans: scan.orphans.map((record) => ({
        assetId: record.assetId,
        name: record.name,
        kind: record.kind,
        byteLength: record.byteLength,
      })),
    };
  }

  /**
   * Delete binary data for unreferenced assets. Only runs when every world and
   * asset record could be read, and callers run it after a successful save or
   * world deletion rather than before one.
   */
  async function pruneAssets() {
    const scan = await scanAssetUsage();
    if (!scan.complete) {
      return {
        ok: false,
        error: 'Asset cleanup was skipped because every stored world and asset record could not be read.',
        removed: [],
        retained: scan.referenced,
      };
    }
    if (!scan.orphans.length) return { ok: true, removed: [], retained: scan.referenced };
    const databaseIds = scan.orphans
      .filter((record) => record.storageKey === null && record.databaseId)
      .map((record) => record.databaseId);
    if (databaseIds.length) {
      try {
        await withStore(ASSET_STORE, 'readwrite', (store) => {
          for (const id of databaseIds) store.delete(id);
        });
      } catch (error) {
        return { ok: false, error: `Asset cleanup failed: ${error?.message || error}`, removed: [], retained: scan.referenced };
      }
    }
    const removed = new Set();
    try {
      for (const record of scan.orphans) {
        if (record.storageKey) localStorage?.removeItem(record.storageKey);
        removed.add(record.assetId);
      }
    } catch (error) {
      return { ok: false, error: `Asset cleanup failed: ${error?.message || error}`, removed: [...removed], retained: scan.referenced };
    }
    return { ok: true, removed: [...removed], retained: scan.referenced };
  }

  async function save(document, { prune = true } = {}) {
    const validation = validateWorldDocument(document);
    if (!validation.ok) return { ok: false, error: validation.errors[0] || 'World document is invalid.', errors: validation.errors };
    const normalized = normalizeWorldDocument({
      ...document,
      updatedAt: now(),
    }, { now: now() });
    const record = { id: slug, document: normalized, updatedAt: normalized.updatedAt };
    let backend = null;
    if (indexedDB) {
      try {
        await withStore(WORLD_STORE, 'readwrite', (store) => store.put(record));
        backend = 'indexeddb';
      } catch {
        // Fall through to localStorage. A private-mode failure must not lose
        // the user's explicitly requested save if the smaller store works.
      }
    }
    if (!backend && localStorage) {
      try {
        localStorage.setItem(worldStorageKey(slug), JSON.stringify(normalized));
        backend = 'localstorage';
      } catch (error) {
        return { ok: false, error: `World save failed: ${error?.message || error}` };
      }
    }
    if (!backend) return { ok: false, error: 'No local storage backend is available.' };
    const cleanup = prune ? await pruneAssets() : null;
    return {
      ok: true,
      backend,
      document: normalized,
      ...(cleanup ? (cleanup.ok ? { removedAssets: cleanup.removed } : { warning: cleanup.error }) : {}),
    };
  }

  async function load() {
    if (indexedDB) {
      try {
        const record = await withStore(WORLD_STORE, 'readonly', (store) => new Promise((resolve, reject) => {
          const request = store.get(slug);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => reject(request.error);
        }));
        if (record?.document) {
          const validation = validateWorldDocument(record.document);
          if (!validation.ok) return { ok: false, error: validation.errors[0] || 'Saved world is invalid.', errors: validation.errors };
          return { ok: true, backend: 'indexeddb', document: record.document };
        }
      } catch {
        // localStorage fallback
      }
    }
    if (localStorage) {
      try {
        const raw = localStorage.getItem(worldStorageKey(slug));
        if (!raw) return { ok: true, document: null, backend: null };
        const parsed = JSON.parse(raw);
        const validation = validateWorldDocument(parsed);
        if (!validation.ok) return { ok: false, error: validation.errors[0] || 'Saved world is invalid.', errors: validation.errors };
        return { ok: true, backend: 'localstorage', document: parsed };
      } catch (error) {
        return { ok: false, error: `Saved world could not be read: ${error?.message || error}` };
      }
    }
    return { ok: true, document: null, backend: null };
  }

  async function remove({ prune = true } = {}) {
    if (indexedDB) {
      try {
        await withStore(WORLD_STORE, 'readwrite', (store) => store.delete(slug));
      } catch {
        // fall through
      }
    }
    try {
      localStorage?.removeItem(worldStorageKey(slug));
    } catch {
      // ignore cleanup failure
    }
    // Assets are removed only after the world deletion succeeded and only if no
    // remaining world still references them.
    const cleanup = prune ? await pruneAssets() : null;
    return {
      ok: true,
      ...(cleanup ? (cleanup.ok ? { removedAssets: cleanup.removed } : { warning: cleanup.error }) : {}),
    };
  }

  async function saveAsset({ id, name = 'Asset', kind = 'glb', type = 'application/octet-stream', bytes, hash = null } = {}) {
    const assetId = String(id || '').trim();
    if (!assetId) return { ok: false, error: 'Asset id is required.' };
    const data = bytesOf(bytes);
    if (!data.length) return { ok: false, error: 'Asset has no bytes.' };
    // A content-hash id is immutable: the same id always means the same bytes,
    // so an existing record is reused instead of rewritten.
    const existing = await loadAsset({ id: assetId });
    if (existing.ok) {
      return {
        ok: true,
        backend: existing.backend,
        deduped: true,
        ref: {
          id: assetId,
          kind: existing.asset.kind || kind,
          name: existing.asset.name || name,
          byteLength: Number(existing.asset.byteLength) || existing.asset.bytes?.byteLength || data.byteLength,
          hash: existing.asset.hash || hash || null,
        },
      };
    }
    const record = { id: recordKey(slug, assetId), world: slug, assetId, name, kind, type, hash, bytes: data, byteLength: data.byteLength };
    if (indexedDB) {
      try {
        await withStore(ASSET_STORE, 'readwrite', (store) => store.put(record));
        return { ok: true, backend: 'indexeddb', ref: { id: assetId, kind, name, byteLength: data.byteLength, hash } };
      } catch {
        // fall through
      }
    }
    if (localStorage) {
      try {
        localStorage.setItem(worldAssetKey(slug, assetId), JSON.stringify({ ...record, base64: encodeBase64(data), bytes: undefined }));
        return { ok: true, backend: 'localstorage', ref: { id: assetId, kind, name, byteLength: data.byteLength, hash } };
      } catch (error) {
        return { ok: false, error: `Asset save failed: ${error?.message || error}` };
      }
    }
    return { ok: false, error: 'No local storage backend is available.' };
  }

  async function loadAsset(ref = {}) {
    const assetId = String(ref.id || ref.assetId || ref || '').trim();
    if (!assetId) return { ok: false, error: 'Asset id is required.' };
    if (indexedDB) {
      try {
        const record = await withStore(ASSET_STORE, 'readonly', (store) => new Promise((resolve, reject) => {
          const request = store.get(recordKey(slug, assetId));
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => reject(request.error);
        }));
        if (record) return { ok: true, backend: 'indexeddb', asset: { ...record, bytes: bytesOf(record.bytes) } };
      } catch {
        // fall through
      }
    }
    try {
      const raw = localStorage?.getItem(worldAssetKey(slug, assetId));
      if (!raw) return { ok: false, error: `Asset "${assetId}" was not found.` };
      const record = JSON.parse(raw);
      return { ok: true, backend: 'localstorage', asset: { ...record, bytes: decodeBase64(record.base64) } };
    } catch (error) {
      return { ok: false, error: `Asset could not be read: ${error?.message || error}` };
    }
  }

  function exportJson(document) {
    return JSON.stringify(normalizeWorldDocument(document, { now: now() }), null, 2);
  }

  function importJson(value) {
    try {
      const parsed = typeof value === 'string' ? JSON.parse(value) : value;
      const validation = validateWorldDocument(parsed);
      if (!validation.ok) return { ok: false, error: validation.errors[0] || 'World JSON is invalid.', errors: validation.errors };
      return { ok: true, document: parsed };
    } catch (error) {
      return { ok: false, error: `World JSON is not valid: ${error?.message || error}` };
    }
  }

  return { slug, save, load, remove, saveAsset, loadAsset, findOrphanAssets, pruneAssets, exportJson, importJson };
}
