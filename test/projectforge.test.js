import test from 'node:test';
import assert from 'node:assert/strict';

import { isNamespace } from '../src/engineering/contracts.js';
import { can } from '../src/engineering/permissions.js';
import { PermissionError } from '../src/engineering/permissions.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import {
  PROJECTFORGE_STORAGE_KEY,
  assertContent,
  normalizePath,
  projectForgeProjectId,
} from '../src/projectforge/contracts.js';
import { getModel, listModels, resolveModel } from '../src/projectforge/router.js';
import { ProjectForgeStore } from '../src/projectforge/store.js';
import { ProjectForgeWorkspace } from '../src/projectforge/service.js';
import { renderTemplate, templateCatalog } from '../src/projectforge/templates.js';
import { relativeImports, validateSource } from '../src/projectforge/validate.js';

const T0 = '2026-12-04T09:00:00.000Z';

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
    instance: new ProjectForgeWorkspace({ ...options, storage, now: clock.now }),
  };
}

async function generated(options = {}) {
  const setup = workspace(options);
  const result = await setup.instance.generateProject({
    name: 'Harbour Desk',
    summary: 'A small visitor desk for the harbour.',
    template: 'react-vite',
    generationId: 'generation-harbour',
  });
  return { ...setup, result };
}

test('template generation is deterministic and its receipts invent no model usage', async () => {
  const first = renderTemplate('static-site', { name: 'Pier', summary: 'One page.' });
  const second = renderTemplate('static-site', { name: 'Pier', summary: 'One page.' });
  assert.deepEqual(first, second);
  assert.deepEqual(first.map((file) => file.path), ['index.html', 'styles.css', 'app.js', 'README.md']);
  assert.deepEqual(templateCatalog().map((template) => template.id), ['static-site', 'react-vite']);

  const setup = workspace();
  const result = await setup.instance.generateProject({
    name: 'Pier',
    summary: 'One page.',
    template: 'static-site',
    generationId: 'generation-pier',
  });
  assert.equal(result.files.length, 4);
  assert.equal(result.receipts.length, 4);
  for (const receipt of result.receipts) {
    assert.equal(receipt.generationMode, 'template');
    assert.equal(receipt.model, null);
    assert.equal(receipt.provider, null);
    assert.equal(receipt.usage, null);
    assert.match(receipt.contentHash, /^[a-f0-9]{64}$/);
    assert.equal(receipt.validation.ok, true);
    assert.equal(receipt.fileVersion, 1);
    assert.equal(receipt.previousVersion, null);
  }
  assert.equal(result.projectId, projectForgeProjectId(result.project.id));

  const project = setup.instance.snapshot().engineeringProjects[0];
  assert.equal(project.productNamespace, 'engineering.projectforge');
  assert.equal(project.native.sourceSystem, 'tgg-projectforge');
  assert.equal(project.metadata.fileCount, 4);

  const events = setup.instance.eventLog.query({ typePrefix: 'projectforge.' });
  assert.deepEqual(events.map((event) => event.type), ['projectforge.project.generated']);
  assert.equal(events[0].payload.fileCount, 4);
  assert.equal(setup.instance.audit.list().length, 1, 'one record for the accepted action');
  assert.equal((await setup.instance.verifyAudit()).ok, true);
});

test('path and content guards refuse escapes, credentials and oversized files', () => {
  assert.throws(() => normalizePath('../outside.js'), /cannot contain/);
  assert.throws(() => normalizePath('/etc/passwd'), /relative POSIX path/);
  assert.throws(() => normalizePath('src\\app.js'), /relative POSIX path/);
  assert.throws(() => normalizePath('.env'), /credential-shaped path/);
  assert.throws(() => normalizePath('config/.env.local'), /credential-shaped path/);
  assert.throws(() => normalizePath('keys/server.pem'), /credential-shaped path/);
  assert.throws(() => normalizePath('src/my file.js'), /may only use/);
  assert.equal(normalizePath('src/App.jsx'), 'src/App.jsx');
  assert.throws(() => assertContent('x'.repeat(200001)), /at most 200000/);

  const store = new ProjectForgeStore({ storage: new EngineeringMemoryStorage() });
  store.createProject({ name: 'Guard', summary: '', template: 'static-site', id: 'project-guard' });
  assert.throws(
    () => store.writeFile({
      projectId: 'project-guard',
      path: '.env',
      content: 'SECRET=1',
      receipt: { format: 'tgg-projectforge-receipt', version: 1, id: 'r', projectId: 'project-guard', path: '.env', fileVersion: 1, generationId: 'g', generationMode: 'manual', validation: { ok: true, issues: [] }, contentHash: '0'.repeat(64) },
    }),
    (error) => error.code === 'secret_path',
  );
});

