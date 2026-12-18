import test from 'node:test';
import assert from 'node:assert/strict';

import { ENGINEERING_EVENT_LOG_KEY } from '../src/engineering/contracts.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import { readForgeState, mapForgeActivity } from '../src/engineering/pulse-ingest.js';
import { EngineeringPulseWorkspace, PULSE_PENDING_AUDIT_KEY } from '../src/engineering/pulse-service.js';

const T0 = '2026-11-27T10:00:00.000Z';
const T1 = '2026-11-27T10:05:00.000Z';
const T2 = '2026-11-27T10:10:00.000Z';

function project(id, name, updatedAt = T2) {
  return {
    id,
    name,
    brief: 'A real local Forge project fixture.',
    engine: 'tgg-browser',
    status: 'active',
    assetIds: [`${id}-asset`],
    versions: [],
    activeVersion: null,
    createdAt: T0,
    updatedAt,
  };
}

function forgeState() {
  return {
    version: 1,
    user: { id: 'local-owner', name: 'Local Owner', email: 'private@example.invalid' },
    projects: [project('project-alpha', 'Alpha Patrol'), project('project-beta', 'Beta Outpost')],
    assets: [
      { id: 'project-alpha-asset', projectId: 'project-alpha', name: 'Alpha Asset' },
      { id: 'project-beta-asset', projectId: 'project-beta', name: 'Beta Asset' },
    ],
    jobs: [],
    playtests: [],
    audit: [
      { id: 'audit-alpha-created', at: T0, action: 'project.created', detail: 'Alpha created.', meta: { projectId: 'project-alpha' } },
      { id: 'audit-alpha-asset', at: T1, action: 'asset.saved', detail: 'Alpha asset saved.', meta: { assetId: 'project-alpha-asset' } },
      { id: 'audit-beta-created', at: T1, action: 'project.created', detail: 'Beta created.', meta: { projectId: 'project-beta' } },
      { id: 'audit-global', at: T2, action: 'account.created', detail: 'Local owner workspace.', meta: { planId: 'free' } },
      { id: 'audit-invalid-time', at: 'not-a-date', action: 'project.updated', detail: 'Invalid.', meta: { projectId: 'project-alpha' } },
    ],
    ledger: [],
  };
}

function seededStorage() {
  return new EngineeringMemoryStorage({
    'tgg-forge-v1': JSON.stringify(forgeState()),
  });
}

function pendingQueue(storage) {
  const raw = storage.getItem(PULSE_PENDING_AUDIT_KEY);
  return raw ? JSON.parse(raw).pending : [];
}

test('Forge activity maps to project-scoped Pulse events and skips global rows', () => {
  const projection = mapForgeActivity(forgeState(), { now: () => Date.parse(T2) });
  assert.equal(projection.projects.length, 2);
  assert.equal(projection.events.length, 3);
  assert.equal(projection.diagnostics.skippedGlobal, 1);
  assert.equal(projection.diagnostics.skippedInvalid, 1);
  assert.equal(projection.events[0].id, 'pulse-forge-audit-audit-alpha-created');
  assert.equal(projection.events[0].type, 'pulse.project.created');
  assert.equal(projection.events[1].type, 'pulse.asset.saved');
  assert.equal(projection.events[1].projectId, 'engineering-tgg-forge-project-alpha');
  assert.equal(projection.events[1].payload.native.assetId, 'project-alpha-asset');
  assert.equal(projection.events[2].projectId, 'engineering-tgg-forge-project-beta');
});

