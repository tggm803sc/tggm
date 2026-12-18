/**
 * Device storage abstraction (W4-23).
 *
 * Every persisted preference, autosave and bridge hint goes through one small
 * interface, so a host can inject its own backend (a worker, a test, a native
 * shell) and a browser with storage disabled still boots on a memory store
 * instead of throwing. JSON helpers never throw: they return the fallback or
 * `false`, leaving the caller to warn or retry.
 */

const PROBE_KEY = 'tgg:storage-probe';

function probe(store) {
  try {
    if (!store) return false;
    store.setItem(PROBE_KEY, '1');
    if (typeof store.removeItem === 'function') store.removeItem(PROBE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** localStorage when it exists and accepts writes, otherwise null. */
export function browserStorage() {
  if (typeof localStorage === 'undefined' || !localStorage) return null;
  return probe(localStorage) ? localStorage : null;
}

/** Volatile Map-backed store with the same shape as localStorage. */
export function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: (key) => { items.delete(key); },
    key: (index) => [...items.keys()][index] ?? null,
    get length() { return items.size; },
  };
}

function wrap(getStore, isPersistent) {
  return {
    get persistent() { return isPersistent(); },
    get: (key) => getStore().getItem(key),
    set: (key, value) => {
      try {
        getStore().setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    remove: (key) => {
      try {
        getStore().removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
    readJSON(key, fallback = null) {
      const raw = getStore().getItem(key);
      if (raw == null) return fallback;
      try {
        return JSON.parse(raw) ?? fallback;
      } catch {
        return fallback;
      }
    },
    writeJSON(key, value) {
      try {
        getStore().setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * Wrap a localStorage-shaped backend. `persistent` is false when the store is
 * the in-memory fallback, so a host can warn that work will not survive a
 * reload.
 */
export function createStorage(backend = browserStorage()) {
  const store = backend || memoryStorage();
  return wrap(() => store, () => Boolean(backend));
}

/**
 * The app-wide store. The browser backend is re-checked when `localStorage`
 * changes identity (a test harness or host swapping it), otherwise the probe
 * runs once; without a usable backend everything lands in memory.
 */
const fallback = memoryStorage();
let lastGlobal = null;
let current = fallback;

function resolve() {
  const candidate = typeof localStorage === 'undefined' ? null : localStorage;
  if (candidate !== lastGlobal) {
    lastGlobal = candidate;
    current = candidate && probe(candidate) ? candidate : fallback;
  }
  return current;
}

export const storage = wrap(resolve, () => resolve() !== fallback);