test('a generated project persists and reloads with its file versions', async () => {
  const { storage } = await generated();
  const reloaded = new ProjectForgeStore({ storage });
  assert.equal(reloaded.loadError, null);
  const project = reloaded.listProjects()[0];
  assert.equal(project.name, 'Harbour Desk');
  const files = reloaded.listFiles(project.id);
  assert.equal(files.length, 6);
  const main = files.find((file) => file.path === 'src/main.jsx');
  assert.equal(main.versions.length, 1);
  assert.match(main.versions[0].content, /createRoot/);
  assert.deepEqual(relativeImports('src/main.jsx', main.versions[0].content), ['src/App.jsx', 'src/styles.css']);
});

test('rebuilding one file leaves every other file byte-identical', async () => {
  const { instance, result } = await generated();
  const before = instance.store.listFiles(result.project.id);
  const target = before.find((file) => file.path === 'src/App.jsx');
  const others = before.filter((file) => file.path !== 'src/App.jsx');

  const rebuilt = await instance.rebuildFile({
    projectId: result.project.id,
    path: 'src/App.jsx',
    content: target.versions[0].content.replace('Clicked', 'Pressed'),
    instructions: 'Rename the button label.',
    generationId: 'generation-label',
  });

  assert.equal(rebuilt.version, 2);
  assert.equal(rebuilt.receipt.previousVersion, 1);
  assert.equal(rebuilt.receipt.generationMode, 'manual');
  assert.equal(rebuilt.receipt.model, null);
  assert.deepEqual(rebuilt.impacted, ['src/main.jsx'], 'only the importer is reported, not rewritten');

  const after = instance.store.listFiles(result.project.id);
  assert.equal(after.length, before.length);
  for (const file of others) {
    const current = after.find((item) => item.path === file.path);
    assert.equal(current.versions.length, 1, `${file.path} keeps one version`);
    assert.equal(current.versions[0].content, file.versions[0].content);
  }
  const updated = after.find((file) => file.path === 'src/App.jsx');
  assert.equal(updated.versions.length, 2);
  assert.match(updated.versions[1].content, /Pressed/);
});

test('a deliberate syntax error is detected, stored with its receipt and cleared by a rebuild', async () => {
  const { instance, result } = await generated();
  const broken = 'export default function App() {\n  return <main>broken</main>;\n';
  const scan = validateSource('src/App.jsx', broken);
  assert.equal(scan.ok, false);
  assert.equal(scan.issues[0].code, 'unbalanced_bracket');

  const failed = await instance.rebuildFile({
    projectId: result.project.id,
    path: 'src/App.jsx',
    content: broken,
    instructions: 'Introduce a syntax error on purpose.',
  });
  assert.equal(failed.validation.ok, false);
  assert.equal(failed.receipt.validation.ok, false);
  assert.ok(failed.receipt.validation.issues.length > 0);

  const brokenProject = instance.validateProject(result.project.id);
  assert.equal(brokenProject.ok, false);
  assert.deepEqual(brokenProject.files.filter((file) => !file.ok).map((file) => file.path), ['src/App.jsx']);

  const fixed = await instance.rebuildFile({
    projectId: result.project.id,
    path: 'src/App.jsx',
    content: 'export default function App() {\n  return <main>fixed</main>;\n}\n',
    instructions: 'Close the function body.',
  });
  assert.equal(fixed.validation.ok, true);
  assert.equal(instance.validateProject(result.project.id).ok, true);
});

test('a template rebuild is deterministic and does not require content', async () => {
  const { instance, result } = await generated();
  const file = instance.getFile(result.project.id, 'src/styles.css');
  const rebuilt = await instance.rebuildFile({
    projectId: result.project.id,
    path: 'src/styles.css',
    requestedModel: 'tgg-native-template',
    instructions: 'Regenerate the stylesheet from the template.',
  });
  assert.equal(rebuilt.receipt.generationMode, 'template');
  assert.equal(rebuilt.version, 2);
  assert.equal(instance.getFile(result.project.id, 'src/styles.css').current.content, file.current.content);
});

