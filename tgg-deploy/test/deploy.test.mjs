import test from 'node:test';
import assert from 'node:assert/strict';
import { getDeploymentState, verifyDeploymentContracts } from '../state.mjs';

test('TGG Deploy reads the real infrastructure and readiness records', async () => {
  const state = await getDeploymentState();
  assert.equal(state.authority, 'TGG');
  assert.equal(state.validation.terraformValidate, 'PASS');
  assert.equal(state.validation.resourceManagerApply, 'NOT_RUN');
  assert.equal(state.live.hostAgentTokenProvisioned, false);
  assert.equal(state.mutatingActionPerformed, false);
});

test('TGG Deploy enforces plan-first and closed-port safety contracts', async () => {
  const result = await verifyDeploymentContracts();
  assert.deepEqual(result.failed, []);
  assert.ok(Object.values(result.checks).every(Boolean));
});