test('Pulse persists real Forge events, deduplicates refreshes and verifies its audit chain', async () => {
  const storage = seededStorage();
  const workspace = new EngineeringPulseWorkspace({
    storage,
    now: () => Date.parse(T2),
  });
  const first = await workspace.refresh();
  assert.equal(first.ok, true);
  assert.equal(first.imported, 3);
  assert.equal(workspace.eventLog.size(), 3);
  assert.equal(workspace.audit.list().length, 2);
  assert.match(workspace.audit.list()[0].action, /permission\.allowed/);
  assert.equal(workspace.audit.list()[1].action, 'pulse.forge_import');

  const second = await workspace.refresh();
  assert.equal(second.imported, 0);
  assert.equal(second.duplicates, 3);
  assert.equal(workspace.eventLog.size(), 3);
  assert.equal(workspace.audit.list().length, 2);

  const verification = await workspace.verifyAudit();
  assert.equal(verification.ok, true);
  assert.equal(verification.records, 2);

  const snapshot = workspace.snapshot();
  assert.equal(snapshot.projects.length, 2);
  assert.equal(snapshot.allEventCount, 3);
  assert.equal(snapshot.projectStats.find((row) => row.projectId.endsWith('project-alpha')).count, 2);
  assert.equal(snapshot.projectStats.find((row) => row.projectId.endsWith('project-beta')).count, 1);
  assert.equal(snapshot.trend.reduce((sum, day) => sum + day.count, 0), 3);

  const exported = JSON.parse(await workspace.exportSnapshot());
  assert.equal(exported.source.forgeLoad.state, undefined);
  assert.equal(exported.source.forgeLoad.projectCount, 2);
  assert.equal(JSON.stringify(exported).includes('private@example.invalid'), false);
});

test('an unknown project action stays generic instead of being mislabeled', () => {
  const state = forgeState();
  state.audit = [{ id: 'audit-unknown', at: T1, action: 'project.renamed', detail: 'Unknown action.', meta: { projectId: 'project-alpha' } }];
  const projection = mapForgeActivity(state, { now: () => Date.parse(T2) });
  assert.equal(projection.events.length, 1);
  assert.equal(projection.events[0].type, 'pulse.activity.recorded');
});

test('Pulse project filters keep unrelated observations separate', async () => {
  const workspace = new EngineeringPulseWorkspace({
    storage: seededStorage(),
    now: () => Date.parse(T2),
  });
  await workspace.refresh();
  const alpha = workspace.snapshot({ projectId: 'engineering-tgg-forge-project-alpha' });
  const beta = workspace.snapshot({ projectId: 'engineering-tgg-forge-project-beta' });
  assert.equal(alpha.events.length, 2);
  assert.equal(beta.events.length, 1);
  assert.ok(alpha.events.every((event) => event.projectId.endsWith('project-alpha')));
  assert.ok(beta.events.every((event) => event.projectId.endsWith('project-beta')));
});

test('missing or corrupt Forge storage does not create sample events or overwrite state', async () => {
  const empty = new EngineeringMemoryStorage();
  const workspace = new EngineeringPulseWorkspace({ storage: empty, now: () => Date.parse(T2) });
  const result = await workspace.refresh();
  assert.equal(result.ok, false);
  assert.equal(result.code, 'no_forge_workspace');
  assert.equal(workspace.eventLog.size(), 0);
  assert.equal(workspace.registry.list().length, 0);

  const corrupt = new EngineeringMemoryStorage({ 'tgg-forge-v1': '{not-json' });
  const corruptWorkspace = new EngineeringPulseWorkspace({ storage: corrupt, now: () => Date.parse(T2) });
  const corruptResult = await corruptWorkspace.refresh();
  assert.equal(corruptResult.code, 'invalid_forge_json');
  assert.equal(corrupt.getItem('tgg-forge-v1'), '{not-json');
  assert.equal(corrupt.getItem(ENGINEERING_EVENT_LOG_KEY), null);
});

test('a project identity collision fails explicitly without exposing a stale registry', async () => {
  const state = forgeState();
  state.projects = [project('project-1', 'One'), project('project 1', 'Two')];
  state.audit = [];
  const storage = new EngineeringMemoryStorage({ 'tgg-forge-v1': JSON.stringify(state) });
  const workspace = new EngineeringPulseWorkspace({ storage, now: () => Date.parse(T2) });
  const result = await workspace.refresh();
  assert.equal(result.ok, false);
  assert.equal(result.code, 'project_id_conflict');
  assert.equal(workspace.registry.list().length, 0);
  assert.equal(workspace.eventLog.size(), 0);
});

