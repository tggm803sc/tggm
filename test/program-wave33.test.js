/**
 * Wave 33 — W4-40 API rate-limit handling.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import { API_ERROR_CODES as API } from '../src/ai/api-errors.js';
import { complete } from '../src/ai/providers.js';
import { acceptAllConsent } from '../src/integrations/revisit-consent.js';

// External transport is consent-gated; these tests focus on rate limiting.
acceptAllConsent({ source: 'provider transport regression' });
import {
  RATE_LIMIT_DEFAULT_MS,
  RATE_LIMIT_MAX_MS,
  createRateLimiter,
  parseRetryAfter,
  rateLimiter,
} from '../src/ai/rate-limit.js';

function fakeClock(start = 1000) {
  let value = start;
  return {
    now: () => value,
    advance: (ms) => { value += ms; },
  };
}

function response(status, { retryAfter = null, body = '' } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => (name.toLowerCase() === 'retry-after' ? retryAfter : null) },
    text: async () => body,
    json: async () => ({}),
  };
}

test('Retry-After reads seconds or an HTTP date and stays bounded', () => {
  assert.equal(parseRetryAfter('2'), 2000);
  assert.equal(parseRetryAfter('0'), 0);
  assert.equal(parseRetryAfter(3), 3000);
  assert.equal(parseRetryAfter('999999'), RATE_LIMIT_MAX_MS, 'clamped to the cap');
  assert.equal(parseRetryAfter('-5'), null);
  assert.equal(parseRetryAfter('soon'), null);
  assert.equal(parseRetryAfter(''), null);
  assert.equal(parseRetryAfter(null), null);

  const now = Date.parse('2026-11-21T10:00:00Z');
  const dated = parseRetryAfter(new Date(now + 3000).toUTCString(), now);
  assert.ok(dated >= 2000 && dated <= 3000, `date resolved to ${dated}`);
});

test('cooldowns are per provider and expire on the clock', () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });
  assert.deepEqual(limiter.status('google'), { limited: false, remainingMs: 0 });

  assert.equal(limiter.block('google', 5000), 5000);
  assert.deepEqual(limiter.status('google'), { limited: true, remainingMs: 5000 });
  assert.equal(limiter.status('tgg').limited, false, 'another provider is unaffected');

  clock.advance(2000);
  assert.equal(limiter.status('google').remainingMs, 3000);
  clock.advance(4000);
  assert.equal(limiter.status('google').limited, false);

  limiter.block('tgg', 60000);
  limiter.block('tgg', 1000);
  assert.equal(limiter.status('tgg').remainingMs, 60000, 'a shorter block never shortens a longer one');
  limiter.clear('tgg');
  assert.equal(limiter.status('tgg').limited, false);
  limiter.block('google', RATE_LIMIT_MAX_MS * 4);
  assert.equal(limiter.status('google').remainingMs, RATE_LIMIT_MAX_MS, 'block is capped');
});

test('a 429 pauses the provider for its Retry-After and reports the wait', async () => {
  const previous = { ...app.ai };
  const realFetch = globalThis.fetch;
  app.ai.provider = 'tgg';
  app.ai.apiKey = 'test-key';
  app.ai.baseUrl = 'https://api.example.test';
  app.ai.proxyUrl = '';
  rateLimiter.clear();

  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return response(429, { retryAfter: '2', body: 'slow down' });
  };

  await assert.rejects(complete('hello'), (error) => error.code === API.RATE_LIMIT && error.retryAfterMs === 2000);
  assert.equal(calls, 1);
  const gate = rateLimiter.status('tgg');
  assert.equal(gate.limited, true);
  assert.ok(gate.remainingMs > 0 && gate.remainingMs <= 2000);

  await assert.rejects(complete('hello'), (error) => error.code === API.RATE_LIMIT && /retry in \d+ s/.test(error.message));
  assert.equal(calls, 1, 'the blocked call never reaches fetch');

  rateLimiter.clear();
  globalThis.fetch = realFetch;
  Object.assign(app.ai, previous);
  delete app.ai.retryBaseMs;
});

test('a 429 without Retry-After uses the default pause', async () => {
  const previous = { ...app.ai };
  const realFetch = globalThis.fetch;
  app.ai.provider = 'google';
  app.ai.apiKey = 'test-key';
  app.ai.proxyUrl = '';
  rateLimiter.clear();

  globalThis.fetch = async () => response(429, { body: 'quota' });
  await assert.rejects(complete('hello'), (error) => error.retryAfterMs === RATE_LIMIT_DEFAULT_MS);
  const remainingMs = rateLimiter.status('google').remainingMs;
  assert.ok(
    remainingMs > RATE_LIMIT_DEFAULT_MS - 100 && remainingMs <= RATE_LIMIT_DEFAULT_MS,
    `expected a full default cooldown, got ${remainingMs} ms`,
  );

  rateLimiter.clear();
  globalThis.fetch = realFetch;
  Object.assign(app.ai, previous);
});

test('other HTTP failures classify normally and do not pause the provider', async () => {
  const previous = { ...app.ai };
  const realFetch = globalThis.fetch;
  app.ai.provider = 'tgg';
  app.ai.apiKey = 'test-key';
  app.ai.baseUrl = 'https://api.example.test';
  app.ai.proxyUrl = '';
  app.ai.retryBaseMs = 0;
  rateLimiter.clear();

  globalThis.fetch = async () => response(500, { body: 'boom' });
  await assert.rejects(complete('hello'), (error) => error.code === API.SERVER && error.status === 500);
  assert.equal(rateLimiter.status('tgg').limited, false);

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => ({ choices: [{ message: { content: 'TGG ONLINE' } }] }),
  });
  assert.equal(await complete('hello'), 'TGG ONLINE');

  rateLimiter.clear();
  globalThis.fetch = realFetch;
  Object.assign(app.ai, previous);
});
