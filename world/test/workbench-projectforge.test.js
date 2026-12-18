import test from 'node:test';
import assert from 'node:assert/strict';

import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import { PermissionError } from '../src/engineering/permissions.js';
import { PROJECTFORGE_STORAGE_KEY } from '../src/projectforge/contracts.js';
import { ProjectForgeWorkspace } from '../src/projectforge/service.js';
import { projectForgeCatalog, projectForgeEvidence } from '../src/workbench/projectforge-link.js';
import { WorkbenchWorkspace } from '../src/workbench/service.js';
import { projectForgeLinkState } from '../src/workbench/workbench-model.js';

function clock(start = '2026-11-28T09:00:00.000Z') {
  let value = Date.parse(start);
  return () => {
    value += 1000;
    return value;
  };
}

/** Both products in one browser, sharing storage and the audit chain. */
async function pair(options = {}) {
  const storage = new EngineeringMemoryStorage();
  const now = clock();
  const forge = new ProjectForgeWorkspace({ storage, now });
  const workbench = new WorkbenchWorkspace({ storage, now, ...options });
  const { workspace } = await workbench.createWorkspace({ name: 'Release train' });
  return { storage, forge, workbench, workspace, now };
}

test('the catalog lists the projects ProjectForge actually holds', async () => {
  const { storage, forge } = await pair();
  const first = await forge.generateProject({ name: 'Docs site', template: 'static-site' });
  const second = await forge.generateProject({ name: 'Dashboard', template: 'static-site' });

  const catalog = projectForgeCatalog({ storage });
  assert.equal(catalog.available, true);
  assert.equal(catalog.loadError, null);
  assert.equal(catalog.source.access, 'read-only');
  assert.deepEqual(catalog.projects.map((project) => project.id), [second.project.id, first.project.id]);

  const newest = catalog.projects[0];
  assert.equal(newest.name, 'Dashboard');
  assert.equal(newest.fileCount, second.files.length);
  assert.equal(newest.receiptCount, second.receipts.length);
  assert.equal(newest.lastGenerationMode, 'template');
  assert.equal(newest.lastValidationOk, true);
  assert.ok(newest.fileCount > 0);
});

test('an unreadable ProjectForge document is reported, not guessed at', async () => {
  const { storage, workbench, workspace } = await pair();
  const { workOrder } = await workbench.createWorkOrder({ workspaceId: workspace.id, title: 'Ship docs' });
  storage.setItem(PROJECTFORGE_STORAGE_KEY, JSON.stringify({
    format: 'tgg-projectforge-workspace',
    version: 1,
    projects: 'not-an-array',
  }));

  const catalog = projectForgeCatalog({ storage });
  assert.equal(catalog.available, false);
  assert.equal(catalog.projects.length, 0);
  assert.ok(catalog.loadError.code);

  const state = projectForgeLinkState(
    { ...workOrder, projectForgeProjectId: 'project-whatever' },
    catalog,
  );
  assert.equal(state.state, 'unavailable');

  await assert.rejects(
    () => workbench.linkWorkOrderToProjectForge({
      workspaceId: workspace.id,
      workOrderId: workOrder.id,
      projectForgeProjectId: 'project-whatever',
    }),
    (error) => error.code === 'projectforge_unavailable',
  );
  assert.equal(workbench.store.listWorkOrders(workspace.id)
    .find((order) => order.id === workOrder.id).projectForgeProjectId, null);
});

test('linking verifies against ProjectForge and survives a reload', async () => {
  const { storage, forge, workbench, workspace, now } = await pair();
  const { project } = await forge.generateProject({ name: 'Docs site', template: 'static-site' });
  const { workOrder } = await workbench.createWorkOrder({ workspaceId: workspace.id, title: 'Ship docs' });

  const result = await workbench.linkWorkOrderToProjectForge({
    workspaceId: workspace.id,
    workOrderId: workOrder.id,
    projectForgeProjectId: project.id,
  });
  assert.equal(result.changed, true);
  assert.equal(result.workOrder.projectForgeProjectId, project.id);

  const activity = workbench.store.listActivities({ workspaceId: workspace.id }).at(-1);
  assert.equal(activity.kind, 'workorder.projectforge-linked');
  assert.equal(activity.details.projectForgeProjectId, project.id);
  assert.equal(activity.details.verified, true);
  assert.match(activity.summary, /Docs site/);

  assert.ok(workbench.listAudit({ limit: 50 }).some(
    (record) => record.action === 'workbench.workorder.projectforge-linked'
      && record.details.projectForgeProjectId === project.id,
  ));

  const reloaded = new WorkbenchWorkspace({ storage, now: clock(String(new Date(now()).toISOString())) });
  const kept = reloaded.store.listWorkOrders(workspace.id).find((order) => order.id === workOrder.id);
  assert.equal(kept.projectForgeProjectId, project.id);
  assert.equal((await reloaded.verifyAudit()).ok, true);
});

