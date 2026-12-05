/**
 * Durable local ProjectForge workspace.
 *
 * One JSON document holds projects, files with their version history and the
 * generation receipts. A mutation is rolled back in memory when the storage
 * write fails, so a reload never sees an unpersisted version.
 */
import {
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  toIso,
} from '../engineering/contracts.js';
import {
  PROJECTFORGE_FILE_FORMAT,
  PROJECTFORGE_RECORD_VERSION,
  PROJECTFORGE_STORAGE_KEY,
  PROJECTFORGE_WORKSPACE_FORMAT,
  PROJECTFORGE_WORKSPACE_VERSION,
  assertContent,
  assertReceipt,
  createProjectRecord,
  languageOf,
  normalizePath,
  sameProjectContent,
} from './contracts.js';
import { refersTo, relativeImports, validateSource } from './validate.js';

function emptyState() {
  return {
    format: PROJECTFORGE_WORKSPACE_FORMAT,
    version: PROJECTFORGE_WORKSPACE_VERSION,
    revision: 0,
    updatedAt: null,
    projects: [],
    files: [],
    receipts: [],
  };
}

function fileRecord({ projectId, path, at }) {
  return {
    format: PROJECTFORGE_FILE_FORMAT,
    version: PROJECTFORGE_RECORD_VERSION,
    id: `${projectId}:${path}`,
    projectId,
    path,
    versions: [],
    createdAt: at,
    updatedAt: at,
  };
}

function currentVersion(file) {
  return file.versions.length ? file.versions[file.versions.length - 1] : null;
}

export class ProjectForgeStore {
  constructor({
    storage = null,
    key = PROJECTFORGE_STORAGE_KEY,
    now = Date.now,
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.now = now;
    this.state = emptyState();
    this.loadError = null;
    this.load();
  }

  load() {
    this.state = emptyState();
    this.loadError = null;
    if (!this.storage) {
      this.loadError = { code: 'projectforge_storage_unavailable', message: 'ProjectForge storage is unavailable.' };
      return this.state;
    }
    let raw;
    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      this.loadError = { code: 'projectforge_storage_unavailable', message: error.message };
      return this.state;
    }
    if (!raw) return this.state;
    try {
      const document = JSON.parse(raw);
      if (document?.format !== PROJECTFORGE_WORKSPACE_FORMAT) {
        throw new EngineeringContractError('invalid_projectforge_workspace', 'Stored ProjectForge workspace has an unknown format.');
      }
      if (Number(document.version) > PROJECTFORGE_WORKSPACE_VERSION) {
        throw new EngineeringContractError(
          'unsupported_projectforge_workspace',
          `Stored ProjectForge version ${document.version} is newer than ${PROJECTFORGE_WORKSPACE_VERSION}.`,
        );
      }
      for (const field of ['projects', 'files', 'receipts']) {
        if (!Array.isArray(document[field])) {
          throw new EngineeringContractError('invalid_projectforge_workspace', `Stored ProjectForge workspace has no ${field} array.`);
        }
      }
      document.projects.forEach((project) => {
        if (!isPlainObject(project) || project.format !== 'tgg-projectforge-project') {
          throw new EngineeringContractError('invalid_projectforge_workspace', 'A stored project record is malformed.');
        }
      });
      document.files.forEach((file) => {
        if (!isPlainObject(file) || file.format !== PROJECTFORGE_FILE_FORMAT || !Array.isArray(file.versions)) {
          throw new EngineeringContractError('invalid_projectforge_workspace', 'A stored file record is malformed.');
        }
      });
      document.receipts.forEach((receipt) => assertReceipt(receipt));
      this.state = {
        format: PROJECTFORGE_WORKSPACE_FORMAT,
        version: PROJECTFORGE_WORKSPACE_VERSION,
        revision: Number.isInteger(document.revision) ? document.revision : 0,
        updatedAt: document.updatedAt ?? null,
        projects: clonePlain(document.projects),
        files: clonePlain(document.files),
        receipts: clonePlain(document.receipts),
      };
    } catch (error) {
      this.loadError = {
        code: error.code || 'invalid_projectforge_workspace',
        message: error.message,
      };
      this.state = emptyState();
    }
    return this.state;
  }

