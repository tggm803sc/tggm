/**
 * Wave 36 — sync-queue flush hardening: single-flight and delivery acks.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStorage, memoryStorage } from '../src/core/storage.js';
import {
  SYNC_ACK_TIMEOUT_MS,
  createSyncQueue,
  flushSyncQueue,
} from '../src/assets/sync-queue.js';

function setup() {
  const store = createStorage(memoryStorage());
  const clock = { value: 1000 };
  const queue = createSyncQueue({ store, now: () => clock.value });
  return { store, clock, queue };
}

const envelope = (kind = 'daw-cuesheet') => ({ type: 'tgg:creative-universe', version: 1, direction: 'export', id: 'export-1', payload: { kind }, at: 1000 });

test('concurrent flushes share one run', async () => {
  const { queue } = setup();
  queue.enqueue(envelope());
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  const first = flushSyncQueue(queue, { post: async () => { calls += 1; await gate; return true; } });
  const second = flushSyncQueue(queue, { post: async () => { calls += 1; return true; } });
  assert.equal(first, second, 'one in-flight run per queue');
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
  assert.deepEqual(a, { sent: 1, awaitingAck: 1, remaining: 1 });
});

test('a posted entry is kept until the host acknowledges its id', async () => {
  const { queue } = setup();
  queue.enqueue(envelope(), { id: 'export-1', meta: { assetId: 'daw-cuesheet', revision: 5 } });

  const first = await flushSyncQueue(queue, { post: () => true });
  assert.deepEqual(first, { sent: 1, awaitingAck: 1, remaining: 1 });

  let reposted = 0;
  const second = await flushSyncQueue(queue, { post: () => { reposted += 1; return true; } });
  assert.deepEqual(second, { sent: 0, awaitingAck: 1, remaining: 1 });
  assert.equal(reposted, 0, 'an unacked entry inside the window is not re-posted');

  const ack = queue.ack('export-1');
  assert.equal(ack.removed, true);
  assert.equal(ack.item.meta.assetId, 'daw-cuesheet');
  assert.equal(queue.size(), 0);
});

test('a posted entry is re-posted only after the ack timeout', async () => {
  const { clock, queue } = setup();
  queue.enqueue(envelope());
  let calls = 0;
  const post = () => { calls += 1; return true; };

  await flushSyncQueue(queue, { post, now: () => clock.value });
  clock.value += 1000;
  const early = await flushSyncQueue(queue, { post, now: () => clock.value });
  assert.equal(early.sent, 0);
  assert.equal(calls, 1);

  clock.value += SYNC_ACK_TIMEOUT_MS;
  const late = await flushSyncQueue(queue, { post, now: () => clock.value });
  assert.equal(late.sent, 1);
  assert.equal(calls, 2);
  assert.equal(queue.list()[0].attempts, 2);
});

test('an ack cannot drop work that was never posted', () => {
  const { queue } = setup();
  queue.enqueue(envelope(), { id: 'export-1' });

  const unposted = queue.ack('export-1');
  assert.equal(unposted.removed, false);
  assert.equal(unposted.item.id, 'export-1', 'the undelivered entry is still there');
  assert.equal(queue.size(), 1);

  const missing = queue.ack('not-a-real-id');
  assert.equal(missing.removed, false);
  assert.equal(missing.item, null);
});

test('supplied ids and conflict metadata survive a reload', () => {
  const { store, queue } = setup();
  queue.enqueue(envelope(), { id: 'export-7', meta: { assetId: 'daw-cuesheet', revision: 9, baseRevision: 4 } });
  const reloaded = createSyncQueue({ store, now: () => 2000 });
  const [item] = reloaded.list();
  assert.equal(item.id, 'export-7');
  assert.deepEqual(item.meta, { assetId: 'daw-cuesheet', revision: 9, baseRevision: 4 });
  assert.equal(item.sentAt, null);
});
