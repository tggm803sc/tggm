import test from 'node:test';
import assert from 'node:assert/strict';
import { hasInternalTokenConfigured, isInternalRequestAuthorized } from './auth.mjs';

const token = 'tgg-video-ai-internal-test-secret-32-bytes-minimum';

test('internal API requires a configured strong token', () => {
  assert.equal(hasInternalTokenConfigured(undefined), false);
  assert.equal(hasInternalTokenConfigured('short'), false);
  assert.equal(hasInternalTokenConfigured(token), true);
});

test('internal API accepts only the exact bearer credential', () => {
  assert.equal(isInternalRequestAuthorized(`Bearer ${token}`, token), true);
  assert.equal(isInternalRequestAuthorized(null, token), false);
  assert.equal(isInternalRequestAuthorized('Bearer wrong', token), false);
  assert.equal(isInternalRequestAuthorized(`Bearer ${token}x`, token), false);
  assert.equal(isInternalRequestAuthorized(`Bearer ${token}`, undefined), false);
  assert.equal(isInternalRequestAuthorized(`Bearer ${token}`, 'short'), false);
});