  assertUsable() {
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
  }

  persist() {
    if (!this.storage) {
      throw new EngineeringContractError('projectforge_storage_unavailable', 'ProjectForge storage is unavailable.');
    }
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const document = {
      format: PROJECTFORGE_WORKSPACE_FORMAT,
      version: PROJECTFORGE_WORKSPACE_VERSION,
      revision: this.state.revision,
      updatedAt: new Date(this.now()).toISOString(),
      projects: this.state.projects,
      files: this.state.files,
      receipts: this.state.receipts,
    };
    try {
      this.storage.setItem(this.key, JSON.stringify(document));
      this.state.updatedAt = document.updatedAt;
    } catch (error) {
      throw new EngineeringContractError('projectforge_storage_failed', error.message);
    }
  }

  transaction(fn) {
    this.assertUsable();
    const before = clonePlain(this.state);
    try {
      const result = fn();
      this.state.revision = before.revision + 1;
      this.state.updatedAt = new Date(this.now()).toISOString();
      this.persist();
      return result;
    } catch (error) {
      this.state = before;
      throw error;
    }
  }

  listProjects() {
    return clonePlain(this.state.projects);
  }

  getProject(projectId) {
    const project = this.state.projects.find((item) => item.id === projectId);
    return project ? clonePlain(project) : null;
  }

  findProjectByGeneration(generationId) {
    if (!generationId) return null;
    const project = this.state.projects.find((item) => item.generationId === generationId);
    return project ? clonePlain(project) : null;
  }

  createProject(input = {}) {
    this.assertUsable();
    const record = createProjectRecord({ ...input, at: input.at || this.now() });
    const existing = this.state.projects.find((item) => item.id === record.id);
    if (existing) {
      if (sameProjectContent(existing, record)) return { project: clonePlain(existing), duplicate: true };
      throw new EngineeringContractError('project_exists', `Project ${record.id} already exists with different details.`);
    }
    this.transaction(() => {
      this.state.projects.push(record);
    });
    return { project: clonePlain(record), duplicate: false };
  }

  listFiles(projectId = null) {
    const files = projectId
      ? this.state.files.filter((file) => file.projectId === projectId)
      : this.state.files;
    return clonePlain(files);
  }

  getFile(projectId, path) {
    const file = this.state.files.find((item) => item.projectId === projectId && item.path === path);
    return file ? clonePlain(file) : null;
  }

  getGeneration(generationId, path = null) {
    const receipt = this.state.receipts.find((item) => (
      item.generationId === generationId && (!path || item.path === path)
    ));
    return receipt ? clonePlain(receipt) : null;
  }

  getReceipt(receiptId) {
    const receipt = this.state.receipts.find((item) => item.id === receiptId);
    return receipt ? clonePlain(receipt) : null;
  }

  /** Generation receipts for one project (or every receipt), oldest first. */
  listReceipts(projectId = null) {
    const receipts = projectId
      ? this.state.receipts.filter((receipt) => receipt.projectId === projectId)
      : this.state.receipts;
    return clonePlain(receipts);
  }

  /** Append a validated version of a file, creating the record on first write. */
  writeFile({ projectId, path, content, receipt, at = null }) {
    this.assertUsable();
    const project = this.state.projects.find((item) => item.id === projectId);
    if (!project) throw new EngineeringContractError('project_not_found', `Project ${projectId} does not exist.`);
    const normalizedPath = normalizePath(path);
    const body = assertContent(content);
    assertReceipt(receipt);
    if (receipt.projectId !== projectId || receipt.path !== normalizedPath) {
      throw new EngineeringContractError('receipt_mismatch', 'The receipt does not describe this project and path.');
    }
    const existingReceipt = this.getGeneration(receipt.generationId, normalizedPath);
    if (existingReceipt) {
      const existingFile = this.getFile(projectId, normalizedPath);
      return { file: existingFile, receipt: existingReceipt, duplicate: true };
    }

    const timestamp = toIso(at || this.now(), 'file.at');
    const file = this.state.files.find((item) => item.projectId === projectId && item.path === normalizedPath);
    const nextVersion = (file?.versions.length || 0) + 1;
    if (receipt.fileVersion !== nextVersion) {
      throw new EngineeringContractError(
        'receipt_version_mismatch',
        `Receipt version ${receipt.fileVersion} does not match the next file version ${nextVersion}.`,
      );
    }
    const entry = {
      version: nextVersion,
      content: body,
      receiptId: receipt.id,
      createdAt: timestamp,
    };
    this.transaction(() => {
      this.state.receipts.push(receipt);
      if (!file) {
        const created = fileRecord({ projectId, path: normalizedPath, at: timestamp });
        created.versions.push(entry);
        created.updatedAt = timestamp;
        this.state.files.push(created);
      } else {
        const index = this.state.files.findIndex((item) => item.projectId === projectId && item.path === normalizedPath);
        this.state.files[index] = {
          ...file,
          versions: [...file.versions, entry],
          updatedAt: timestamp,
        };
      }
    });
    return { file: this.getFile(projectId, normalizedPath), receipt: clonePlain(receipt), duplicate: false };
  }

