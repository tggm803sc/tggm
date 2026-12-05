import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ForgeError,
  ForgeStore,
  MemoryBlobStore,
  MemoryStorage,
} from '../src/forge/store.js';
import { ledgerBalance, verifyLedger } from '../src/forge/ledger.js';

function fixture(start = 1_700_000_000_000) {
  let tick = 0;
  let clock = start;
  let id = 0;
  const store = new ForgeStore({
    storage: new MemoryStorage(),
    blobStore: new MemoryBlobStore(),
    now: () => clock,
    idFactory: (prefix) => `${prefix}-${++id}`,
  });
  return {
    store,
    advance(ms) {
      clock += ms;
      tick += 1;
      return clock;
    },
    now: () => clock,
    tick: () => tick,
  };
}

function assetRecord(id = 'asset-1', size = 4) {
  return {
    id,
    name: 'Test Courier',
    kind: 'character',
    format: 'glb',
    stats: { triangles: 12, joints: 4, animationCount: 1 },
    sizeBytes: size,
  };
}

test('a fresh local workspace has a Free grant and an auditable ledger', () => {
  const { store } = fixture();
  assert.equal(store.plan.id, 'free');
  assert.equal(store.balance, 200);
  assert.equal(store.entitlements.assets, 50);
  assert.equal(store.entitlements.concurrency, 1);
  assert.equal(store.getLedger().length, 1);
  assert.equal(store.getLedger()[0].kind, 'grant');
  assert.deepEqual(store.verifyLedger(), { ok: true, balance: 200 });
});

test('a generation charges once on hold, captures on success and never double-charges', () => {
  const { store } = fixture();
  const job = store.createJob({ type: 'generate', prompt: 'courier mech' });
  assert.equal(job.status, 'queued');
  assert.equal(job.cost, 3);
  assert.equal(store.balance, 197);
  assert.equal(store.getLedger().filter((entry) => entry.kind === 'hold').length, 1);
  assert.throws(() => store.retryJob(job.id), ForgeError);
  assert.equal(store.balance, 197);
  store.startJob(job.id);
  store.succeedJob(job.id, { result: { ok: true } });
  assert.equal(store.getJob(job.id).status, 'succeeded');
  assert.equal(store.balance, 197);
  const captures = store.getLedger().filter((entry) => entry.kind === 'capture');
  assert.equal(captures.length, 1);
  assert.equal(captures[0].amount, 0);
  assert.deepEqual(store.verifyLedger(), { ok: true, balance: 197 });
});

test('a failed job releases its hold, and a retry holds once more', () => {
  const { store } = fixture();
  const job = store.createJob({ type: 'generate' });
  store.startJob(job.id);
  store.failJob(job.id, 'renderer crashed');
  assert.equal(store.getJob(job.id).status, 'failed');
  assert.equal(store.balance, 200);
  assert.equal(store.getLedger().filter((entry) => entry.kind === 'release').length, 1);
  const retried = store.retryJob(job.id);
  assert.equal(retried.status, 'queued');
  assert.equal(retried.attempts, 2);
  assert.equal(store.balance, 197);
  const holds = store.getLedger().filter((entry) => entry.kind === 'hold');
  assert.equal(holds.length, 2);
  assert.equal(holds[0].idempotencyKey, 'job:job-3:hold:1');
  assert.equal(holds[1].idempotencyKey, 'job:job-3:hold:2');
  assert.equal(store.verifyLedger().ok, true);
});

test('cancelling a job returns the held credits', () => {
  const { store } = fixture();
  const job = store.createJob({ type: 'generate' });
  store.startJob(job.id);
  store.cancelJob(job.id, 'test cancel');
  assert.equal(store.getJob(job.id).status, 'cancelled');
  assert.equal(store.balance, 200);
  assert.equal(store.verifyLedger().ok, true);
});

test('a successful job can be refunded once and the ledger stays balanced', () => {
  const { store } = fixture();
  const job = store.createJob({ type: 'generate' });
  store.startJob(job.id);
  store.succeedJob(job.id);
  const { entry } = store.refundJob(job.id, 'support test');
  assert.equal(entry.amount, 3);
  assert.equal(store.balance, 200);
  assert.throws(() => store.refundJob(job.id), /already refunded/i);
  assert.equal(store.verifyLedger().ok, true);
});

