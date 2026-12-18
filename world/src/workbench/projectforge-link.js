/**
 * Workbench → ProjectForge link.
 *
 * Answers three questions the Workbench could previously only guess at: does a
 * referenced project exist, what files and receipts does it hold, and does it
 * still validate.
 *
 * Every read goes through ProjectForgeStore's public methods (`listProjects`,
 * `getProject`, `listFiles`, `listReceipts`, `validateProject`); nothing here
 * touches the store's internal document. It is read-only: no generation,
 * rebuild, revert or write, and a resolved link is not evidence that anything
 * ran. A Workbench build or test claim still needs a real runtime, which this
 * slice does not have.
 */
import { PROJECTFORGE_STORAGE_KEY } from '../projectforge/contracts.js';
import { ProjectForgeStore } from '../projectforge/store.js';

export const PROJECTFORGE_LINK_SOURCE = Object.freeze({
  product: 'ProjectForge',
  storageKey: PROJECTFORGE_STORAGE_KEY,
  access: 'read-only',
  execution: 'none',
});

export const PROJECTFORGE_LINK_NOTE = 'Read from the local ProjectForge store in this browser. '
  + 'No remote service, no generation and no build is involved.';

/** Newest first, so the latest generation is the one a reader sees. */
function newestFirst(records) {
  return [...records].sort((left, right) => (
    String(right.createdAt || '').localeCompare(String(left.createdAt || ''))
  ));
}

function summaryOf(store, project) {
  const files = store.listFiles(project.id);
  const receipts = newestFirst(store.listReceipts(project.id));
  const latest = receipts[0] || null;
  return {
    id: project.id,
    name: project.name,
    summary: project.summary,
    template: project.template,
    status: project.status,
    updatedAt: project.updatedAt,
    fileCount: files.length,
    receiptCount: receipts.length,
    lastGenerationMode: latest?.generationMode ?? null,
    lastReceiptAt: latest?.createdAt ?? null,
    lastValidationOk: latest ? Boolean(latest.validation?.ok) : null,
  };
}

/**
 * Every project ProjectForge holds, most recently updated first. `available` is
 * false when the document cannot be read; the reason is carried, never hidden.
 */
export function projectForgeCatalog({ storage = null, now = Date.now } = {}) {
  const store = new ProjectForgeStore({ storage, now });
  if (store.loadError) {
    return {
      available: false,
      note: PROJECTFORGE_LINK_NOTE,
      source: PROJECTFORGE_LINK_SOURCE,
      loadError: { ...store.loadError },
      projects: [],
    };
  }
  const projects = store.listProjects()
    .map((project) => summaryOf(store, project))
    .sort((left, right) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')));
  return {
    available: true,
    note: PROJECTFORGE_LINK_NOTE,
    source: PROJECTFORGE_LINK_SOURCE,
    loadError: null,
    projects,
  };
}

/**
 * Files, receipts and current structural validation for one project. A missing
 * project returns `project: null` rather than throwing, so the caller can show
 * a broken link instead of failing to render the board.
 */
export function projectForgeEvidence({ storage = null, now = Date.now, projectId = null } = {}) {
  const store = new ProjectForgeStore({ storage, now });
  const empty = {
    available: !store.loadError,
    loadError: store.loadError ? { ...store.loadError } : null,
    project: null,
    receiptCount: 0,
    receipts: [],
    files: [],
    validation: null,
    source: PROJECTFORGE_LINK_SOURCE,
  };
  if (store.loadError || !projectId) return empty;

  const project = store.getProject(projectId);
  if (!project) return empty;

  const receipts = newestFirst(store.listReceipts(project.id));
  const byId = new Map(receipts.map((receipt) => [receipt.id, receipt]));
  const files = store.listFiles(project.id).map((file) => {
    const current = file.versions[file.versions.length - 1] || null;
    const receipt = current ? byId.get(current.receiptId) || null : null;
    return {
      path: file.path,
      version: current ? current.version : 0,
      versions: file.versions.length,
      contentHash: receipt ? receipt.contentHash : null,
      generationMode: receipt ? receipt.generationMode : null,
      validationOk: receipt ? Boolean(receipt.validation?.ok) : null,
    };
  });

  let validation = null;
  try {
    validation = store.validateProject(project.id);
  } catch (error) {
    validation = { ok: false, projectId: project.id, error: error.message, files: [] };
  }

  return {
    ...empty,
    project,
    receiptCount: receipts.length,
    receipts: receipts.slice(0, 20).map((receipt) => ({
      id: receipt.id,
      path: receipt.path,
      fileVersion: receipt.fileVersion,
      generationMode: receipt.generationMode,
      contentHash: receipt.contentHash,
      validationOk: Boolean(receipt.validation?.ok),
      issueCount: Array.isArray(receipt.validation?.issues) ? receipt.validation.issues.length : 0,
      createdAt: receipt.createdAt,
    })),
    files,
    validation,
  };
}

/** The ProjectForge project a reference resolves to, or null. */
export function resolveProjectForgeProject(catalog, projectId) {
  if (!projectId || !catalog?.available) return null;
  return catalog.projects.find((project) => project.id === projectId) || null;
}
