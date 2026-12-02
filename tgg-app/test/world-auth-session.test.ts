import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPlayerSessionToken,
  PLAYER_SESSION_MAX_AGE_SECONDS,
  verifyPlayerSessionToken,
} from '../src/lib/world/session.ts';

const secret = 'test-only-secret-with-at-least-32-bytes';

test('signed player session round-trips the player id', () => {
  const token = createPlayerSessionToken('player-123', 1_800_000_000, secret);
  assert.ok(token);
  assert.equal(verifyPlayerSessionToken(token, 1_800_000_001, secret), 'player-123');
});

test('session rejects tampering and a different signing secret', () => {
  const token = createPlayerSessionToken('player-123', 1_800_000_000, secret)!;
  assert.equal(verifyPlayerSessionToken(token, 1_800_000_001, secret + '-wrong'), null);
  const parts = token.split('.');
  parts[1] = Buffer.from('player-456').toString('base64url');
  assert.equal(verifyPlayerSessionToken(parts.join('.'), 1_800_000_001, secret), null);
});

test('session expires after the configured maximum age', () => {
  const issued = 1_800_000_000;
  const token = createPlayerSessionToken('player-123', issued, secret)!;
  assert.equal(verifyPlayerSessionToken(token, issued + PLAYER_SESSION_MAX_AGE_SECONDS, secret), 'player-123');
  assert.equal(verifyPlayerSessionToken(token, issued + PLAYER_SESSION_MAX_AGE_SECONDS + 1, secret), null);
});

test('session rejects future timestamps and malformed tokens', () => {
  const token = createPlayerSessionToken('player-123', 1_800_000_000, secret)!;
  assert.equal(verifyPlayerSessionToken(token, 1_799_999_000, secret), null);
  assert.equal(verifyPlayerSessionToken('player-123', 1_800_000_001, secret), null);
});

test('session fails closed when the signing secret is missing or too short', () => {
  assert.equal(createPlayerSessionToken('player-123', 1_800_000_000, null), null);
  assert.equal(createPlayerSessionToken('player-123', 1_800_000_000, 'short'), null);
  const token = createPlayerSessionToken('player-123', 1_800_000_000, secret)!;
  assert.equal(verifyPlayerSessionToken(token, 1_800_000_001, null), null);
});