  revertFile({ projectId, path, toVersion, receipt, at = null }) {
    const file = this.getFile(projectId, path);
    if (!file) throw new EngineeringContractError('file_not_found', `File ${path} does not exist in ${projectId}.`);
    const target = file.versions.find((version) => version.version === Number(toVersion));
    if (!target) {
      throw new EngineeringContractError('version_not_found', `File ${path} has no version ${toVersion}.`);
    }
    return this.writeFile({
      projectId,
      path,
      content: target.content,
      receipt,
      at,
    });
  }

  currentContent(projectId, path) {
    const file = this.getFile(projectId, path);
    return file ? currentVersion(file).content : null;
  }

  /** Direct and transitive files that import the given file. */
  dependentsOf(projectId, path) {
    const files = this.listFiles(projectId);
    const direct = files
      .filter((file) => file.path !== path)
      .filter((file) => relativeImports(file.path, currentVersion(file).content)
        .some((dependency) => refersTo(dependency, path)))
      .map((file) => file.path)
      .sort();

    const impacted = new Set(direct);
    const queue = [...direct];
    while (queue.length) {
      const current = queue.shift();
      for (const file of files) {
        if (file.path === path || impacted.has(file.path)) continue;
        const importsCurrent = relativeImports(file.path, currentVersion(file).content)
          .some((dependency) => refersTo(dependency, current));
        if (importsCurrent) {
          impacted.add(file.path);
          queue.push(file.path);
        }
      }
    }
    return [...impacted].sort();
  }

  validateProject(projectId) {
    const project = this.getProject(projectId);
    if (!project) throw new EngineeringContractError('project_not_found', `Project ${projectId} does not exist.`);
    const files = this.listFiles(projectId).map((file) => {
      const current = currentVersion(file);
      const result = validateSource(file.path, current.content);
      return {
        path: file.path,
        version: current.version,
        language: languageOf(file.path),
        check: result.check,
        ok: result.ok,
        issues: result.issues,
      };
    });
    return {
      projectId,
      ok: files.every((file) => file.ok),
      checked: files.filter((file) => file.check !== 'skipped').length,
      skipped: files.filter((file) => file.check === 'skipped').length,
      files,
    };
  }

  exportProject(projectId) {
    const project = this.getProject(projectId);
    if (!project) throw new EngineeringContractError('project_not_found', `Project ${projectId} does not exist.`);
    // Credential-shaped paths are refused at write time, so there is nothing
    // secret in the store for an export to filter out.
    const files = this.listFiles(projectId).map((file) => {
      const current = currentVersion(file);
      return {
        path: file.path,
        version: current.version,
        content: current.content,
        receiptId: current.receiptId,
      };
    });
    return {
      format: 'tgg-projectforge-export',
      version: 1,
      exportedAt: new Date(this.now()).toISOString(),
      project: clonePlain(project),
      fileCount: files.length,
      files,
    };
  }

  snapshot() {
    return {
      format: PROJECTFORGE_WORKSPACE_FORMAT,
      version: PROJECTFORGE_WORKSPACE_VERSION,
      revision: this.state.revision,
      updatedAt: this.state.updatedAt,
      projectCount: this.state.projects.length,
      fileCount: this.state.files.length,
      generationCount: this.state.receipts.length,
      loadError: this.loadError,
    };
  }
}
