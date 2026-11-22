/**
 * __PROJECT_NAME__ — local world storage.
 *
 * IndexedDB is the primary store because a complete world can include a
 * terrain document and binary assets. localStorage is a small fallback for
 * browsers or test environments where IndexedDB is unavailable.
 */
import { decodeBase64, encodeBase64 } from './asset-store.js';
import {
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
    dbPromise = new Promise((resolve, reject) => {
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
    return dbPromise;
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

  async function save(document) {
    const validation = validateWorldDocument(document);
    if (!validation.ok) return { ok: false, error: validation.errors[0] || 'World document is invalid.', errors: validation.errors };
    const normalized = normalizeWorldDocument({
      ...document,
      updatedAt: now(),
    }, { now: now() });
    const record = { id: slug, document: normalized, updatedAt: normalized.updatedAt };
    if (indexedDB) {
      try {
        await withStore(WORLD_STORE, 'readwrite', (store) => store.put(record));
        return { ok: true, backend: 'indexeddb', document: normalized };
      } catch {
        // Fall through to localStorage. A private-mode failure must not lose
        // the user's explicitly requested save if the smaller store works.
      }
    }
    if (localStorage) {
      try {
        localStorage.setItem(worldStorageKey(slug), JSON.stringify(normalized));
        return { ok: true, backend: 'localstorage', document: normalized };
      } catch (error) {
        return { ok: false, error: `World save failed: ${error?.message || error}` };
      }
    }
    return { ok: false, error: 'No local storage backend is available.' };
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

  async function remove() {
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
    return { ok: true };
  }

  async function saveAsset({ id, name = 'Asset', kind = 'glb', type = 'application/octet-stream', bytes } = {}) {
    const assetId = String(id || '').trim();
    if (!assetId) return { ok: false, error: 'Asset id is required.' };
    const data = bytesOf(bytes);
    if (!data.length) return { ok: false, error: 'Asset has no bytes.' };
    const record = { id: recordKey(slug, assetId), world: slug, assetId, name, kind, type, bytes: data, byteLength: data.byteLength };
    if (indexedDB) {
      try {
        await withStore(ASSET_STORE, 'readwrite', (store) => store.put(record));
        return { ok: true, backend: 'indexeddb', ref: { id: assetId, kind, name, byteLength: data.byteLength } };
      } catch {
        // fall through
      }
    }
    if (localStorage) {
      try {
        localStorage.setItem(worldAssetKey(slug, assetId), JSON.stringify({ ...record, base64: encodeBase64(data), bytes: undefined }));
        return { ok: true, backend: 'localstorage', ref: { id: assetId, kind, name, byteLength: data.byteLength } };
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

  return { slug, save, load, remove, saveAsset, loadAsset, exportJson, importJson };
}
