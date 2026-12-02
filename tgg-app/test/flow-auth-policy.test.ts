import test from 'node:test';
import assert from 'node:assert/strict';
import { isFlowOperatorAllowed } from '../src/lib/flow/auth-policy.ts';

test('FLOW operator access is denied when no allowlist is configured', () => {
  assert.equal(isFlowOperatorAllowed('player-1', {}), false);
  assert.equal(isFlowOperatorAllowed('player-1', { TGG_FLOW_OPERATOR_PLAYER_IDS: '' }), false);
});

test('only explicitly allowlisted player IDs are operators', () => {
  const env = { TGG_FLOW_OPERATOR_PLAYER_IDS: ' player-1, player-2 , ' };
  assert.equal(isFlowOperatorAllowed('player-1', env), true);
  assert.equal(isFlowOperatorAllowed('player-2', env), true);
  assert.equal(isFlowOperatorAllowed('player-3', env), false);
});

test('allowlist matching is exact and rejects empty player IDs', () => {
  const env = { TGG_FLOW_OPERATOR_PLAYER_IDS: 'player-10' };
  assert.equal(isFlowOperatorAllowed('', env), false);
  assert.equal(isFlowOperatorAllowed('player-1', env), false);
});
