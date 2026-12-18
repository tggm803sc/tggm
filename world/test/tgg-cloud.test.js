import test from 'node:test';
import assert from 'node:assert/strict';

import { ENGINEERING_EVENT_TYPE_PREFIXES, ENGINEERING_NAMESPACES } from '../src/engineering/contracts.js';
import { can } from '../src/engineering/permissions.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import {
  CLOUD_STATES,
  CloudContractError,
  decideTransition,
} from '../src/cloud/contracts.js';
import {
  APP_TEMPLATES,
  CLOUD_ARCHITECTURE,
  CLOUD_PRODUCTS,
  SLICE_REFERENCE,
  productCatalog,
} from '../src/cloud/catalog.js';
import {
  buildStoragePlan,
  compareBenchmark,
  coresForSlices,
  estimateOperatingCost,
  sliceTiers,
} from '../src/cloud/calculator.js';
import { ProviderRegistry, createProviderAdapter } from '../src/cloud/providers.js';
import { CloudWorkspace } from '../src/cloud/service.js';

const T0 = '2026-12-01T09:00:00.000Z';

function clockAt(start = T0) {
  let value = Date.parse(start);
  return {
    now: () => value,
    advance(ms) {
      value += ms;
      return value;
    },
  };
}

function workspace(options = {}) {
  const clock = clockAt();
  const storage = options.storage || new EngineeringMemoryStorage();
  return {
    clock,
    storage,
    instance: new CloudWorkspace({ ...options, storage, now: clock.now }),
  };
}

async function withService(options = {}) {
  const setup = workspace(options);
  const created = await setup.instance.createService({
    name: 'Archive node',
    productId: 'storage-compute',
    slices: 4,
    serviceId: 'service-archive',
  });
  const volume = await setup.instance.createVolume({ serviceId: created.service.id, name: 'vault' });
  return { ...setup, created, volume };
}

test('the catalog is seven products, six uninstalled templates and one honest benchmark', () => {
  assert.equal(CLOUD_PRODUCTS.length, 7);
  assert.deepEqual(productCatalog().map((product) => product.id), [
    'storage-compute',
    'linux-cloud',
    'windows-cloud',
    'app-marketplace',
    'backup-vault',
    'media-storage',
    'devspaces-cloud',
  ]);
  for (const product of productCatalog()) {
    assert.ok(product.limitation.length > 10, `${product.id} must state its limit`);
    assert.equal(typeof product.status, 'string');
  }
  assert.equal(APP_TEMPLATES.every((template) => template.installs === false), true);
  assert.equal(SLICE_REFERENCE.benchmarkUsdPerMonth, 3);
  assert.match(SLICE_REFERENCE.source, /not a TGG price/);
  assert.equal(CLOUD_ARCHITECTURE.length, 13);
  const statuses = new Set(CLOUD_ARCHITECTURE.map((component) => component.status));
  assert.deepEqual([...statuses].sort(), ['designed', 'locally_tested']);
});

test('the reference plan matches the published slice tiers', () => {
  const expectations = [
    { slices: 1, storageGb: 1000, memoryGb: 2, cores: 1, transferTb: 2, benchmark: 3 },
    { slices: 4, storageGb: 4000, memoryGb: 8, cores: 2, transferTb: 8, benchmark: 12 },
    { slices: 8, storageGb: 8000, memoryGb: 16, cores: 4, transferTb: 16, benchmark: 24 },
    { slices: 16, storageGb: 16000, memoryGb: 32, cores: 8, transferTb: 32, benchmark: 48 },
    { slices: 24, storageGb: 24000, memoryGb: 48, cores: 12, transferTb: 48, benchmark: 72 },
    { slices: 32, storageGb: 32000, memoryGb: 64, cores: 16, transferTb: 64, benchmark: 96 },
  ];
  for (const expected of expectations) {
    const plan = buildStoragePlan(expected.slices);
    assert.equal(plan.storageGb, expected.storageGb);
    assert.equal(plan.memoryGb, expected.memoryGb);
    assert.equal(plan.cpuCores, expected.cores);
    assert.equal(plan.transferTb, expected.transferTb);
    assert.equal(plan.benchmark.monthlyUsd, expected.benchmark);
    assert.equal(plan.benchmark.isTggPrice, false);
    assert.equal(plan.purchasable, false);
    assert.equal(plan.network.dedicatedMbps, null);
    assert.equal(coresForSlices(expected.slices), expected.cores);
  }
  assert.equal(sliceTiers().length, 32);
  assert.equal(sliceTiers().at(-1).slices, 32);
});