test('an unknown ProjectForge project is refused and leaves the order untouched', async () => {
  const { forge, workbench, workspace } = await pair();
  const { project } = await forge.generateProject({ name: 'Docs site', template: 'static-site' });
  const { workOrder } = await workbench.createWorkOrder({ workspaceId: workspace.id, title: 'Ship docs' });
  await workbench.linkWorkOrderToProjectForge({
    workspaceId: workspace.id,
    workOrderId: workOrder.id,
    projectForgeProjectId: project.id,
  });
  const before = workbench.store.listActivities({ workspaceId: workspace.id }).length;

  await assert.rejects(
    () => workbench.linkWorkOrderToProjectForge({
      workspaceId: workspace.id,
      workOrderId: workOrder.id,
      projectForgeProjectId: 'project-does-not-exist',
    }),
    (error) => error.code === 'projectforge_project_not_found',
  );

  const order = workbench.store.listWorkOrders(workspace.id).find((item) => item.id === workOrder.id);
  assert.equal(order.projectForgeProjectId, project.id);
  assert.equal(workbench.store.listActivities({ workspaceId: workspace.id }).length, before);
});

test('clearing a link is recorded as its own change', async () => {
  const { forge, workbench, workspace } = await pair();
  const { project } = await forge.generateProject({ name: 'Docs site', template: 'static-site' });
  const { workOrder } = await workbench.createWorkOrder({ workspaceId: workspace.id, title: 'Ship docs' });
  await workbench.linkWorkOrderToProjectForge({
    workspaceId: workspace.id,
    workOrderId: workOrder.id,
    projectForgeProjectId: project.id,
  });

  const cleared = await workbench.linkWorkOrderToProjectForge({
    workspaceId: workspace.id,
    workOrderId: workOrder.id,
    projectForgeProjectId: null,
  });
  assert.equal(cleared.workOrder.projectForgeProjectId, null);
  const activity = workbench.store.listActivities({ workspaceId: workspace.id }).at(-1);
  assert.equal(activity.kind, 'workorder.projectforge-linked');
  assert.equal(activity.details.projectForgeProjectId, null);
  assert.equal(activity.details.previousProjectForgeProjectId, project.id);
  assert.match(activity.summary, /Cleared/);

  // Relinking to the same value is not a change and writes no second record.
  const again = await workbench.linkWorkOrderToProjectForge({
    workspaceId: workspace.id,
    workOrderId: workOrder.id,
    projectForgeProjectId: null,
  });
  assert.equal(again.changed, false);
});

test('evidence carries the receipts, hashes and structural validation', async () => {
  const { storage, forge } = await pair();
  const generated = await forge.generateProject({ name: 'Docs site', template: 'static-site' });

  const evidence = projectForgeEvidence({ storage, projectId: generated.project.id });
  assert.equal(evidence.available, true);
  assert.equal(evidence.project.id, generated.project.id);
  assert.equal(evidence.receiptCount, generated.receipts.length);
  assert.equal(evidence.receipts.length, generated.receipts.length);
  for (const receipt of evidence.receipts) {
    assert.match(receipt.contentHash, /^[a-f0-9]{64}$/);
    assert.equal(receipt.generationMode, 'template');
    assert.equal(receipt.validationOk, true);
  }
  assert.equal(evidence.files.length, generated.files.length);
  for (const file of evidence.files) {
    assert.equal(file.version, 1);
    assert.match(file.contentHash, /^[a-f0-9]{64}$/);
  }
  // Real structural validation of the generated source, not a stored claim.
  assert.equal(evidence.validation.ok, true);
  assert.equal(evidence.validation.files.length, generated.files.length);
  assert.equal(evidence.validation.checked + evidence.validation.skipped, generated.files.length);

  const missing = projectForgeEvidence({ storage, projectId: 'project-absent' });
  assert.equal(missing.project, null);
  assert.equal(missing.receipts.length, 0);
});

test('the link state distinguishes unlinked, missing and verified', async () => {
  const { storage, forge } = await pair();
  const { project } = await forge.generateProject({ name: 'Docs site', template: 'static-site' });
  const catalog = projectForgeCatalog({ storage });

  assert.equal(projectForgeLinkState({ projectForgeProjectId: null }, catalog).state, 'unlinked');
  assert.equal(projectForgeLinkState({ projectForgeProjectId: 'project-gone' }, catalog).state, 'missing');
  const verified = projectForgeLinkState({ projectForgeProjectId: project.id }, catalog);
  assert.equal(verified.state, 'verified');
  assert.equal(verified.project.name, 'Docs site');
});

test('a viewer cannot link a work order', async () => {
  const { forge, storage, workbench, workspace } = await pair();
  const { project } = await forge.generateProject({ name: 'Docs site', template: 'static-site' });
  const { workOrder } = await workbench.createWorkOrder({ workspaceId: workspace.id, title: 'Ship docs' });

  const viewer = new WorkbenchWorkspace({ storage, role: 'viewer', now: clock() });
  await assert.rejects(
    () => viewer.linkWorkOrderToProjectForge({
      workspaceId: workspace.id,
      workOrderId: workOrder.id,
      projectForgeProjectId: project.id,
    }),
    PermissionError,
  );
  assert.equal(viewer.store.listWorkOrders(workspace.id)
    .find((order) => order.id === workOrder.id).projectForgeProjectId, null);
  assert.equal(viewer.listAudit({ limit: 10 }).at(-1).action, 'permission.denied');
});