test('a verified older audit chain does not hide a failed import audit write', async () => {
  const storage = seededStorage();
  const workspace = new EngineeringPulseWorkspace({
    storage,
    now: () => Date.parse(T2),
  });
  const first = await workspace.refresh();
  assert.equal(first.imported, 3);
  assert.ok(storage.getItem(PULSE_PENDING_AUDIT_KEY));
  assert.deepEqual(pendingQueue(storage), []);

  const olderChain = await workspace.verifyAudit();
  assert.equal(olderChain.ok, true);
  assert.equal(olderChain.records, 2);

  const state = forgeState();
  state.audit.push({
    id: 'audit-alpha-updated',
    at: T2,
    action: 'project.updated',
    detail: 'Alpha updated.',
    meta: { projectId: 'project-alpha' },
  });
  storage.setItem('tgg-forge-v1', JSON.stringify(state));

  const append = workspace.audit.append.bind(workspace.audit);
  workspace.audit.append = async () => {
    const error = new Error('simulated audit storage failure');
    error.code = 'audit_storage_failed';
    throw error;
  };

  const failed = await workspace.refresh();
  assert.equal(failed.ok, true);
  assert.equal(failed.imported, 1);
  assert.match(failed.auditError, /simulated audit storage failure/);
  assert.equal(workspace.eventLog.size(), 4);

  const stillOlderChain = await workspace.verifyAudit();
  assert.equal(stillOlderChain.ok, true);
  assert.equal(stillOlderChain.records, 2);
  assert.equal(workspace.snapshot().auditError, failed.auditError);
  assert.equal(workspace.snapshot().auditCount, 2);

  const pendingDocument = JSON.parse(storage.getItem(PULSE_PENDING_AUDIT_KEY));
  assert.equal(pendingDocument.pending.length, 1);
  assert.equal(pendingDocument.pending[0].details.imported, 1);
  assert.match(pendingDocument.pending[0].eventId, /^pulse-import:/);

  const reopened = new EngineeringPulseWorkspace({
    storage,
    now: () => Date.parse(T2),
  });
  const reopenedSnapshot = reopened.snapshot();
  assert.equal(reopenedSnapshot.auditCount, 2);
  assert.match(reopenedSnapshot.auditError, /simulated audit storage failure/);

  const reopenedAppend = reopened.audit.append.bind(reopened.audit);
  reopened.audit.append = async () => {
    throw new Error('audit storage still unavailable');
  };
  const stillFailed = await reopened.refresh();
  assert.match(stillFailed.auditError, /audit storage still unavailable/);
  assert.equal((await reopened.verifyAudit()).records, 2);
  assert.ok(storage.getItem(PULSE_PENDING_AUDIT_KEY));

  reopened.audit.append = reopenedAppend;
  const reconciled = await reopened.refresh();
  assert.equal(reconciled.imported, 0);
  assert.equal(reconciled.auditError, null);
  assert.deepEqual(pendingQueue(storage), []);

  const verification = await reopened.verifyAudit();
  assert.equal(verification.ok, true);
  assert.equal(verification.records, 3);
  const reconciledAudit = reopened.audit.list().find((record) => (
    record.action === 'pulse.forge_import' && record.details?.reconciledAfterReload
  ));
  assert.ok(reconciledAudit);
  assert.equal(reconciledAudit.eventId, pendingDocument.pending[0].eventId);
  assert.equal(reconciledAudit.details.imported, 1);
  assert.equal(reopened.snapshot().auditError, null);

  const settled = await reopened.refresh();
  assert.equal(settled.auditError, null);
  assert.equal((await reopened.verifyAudit()).records, 3);
  assert.deepEqual(pendingQueue(storage), []);
});

