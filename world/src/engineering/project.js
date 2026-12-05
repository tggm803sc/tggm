/**
 * Shared Engineering project reference.
 *
 * Native products keep their own records. An Engineering project stores a
 * stable identity plus native source references; mapping never mutates the
 * Forge, Creative Universe or agency document.
 */
import {
  ENGINEERING_LIFECYCLE_STATES,
  ENGINEERING_PROJECT_FORMAT,
  ENGINEERING_PROJECT_VERSION,
  EngineeringContractError,
  clonePlain,
  isIsoDate,
  isNamespace,
  isPlainObject,
  optionalString,
  requiredString,
  toIso,
} from './contracts.js';

function slug(value) {
  const normalized = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return normalized || 'native';
}

function normalizeRepository(input) {
  if (input == null) return null;
  if (!isPlainObject(input)) {
    throw new EngineeringContractError('invalid_repository', 'repository must be an object or null.');
  }
  const provider = optionalString(input.provider);
  const name = optionalString(input.name);
  const url = optionalString(input.url);
  if (!provider && !name && !url) {
    throw new EngineeringContractError('invalid_repository', 'repository needs a provider, name or URL.');
  }
  return {
    provider: provider || 'unknown',
    owner: optionalString(input.owner),
    name,
    url,
    branch: optionalString(input.branch),
    revision: optionalString(input.revision),
  };
}

function normalizeEnvironment(input) {
  if (input == null) return { id: 'local', name: 'Local workspace' };
  if (!isPlainObject(input)) {
    throw new EngineeringContractError('invalid_environment', 'environment must be an object.');
  }
  return {
    id: requiredString(input.id || 'local', 'environment.id'),
    name: optionalString(input.name) || input.id || 'Local workspace',
  };
}

function normalizeLifecycle(input) {
  if (typeof input === 'string') return { state: input, archivedAt: null };
  if (input == null) return { state: 'active', archivedAt: null };
  if (!isPlainObject(input)) {
    throw new EngineeringContractError('invalid_lifecycle', 'lifecycle must be an object or state string.');
  }
  return {
    state: input.state || 'active',
    archivedAt: input.archivedAt ? toIso(input.archivedAt, 'lifecycle.archivedAt') : null,
  };
}

export function createEngineeringProject({
  id = null,
  name,
  productNamespace = 'engineering.pulse',
  native = {},
  repository = null,
  environment = null,
  lifecycle = 'active',
  metadata = {},
  createdAt = null,
  updatedAt = null,
} = {}) {
  const sourceSystem = requiredString(native.sourceSystem, 'native.sourceSystem');
  const sourceProjectId = requiredString(native.sourceProjectId, 'native.sourceProjectId');
  const namespace = requiredString(productNamespace, 'productNamespace');
  if (!isNamespace(namespace)) {
    throw new EngineeringContractError('invalid_namespace', `Unknown Engineering namespace: ${namespace}.`);
  }
  if (!isPlainObject(metadata)) {
    throw new EngineeringContractError('invalid_metadata', 'metadata must be an object.');
  }

  const created = toIso(createdAt || Date.now(), 'createdAt');
  const updated = toIso(updatedAt || created, 'updatedAt');
  const lifecycleRecord = normalizeLifecycle(lifecycle);
  if (!ENGINEERING_LIFECYCLE_STATES.includes(lifecycleRecord.state)) {
    throw new EngineeringContractError('invalid_lifecycle', `Unknown lifecycle state: ${lifecycleRecord.state}.`);
  }
  if (lifecycleRecord.archivedAt && lifecycleRecord.state !== 'archived') {
    throw new EngineeringContractError('invalid_lifecycle', 'archivedAt is only valid for an archived project.');
  }

  return {
    format: ENGINEERING_PROJECT_FORMAT,
    version: ENGINEERING_PROJECT_VERSION,
    id: id ? requiredString(id, 'id') : `engineering-${slug(sourceSystem)}-${slug(sourceProjectId)}`,
    name: requiredString(name, 'name').slice(0, 160),
    productNamespace: namespace,
    native: {
      sourceSystem,
      sourceProjectId,
      sourceRevision: optionalString(native.sourceRevision),
    },
    repository: normalizeRepository(repository),
    environment: normalizeEnvironment(environment),
    lifecycle: lifecycleRecord,
    metadata: clonePlain(metadata),
    createdAt: created,
    updatedAt: updated,
  };
}

