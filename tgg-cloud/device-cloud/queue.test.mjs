import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from './queue.mjs';

test('queue runs jobs in order with concurrency 1', async () => {
  const q = createQueue({ concurrency: 1 });
  const order = [];
  const a = q.enqueue(async () => { await new Promise(r=>setTimeout(r,10)); order.push('a'); return 1; });
  const b = q.enqueue(async () => { order.push('b'); return 2; });
  assert.equal(await a, 1);
  assert.equal(await b, 2);
  assert.deepEqual(order, ['a','b']);
});