test('revert restores an earlier version as a new version and keeps the history', async () => {
  const { instance, result } = await generated();
  const original = instance.getFile(result.project.id, 'src/App.jsx').current.content;
  await instance.rebuildFile({
    projectId: result.project.id,
    path: 'src/App.jsx',
    content: 'export default function App() {\n  return <main>second</main>;\n}\n',
    instructions: 'Second version.',
  });

  const reverted = await instance.revertFile({ projectId: result.project.id, path: 'src/App.jsx', toVersion: 1 });
  assert.equal(reverted.version, 3);
  assert.equal(reverted.restoredVersion, 1);
  assert.equal(reverted.receipt.generationMode, 'revert');
  assert.equal(reverted.receipt.previousVersion, 2);
  const file = instance.getFile(result.project.id, 'src/App.jsx');
  assert.equal(file.versions.length, 3);
  assert.equal(file.current.content, original);
  assert.deepEqual(
    instance.eventLog.query({ typePrefix: 'projectforge.' }).map((event) => event.type).sort(),
    ['projectforge.file.rebuilt', 'projectforge.file.reverted', 'projectforge.project.generated'],
  );
});

test('unavailable models fail explicitly and the attempt is audited once', async () => {
  const { instance, result } = await generated();
  const before = instance.getFile(result.project.id, 'src/App.jsx');

  await assert.rejects(
    () => instance.rebuildFile({
      projectId: result.project.id,
      path: 'src/App.jsx',
      requestedModel: 'google-ai-studio',
      instructions: 'Use a hosted model.',
    }),
    (error) => error.code === 'model_unavailable',
  );
  assert.equal(instance.getFile(result.project.id, 'src/App.jsx').versions.length, before.versions.length);

  const failure = instance.audit.list().at(-1);
  assert.equal(failure.action, 'projectforge.edit');
  assert.equal(failure.outcome, 'failure');
  assert.equal(failure.details.code, 'model_unavailable');
  assert.equal(failure.details.policy.reason, 'allowed');
  assert.equal(failure.eventId, null);

  assert.throws(() => resolveModel('not-a-model'), (error) => error.code === 'model_unknown');
  const models = listModels();
  assert.equal(models.filter((model) => model.status === 'available').length, 1);
  assert.equal(models.find((model) => model.id === 'google-ai-studio').reason.includes('no API key'), true);
  assert.equal(getModel('tgg-native-template').kind, 'deterministic');

  const usable = instance.models();
  assert.equal(usable.every((model) => model.status !== 'available' || model.kind === 'deterministic'), true);
});

test('export returns portable files and its own audit record', async () => {
  const { instance, result } = await generated();
  const exported = await instance.exportProject(result.project.id);
  assert.equal(exported.format, 'tgg-projectforge-export');
  assert.equal(exported.fileCount, 6);
  assert.deepEqual(exported.excluded, []);
  assert.match(exported.exportHash, /^[a-f0-9]{64}$/);
  assert.ok(exported.files.some((file) => file.path === 'package.json' && file.content.includes('react')));
  assert.ok(exported.files.every((file) => !file.path.startsWith('.')));

  const record = instance.audit.list().at(-1);
  assert.equal(record.action, 'projectforge.project.exported');
  assert.equal(record.details.fileCount, 6);
  assert.equal(record.details.exportHash, exported.exportHash);
  assert.equal((await instance.verifyAudit()).ok, true);
});

test('a viewer cannot generate or export and the denial is audited', async () => {
  const storage = new EngineeringMemoryStorage();
  const viewer = new ProjectForgeWorkspace({ storage, role: 'viewer' });
  await assert.rejects(
    () => viewer.generateProject({ name: 'Denied', summary: '', template: 'static-site' }),
    (error) => error instanceof PermissionError && error.code === 'denied',
  );
  assert.equal(viewer.store.listProjects().length, 0);
  assert.equal(viewer.eventLog.query({ typePrefix: 'projectforge.' }).length, 0);
  const records = viewer.audit.list();
  assert.equal(records.length, 1);
  assert.equal(records[0].action, 'permission.denied');
  assert.equal(records[0].details.requestedAction, 'projectforge.edit');
  assert.equal((await viewer.verifyAudit()).ok, true);
});

