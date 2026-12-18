import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  EngineeringProjectRegistry,
  createEngineeringProject,
  mapForgeProject,
  validateEngineeringProject,
} from '../src/engineering/project.js';
import { createForgeAdapter } from '../src/engineering/adapters.js';
import { ForgeStore, MemoryBlobStore, MemoryStorage } from '../src/forge/store.js';

const forgeProject = JSON.parse(readFileSync(new URL('./fixtures/engineering/forge-project.json', import.meta.url), 'utf8'));

test('a Forge project maps to a stable Engineering project without changing the native record', () => {
  const before = JSON.stringify(forgeProject);
  const first = mapForgeProject(forgeProject);
  const second = mapForgeProject(forgeProject);

  assert.equal(first.format, 'tgg-engineering-project');
  assert.equal(first.version, 1);
  assert.equal(first.id, 'engineering-tgg-forge-project-forge-1');
  assert.equal(first.id, second.id);
  assert.equal(first.productNamespace, 'engineering.pulse');
  assert.deepEqual(first.native, {
    sourceSystem: 'tgg-forge',
    sourceProjectId: 'project-forge-1',
    sourceRevision: 'version-2',
  });
  assert.equal(first.metadata.assetCount, 2);
  assert.equal(first.metadata.versionCount, 2);
  assert.equal(first.repository, null);
  assert.equal(JSON.stringify(forgeProject), before);
  assert.equal(validateEngineeringProject(first).ok, true);

  const registry = new EngineeringProjectRegistry();
  registry.register(first);
  registry.register(second);
  assert.equal(registry.list().length, 1);
  assert.equal(registry.get(first.id).native.sourceProjectId, 'project-forge-1');
});

test('the real Forge store maps through the read-only adapter and remains untouched', async () => {
  let clock = Date.UTC(2026, 10, 27, 12, 0, 0);
  let nextId = 0;
  const store = new ForgeStore({
    storage: new MemoryStorage(),
    blobStore: new MemoryBlobStore(),
    now: () => clock,
    idFactory: (prefix) => `${prefix}-${++nextId}`,
  });
  const native = store.createProject({ name: 'TGG Forge Production', brief: 'Night market patrol.' });
  const nativeBefore = JSON.stringify(store.getProject(native.id));
  const adapter = createForgeAdapter({ store, now: () => clock });

  const health = await adapter.health();
  assert.equal(health.status, 'connected');
  assert.equal(health.connected, true);
  assert.equal(health.dataExchange, true);
  assert.equal(health.projectCount, 1);
  assert.equal(adapter.capabilities.write, false);

  const projects = await adapter.listProjects();
  assert.equal(projects.length, 1);
  assert.equal(projects[0].native.sourceProjectId, native.id);
  assert.equal(projects[0].name, 'TGG Forge Production');
  assert.equal(JSON.stringify(store.getProject(native.id)), nativeBefore);
  assert.equal(store.state.projects.length, 1);

  const mapped = await adapter.readProject(native.id);
  assert.equal(mapped.id, projects[0].id);
  const registry = new EngineeringProjectRegistry();
  registry.register(mapped);
  assert.equal(registry.get(mapped.id).native.sourceProjectId, native.id);
  assert.equal(await adapter.readProject('missing-project'), null);
});

test('project validation rejects bad namespaces, timestamps and newer versions', () => {
  const good = mapForgeProject(forgeProject);
  const badNamespace = validateEngineeringProject({ ...good, productNamespace: 'engineering.unknown' });
  const badTimestamp = validateEngineeringProject({ ...good, createdAt: 'not-a-date' });
  const newer = validateEngineeringProject({ ...good, version: 2 });
  const missingNative = validateEngineeringProject({ ...good, native: null });

  assert.equal(badNamespace.ok, false);
  assert.equal(badTimestamp.ok, false);
  assert.equal(newer.ok, false);
  assert.match(newer.issues.join(' '), /Unsupported project version/);
  assert.equal(missingNative.ok, false);
  assert.throws(
    () => createEngineeringProject({ name: 'Bad', native: { sourceSystem: 'native', sourceProjectId: '1' }, productNamespace: 'not-a-namespace' }),
    /Unknown Engineering namespace/,
  );
});

test('the registry refuses an Engineering id mapped to a different native source', () => {
  const project = mapForgeProject(forgeProject);
  const registry = new EngineeringProjectRegistry([project]);
  const conflict = {
    ...project,
    native: { sourceSystem: 'another-source', sourceProjectId: 'other-project' },
  };
  assert.throws(() => registry.register(conflict), /different native source/);
});
