/**
 * Read-only adapter boundary for Engineering products.
 *
 * Registration alone never means connected. health() performs an actual read
 * and only reports connected when that read succeeds.
 */
import { EngineeringContractError, isPlainObject, optionalString } from './contracts.js';
import { createEngineeringProject, mapForgeProject } from './project.js';

export class AdapterError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AdapterError';
    this.code = code;
  }
}

function normalizeCapabilities(input = {}) {
  return Object.freeze({
    read: false,
    readProjects: false,
    readProject: false,
    write: false,
    events: false,
    repository: false,
    testResults: false,
    ...input,
  });
}

function checkedAt(now) {
  return new Date(now()).toISOString();
}

/**
 * Project-list adapter. Both methods are reads; there is no mutation surface.
 */
export function createProjectAdapter({
  id,
  sourceSystem,
  productNamespace = 'engineering.pulse',
  version = '0.1.0',
  readProjects,
  readProject = null,
  capabilities = {},
  now = Date.now,
} = {}) {
  if (!id || !sourceSystem) throw new AdapterError('invalid_adapter', 'Adapter id and sourceSystem are required.');
  if (typeof readProjects !== 'function') {
    return createUnavailableAdapter({
      id,
      sourceSystem,
      productNamespace,
      version,
      capabilities: normalizeCapabilities({ ...capabilities, readProjects: true }),
      now,
      reason: 'No project reader is configured.',
    });
  }

  const capabilityRecord = normalizeCapabilities({
    ...capabilities,
    read: true,
    readProjects: true,
    readProject: typeof readProject === 'function',
    write: false,
  });

  const adapter = {
    id,
    sourceSystem,
    productNamespace,
    version,
    capabilities: capabilityRecord,
    describe() {
      return {
        id,
        sourceSystem,
        productNamespace,
        version,
        capabilities: { ...capabilityRecord },
      };
    },
    async health() {
      try {
        const projects = await readProjects();
        if (!Array.isArray(projects)) {
          throw new AdapterError('invalid_adapter_response', 'The project reader did not return an array.');
        }
        return {
          id,
          status: 'connected',
          connected: true,
          dataExchange: true,
          projectCount: projects.length,
          checkedAt: checkedAt(now),
          capabilities: { ...capabilityRecord },
          detail: `${projects.length} project${projects.length === 1 ? '' : 's'} read from ${sourceSystem}.`,
        };
      } catch (error) {
        return {
          id,
          status: 'unavailable',
          connected: false,
          dataExchange: false,
          checkedAt: checkedAt(now),
          capabilities: { ...capabilityRecord },
          error: error.code || 'adapter_unavailable',
          detail: error.message,
        };
      }
    },
    async listProjects() {
      const projects = await readProjects();
      if (!Array.isArray(projects)) throw new AdapterError('invalid_adapter_response', 'The project reader did not return an array.');
      return projects;
    },
    async readProject(projectId) {
      if (typeof readProject !== 'function') {
        throw new AdapterError('unsupported_capability', `${id} does not expose single-project reads.`);
      }
      return readProject(projectId);
    },
  };
  return Object.freeze(adapter);
}

/**
 * A read-only probe for repository metadata or test/build results. It exposes
 * one read method and reports connected only after that read succeeds.
 */
export function createReadOnlyAdapter({
  id,
  sourceSystem,
  version = '0.1.0',
  read,
  capabilities = {},
  now = Date.now,
} = {}) {
  if (!id || !sourceSystem) throw new AdapterError('invalid_adapter', 'Adapter id and sourceSystem are required.');
  const capabilityRecord = normalizeCapabilities({ ...capabilities, read: true, write: false });

  if (typeof read !== 'function') {
    return createUnavailableAdapter({
      id,
      sourceSystem,
      productNamespace: 'engineering.pulse',
      version,
      capabilities: capabilityRecord,
      now,
      reason: 'No read probe is configured.',
    });
  }

  const adapter = {
    id,
    sourceSystem,
    version,
    capabilities: capabilityRecord,
    describe() {
      return { id, sourceSystem, version, capabilities: { ...capabilityRecord } };
    },
    async health() {
      try {
        const value = await read();
        return {
          id,
          status: 'connected',
          connected: true,
          dataExchange: true,
          hasData: value != null,
          checkedAt: checkedAt(now),
          capabilities: { ...capabilityRecord },
          detail: `${sourceSystem} read succeeded.`,
        };
      } catch (error) {
        return {
          id,
          status: 'unavailable',
          connected: false,
          dataExchange: false,
          checkedAt: checkedAt(now),
          capabilities: { ...capabilityRecord },
          error: error.code || 'adapter_unavailable',
          detail: error.message,
        };
      }
    },
    async read() {
      return read();
    },
  };
  return Object.freeze(adapter);
}

