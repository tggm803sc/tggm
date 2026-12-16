import test from 'node:test';
import assert from 'node:assert/strict';
import { connectionState, confirmsGameControl } from '../game-studio/src/studio-connection-state.js';
const flags = { open: true, fresh: true, lost: false, requested: false, confirmed: false, viewing: false };
const state = changes => connectionState({ ...flags, ...changes }).id;
test('reachability, view-only and confirmed control are separate', () => {
  assert.equal(state({ open: false }), 'idle');
  assert.equal(state({ fresh: false }), 'waiting');
  assert.equal(state({}), 'ready');
  assert.equal(state({ viewing: true }), 'view');
  assert.equal(state({ requested: true }), 'request');
  assert.equal(state({ requested: true, confirmed: true }), 'control');
  assert.equal(state({ confirmed: true }), 'ready');
});
test('lost feed wins over cached control and reconnect starts unarmed', () => {
  assert.equal(state({ fresh: false, lost: true, requested: true, confirmed: true, viewing: true }), 'lost');
  assert.equal(state({ fresh: true, lost: false }), 'ready');
});
test('only a matching explicit acknowledgement is proof of control', () => {
  const id = 'a'.repeat(32);
  const ack = { kind: 'state', armed: true, grantId: id };
  assert.equal(confirmsGameControl(ack, id), true);
  for (const candidate of [{ ...ack, kind: 'scene' }, { ...ack, armed: false },
    { ...ack, grantId: 'b'.repeat(32) }, { kind: 'state', armed: true }])
    assert.equal(confirmsGameControl(candidate, id), false);
  assert.equal(confirmsGameControl(ack, ''), false);
});
