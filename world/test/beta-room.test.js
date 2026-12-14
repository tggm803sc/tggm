import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCOPE, PULSE_MS, LEASE_MS, validBetaId, betaCommand } from '../src/world/game/beta-room-bridge.js';

const host = { parent: {}, origin: 'http://127.0.0.1:41858', token: 'a'.repeat(32) };
const event = (payload, outside = {}) => ({
  source: host.parent, origin: host.origin,
  data: { scope: SCOPE, token: host.token, ...payload }, ...outside,
});
test('accepts only the scoped parent and matching session', () => {
  assert.ok(validBetaId(host.token));
  assert.equal(validBetaId('nothing'), false);
  assert.deepEqual(betaCommand(event({ kind: 'grant' }), host), { kind: 'grant' });
  assert.equal(betaCommand(event({ kind: 'grant', token: 'b'.repeat(32) }), host), null);
  assert.equal(betaCommand(event({ kind: 'grant' }, { origin: 'https://outside.example' }), host), null);
  assert.equal(betaCommand(event({ kind: 'grant' }, { source: {} }), host), null);
});
test('controls are only short movement, brake and interaction commands', () => {
  for (const key of ['w','a','s','d','e',' ']) assert.deepEqual(betaCommand(event({ kind: 'pulse', key }), host), { kind: 'pulse', key });
  for (const key of ['Alt+F4', 'Enter', 'Escape', 'any shell command']) assert.equal(betaCommand(event({ kind: 'pulse', key }), host), null);
  assert.equal(betaCommand(event({ kind: 'run', key: 'w' }), host), null);
  assert.equal(PULSE_MS, 220);
  assert.equal(LEASE_MS, 2 * 60 * 60 * 1000);
  assert.deepEqual(betaCommand(event({ kind: 'revoke' }), host), { kind: 'revoke' });
});
