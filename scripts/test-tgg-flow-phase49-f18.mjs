#!/usr/bin/env node
/*
 * TGG FLOW Phase 4.9 — F18 Lock-Recovery Regression Test
 *
 * Tests the fix for F18: dead holders must be recoverable, live holders
 * must never be stolen, unknown holders must not be stolen automatically.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { FlowStore } from '../tgg-flow/workflow-store.mjs';

const ROOT = process.env.TGG_FLOW_ROOT || '/data/tgg-flow-f18-test';
let pass = 0, fail = 0;

function ct(cond, msg) {
  if (cond) { pass++; console.log(`  ok: ${msg}`); }
  else { fail++; console.log(`  FAIL: ${msg}`); }
}

async function main() {
  console.log('========== PHASE 4.9: F18 LOCK-RECOVERY REGRESSION TESTS ==========\n');
  const fs = await import('node:fs/promises');
  try { await fs.rm(ROOT, { recursive: true }); } catch {}
  const store = new FlowStore({ root: ROOT });
  await store.init();

  const resource = 'tgg-world:f18-test-lock';

  // -----------------------------------------------------------------------
  // Test 1: Live holder is never stolen (even when TTL expired)
  // -----------------------------------------------------------------------
  console.log('--- Test 1: Live holder never stolen ---');
  await store.registerAgent({ id: 'live-agent', name: 'Live Agent', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'live-agent', resource, action: 'manage', effect: 'allow', project_id: 'f18-project' });
  await store.heartbeat('live-agent');
  const liveLock = await store.acquireLock({
    resource, agent_id: 'live-agent', reason: 'live holder', ttl_ms: 100,
  });
  ct(liveLock.ok === true, 'T1: Live agent acquired lock');

  // Wait for TTL to expire
  await new Promise(r => setTimeout(r, 1500));

  // Debug: check lock state
  const lockState = await store.getLock(resource);
  console.log('  DEBUG now:', new Date().toISOString());
  console.log('  DEBUG expires_at:', lockState ? lockState.expires_at : 'null');
  console.log('  DEBUG expired:', lockState ? lockState.expired : 'null');
  console.log('  DEBUG lockState:', JSON.stringify(lockState));

  // Another agent tries to acquire — should be rejected (live holder)
  await store.registerAgent({ id: 'contender-1', name: 'Contender 1', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'contender-1', resource, action: 'manage', effect: 'allow', project_id: 'f18-project' });
  const contender1 = await store.acquireLock({
    resource, agent_id: 'contender-1', reason: 'try steal live', ttl_ms: 300000,
  });
  console.log('  DEBUG contender1:', JSON.stringify(contender1));
  ct(contender1.ok === false && contender1.error === 'lock_held', 'T1: Live holder lock not stolen');
  ct(contender1.error === 'lock_held', 'T1: Live holder lock not stolen (lock_held)');

  // Clean up
  await store.releaseLock(resource, 'live-agent', liveLock.lock.fence_token);

  // -----------------------------------------------------------------------
  // Test 2: Dead holder (offline agent) is recoverable
  // -----------------------------------------------------------------------
  console.log('\n--- Test 2: Dead holder (offline) is recoverable ---');
  await store.registerAgent({ id: 'dead-agent', name: 'Dead Agent', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'dead-agent', resource: 'tgg-world:f18-dead-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  const deadLock = await store.acquireLock({
    resource: 'tgg-world:f18-dead-lock', agent_id: 'dead-agent', reason: 'dead holder', ttl_ms: 100,
  });
  ct(deadLock.ok === true, 'T2: Dead agent acquired lock');
  await store.markAgentDisconnected('dead-agent');
  // Also set status to offline explicitly
  await store.updateAgent('dead-agent', { status: 'offline' });

  // Wait for TTL to expire
  await new Promise(r => setTimeout(r, 1500));

  await store.registerAgent({ id: 'contender-2', name: 'Contender 2', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'contender-2', resource: 'tgg-world:f18-dead-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  // Contender acquires — should succeed (dead holder recovered)
  const contender2 = await store.acquireLock({
    resource: 'tgg-world:f18-dead-lock', agent_id: 'contender-2', reason: 'recover dead', ttl_ms: 300000,
  });
  console.log('  DEBUG contender2:', JSON.stringify(contender2));
  ct(contender2.ok === true, 'T2: Dead holder lock recovered');
  ct(contender2.recovered === true, 'T2: Recovery flag set');
  ct(contender2.stolen === true, 'T2: Stolen flag set');

  // Verify new fence token was issued
  ct(contender2.lock.fence_token !== deadLock.lock.fence_token, 'T2: New fence token issued');

  // Verify old holder cannot release with old fence token
  const oldRelease = await store.releaseLock('tgg-world:f18-dead-lock', 'dead-agent', deadLock.lock.fence_token);
  console.log('  DEBUG oldRelease:', JSON.stringify(oldRelease));
  ct(oldRelease.ok === false, 'T2: Old holder cannot release after recovery');

  // Clean up
  await store.releaseLock('tgg-world:f18-dead-lock', 'contender-2', contender2.lock.fence_token);

  // -----------------------------------------------------------------------
  // Test 3: Unknown holder (not registered) is not stolen
  // -----------------------------------------------------------------------
  console.log('\n--- Test 3: Unknown holder not stolen ---');
  const unknownLock = await store.acquireLock({
    resource: 'tgg-world:f18-unknown-lock', reason: 'unknown holder', ttl_ms: 100,
  });
  ct(unknownLock.ok === true, 'T3: Unknown agent acquired lock');

  // Do NOT register the agent — it's unknown
  await new Promise(r => setTimeout(r, 1500));

  await store.registerAgent({ id: 'contender-3', name: 'Contender 3', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'contender-3', resource: 'tgg-world:f18-unknown-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  const contender3 = await store.acquireLock({
    resource: 'tgg-world:f18-unknown-lock', agent_id: 'contender-3', reason: 'try steal unknown', ttl_ms: 300000,
  });
  console.log('  DEBUG contender3:', JSON.stringify(contender3));
  ct(contender3.ok === false, 'T3: Unknown holder lock not stolen');
  ct(contender3.error === 'lock_holder_unknown', 'T3: Returns lock_holder_unknown error');
  ct(contender3.liveness === 'unknown', 'T3: Liveness reported as unknown');

  // Clean up (release with force since we know the fence token)
  await store.releaseLock('tgg-world:f18-unknown-lock', null, unknownLock.lock.fence_token);

  // -----------------------------------------------------------------------
  // Test 4: Fencing token mismatch on release
  // -----------------------------------------------------------------------
  console.log('\n--- Test 4: Fencing token mismatch ---');
  await store.registerAgent({ id: 'fence-agent', name: 'Fence Agent', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'fence-agent', resource: 'tgg-world:f18-fence-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  const fenceLock = await store.acquireLock({
    resource: 'tgg-world:f18-fence-lock', agent_id: 'fence-agent', reason: 'fence test', ttl_ms: 300000,
  });
  ct(fenceLock.ok === true, 'T4: Lock acquired for fence test');

  // Every release path must prove possession of the current fence token.
  const tokenlessRelease = await store.releaseLock('tgg-world:f18-fence-lock', 'fence-agent');
  ct(tokenlessRelease.ok === false && tokenlessRelease.error === 'fence_token_required', 'T4: Tokenless release rejected');

  // Try release with wrong fence token
  const wrongRelease = await store.releaseLock('tgg-world:f18-fence-lock', 'fence-agent', 'wrong-fence-token');
  ct(wrongRelease.ok === false && wrongRelease.error === 'fence_token_mismatch', 'T4: Wrong fence token rejected');

  // A competing release/recovery mutation guard must prevent deletion.
  const mutationGuard = path.join(store.paths.locks, 'tgg-world_f18-fence-lock.mutation.guard');
  // Resource filenames are derived from cleanId; locate the actual lock filename.
  const lockFiles = (await fs.readdir(store.paths.locks)).filter(name => name.endsWith('.json'));
  const fenceFile = lockFiles.find(name => name.includes('f18-fence-lock'));
  const guardPath = path.join(store.paths.locks, fenceFile + '.mutation.guard');
  await fs.writeFile(guardPath, JSON.stringify({ pid: process.pid, operation: 'test' }));
  const guardedRelease = await store.releaseLock('tgg-world:f18-fence-lock', 'fence-agent', fenceLock.lock.fence_token);
  ct(guardedRelease.ok === false && guardedRelease.error === 'lock_mutation_in_progress', 'T4: Concurrent mutation guard blocks release');
  const stillHeld = await store.getLock('tgg-world:f18-fence-lock');
  ct(stillHeld && stillHeld.fence_token === fenceLock.lock.fence_token, 'T4: Guarded release leaves current lock intact');
  await fs.rm(guardPath, { force: true });

  // Release with correct fence token
  const rightRelease = await store.releaseLock('tgg-world:f18-fence-lock', 'fence-agent', fenceLock.lock.fence_token);
  ct(rightRelease.ok === true, 'T4: Correct fence token accepted');

  // -----------------------------------------------------------------------
  // Test 5: Two-process simultaneous takeover (dead holder)
  // -----------------------------------------------------------------------
  console.log('\n--- Test 5: Two-process simultaneous takeover ---');
  await store.registerAgent({ id: 'dead-agent-2', name: 'Dead Agent 2', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'dead-agent-2', resource: 'tgg-world:f18-race-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  const deadLock2 = await store.acquireLock({
    resource: 'tgg-world:f18-race-lock', agent_id: 'dead-agent-2', reason: 'race dead holder', ttl_ms: 100,
  });
  ct(deadLock2.ok === true, 'T5: Dead agent 2 acquired lock');

  await store.registerAgent({ id: 'dead-agent-2', name: 'Dead Agent 2', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.updateAgent('dead-agent-2', { status: 'offline' });

  await new Promise(r => setTimeout(r, 1500));

  await store.registerAgent({ id: 'racer-1', name: 'Racer 1', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'racer-1', resource: 'tgg-world:f18-race-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  await store.registerAgent({ id: 'racer-2', name: 'Racer 2', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'racer-2', resource: 'tgg-world:f18-race-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  // Two contenders try to take over simultaneously
  const [r1, r2] = await Promise.all([
    store.acquireLock({ resource: 'tgg-world:f18-race-lock', agent_id: 'racer-1', reason: 'race contender 1', ttl_ms: 300000 }),
    store.acquireLock({ resource: 'tgg-world:f18-race-lock', agent_id: 'racer-2', reason: 'race contender 2', ttl_ms: 300000 }),
  ]);

  const winners = [r1, r2].filter(r => r.ok);
  const losers = [r1, r2].filter(r => !r.ok);
  ct(winners.length === 1, 'T5: Exactly one contender won the takeover');
  ct(losers.length === 1, 'T5: Exactly one contender lost');

  // Clean up
  const winner = winners[0];
  if (winner) {
    await store.releaseLock('tgg-world:f18-race-lock', winner.lock.locked_by, winner.lock.fence_token);
  }

  // -----------------------------------------------------------------------
  // Test 6: Process interruption during compare-and-steal
  // -----------------------------------------------------------------------
  console.log('\n--- Test 6: Process interruption during takeover ---');
  await store.registerAgent({ id: 'dead-agent-3', name: 'Dead Agent 3', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'dead-agent-3', resource: 'tgg-world:f18-interrupt-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  const deadLock3 = await store.acquireLock({
    resource: 'tgg-world:f18-interrupt-lock', agent_id: 'dead-agent-3', reason: 'interrupt test', ttl_ms: 100,
  });
  ct(deadLock3.ok === true, 'T6: Dead agent 3 acquired lock');

  await store.registerAgent({ id: 'dead-agent-3', name: 'Dead Agent 3', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.updateAgent('dead-agent-3', { status: 'offline' });

  await new Promise(r => setTimeout(r, 1500));

  // Simulate interruption: delete the lock file (as if process died mid-takeover)
  const lockFile = ROOT + '/locks/tgg-world:f18-interrupt-lock.json';
  try { await fs.rm(lockFile); } catch {}

  await store.registerAgent({ id: 'recovery-agent', name: 'Recovery Agent', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'recovery-agent', resource: 'tgg-world:f18-interrupt-lock', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  // Now acquire should succeed (file is gone)
  const recovery = await store.acquireLock({
    resource: 'tgg-world:f18-interrupt-lock', agent_id: 'recovery-agent', reason: 'recover after interrupt', ttl_ms: 300000,
  });
  ct(recovery.ok === true, 'T6: Recovery succeeds after interrupted takeover');

  // Clean up
  if (recovery.ok) {
    await store.releaseLock('tgg-world:f18-interrupt-lock', 'recovery-agent', recovery.lock.fence_token);
  }

  // -----------------------------------------------------------------------
  // Test 7: Lease recovery (same F18 logic)
  // -----------------------------------------------------------------------
  console.log('\n--- Test 7: Lease recovery for dead holder ---');
  await store.registerAgent({ id: 'dead-lease-agent', name: 'Dead Lease Agent', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'dead-lease-agent', resource: 'tgg-world:f18-dead-lease', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  const deadLease = await store.acquireLease({
    agent_id: 'dead-lease-agent', resource: 'tgg-world:f18-dead-lease', ttl_ms: 100,
  });
  ct(deadLease.ok === true, 'T7: Dead lease agent acquired lease');

  await store.registerAgent({ id: 'dead-lease-agent', name: 'Dead Lease Agent', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.updateAgent('dead-lease-agent', { status: 'offline' });

  await new Promise(r => setTimeout(r, 5500));

  await store.registerAgent({ id: 'lease-contender', name: 'Lease Contender', agent_type: 'kilo', capabilities: ['coding'], project_id: 'f18-project' });
  await store.grantPermission({ agent_id: 'lease-contender', resource: 'tgg-world:f18-dead-lease', action: 'manage', effect: 'allow', project_id: 'f18-project' });
  const agentCheck = await store.getAgent('dead-lease-agent');
  console.log('  DEBUG dead-lease-agent status:', agentCheck ? agentCheck.status : 'NOT FOUND');
  const leaseRecovery = await store.acquireLease({
    agent_id: 'lease-contender', resource: 'tgg-world:f18-dead-lease', ttl_ms: 300000,
  });
  console.log('  DEBUG leaseRecovery:', JSON.stringify(leaseRecovery));
  ct(leaseRecovery.ok === true, 'T7: Dead holder lease recovered');
  ct(leaseRecovery.recovered === true, 'T7: Lease recovery flag set');

  if (leaseRecovery.ok) {
    await store.releaseLease('tgg-world:f18-dead-lease', 'lease-contender', leaseRecovery.lease.fence_token);
  }

  // -----------------------------------------------------------------------
  console.log(`\n========== RESULTS: ${pass} passed, ${fail} failed ==========`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
