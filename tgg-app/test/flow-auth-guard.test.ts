import test from 'node:test';
import assert from 'node:assert/strict';
import { flowOperatorDenial } from '../src/lib/flow/auth-guard-policy.ts';

test('FLOW guard denies missing signed-in players with 401 before allowlist lookup', () => {
  let allowlistCalls = 0;
  const result = flowOperatorDenial(null, () => { allowlistCalls += 1; return true; });
  assert.deepEqual(result, { status: 401, error: 'unauthenticated' });
  assert.equal(allowlistCalls, 0);
});

test('FLOW guard denies signed-in non-operators with 403', () => {
  const result = flowOperatorDenial(
    { id: 'player-not-operator' },
    (id) => id === 'approved-operator',
  );
  assert.deepEqual(result, { status: 403, error: 'forbidden' });
});

test('FLOW guard permits only explicitly allowlisted signed-in operators', () => {
  const result = flowOperatorDenial(
    { id: 'approved-operator' },
    (id) => id === 'approved-operator',
  );
  assert.equal(result, null);
});

test('FLOW guard denies malformed empty player identities', () => {
  assert.deepEqual(flowOperatorDenial({ id: '' }, () => true), {
    status: 401,
    error: 'unauthenticated',
  });
});