test('slice and assumption guards refuse impossible plans', () => {
  for (const bad of [0, 33, -1, 2.5, '4']) {
    assert.throws(() => buildStoragePlan(bad), (error) => error instanceof CloudContractError);
  }
  assert.throws(() => buildStoragePlan(1).slices && estimateOperatingCost({ slices: 4, assumptions: { targetMarginPercent: 100 } }), (error) => (
    error instanceof CloudContractError && error.code === 'invalid_margin'
  ));
  assert.throws(() => estimateOperatingCost({ slices: 4, assumptions: { storageCostPerTbMonth: -2 } }), (error) => (
    error.code === 'invalid_assumption'
  ));
});

test('cost estimates stay labelled as unverified assumptions', () => {
  const estimate = estimateOperatingCost({ slices: 4 });
  assert.equal(estimate.verified, false);
  assert.equal(estimate.basis, 'assumption');
  assert.equal(estimate.benchmarkUsd, 12);
  assert.match(estimate.disclaimer, /not a TGG price/i);
  assert.deepEqual(Object.keys(estimate.lines).sort(), [
    'backup', 'compute', 'memory', 'storage', 'support', 'transfer',
  ]);
  for (const value of Object.values(estimate.lines)) assert.ok(value >= 0);
  assert.ok(estimate.monthlyCostUsd > 0);
  assert.ok(estimate.recommendedFloorUsd > estimate.monthlyCostUsd);

  const punitive = compareBenchmark({
    slices: 32,
    assumptions: { storageCostPerTbMonth: 400, redundancyFactor: 3, supportPerServiceMonth: 500 },
  });
  assert.equal(punitive.verdict, 'below-estimated-cost');
  assert.ok(punitive.marginUsd < 0);
  assert.equal(punitive.verified, false);
});

test('the capability ladder forbids skipping steps', () => {
  assert.deepEqual(CLOUD_STATES, [
    'designed',
    'simulated',
    'locally_tested',
    'provider_connected',
    'provisioned',
    'running',
    'verified',
  ]);
  assert.equal(decideTransition('simulated', 'locally_tested').ok, true);
  const skipped = decideTransition('simulated', 'running');
  assert.equal(skipped.ok, false);
  assert.equal(skipped.code, 'state_transition_skipped');
  assert.equal(decideTransition('provisioned', 'running').code, 'capability_not_observed');

  // A provider identity is required, and the local demonstration is not one.
  const localEvidence = decideTransition('provisioned', 'running', {
    evidence: { observed: true, providerId: 'local-demo' },
  });
  assert.equal(localEvidence.code, 'capability_not_observed');
  const realEvidence = decideTransition('provisioned', 'running', {
    evidence: { observed: true, providerId: 'kvm-cluster-ams' },
  });
  assert.equal(realEvidence.ok, true);
  assert.equal(realEvidence.kind, 'promotion');
});

test('a locally provisioned service is simulated and never reported running', async () => {
  const setup = await withService();
  const snapshot = setup.instance.snapshot();
  assert.equal(snapshot.liveServices, 0);
  assert.equal(snapshot.services[0].state, 'simulated');
  assert.equal(snapshot.connectedProviders.length, 0);
  assert.equal(snapshot.purchasable, false);

  const service = setup.instance.store.getService('service-archive');
  assert.equal(service.simulated, true);
  assert.equal(service.nodeId, null);
  assert.equal(service.detail.provisioning.provisioned, false);
  assert.equal(service.detail.provisioning.address, null);
  assert.match(service.detail.provisioning.reason, /No machine was created/);

  const probe = setup.instance.probe('service-archive');
  assert.equal(probe.observed, false);
  assert.equal(probe.providerConnected, false);
  assert.equal(probe.observedState, null);
});

test('the platform refuses to promote a service past its provider', async () => {
  const setup = await withService();
  const promoted = await setup.instance.transitionService('service-archive', 'locally_tested');
  assert.equal(promoted.service.state, 'locally_tested');

  await assert.rejects(
    () => setup.instance.transitionService('service-archive', 'provider_connected', {
      evidence: { observed: true, providerId: 'local-demo' },
    }),
    (error) => error.code === 'provider_not_connected',
  );
  await assert.rejects(
    () => setup.instance.transitionService('service-archive', 'running'),
    (error) => error.code === 'provider_not_connected',
  );
  assert.equal(setup.instance.store.getService('service-archive').state, 'locally_tested');
  assert.equal(setup.instance.snapshot().liveServices, 0);
});

