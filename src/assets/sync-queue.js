/**
 * Offline asset-sync queue (W4-34, hardened in W4-35).
 *
 * Exports the studio cannot deliver — no host bridge is listening — wait here
 * instead of failing silently. The queue is bounded, lives in the shared device
 * store, and is flushed on the next successful handshake or by an explicit
 * caller. Entries keep their original export envelope, so a delayed delivery
 * carries the version it was built with.
 *
 * Posting is not delivery: a flushed entry stays queued with `sentAt` until the
 * host acknowledges its id, and is re-posted only after `SYNC_ACK_TIMEOUT_MS`
 * with no ack. `flushSyncQueue` is single-flight per queue, so repeated ready
 * handshakes cannot post the same entry twice.
 */
import { storage } from '../core/storage.js';

export const SYNC_QUEUE_KEY = 'tggcu:sync-queue:v1';
export const SYNC_QUEUE_LIMIT = 20;
export const SYNC_ACK_TIMEOUT_MS = 30_000;

const isEntry = (item) => Boolean(item && typeof item === 'object' && typeof item.id === 'string'
  && item.payload && typeof item.payload === 'object');

function readQueue(store, key, limit) {
  const raw = store.readJSON(key, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(isEntry).slice(-limit);
}

/**
 * @param {{ store?: object, key?: string, limit?: number, now?: () => number }} options
 *   `store` is anything with `readJSON`/`writeJSON` (the shared storage by default).
 */
export function createSyncQueue({
  store = storage,
  key = SYNC_QUEUE_KEY,
  limit = SYNC_QUEUE_LIMIT,
  now = () => Date.now(),
} = {}) {
  let items = readQueue(store, key, limit);
  const snapshot = (item) => ({ ...item });
  const persist = () => store.writeJSON(key, items);

  return {
    list: () => items.map(snapshot),
    size: () => items.length,
    enqueue(payload, { kind = 'asset', id = null, meta = null } = {}) {
      const at = now();
      const item = {
        id: id || `sync-${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        at,
        kind: String(kind).slice(0, 48),
        attempts: 0,
        sentAt: null,
        meta,
        payload,
      };
      items.push(item);
      if (items.length > limit) items = items.slice(-limit);
      persist();
      return snapshot(item);
    },
    update(id, patch = {}) {
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) return null;
      items[index] = { ...items[index], ...patch, id };
      persist();
      return snapshot(items[index]);
    },
    /**
     * Acknowledge delivery of a posted entry. An entry that was never posted has
     * no id a host could know, so an ack for it is refused rather than dropping
     * undelivered work.
     */
    ack(id) {
      const item = items.find((entry) => entry.id === id);
      if (!item || item.sentAt == null) return { removed: false, item: item ? snapshot(item) : null };
      items = items.filter((entry) => entry.id !== id);
      persist();
      return { removed: true, item: snapshot(item) };
    },
    remove(id) {
      const before = items.length;
      items = items.filter((item) => item.id !== id);
      if (items.length === before) return false;
      persist();
      return true;
    },
    clear() {
      items = [];
      persist();
    },
  };
}

/** The app-wide queue. */
export const syncQueue = createSyncQueue();

const running = new WeakMap();

/**
 * Deliver every pending entry through `post`, marking what was posted and
 * keeping it until `ack`. Entries posted less than `SYNC_ACK_TIMEOUT_MS` ago are
 * left alone; older ones are re-posted. Concurrent calls share one run.
 */
export function flushSyncQueue(queue = syncQueue, { post, now = () => Date.now() } = {}) {
  const active = running.get(queue);
  if (active) return active;

  const run = (async () => {
    let sent = 0;
    for (const item of queue.list()) {
      if (item.sentAt != null && now() - item.sentAt < SYNC_ACK_TIMEOUT_MS) continue;
      let delivered = false;
      try {
        delivered = Boolean(await post?.(item));
      } catch {
        delivered = false;
      }
      const attempts = (item.attempts || 0) + 1;
      if (delivered) {
        queue.update(item.id, { attempts, sentAt: now() });
        sent += 1;
      } else {
        queue.update(item.id, { attempts });
      }
    }
    const pending = queue.list();
    return { sent, awaitingAck: pending.filter((item) => item.sentAt != null).length, remaining: pending.length };
  })().finally(() => {
    running.delete(queue);
  });

  running.set(queue, run);
  return run;
}
