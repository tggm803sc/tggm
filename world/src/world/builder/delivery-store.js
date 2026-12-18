/**
 * TGG World — durable storage for delivered assets.
 *
 * Deliveries are kept separately from career saves, on purpose: an imported
 * asset is world content, not player progress, and clearing a career must never
 * delete it (nor the reverse). The record holds the verified ledger and the
 * package files as base64, so a reload can rebuild exactly what was verified.
 *
 * IndexedDB holds the bytes in the browser. The store is written against a tiny
 * backend interface (`get`/`set`/`remove`) so the same code runs in tests and on
 * a host without IndexedDB (memory backend), and so a corrupt record or a full
 * quota is a return value rather than an exception.
 */
import { normaliseDelivery, emptyDelivery } from './world-delivery.js';

export const STORE_FORMAT = 'tgg.world.delivery-store.v1';
export const DB_NAME = 'tgg-world-assets';
export const DB_VERSION = 1;
export const OBJECT_STORE = 'deliveries';
export const RECORD_KEY = 'delivery';

/**
 * A single record larger than this is refused up front. IndexedDB quotas differ
 * per browser and per profile; failing with a clear reason beats a half-written
 * asset that loads as a corrupt one.
 */
export const MAX_RECORD_BYTES = 24 * 1024 * 1024;

export function serialiseDelivery(delivery, { now = null } = {}) {
  const base = normaliseDelivery(delivery);
  return {
    format: STORE_FORMAT,
    savedAt: now || new Date().toISOString(),
    delivery: base,
  };
}

/**
 * Read a stored record. Corrupt or foreign data answers a reason and an empty
 * delivery, so the caller can start clean without losing the message.
 */
export function deserialiseDelivery(raw) {
  if (raw == null) return { ok: false, reason: 'No stored delivery.', delivery: emptyDelivery() };
  let parsed;
  try {
    parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return { ok: false, reason: 'Stored deliveries are not valid JSON.', delivery: emptyDelivery() };
  }
  if (!parsed || parsed.format !== STORE_FORMAT) {
    return { ok: false, reason: 'Stored deliveries are from an unknown format.', delivery: emptyDelivery() };
  }
  const delivery = normaliseDelivery(parsed.delivery);
  const assets = Object.entries(delivery.ledger.assets);
  const broken = assets.filter(([, entry]) => !entry?.current?.version || typeof entry.current.packageSha256 !== 'string');
  if (broken.length) {
    return {
      ok: false,
      reason: `${broken.length} stored asset record(s) are incomplete.`,
      delivery: emptyDelivery(),
    };
  }
  return { ok: true, reason: null, savedAt: parsed.savedAt ?? null, delivery };
}

/** A backend that keeps the record in a closure. Used by tests and as fallback. */
export function memoryBackend(initial = null) {
  let value = initial;
  return {
    kind: 'memory',
    async get() {
      return value;
    },
    async set(_key, next) {
      value = next;
    },
    async remove() {
      value = null;
    },
  };
}

function requestAsPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * IndexedDB backend. Returns `null` when the host has no IndexedDB (Node, or a
 * browser with storage disabled), which is a normal condition, not an error.
 */
export function indexedDbBackend({ indexedDB = globalThis.indexedDB, name = DB_NAME, version = DB_VERSION } = {}) {
  if (!indexedDB || typeof indexedDB.open !== 'function') return null;
  let dbPromise = null;
  const open = () => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(name, version);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(OBJECT_STORE)) db.createObjectStore(OBJECT_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab.'));
    });
    return dbPromise;
  };
  return {
    kind: 'indexeddb',
    async get(key = RECORD_KEY) {
      const db = await open();
      const tx = db.transaction(OBJECT_STORE, 'readonly');
      return requestAsPromise(tx.objectStore(OBJECT_STORE).get(key));
    },
    async set(key = RECORD_KEY, value) {
      const db = await open();
      const tx = db.transaction(OBJECT_STORE, 'readwrite');
      const done = new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      tx.objectStore(OBJECT_STORE).put(value, key);
      return done;
    },
    async remove(key = RECORD_KEY) {
      const db = await open();
      const tx = db.transaction(OBJECT_STORE, 'readwrite');
      const done = new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      tx.objectStore(OBJECT_STORE).delete(key);
      return done;
    },
  };
}

function quotaFailure(error) {
  const name = String(error?.name || '');
  const message = String(error?.message || '');
  if (name === 'QuotaExceededError' || /quota/i.test(message)) {
    return {
      ok: false,
      error: 'quota',
      message: 'This browser is out of storage for world assets. Remove an asset or clear space, then deliver again.',
    };
  }
  return { ok: false, error: 'unavailable', message: `World asset storage failed: ${message || name || 'unknown error'}.` };
}

export function createDeliveryStore({ backend = null, indexedDB = globalThis.indexedDB } = {}) {
  const chosen = backend || indexedDbBackend({ indexedDB }) || memoryBackend();
  return {
    kind: chosen.kind,
    /** @returns {{ok: boolean, delivery: object, reason: string|null}} */
    async load() {
      let raw;
      try {
        raw = await chosen.get(RECORD_KEY);
      } catch (error) {
        return { ok: false, reason: `Stored deliveries could not be read: ${error.message}`, delivery: emptyDelivery() };
      }
      return deserialiseDelivery(raw);
    },
    /** Persist the whole delivery, bytes included. */
    async save(delivery, { now = null } = {}) {
      const record = serialiseDelivery(delivery, { now });
      const size = JSON.stringify(record).length;
      if (size > MAX_RECORD_BYTES) {
        return {
          ok: false,
          error: 'too_large',
          message: `This delivery is ${(size / 1024 / 1024).toFixed(1)} MB, larger than the ${MAX_RECORD_BYTES / 1024 / 1024} MB a single world asset may use.`,
        };
      }
      try {
        await chosen.set(RECORD_KEY, record);
        return { ok: true, size };
      } catch (error) {
        return quotaFailure(error);
      }
    },
    async clear() {
      try {
        await chosen.remove(RECORD_KEY);
        return { ok: true };
      } catch (error) {
        return quotaFailure(error);
      }
    },
  };
}
