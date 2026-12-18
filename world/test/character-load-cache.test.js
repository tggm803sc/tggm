import test from 'node:test';
import assert from 'node:assert/strict';
import { characterLoadCache } from '../src/world/game/character-load-cache.js';

test('a failed character resource retries only by opt-in, and concurrent callers share recovery', async () => {
  const request = characterLoadCache();
  let attempts = 0;
  const fetch = async () => {
    if (++attempts === 1) throw new Error('temporary disconnect');
    return { ready: true };
  };
  const first = request('outfit', fetch);
  assert.equal(request('outfit', fetch, { retryFailed: true }), first);
  await assert.rejects(first, /temporary disconnect/);
  assert.equal(request('outfit', fetch), first);
  const second = request('outfit', fetch, { retryFailed: true });
  assert.notEqual(second, first);
  assert.equal(request('outfit', fetch, { retryFailed: true }), second);
  assert.deepEqual(await second, { ready: true });
  assert.equal(request('outfit', fetch, { retryFailed: true }), second);
  assert.equal(attempts, 2);
});
