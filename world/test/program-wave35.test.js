/**
 * Wave 35 — W4-34 offline asset-sync queue.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStorage, memoryStorage } from '../src/core/storage.js';
import {
  SYNC_QUEUE_KEY,
  SYNC_QUEUE_LIMIT,
  createSyncQueue,
  flushSyncQueue,
} from '../src/assets/sync-queue.js';

function setup({ limit, now = () => 1000 } = {}) {
  const store = createStorage(memoryStorage());
  const queue = createSyncQueue({ store, limit, now });
  return { store, queue };
}

const envelope = (kind = 'daw-cuesheet') => ({ type: 'tgg:creative-universe', version: 1, direction: 'export', payload: { kind }, at: 1000 });

test('an export is queued with a unique id and its original envelope', () => {
  const { queue } = setup();
  const first = queue.enqueue(envelope('one'), { kind: 'daw-cuesheet' });
  const second = queue.enqueue(envelope('two'));
  assert.notEqual(first.id, second.id);
  assert.equal(first.at, 1000);
  assert.equal(first.attempts, 0);
  assert.equal(first.kind, 'daw-cuesheet');
  assert.equal(second.kind, 'asset', 'kind defaults to asset');
  assert.deepEqual(queue.list()[0].payload, envelope('one'));
  assert.equal(queue.size(), 2);
});

test('the queue is bounded and drops the oldest entries', () => {
  const { queue } = setup({ limit: 3 });
  ['a', 'b', 'c', 'd', 'e'].forEach((kind) => queue.enqueue(envelope(kind)));
  assert.equal(queue.size(), 3);
  assert.deepEqual(queue.list().map((item) => item.payload.payload.kind), ['c', 'd', 'e']);
});

test('a corrupt or non-array store reads as an empty queue', () => {
  const { store } = setup();
  store.set(SYNC_QUEUE_KEY, '{not json');
  assert.deepEqual(createSyncQueue({ store }).list(), []);
  store.writeJSON(SYNC_QUEUE_KEY, { message: 'wrong shape' });
  assert.deepEqual(createSyncQueue({ store }).list(), []);
  store.writeJSON(SYNC_QUEUE_KEY, [{ id: 'valid', payload: {} }, { nope: true }, null]);
  assert.equal(createSyncQueue({ store }).list().length, 1, 'invalid entries are filtered');
});

test('enqueue, update, remove and clear persist for the next reader', () => {
  const { store, queue } = setup();
  const item = queue.enqueue(envelope());
  queue.update(item.id, { attempts: 2 });
  assert.equal(createSyncQueue({ store }).list()[0].attempts, 2);

  assert.equal(queue.remove('missing'), false);
  assert.equal(queue.remove(item.id), true);
  assert.equal(queue.size(), 0);

  queue.enqueue(envelope());
  queue.clear();
  assert.equal(createSyncQueue({ store }).size(), 0);
});

test('flushing delivers what it can and keeps the rest', async () => {
  const { queue } = setup();
  queue.enqueue(envelope('deliver'));
  queue.enqueue(envelope('keep'));

  const delivered = [];
  const result = await flushSyncQueue(queue, {
    now: () => 1000,
    post: async (item) => {
      if (item.payload.payload.kind === 'keep') return false;
      delivered.push(item.id);
      return true;
    },
  });
  assert.deepEqual(result, { sent: 1, awaitingAck: 1, remaining: 2 });
  assert.equal(delivered.length, 1);
  const [posted, refused] = queue.list();
  assert.equal(posted.payload.payload.kind, 'deliver');
  assert.equal(posted.sentAt, 1000, 'a posted entry waits for its ack');
  assert.equal(refused.payload.payload.kind, 'keep');
  assert.equal(refused.attempts, 1, 'a failed delivery counts an attempt');
  assert.equal(refused.sentAt, null);
});

test('a throwing post keeps its entry and later flushes succeed', async () => {
  const { queue } = setup();
  queue.enqueue(envelope());

  const failed = await flushSyncQueue(queue, { post: () => { throw new Error('offline'); } });
  assert.deepEqual(failed, { sent: 0, awaitingAck: 0, remaining: 1 });
  assert.equal(queue.list()[0].attempts, 1);

  const retried = await flushSyncQueue(queue, { post: () => true });
  assert.deepEqual(retried, { sent: 1, awaitingAck: 1, remaining: 1 });
  assert.equal(queue.ack(queue.list()[0].id).removed, true);

  const empty = await flushSyncQueue(queue, { post: () => true });
  assert.deepEqual(empty, { sent: 0, awaitingAck: 0, remaining: 0 });
});

test('the default limit is exported and used by the app queue', () => {
  assert.equal(SYNC_QUEUE_LIMIT, 20);
  const { queue } = setup();
  for (let index = 0; index < SYNC_QUEUE_LIMIT + 5; index += 1) queue.enqueue(envelope(`e${index}`));
  assert.equal(queue.size(), SYNC_QUEUE_LIMIT);
});
