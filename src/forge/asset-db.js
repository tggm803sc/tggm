/**
 * IndexedDB byte storage for Forge assets. Metadata lives in localStorage;
 * binary GLB/glTF payloads remain out of the synchronous store.
 */
import { FORGE_ASSET_DB } from './catalog.js';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(FORGE_ASSET_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB could not open.'));
  });
}

export function createIndexedDbBlobStore() {
  let dbPromise = null;

  const db = () => {
    if (!dbPromise) dbPromise = openDatabase();
    return dbPromise;
  };

  const transaction = async (mode, operation) => {
    const database = await db();
    return new Promise((resolve, reject) => {
      const tx = database.transaction('files', mode);
      const store = tx.objectStore('files');
      const request = operation(store);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB request failed.'));
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
    });
  };

  return {
    async put(id, bytes) {
      await transaction('readwrite', (store) => store.put(bytes, id));
      return id;
    },
    async get(id) {
      const result = await transaction('readonly', (store) => store.get(id));
      return result || null;
    },
    async remove(id) {
      await transaction('readwrite', (store) => store.delete(id));
    },
    async usage() {
      const database = await db();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('files', 'readonly');
        const store = tx.objectStore('files');
        let total = 0;
        const request = store.openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            resolve(total);
            return;
          }
          const value = cursor.value;
          total += value?.byteLength || value?.length || 0;
          cursor.continue();
        };
        request.onerror = () => reject(request.error || new Error('IndexedDB cursor failed.'));
      });
    },
  };
}

export function createMemoryBlobStore() {
  const map = new Map();
  return {
    async put(id, bytes) {
      map.set(id, bytes);
      return id;
    },
    async get(id) {
      return map.get(id) || null;
    },
    async remove(id) {
      map.delete(id);
    },
    async usage() {
      let total = 0;
      for (const value of map.values()) total += value?.byteLength || value?.length || 0;
      return total;
    },
  };
}
