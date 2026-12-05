/**
 * Wave 31 — W4-42 API error taxonomy.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import { API_ERROR_CODES as API, apiCodeForStatus, apiError, classifyApiError } from '../src/ai/api-errors.js';
import { complete, testConnection } from '../src/ai/providers.js';
import { acceptAllConsent } from '../src/integrations/revisit-consent.js';

// These tests exercise the legacy provider transport. External transport now
// requires a saved AI-processing choice, so make that explicit here.
acceptAllConsent({ source: 'provider transport regression' });

test('HTTP statuses map to one taxonomy code', () => {
  const table = [
    [400, API.BAD_REQUEST],
    [401, API.AUTH],
    [402, API.QUOTA],
    [403, API.FORBIDDEN],
    [404, API.NOT_FOUND],
    [408, API.TIMEOUT],
    [409, API.BAD_REQUEST],
    [422, API.BAD_REQUEST],
    [429, API.RATE_LIMIT],
    [500, API.SERVER],
    [503, API.SERVER],
    [599, API.SERVER],
    [418, null],
    [undefined, null],
  ];
  table.forEach(([status, code]) => {
    assert.equal(apiCodeForStatus(status), code, `status ${status}`);
    if (code) assert.equal(classifyApiError({ status }).code, code);
  });
});

test('only transient failures are retryable', () => {
  const retryable = [API.RATE_LIMIT, API.TIMEOUT, API.NETWORK, API.SERVER];
  const permanent = [API.AUTH, API.FORBIDDEN, API.QUOTA, API.BAD_REQUEST, API.NOT_FOUND, API.CONFIG, API.UNKNOWN];
  retryable.forEach((code) => assert.equal(classifyApiError(apiError(code, 'x')).retryable, true, code));
  permanent.forEach((code) => assert.equal(classifyApiError(apiError(code, 'x')).retryable, false, code));
});

test('a thrown API error keeps its code and status, and classifies to a retry flag', () => {
  const error = apiError(API.RATE_LIMIT, 'Slow down', { status: 429 });
  assert.ok(error instanceof Error);
  assert.equal(error.code, API.RATE_LIMIT);
  assert.equal(error.status, 429);
  assert.equal(classifyApiError(error).status, 429);
  assert.equal(classifyApiError(error).retryable, true);
  assert.equal(classifyApiError(error).message, 'Slow down');

  assert.equal(apiError('custom', 'x').code, API.UNKNOWN, 'unknown codes fall back');
});

test('abort, timeout and network shapes classify without a status', () => {
  const aborted = Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });
  assert.equal(classifyApiError(aborted).code, API.TIMEOUT);
  assert.equal(classifyApiError({ code: 'ETIMEDOUT', message: 'socket' }).code, API.TIMEOUT);
  assert.equal(classifyApiError(new TypeError('Failed to fetch')).code, API.NETWORK);
  assert.equal(classifyApiError({ message: 'NetworkError when attempting to fetch resource.' }).code, API.NETWORK);
  assert.equal(classifyApiError(new Error('something odd')).code, API.UNKNOWN);
});

test('classification precedence is code, then status, then shape', () => {
  const coded = Object.assign(new Error('coded'), { code: API.QUOTA, status: 503 });
  assert.equal(classifyApiError(coded).code, API.QUOTA, 'a known code beats the status');

  const statusError = Object.assign(new Error('server says no'), { status: 503 });
  assert.equal(classifyApiError(statusError).code, API.SERVER);

  const overridden = classifyApiError(Object.assign(new Error('x'), { status: 500 }), { status: 401 });
  assert.equal(overridden.code, API.AUTH, 'an explicit status wins');
  assert.equal(overridden.status, 401);

  const plain = classifyApiError('plain text problem');
  assert.equal(plain.code, API.UNKNOWN);
  assert.equal(plain.message, 'plain text problem');
  assert.equal(classifyApiError(undefined).message, 'The provider request failed.');
});

test('provider configuration failures are coded and not retryable', async () => {
  const previous = { ...app.ai };
  app.ai.provider = 'google';
  app.ai.apiKey = '';
  app.ai.proxyUrl = '';

  await assert.rejects(complete('hello'), (error) => error.code === API.CONFIG && classifyApiError(error).retryable === false);

  const checked = await testConnection();
  assert.equal(checked.ok, false);
  assert.equal(checked.code, API.CONFIG);
  assert.equal(checked.retryable, false);
  assert.match(checked.message, /not configured/);

  Object.assign(app.ai, previous);
});

test('the local provider still reports ready', async () => {
  const previous = { ...app.ai };
  app.ai.provider = 'local';
  const checked = await testConnection();
  assert.deepEqual(checked, { ok: true, message: 'Local director is ready.' });
  Object.assign(app.ai, previous);
});