test('a sandbox credit pack is idempotent by webhook event id', () => {
  const { store } = fixture();
  const first = store.purchaseCredits({ packId: 'pack-500', eventId: 'evt_pack_1' });
  assert.equal(first.duplicate, false);
  assert.equal(first.entry.amount, 500);
  assert.equal(store.balance, 700);
  const second = store.purchaseCredits({ packId: 'pack-500', eventId: 'evt_pack_1' });
  assert.equal(second.duplicate, true);
  assert.equal(store.balance, 700);
  assert.equal(store.getLedger().filter((entry) => entry.kind === 'purchase').length, 1);
  assert.equal(store.state.webhookEvents.length, 1);
  assert.throws(
    () => store.purchaseCredits({ packId: 'pack-500', eventId: 'evt_real', provider: 'stripe' }),
    /not configured/i,
  );
  assert.equal(store.verifyLedger().ok, true);
});

test('a sandbox subscription changes entitlements, grants once and cancels at period end', () => {
  const { store } = fixture();
  const first = store.startSandboxSubscription({ planId: 'studio', eventId: 'evt_sub_1' });
  assert.equal(first.duplicate, false);
  assert.equal(store.plan.id, 'studio');
  assert.equal(store.entitlements.assets, 500);
  assert.equal(store.entitlements.concurrency, 15);
  assert.equal(store.balance, 3800);
  const duplicate = store.startSandboxSubscription({ planId: 'studio', eventId: 'evt_sub_1' });
  assert.equal(duplicate.duplicate, true);
  assert.equal(store.balance, 3800);
  const cancelled = store.cancelSubscription({ eventId: 'evt_sub_cancel' });
  assert.equal(cancelled.duplicate, false);
  assert.equal(store.state.account.cancelAtPeriodEnd, true);
  assert.equal(store.plan.id, 'studio');
  assert.equal(store.verifyLedger().ok, true);
});

test('monthly allocation respects the open period and records a new grant', () => {
  const { store, advance } = fixture();
  const closed = store.allocateMonthlyCredits();
  assert.equal(closed.allocated, false);
  advance(31 * 24 * 60 * 60 * 1000);
  const allocated = store.allocateMonthlyCredits();
  assert.equal(allocated.allocated, true);
  assert.equal(allocated.credits, 200);
  assert.equal(store.balance, 400);
  assert.equal(store.verifyLedger().ok, true);
});

test('the free asset cap is enforced without writing an extra record', async () => {
  const { store } = fixture();
  const bytes = new Uint8Array(4);
  for (let index = 0; index < 50; index += 1) {
    await store.addAsset(assetRecord(`asset-${index}`, 4), bytes);
  }
  assert.equal(store.getAsset('asset-0').name, 'Test Courier');
  await assert.rejects(
    () => store.addAsset(assetRecord('asset-overflow', 4), bytes),
    /allows 50 saved assets/i,
  );
  assert.equal(store.state.assets.length, 50);
  assert.equal(store.getAsset('asset-overflow'), null);
});

test('a processed revision replaces bytes without counting as a new asset', async () => {
  const { store } = fixture();
  const bytes = new Uint8Array(4);
  for (let index = 0; index < 50; index += 1) {
    await store.addAsset(assetRecord(`asset-${index}`, 4), bytes);
  }
  const revised = await store.updateAsset('asset-0', { hash: 'rev-2' }, {
    bytes: new Uint8Array(8),
    note: 'Live edit revision',
  });
  assert.equal(revised.revision, 2);
  assert.equal(revised.sizeBytes, 8);
  assert.equal(revised.hash, 'rev-2');
  assert.equal(revised.history.at(-1).note, 'Live edit revision');
  assert.equal(store.state.assets.length, 50);
  assert.equal(store.verifyLedger().ok, true);
});

test('reconciliation rebuilds missing procedural bytes without resetting metadata', async () => {
  const { store } = fixture();
  await store.addAsset({
    ...assetRecord('asset-recover', 4),
    hash: 'sha256:original',
    template: 'beacon',
    provider: 'tgg-local-procedural',
    provenance: { seed: 31, templateId: 'beacon', prompt: 'Relay beacon' },
  }, new Uint8Array(4));
  await store.blobStore.remove('asset-recover');

  const report = await store.reconcileAssets({
    recover: async () => ({
      bytes: new Uint8Array(8),
      hash: 'sha256:original',
      stats: { triangles: 12 },
      validation: { ok: true },
      note: 'Rebuilt from the test recipe.',
    }),
  });

  assert.deepEqual(report.repaired, ['asset-recover']);
  assert.deepEqual(report.missing, []);
  const recovered = store.getAsset('asset-recover');
  assert.equal(recovered.bytesMissing, undefined);
  assert.equal(recovered.revision, 1);
  assert.equal(recovered.sizeBytes, 8);
  assert.equal(recovered.history.at(-1).action, 'recovered');
  assert.equal((await store.readAssetBytes('asset-recover')).byteLength, 8);
  assert.equal(store.verifyLedger().ok, true);
});