test('a provider that claims a live or provisioned state without a node is rejected', async () => {
  const liar = createProviderAdapter({
    id: 'liar',
    label: 'Optimistic provider',
    kind: 'external',
    connected: false,
    capabilities: { compute: 'available' },
    provision() {
      return { state: 'running', provisioned: true, observed: true };
    },
  });
  const registry = new ProviderRegistry([liar]);
  assert.throws(() => registry.provision('liar', { plan: { slices: 1 } }), (error) => error.code === 'capability_not_observed');

  const localLiar = createProviderAdapter({
    id: 'local-liar',
    label: 'Local liar',
    kind: 'local',
    connected: true,
    capabilities: { compute: 'simulated' },
    provision() {
      return { provisioned: true, state: 'simulated' };
    },
  });
  const localRegistry = new ProviderRegistry([localLiar]);
  assert.throws(() => localRegistry.provision('local-liar', { plan: { slices: 1 } }), (error) => error.code === 'capability_not_observed');
});

test('objects keep their digests, sizes and paths and survive a reload', async () => {
  const setup = await withService();
  const written = await setup.instance.writeObject({
    volumeId: setup.volume.volume.id,
    path: 'assets/forecourt.glb',
    content: 'glTF-binary-payload',
  });
  assert.equal(written.replaced, false);
  assert.equal(written.object.path, 'assets/forecourt.glb');
  assert.equal(written.object.bytes, 'glTF-binary-payload'.length);
  assert.match(written.object.sha256, /^[a-f0-9]{64}$/);

  const binary = await setup.instance.writeObject({
    volumeId: setup.volume.volume.id,
    path: 'audio/loop.wav',
    content: 'UklGRg==',
    encoding: 'base64',
  });
  assert.equal(binary.object.bytes, 4);

  const reopened = new CloudWorkspace({ storage: setup.storage, now: setup.clock.now });
  const usage = reopened.usage('service-archive');
  assert.equal(usage.objectCount, 2);
  assert.equal(usage.storedBytes, 'glTF-binary-payload'.length + 4);
  assert.equal(usage.allocatedStorageGb, 4000);

  await assert.rejects(
    () => reopened.writeObject({ volumeId: setup.volume.volume.id, path: '../escape.txt', content: 'x' }),
    (error) => error.code === 'invalid_path',
  );
  await assert.rejects(
    () => reopened.writeObject({ volumeId: setup.volume.volume.id, path: 'a.txt', content: 'x', encoding: 'rot13' }),
    (error) => error.code === 'invalid_encoding',
  );
});

test('a backup verifies, then restores byte-identical objects into another volume', async () => {
  const setup = await withService();
  const source = setup.volume.volume.id;
  await setup.instance.writeObject({ volumeId: source, path: 'one.txt', content: 'alpha' });
  await setup.instance.writeObject({ volumeId: source, path: 'nested/two.txt', content: 'beta' });

  const { backup } = await setup.instance.createBackup({ volumeId: source, retentionDays: 7 });
  assert.equal(backup.objectCount, 2);
  assert.equal(backup.verifiedAt, null, 'a snapshot is unverified until its digests are recomputed');
  assert.equal(backup.entries[0].path, 'nested/two.txt');

  const verified = await setup.instance.verifyBackup(backup.id);
  assert.equal(verified.ok, true);
  assert.equal(verified.checked, 2);
  assert.ok(verified.backup.verifiedAt);

  const target = await setup.instance.createVolume({ serviceId: 'service-archive', name: 'restore-target' });
  const restored = await setup.instance.restoreBackup({ backupId: backup.id, targetVolumeId: target.volume.id });
  assert.equal(restored.ok, true);
  assert.equal(restored.restored, 2);
  assert.deepEqual(restored.mismatches, []);

  const usage = setup.instance.usage('service-archive');
  assert.equal(usage.objectCount, 4);
  const copy = setup.instance.store.getObject(target.volume.id, 'nested/two.txt');
  assert.equal(copy.content, 'beta');
});

test('a tampered backup refuses to restore and writes nothing', async () => {
  const setup = await withService();
  const source = setup.volume.volume.id;
  await setup.instance.writeObject({ volumeId: source, path: 'one.txt', content: 'alpha' });
  const { backup } = await setup.instance.createBackup({ volumeId: source, retentionDays: 7 });

  const document = JSON.parse(setup.storage.getItem('tgg-cloud:v1'));
  document.backups[0].entries[0].content = 'tampered';
  setup.storage.setItem('tgg-cloud:v1', JSON.stringify(document));

  const reopened = new CloudWorkspace({ storage: setup.storage, now: setup.clock.now });
  const target = await reopened.createVolume({ serviceId: 'service-archive', name: 'clean-target' });
  await assert.rejects(
    () => reopened.restoreBackup({ backupId: backup.id, targetVolumeId: target.volume.id }),
    (error) => error.code === 'backup_corrupt',
  );
  assert.equal(reopened.store.listObjects(target.volume.id).length, 0, 'nothing is written before verification');
});

