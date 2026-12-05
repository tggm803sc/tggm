/**
 * Wave 34 — W4-41 API retry and backoff.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import { API_ERROR_CODES as API, apiError } from '../src/ai/api-errors.js';
import { complete } from '../src/ai/providers.js';
import { acceptAllConsent } from '../src/integrations/revisit-consent.js';

// External transport is consent-gated; these tests focus on retry behavior.
acceptAllConsent({ source: 'provider transport regression' });
import { rateLimiter } from '../src/ai/rate-limit.js';
import { RETRY_BASE_MS, RETRY_MAX_MS, backoffDelay, withRetry } from '../src/ai/retry.js';

function response(status, { body = '' } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => body,
    json: async () => ({ choices: [{ message: { content: 'TGG ONLINE' } }] }),
  };
}

test('backoff grows exponentially, stays capped and honours jitter bounds', () => {
  assert.equal(backoffDelay(1, { jitter: 0 }), RETRY_BASE_MS);
  assert.equal(backoffDelay(2, { jitter: 0 }), RETRY_BASE_MS * 2);
  assert.equal(backoffDelay(3, { jitter: 0 }), RETRY_BASE_MS * 4);
  assert.equal(backoffDelay(20, { jitter: 0 }), RETRY_MAX_MS, 'capped');
  assert.equal(backoffDelay(0, { jitter: 0 }), RETRY_BASE_MS, 'attempts are 1-based');
  assert.equal(backoffDelay(1, { baseMs: 0, jitter: 0 }), 0);

  const low = backoffDelay(1, { random: () => 0 });
  const high = backoffDelay(1, { random: () => 1 });
  assert.equal(low, Math.round(RETRY_BASE_MS * 0.75));
  assert.equal(high, Math.round(RETRY_BASE_MS * 1.25));
});

test('transient failures retry with growing waits and then succeed', async () => {
  const waits = [];
  let calls = 0;
  const result = await withRetry(
    async (attempt) => {
      calls = attempt;
      if (attempt < 3) throw apiError(API.SERVER, `boom ${attempt}`, { status: 503 });
      return 'ok';
    },
    { jitter: 0, sleep: async (ms) => waits.push(ms) },
  );
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.deepEqual(waits, [RETRY_BASE_MS, RETRY_BASE_MS * 2]);
});

test('permanent failures are not retried', async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(async () => { calls += 1; throw apiError(API.AUTH, 'bad key', { status: 401 }); }, { jitter: 0, sleep: async () => {} }),
    (error) => error.code === API.AUTH,
  );
  assert.equal(calls, 1);

  calls = 0;
  await assert.rejects(
    withRetry(async () => { calls += 1; throw apiError(API.QUOTA, 'empty account', { status: 402 }); }, { jitter: 0, sleep: async () => {} }),
    (error) => error.code === API.QUOTA,
  );
  assert.equal(calls, 1);
});

test('a rate limit is left to the cooldown, not retried', async () => {
  let calls = 0;
  const error = apiError(API.RATE_LIMIT, 'retry in 1 s', { status: 429 });
  error.retryAfterMs = 1000;
  await assert.rejects(
    withRetry(async () => { calls += 1; throw error; }, { jitter: 0, sleep: async () => {} }),
    (caught) => caught.retryAfterMs === 1000,
  );
  assert.equal(calls, 1);
});

test('attempts are finite and the last error is what surfaces', async () => {
  let calls = 0;
  const waits = [];
  await assert.rejects(
    withRetry(
      async () => { calls += 1; throw apiError(API.NETWORK, `offline ${calls}`); },
      { attempts: 4, jitter: 0, sleep: async (ms) => waits.push(ms) },
    ),
    (error) => error.message === 'offline 4',
  );
  assert.equal(calls, 4);
  assert.equal(waits.length, 3);
});

test('the provider retries a 500 and returns the eventual result', async () => {
  const previous = { ...app.ai };
  const realFetch = globalThis.fetch;
  app.ai.provider = 'tgg';
  app.ai.apiKey = 'test-key';
  app.ai.baseUrl = 'https://api.example.test';
  app.ai.proxyUrl = '';
  app.ai.retryBaseMs = 0;
  rateLimiter.clear();

  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return calls < 3 ? response(500, { body: 'boom' }) : response(200);
  };
  assert.equal(await complete('hello'), 'TGG ONLINE');
  assert.equal(calls, 3, 'two retries then success');

  calls = 0;
  globalThis.fetch = async () => { calls += 1; return response(503, { body: 'down' }); };
  await assert.rejects(complete('hello'), (error) => error.code === API.SERVER);
  assert.equal(calls, 3, 'three attempts, not more');

  rateLimiter.clear();
  globalThis.fetch = realFetch;
  Object.assign(app.ai, previous);
  delete app.ai.retryBaseMs;
});

test('the provider does not retry a rate limit or a config error', async () => {
  const previous = { ...app.ai };
  const realFetch = globalThis.fetch;
  app.ai.provider = 'tgg';
  app.ai.apiKey = 'test-key';
  app.ai.baseUrl = 'https://api.example.test';
  app.ai.proxyUrl = '';
  app.ai.retryBaseMs = 0;
  rateLimiter.clear();

  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return {
      ok: false,
      status: 429,
      headers: { get: (name) => (name.toLowerCase() === 'retry-after' ? '60' : null) },
      text: async () => 'slow down',
    };
  };
  await assert.rejects(complete('hello'), (error) => error.code === API.RATE_LIMIT && error.retryAfterMs === 60000);
  assert.equal(calls, 1, 'the cooldown handles it');

  Object.assign(app.ai, previous);
  delete app.ai.retryBaseMs;
  app.ai.provider = 'google';
  app.ai.apiKey = '';
  app.ai.proxyUrl = '';
  rateLimiter.clear();
  await assert.rejects(complete('hello'), (error) => error.code === API.CONFIG);
  assert.equal(calls, 1);

  globalThis.fetch = realFetch;
  Object.assign(app.ai, previous);
  rateLimiter.clear();
});