export function validateEngineeringProject(project) {
  const issues = [];
  const add = (message) => issues.push(message);

  if (!isPlainObject(project)) return { ok: false, issues: ['Project reference must be an object.'] };
  if (project.format !== ENGINEERING_PROJECT_FORMAT) add(`format must be ${ENGINEERING_PROJECT_FORMAT}.`);
  if (Number(project.version) > ENGINEERING_PROJECT_VERSION) {
    add(`Unsupported project version ${project.version}; this build supports ${ENGINEERING_PROJECT_VERSION}.`);
  } else if (Number(project.version) !== ENGINEERING_PROJECT_VERSION) {
    add(`version must be ${ENGINEERING_PROJECT_VERSION}.`);
  }
  if (typeof project.id !== 'string' || !project.id.trim()) add('id is required.');
  if (typeof project.name !== 'string' || !project.name.trim()) add('name is required.');
  if (!isNamespace(project.productNamespace)) add('productNamespace is unknown.');
  if (!isPlainObject(project.native)) {
    add('native is required.');
  } else {
    if (typeof project.native.sourceSystem !== 'string' || !project.native.sourceSystem.trim()) add('native.sourceSystem is required.');
    if (typeof project.native.sourceProjectId !== 'string' || !project.native.sourceProjectId.trim()) add('native.sourceProjectId is required.');
  }
  if (project.repository != null && !isPlainObject(project.repository)) add('repository must be an object or null.');
  if (!isPlainObject(project.environment)) {
    add('environment is required.');
  } else if (typeof project.environment.id !== 'string' || !project.environment.id.trim()) {
    add('environment.id is required.');
  }
  if (!isPlainObject(project.lifecycle)) {
    add('lifecycle is required.');
  } else if (!ENGINEERING_LIFECYCLE_STATES.includes(project.lifecycle.state)) {
    add('lifecycle.state is unknown.');
  }
  if (!isIsoDate(project.createdAt)) add('createdAt must be an ISO date.');
  if (!isIsoDate(project.updatedAt)) add('updatedAt must be an ISO date.');
  if (!isPlainObject(project.metadata)) add('metadata must be an object.');

  return { ok: issues.length === 0, issues };
}

export function assertEngineeringProject(project) {
  const result = validateEngineeringProject(project);
  if (!result.ok) {
    throw new EngineeringContractError('invalid_project', result.issues.join(' '), result.issues);
  }
  return project;
}

/**
 * Read-only mapping of a native Forge project. The returned record contains a
 * deterministic Engineering ID derived from the source system and native ID.
 */
export function mapForgeProject(forgeProject, {
  namespace = 'engineering.pulse',
  environment = { id: 'tgg-forge-local', name: 'TGG Forge local workspace' },
} = {}) {
  if (!isPlainObject(forgeProject)) {
    throw new EngineeringContractError('missing_forge_project', 'A Forge project object is required.');
  }
  const sourceProjectId = requiredString(forgeProject.id, 'forgeProject.id');
  const metadata = {
    brief: optionalString(forgeProject.brief) || '',
    engine: optionalString(forgeProject.engine) || 'tgg-browser',
    assetCount: Array.isArray(forgeProject.assetIds) ? forgeProject.assetIds.length : 0,
    versionCount: Array.isArray(forgeProject.versions) ? forgeProject.versions.length : 0,
    activeVersion: optionalString(forgeProject.activeVersion),
    nativeStatus: optionalString(forgeProject.status) || 'active',
  };
  return createEngineeringProject({
    name: forgeProject.name || 'Untitled Forge Production',
    productNamespace: namespace,
    native: {
      sourceSystem: 'tgg-forge',
      sourceProjectId,
      sourceRevision: forgeProject.activeVersion || null,
    },
    repository: null,
    environment,
    lifecycle: forgeProject.status === 'archived' ? 'archived' : 'active',
    metadata,
    createdAt: forgeProject.createdAt,
    updatedAt: forgeProject.updatedAt,
  });
}

export class EngineeringProjectRegistry {
  constructor(projects = []) {
    this.projects = new Map();
    projects.forEach((project) => this.register(project));
  }

  register(project) {
    assertEngineeringProject(project);
    const existing = this.projects.get(project.id);
    if (existing) {
      const sameNative = existing.native.sourceSystem === project.native.sourceSystem
        && existing.native.sourceProjectId === project.native.sourceProjectId;
      if (!sameNative) {
        throw new EngineeringContractError(
          'project_id_conflict',
          `Project ${project.id} is already mapped to a different native source.`,
        );
      }
    }
    const stored = clonePlain(project);
    this.projects.set(stored.id, stored);
    return clonePlain(stored);
  }

  get(id) {
    const project = this.projects.get(id);
    return project ? clonePlain(project) : null;
  }

  has(id) {
    return this.projects.has(id);
  }

  list() {
    return [...this.projects.values()].map((project) => clonePlain(project));
  }

  toJSON() {
    return { projects: this.list() };
  }
}
