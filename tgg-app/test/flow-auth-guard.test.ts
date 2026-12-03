import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlowOperatorGuard } from '../src/lib/flow/auth.ts';

test('FLOW guard returns no-store 401 when there is no signed-in player', async () => {
  let allowlistCalls = 0;
  const guard = createFlowOperatorGuard({
    resolvePlayer: async () => null,
    isAllowed: () => { allowlistCalls += 1; return true; },
  });
  const response = await guard(new Request('https://tgg.example/api/flow/tasks'));
  assert.equal(response?.status, 401);
  assert.equal(response?.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response?.json(), { error: 'unauthenticated' });
  assert.equal(allowlistCalls, 0, 'an absent player must be denied before allowlist evaluation');
});

test('FLOW guard returns no-store 403 for a signed-in non-operator', async () => {
  const guard = createFlowOperatorGuard({
    resolvePlayer: async () => ({ id: 'player-not-operator' }),
    isAllowed: (id) => id === 'approved-operator',
  });
  const response = await guard(new Request('https://tgg.example/api/flow/tasks'));
  assert.equal(response?.status, 403);
  assert.equal(response?.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response?.json(), { error: 'forbidden' });
});

test('FLOW guard permits only an explicitly allowlisted signed-in operator', async () => {
  const guard = createFlowOperatorGuard({
    resolvePlayer: async () => ({ id: 'approved-operator' }),
    isAllowed: (id) => id === 'approved-operator',
  });
  assert.equal(await guard(new Request('https://tgg.example/api/flow/tasks')), null);
});