test('an identical generation request is idempotent and writes no second record', async () => {
  const { instance, result } = await generated();
  const repeat = await instance.generateProject({
    name: 'Harbour Desk',
    summary: 'A small visitor desk for the harbour.',
    template: 'react-vite',
    generationId: 'generation-harbour',
  });
  assert.equal(repeat.duplicate, true);
  assert.equal(repeat.project.id, result.project.id);
  assert.equal(repeat.files.length, 6);
  assert.equal(instance.eventLog.query({ typePrefix: 'projectforge.' }).length, 1);
  assert.equal(instance.audit.list().length, 1);
});

test('a failed storage write rolls back the project and audits the failure', async () => {
  const storage = new EngineeringMemoryStorage();
  const setup = workspace({ storage });
  const setItem = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (key === PROJECTFORGE_STORAGE_KEY) throw new Error('simulated disk full');
    return setItem(key, value);
  };

  await assert.rejects(
    () => setup.instance.generateProject({ name: 'Rollback', summary: '', template: 'static-site' }),
    (error) => error.code === 'projectforge_storage_failed',
  );
  assert.equal(setup.instance.store.listProjects().length, 0);
  assert.equal(setup.instance.eventLog.query({ typePrefix: 'projectforge.' }).length, 0);
  const records = setup.instance.audit.list();
  assert.equal(records.length, 1);
  assert.equal(records[0].outcome, 'failure');
  assert.equal(records[0].details.code, 'projectforge_storage_failed');
  assert.equal((await setup.instance.verifyAudit()).ok, true);

  storage.setItem = setItem;
  const created = await setup.instance.generateProject({ name: 'Rollback', summary: '', template: 'static-site' });
  assert.equal(created.files.length, 4);
});

test('a corrupt workspace fails visibly and is never overwritten', async () => {
  const storage = new EngineeringMemoryStorage({ [PROJECTFORGE_STORAGE_KEY]: '{not-json' });
  const store = new ProjectForgeStore({ storage });
  assert.equal(store.loadError.code, 'invalid_projectforge_workspace');
  assert.throws(
    () => store.createProject({ name: 'Nope', summary: '', template: 'static-site' }),
    (error) => error.code === 'invalid_projectforge_workspace',
  );
  assert.equal(storage.getItem(PROJECTFORGE_STORAGE_KEY), '{not-json');

  const instance = new ProjectForgeWorkspace({ storage });
  assert.equal(instance.snapshot().storageError.code, 'invalid_projectforge_workspace');
  await assert.rejects(
    () => instance.generateProject({ name: 'Nope', summary: '', template: 'static-site' }),
    (error) => error.code === 'invalid_projectforge_workspace',
  );
  assert.equal(storage.getItem(PROJECTFORGE_STORAGE_KEY), '{not-json');
});

test('a failed domain audit write is reconciled from the event log exactly once', async () => {
  const { instance, result } = await generated();
  const append = instance.audit.append.bind(instance.audit);
  instance.audit.append = async (record) => {
    if (String(record?.action).startsWith('projectforge.')) {
      throw new Error('simulated audit storage failure');
    }
    return append(record);
  };

  const second = await instance.generateProject({ name: 'Second', summary: '', template: 'static-site' });
  assert.ok(second.project.id);
  assert.match(instance.auditError, /simulated audit storage failure/);
  assert.equal(instance.audit.list().length, 1, 'only the first generation is audited');

  instance.audit.append = append;
  const reconciled = await instance.reconcileAudit();
  assert.equal(reconciled.appended, 1);
  assert.equal(reconciled.pending, 0);
  assert.equal(instance.auditError, null);
  assert.equal((await instance.reconcileAudit()).appended, 0);
  assert.equal((await instance.verifyAudit()).ok, true);
  const record = instance.audit.list().at(-1);
  assert.equal(record.action, 'projectforge.project.generated');
  assert.equal(record.details.reconciled, true);
  assert.equal(record.projectId, projectForgeProjectId(second.project.id));
  assert.equal(result.project.id === second.project.id, false);
});

test('ProjectForge registers additively in the Engineering namespace and permissions', () => {
  assert.equal(isNamespace('engineering.projectforge'), true);
  assert.equal(isNamespace('engineering.venueos'), true);
  assert.equal(can('operator', 'projectforge.edit'), true);
  assert.equal(can('viewer', 'projectforge.edit'), false);
  assert.equal(can('reviewer', 'projectforge.export'), true);
  assert.equal(can('viewer', 'projectforge.export'), false);
});
