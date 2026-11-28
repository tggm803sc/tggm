import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  EngineeringAdapterRegistry,
  createCreativeUniverseAdapter,
  createForgeAdapter,
  createProjectAdapter,
  createReadOnlyAdapter,
  createRepositoryAdapter,
  createTestResultsAdapter,
} from '../src/engineering/adapters.js';

const forgeProject = JSON.parse(readFileSync(new URL('./fixtures/engineering/forge-project.json', import.meta.url), 'utf8'));
const universeProject = JSON.parse(readFileSync(new URL('./fixtures/engineering/creative-universe-project.json', import.meta.url), 'utf8'));

test('the Forge adapter reads and maps real native records without a write path', async () => {
  const store = { state: { projects: [forgeProject] } };
  const adapter = createForgeAdapter({ store });
  assert.equal(adapter.capabilities.read, true);
  assert.equal(adapter.capabilities.write, false);
  assert.equal(adapter.capabilities.readProject, true);

  const health = await adapter.health();
  assert.equal(health.status, 'connected');
  assert.equal(health.connected, true);
  assert.equal(health.dataExchange, true);
  assert.equal(health.projectCount, 1);
  assert.equal((await adapter.listProjects())[0].native.sourceProjectId, forgeProject.id);
  assert.equal((await adapter.readProject(forgeProject.id)).name, forgeProject.name);
  assert.equal(await adapter.readProject('missing'), null);
});

test('the Creative Universe adapter maps its native project and remains read-only', async () => {
  const adapter = createCreativeUniverseAdapter({ readProjects: async () => [universeProject] });
  const health = await adapter.health();
  assert.equal(health.connected, true);
  assert.equal(health.dataExchange, true);
  const projects = await adapter.listProjects();
  assert.equal(projects.length, 1);
  assert.equal(projects[0].native.sourceSystem, 'tgg-creative-universe');
  assert.equal(projects[0].native.sourceProjectId, universeProject.id);
  assert.equal(projects[0].metadata.assetCount, 2);
  assert.equal(adapter.capabilities.write, false);
});

test('repository and test/build adapters report connected only after a real read', async () => {
  const calls = [];
  const repository = createRepositoryAdapter({
    readMetadata: async () => {
      calls.push('repository');
      return { provider: 'local', revision: 'abc123' };
    },
  });
  const tests = createTestResultsAdapter({
    readResults: async () => {
      calls.push('tests');
      return [{ suite: 'forge', passed: 36, failed: 0 }];
    },
  });

  const repositoryHealth = await repository.health();
  const testHealth = await tests.health();
  assert.equal(repositoryHealth.connected, true);
  assert.equal(repositoryHealth.dataExchange, true);
  assert.equal(repositoryHealth.hasData, true);
  assert.equal(testHealth.connected, true);
  assert.deepEqual(calls.sort(), ['repository', 'tests']);
  assert.deepEqual(await repository.read(), { provider: 'local', revision: 'abc123' });

  const unavailableRepository = createRepositoryAdapter();
  const unavailableHealth = await unavailableRepository.health();
  assert.equal(unavailableHealth.status, 'unavailable');
  assert.equal(unavailableHealth.connected, false);
  assert.equal(unavailableHealth.dataExchange, false);
  await assert.rejects(() => unavailableRepository.read(), /unavailable/);

  const failingRepository = createRepositoryAdapter({
    readMetadata: async () => { throw new Error('repository offline'); },
  });
  const failingHealth = await failingRepository.health();
  assert.equal(failingHealth.connected, false);
  assert.equal(failingHealth.dataExchange, false);
  assert.match(failingHealth.detail, /offline/);
});

test('adapters that throw or lack a reader never claim a connection', async () => {
  const throwing = createProjectAdapter({
    id: 'throwing',
    sourceSystem: 'test',
    readProjects: async () => { throw new Error('cannot read'); },
  });
  const noReader = createCreativeUniverseAdapter();
  const noForgeStore = createForgeAdapter();
  const noProbe = createReadOnlyAdapter({ id: 'no-probe', sourceSystem: 'test' });

  for (const adapter of [throwing, noReader, noForgeStore, noProbe]) {
    const health = await adapter.health();
    assert.equal(health.connected, false);
    assert.equal(health.dataExchange, false);
    assert.equal(health.status, 'unavailable');
  }

  assert.equal(noReader.capabilities.read, false);
  assert.equal(noReader.capabilities.readProjects, false);
  assert.equal(noProbe.capabilities.read, false);
});

test('the adapter registry exposes capabilities and per-adapter health', async () => {
  const registry = new EngineeringAdapterRegistry([
    createForgeAdapter({ store: { state: { projects: [forgeProject] } } }),
    createRepositoryAdapter({ readMetadata: async () => ({ revision: 'abc123' }) }),
    createCreativeUniverseAdapter(),
  ]);
  const health = await registry.health();
  assert.equal(health.connected.includes('tgg-forge'), true);
  assert.equal(health.connected.includes('repository-metadata'), true);
  assert.equal(health.unavailable.includes('tgg-creative-universe'), true);
  assert.equal(registry.list().length, 3);
  assert.equal(registry.get('tgg-forge').capabilities.write, false);
  assert.throws(
    () => registry.register(createForgeAdapter({ store: { state: { projects: [] } } })),
    /already registered/,
  );
});