function createUnavailableAdapter({
  id,
  sourceSystem,
  productNamespace,
  version,
  capabilities,
  now,
  reason,
}) {
  const capabilityRecord = normalizeCapabilities(capabilities);
  return Object.freeze({
    id,
    sourceSystem,
    productNamespace,
    version,
    capabilities: capabilityRecord,
    describe() {
      return { id, sourceSystem, productNamespace, version, capabilities: { ...capabilityRecord } };
    },
    async health() {
      return {
        id,
        status: 'unavailable',
        connected: false,
        dataExchange: false,
        checkedAt: checkedAt(now),
        capabilities: { ...capabilityRecord },
        error: 'adapter_unavailable',
        detail: reason,
      };
    },
    async listProjects() {
      throw new AdapterError('adapter_unavailable', `Adapter unavailable: ${reason}`);
    },
    async readProject() {
      throw new AdapterError('adapter_unavailable', `Adapter unavailable: ${reason}`);
    },
    async read() {
      throw new AdapterError('adapter_unavailable', `Adapter unavailable: ${reason}`);
    },
  });
}

function forgeProjects(store) {
  if (!store?.state || !Array.isArray(store.state.projects)) {
    throw new AdapterError('forge_unavailable', 'The Forge project store is unavailable.');
  }
  return store.state.projects;
}

export function createForgeAdapter({
  store,
  productNamespace = 'engineering.pulse',
  environment = { id: 'tgg-forge-local', name: 'TGG Forge local workspace' },
  now = Date.now,
} = {}) {
  const readProjects = () => forgeProjects(store)
    .map((project) => mapForgeProject(project, { namespace: productNamespace, environment }));
  const readProject = (projectId) => {
    const projects = forgeProjects(store);
    const native = projects.find((project) => project.id === projectId);
    return native ? mapForgeProject(native, { namespace: productNamespace, environment }) : null;
  };
  return createProjectAdapter({
    id: 'tgg-forge',
    sourceSystem: 'tgg-forge',
    productNamespace,
    version: '0.1.0',
    readProjects,
    readProject,
    capabilities: { read: true, readProjects: true, readProject: true, events: false, repository: false, testResults: false, write: false },
    now,
  });
}

export function mapCreativeUniverseProject(project, {
  namespace = 'engineering.pulse',
  environment = { id: 'tgg-creative-universe-local', name: 'TGG Creative Universe local workspace' },
} = {}) {
  if (!isPlainObject(project)) throw new EngineeringContractError('missing_cu_project', 'A Creative Universe project is required.');
  const sourceProjectId = optionalString(project.id);
  if (!sourceProjectId) throw new EngineeringContractError('missing_cu_project_id', 'Creative Universe project id is required.');
  return createEngineeringProject({
    name: project.name || 'Untitled Universe',
    productNamespace: namespace,
    native: {
      sourceSystem: 'tgg-creative-universe',
      sourceProjectId,
      sourceRevision: project.modified ? String(project.modified) : null,
    },
    repository: null,
    environment,
    metadata: {
      assetCount: Array.isArray(project.assetRefs) ? project.assetRefs.length : 0,
      provenance: project.provenance?.source || null,
    },
    createdAt: project.created,
    updatedAt: project.modified,
  });
}

export function createCreativeUniverseAdapter({
  readProjects,
  productNamespace = 'engineering.pulse',
  environment = { id: 'tgg-creative-universe-local', name: 'TGG Creative Universe local workspace' },
  now = Date.now,
} = {}) {
  const reader = typeof readProjects === 'function'
    ? async () => {
      const projects = await readProjects();
      if (!Array.isArray(projects)) throw new AdapterError('invalid_adapter_response', 'The Creative Universe reader did not return an array.');
      return projects.map((project) => mapCreativeUniverseProject(project, { namespace: productNamespace, environment }));
    }
    : null;
  return createProjectAdapter({
    id: 'tgg-creative-universe',
    sourceSystem: 'tgg-creative-universe',
    productNamespace,
    version: '0.1.0',
    readProjects: reader,
    capabilities: { read: true, readProjects: true, readProject: false, write: false },
    now,
  });
}

export function createRepositoryAdapter({ readMetadata, now = Date.now } = {}) {
  return createReadOnlyAdapter({
    id: 'repository-metadata',
    sourceSystem: 'repository',
    version: '0.1.0',
    read: readMetadata,
    capabilities: { read: true, write: false, repository: true },
    now,
  });
}

export function createTestResultsAdapter({ readResults, now = Date.now } = {}) {
  return createReadOnlyAdapter({
    id: 'test-results',
    sourceSystem: 'test-build',
    version: '0.1.0',
    read: readResults,
    capabilities: { read: true, write: false, testResults: true },
    now,
  });
}

export class EngineeringAdapterRegistry {
  constructor(adapters = []) {
    this.adapters = new Map();
    adapters.forEach((adapter) => this.register(adapter));
  }

  register(adapter) {
    if (!adapter || typeof adapter.id !== 'string' || !adapter.id.trim()) {
      throw new AdapterError('invalid_adapter', 'An adapter needs an id.');
    }
    if (this.adapters.has(adapter.id)) {
      throw new AdapterError('duplicate_adapter', `Adapter ${adapter.id} is already registered.`);
    }
    this.adapters.set(adapter.id, adapter);
    return adapter;
  }

  get(id) {
    return this.adapters.get(id) || null;
  }

  list() {
    return [...this.adapters.values()];
  }

  async health() {
    const results = await Promise.all(this.list().map((adapter) => adapter.health()));
    return {
      adapters: results,
      connected: results.filter((result) => result.connected).map((result) => result.id),
      unavailable: results.filter((result) => !result.connected).map((result) => result.id),
    };
  }
}
