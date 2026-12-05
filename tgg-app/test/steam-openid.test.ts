import test from 'node:test';
import assert from 'node:assert/strict';
import { readVerifiedSteamId } from '../src/lib/world/steam-openid.ts';

const callback = 'https://tgg.example/api/auth/steam/callback';
const state = 'state-token-123';

const now = Date.parse('2026-12-02T23:00:30Z') / 1000;

function response(overrides: Record<string, string> = {}) {
  return new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': 'https://steamcommunity.com/openid/login',
    'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198000000000',
    'openid.identity': 'https://steamcommunity.com/openid/id/76561198000000000',
    'openid.return_to': callback + '?state=' + state,
    'openid.response_nonce': '2026-12-02T23:00:00Zunique',
    'openid.signed': 'op_endpoint,claimed_id,identity,return_to,response_nonce',
    ...overrides,
  });
}

test('accepts a Steam identity bound to the exact signed TGG callback', () => {
  assert.equal(readVerifiedSteamId(response(), callback, state, now), '76561198000000000');
});

test('rejects a response issued for another callback or state', () => {
  assert.equal(readVerifiedSteamId(response(), callback + '/other', state), null);
  assert.equal(readVerifiedSteamId(response(), callback, 'different-state'), null);
});

test('rejects untrusted identity hosts and non-HTTPS identity URLs', () => {
  assert.equal(readVerifiedSteamId(response({
    'openid.claimed_id': 'https://evil.example/openid/id/76561198000000000',
    'openid.identity': 'https://evil.example/openid/id/76561198000000000',
  }), callback, state, now), null);
  assert.equal(readVerifiedSteamId(response({
    'openid.claimed_id': 'http://steamcommunity.com/openid/id/76561198000000000',
    'openid.identity': 'http://steamcommunity.com/openid/id/76561198000000000',
  }), callback, state, now), null);
});

test('rejects identity mismatch and missing signed fields', () => {
  assert.equal(readVerifiedSteamId(response({
    'openid.identity': 'https://steamcommunity.com/openid/id/76561198000000001',
  }), callback, state, now), null);
  assert.equal(readVerifiedSteamId(response({
    'openid.signed': 'claimed_id,identity,return_to,response_nonce',
  }), callback, state, now), null);
});

test('rejects stale and future Steam response nonces', () => {
  assert.equal(readVerifiedSteamId(response({
    'openid.response_nonce': '2026-12-02T22:50:00Zold',
  }), callback, state, now), null);
  assert.equal(readVerifiedSteamId(response({
    'openid.response_nonce': '2026-12-02T23:02:00Zfuture',
  }), callback, state, now), null);
});

test('rejects a non-Steam OpenID endpoint', () => {
  assert.equal(readVerifiedSteamId(response({
    'openid.op_endpoint': 'https://evil.example/openid/login',
  }), callback, state, now), null);
});