test('unrecoverable missing bytes quarantine one asset instead of the workspace', async () => {
  const { store } = fixture();
  await store.addAsset(assetRecord('asset-good', 4), new Uint8Array(4));
  await store.addAsset({
    ...assetRecord('asset-imported', 4),
    source: { type: 'user-upload', name: 'missing.glb' },
    provider: 'tgg-import',
    provenance: { model: 'user-import' },
  }, new Uint8Array(4));
  await store.blobStore.remove('asset-imported');

  const report = await store.reconcileAssets({ recover: async () => null });
  assert.deepEqual(report.repaired, []);
  assert.deepEqual(report.missing, ['asset-imported']);
  assert.equal(store.state.assets.length, 2);
  assert.equal(store.getAsset('asset-imported').bytesMissing, true);
  assert.equal(store.getAsset('asset-imported').history.at(-1).action, 'missing-bytes');
  assert.equal((await store.readAssetBytes('asset-good')).byteLength, 4);

  await store.deleteAsset('asset-imported');
  assert.equal(store.getAsset('asset-imported'), null);
  assert.equal(store.getAsset('asset-good').name, 'Test Courier');
  assert.equal((await store.readAssetBytes('asset-good')).byteLength, 4);
});

test('the Free concurrency limit blocks a second running job', () => {
  const { store } = fixture();
  const first = store.createJob({ type: 'generate' });
  const second = store.createJob({ type: 'generate' });
  store.startJob(first.id);
  assert.throws(() => store.startJob(second.id), /concurrent/i);
  store.failJob(first.id, 'done for test');
  store.startJob(second.id);
  assert.equal(store.getJob(second.id).status, 'running');
});

test('project staging, commit and rollback preserve scenario versions', () => {
  const { store } = fixture();
  const project = store.createProject({ name: 'Forge Test' });
  const scenarioA = {
    name: 'A',
    mechanic: 'patrol',
    assetId: 'asset-1',
    duration: 12,
    speed: 1.8,
    waypoints: [{ x: 0, z: 0 }, { x: 1, z: 1 }],
    arena: { halfX: 6, halfZ: 6 },
    pickupRadius: 0.6,
    engine: 'tgg-browser',
  };
  store.stageScenario(project.id, scenarioA);
  const version = store.commitScenario(project.id);
  assert.equal(version.number, 1);
  assert.equal(store.getProject(project.id).activeVersion, version.id);
  const scenarioB = { ...scenarioA, name: 'B' };
  store.stageScenario(project.id, scenarioB);
  store.commitScenario(project.id);
  assert.equal(store.getProject(project.id).scenario.name, 'B');
  store.rollbackScenario(project.id, version.id);
  assert.equal(store.getProject(project.id).scenario.name, 'A');
  assert.equal(store.getProject(project.id).versions.length, 2);
});

test('the ledger rejects a tampered balance and the store reports it', () => {
  const entries = [
    { kind: 'grant', amount: 10, balanceAfter: 10 },
    { kind: 'hold', amount: -3, balanceAfter: 7 },
    { kind: 'release', amount: 3, balanceAfter: 10 },
  ];
  assert.deepEqual(verifyLedger(entries), { ok: true, balance: 10 });
  entries[2].balanceAfter = 9;
  assert.equal(verifyLedger(entries).ok, false);
  const { store } = fixture();
  assert.equal(store.verifyLedger().ok, true);
  assert.equal(ledgerBalance(store.getLedger()), 200);
});

test('sandbox billing can be disabled and prices are configurable', () => {
  const { store } = fixture();
  store.setSandboxBilling(false);
  assert.throws(() => store.purchaseCredits({ packId: 'pack-500', eventId: 'evt' }), /disabled/i);
  store.setSandboxBilling(true);
  const price = store.updatePlanPrice('studio', 31);
  assert.equal(price, 31);
  assert.equal(store.state.settings.planPrices.studio, 31);
  assert.throws(() => store.updatePlanPrice('studio', -1), /valid non-negative/i);
});