test('a stale pending audit is cleared without duplicating its existing audit record', async () => {
  const storage = seededStorage();
  const workspace = new EngineeringPulseWorkspace({
    storage,
    now: () => Date.parse(T2),
  });
  await workspace.refresh();

  const state = forgeState();
  state.audit.push({
    id: 'audit-alpha-updated-for-stale-pending',
    at: T2,
    action: 'project.updated',
    detail: 'Alpha updated.',
    meta: { projectId: 'project-alpha' },
  });
  storage.setItem('tgg-forge-v1', JSON.stringify(state));

  const append = workspace.audit.append.bind(workspace.audit);
  workspace.audit.append = async () => {
    throw new Error('simulated audit storage failure');
  };
  await workspace.refresh();
  const pendingDocument = JSON.parse(storage.getItem(PULSE_PENDING_AUDIT_KEY));
  const pendingEventId = pendingDocument.pending[0].eventId;
  workspace.audit.append = append;

  const setItem = storage.setItem.bind(storage);
  let cleanupFailed = false;
  storage.setItem = (key, value) => {
    if (key === PULSE_PENDING_AUDIT_KEY && !cleanupFailed) {
      const document = JSON.parse(value);
      if (!document.pending.length) {
        cleanupFailed = true;
        throw new Error('simulated pending cleanup failure');
      }
    }
    return setItem(key, value);
  };

  const failedSettlement = await workspace.refresh();
  assert.equal(cleanupFailed, true);
  assert.match(failedSettlement.auditError, /simulated pending cleanup failure/);
  assert.match(workspace.snapshot().auditError, /simulated pending cleanup failure/);
  assert.equal(pendingQueue(storage).length, 1);
  assert.equal((await workspace.verifyAudit()).records, 3);
  assert.equal(workspace.audit.list().filter((record) => (
    record.action === 'pulse.forge_import' && record.eventId === pendingEventId
  )).length, 1);

  storage.setItem = setItem;
  const reopened = new EngineeringPulseWorkspace({
    storage,
    now: () => Date.parse(T2),
  });
  const result = await reopened.refresh();
  assert.equal(result.auditError, null);
  assert.deepEqual(pendingQueue(storage), []);
  assert.equal((await reopened.verifyAudit()).records, 3);
  assert.equal(reopened.audit.list().filter((record) => (
    record.action === 'pulse.forge_import' && record.eventId === pendingEventId
  )).length, 1);
});

test('a corrupt pending queue fails visibly without being overwritten', async () => {
  const storage = seededStorage();
  storage.setItem(PULSE_PENDING_AUDIT_KEY, '{not-json');
  const workspace = new EngineeringPulseWorkspace({
    storage,
    now: () => Date.parse(T2),
  });
  assert.match(workspace.snapshot().auditError, /could not be read/);

  const result = await workspace.refresh();
  assert.match(result.auditError, /could not be read/);
  assert.equal(storage.getItem(PULSE_PENDING_AUDIT_KEY), '{not-json');
  assert.equal((await workspace.verifyAudit()).ok, true);
});

test('an unsupported pending queue fails visibly without being overwritten', async () => {
  const storage = seededStorage();
  const unsupported = JSON.stringify({ format: 'other-queue', version: 1, pending: [] });
  storage.setItem(PULSE_PENDING_AUDIT_KEY, unsupported);
  const workspace = new EngineeringPulseWorkspace({
    storage,
    now: () => Date.parse(T2),
  });
  assert.match(workspace.snapshot().auditError, /unsupported format/);

  const result = await workspace.refresh();
  assert.match(result.auditError, /unsupported format/);
  assert.equal(storage.getItem(PULSE_PENDING_AUDIT_KEY), unsupported);
  assert.equal((await workspace.verifyAudit()).ok, true);
});

test('unavailable pending-queue storage fails visibly without a write', async () => {
  const storage = seededStorage();
  const getItem = storage.getItem.bind(storage);
  const setItem = storage.setItem.bind(storage);
  let queueWrites = 0;
  storage.getItem = (key) => {
    if (key === PULSE_PENDING_AUDIT_KEY) throw new Error('queue storage unavailable');
    return getItem(key);
  };
  storage.setItem = (key, value) => {
    if (key === PULSE_PENDING_AUDIT_KEY) queueWrites += 1;
    return setItem(key, value);
  };

  const workspace = new EngineeringPulseWorkspace({
    storage,
    now: () => Date.parse(T2),
  });
  assert.match(workspace.snapshot().auditError, /could not be read: queue storage unavailable/);

  const result = await workspace.refresh();
  assert.match(result.auditError, /could not be read: queue storage unavailable/);
  assert.equal(queueWrites, 0);
  assert.equal(storage.map.has(PULSE_PENDING_AUDIT_KEY), false);
  assert.equal((await workspace.verifyAudit()).ok, true);
});

test('the read-only Forge reader reports the missing source without mutating it', () => {
  assert.equal(readForgeState(new EngineeringMemoryStorage()).code, 'no_forge_workspace');
  const storage = seededStorage();
  const before = storage.getItem('tgg-forge-v1');
  const result = readForgeState(storage);
  assert.equal(result.ok, true);
  assert.equal(storage.getItem('tgg-forge-v1'), before);
  assert.equal(result.state.projects.length, 2);
});