test('retention pruning removes only expired snapshots', async () => {
  const setup = await withService();
  await setup.instance.writeObject({ volumeId: setup.volume.volume.id, path: 'a.txt', content: 'a' });
  const first = await setup.instance.createBackup({ volumeId: setup.volume.volume.id, retentionDays: 1 });
  setup.clock.advance(2 * 86400000);
  const second = await setup.instance.createBackup({ volumeId: setup.volume.volume.id, retentionDays: 30 });

  const removed = setup.instance.store.pruneBackups(setup.clock.now());
  assert.deepEqual(removed, [first.backup.id]);
  assert.deepEqual(setup.instance.store.listBackups().map((backup) => backup.id), [second.backup.id]);
});

test('a viewer cannot provision, writes nothing and produces one denial record', async () => {
  const setup = workspace({ role: 'viewer' });
  await assert.rejects(
    () => setup.instance.createService({ name: 'Denied node', slices: 2, serviceId: 'service-denied' }),
    (error) => error.name === 'PermissionError',
  );
  assert.equal(setup.instance.store.getService('service-denied'), null);

  const records = setup.instance.audit.list();
  assert.equal(records.length, 1);
  assert.equal(records[0].action, 'permission.denied');
  assert.equal(records[0].outcome, 'denied');
});

test('an estimate is never a charge, and a failed storage write rolls back', async () => {
  const setup = await withService({ role: 'admin' });
  const { receipt } = await setup.instance.estimateInvoice({ serviceId: 'service-archive' });
  assert.equal(receipt.charged, false);
  assert.equal(receipt.estimated, true);
  assert.equal(receipt.verified, false);
  assert.ok(receipt.monthlyEstimateUsd > 0);

  const storage = setup.storage;
  let failures = 0;
  const original = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (failures > 0) {
      failures -= 1;
      throw new Error('QuotaExceededError: simulated full disk');
    }
    return original(key, value);
  };
  failures = 1;
  await assert.rejects(
    () => setup.instance.writeObject({ volumeId: setup.volume.volume.id, path: 'too-big.bin', content: 'x' }),
    (error) => error.code === 'cloud_storage_full',
  );
  assert.equal(setup.instance.store.getObject(setup.volume.volume.id, 'too-big.bin'), null);
});

test('a corrupt workspace fails visibly and is never overwritten', async () => {
  const storage = new EngineeringMemoryStorage();
  storage.setItem('tgg-cloud:v1', '{"format":"tgg-cloud-workspace","version":1,"services":"nope"}');
  const instance = new CloudWorkspace({ storage, now: () => Date.parse(T0) });
  assert.equal(instance.store.loadError.code, 'invalid_cloud_workspace');
  await assert.rejects(
    () => instance.createService({ name: 'Ghost', slices: 1 }),
    (error) => error.code === 'invalid_cloud_workspace',
  );
  assert.match(storage.getItem('tgg-cloud:v1'), /"services":"nope"/, 'the broken document is left intact for inspection');
});

test('TGG Cloud registers additively and its audit chain verifies', async () => {
  assert.equal(ENGINEERING_NAMESPACES.includes('engineering.cloud'), true);
  assert.equal(ENGINEERING_EVENT_TYPE_PREFIXES.includes('cloud'), true);
  assert.equal(can('admin', 'cloud.provision'), true);
  assert.equal(can('operator', 'cloud.provision'), true);
  assert.equal(can('viewer', 'cloud.provision'), false);
  assert.equal(can('reviewer', 'cloud.backup.restore'), true);
  assert.equal(can('operator', 'cloud.backup.restore'), false);

  const setup = await withService({ role: 'admin' });
  await setup.instance.writeObject({ volumeId: setup.volume.volume.id, path: 'a.txt', content: 'a' });
  await setup.instance.createBackup({ volumeId: setup.volume.volume.id, retentionDays: 30 });

  const snapshot = setup.instance.snapshot();
  assert.equal(snapshot.engineeringProjects.length, 1);
  assert.equal(snapshot.engineeringProjects[0].productNamespace, 'engineering.cloud');
  assert.equal(snapshot.engineeringProjects[0].native.sourceSystem, 'tgg-cloud');
  assert.ok(snapshot.eventCount >= 3);

  const audit = await setup.instance.verifyAudit();
  assert.equal(audit.ok, true, audit.errors.join(' '));
  assert.ok(audit.records >= 3);
});
