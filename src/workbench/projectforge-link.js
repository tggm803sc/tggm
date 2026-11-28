/**
 * Workbench → ProjectForge link.
 *
 * This module reads ProjectForge's own durable store to answer three questions
 * the Workbench could previously only guess at: does a referenced project
 * exist, what files and receipts does it hold, and does it still validate.
 *
 * It is read-only. Nothing here generates, rebuilds, reverts or writes
 * ProjectForge state, and a resolved link is not evidence that anything ran:
 * generation, selective rebuild and revert stay ProjectForge's own audited
 * actions in its Console. A Workbench build or test claim still needs a real
 * runtime, which this slice does not have.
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

function openStore({ storage = null, now = Date.now } = {}) {
  return new ProjectForgeStore({ storage, now });
}

/** Receipts for one project, newest first. */
function receiptsFor(store, projectId) {
  const receipts = Array.isArray(store.state?.receipts) ? store.state.receipts : [];
  return receipts
    .filter((receipt) => receipt.projectId === projectId)
    .slice()
    .sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
}

function projectSummary(store, project) {
  const files = store.listFiles(project.id);
  const receipts = receiptsFor(store, project.id);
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
    lastGenerationMode: latest ? latest.generationMode : null,
    lastReceiptAt: latest ? latest.createdAt : null,
    lastValidationOk: latest ? Boolean(latest.validation?.ok) : null,
  };
}

/**
 * Every project ProjectForge holds, newest first. `available` is false when the
 * ProjectForge document cannot be read; the reason is carried, never hidden.
 */
export function projectForgeCatalog({ storage = null, now = Date.now } = {}) {
  const store = openStore({ storage, now });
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
    .map((project) => projectSummary(store, project))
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
 * files, receipts and current structural validation for one project. A missing
 * project returns `project: null` rather than throwing, so the caller can show
 * a broken link instead of failing to render the board.
 */
export function projectForgeEvidence({ storage = null, now = Date.now, projectId = null } = {}) {
  const store = openStore({ storage, now });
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

  const receipts = receiptsFor(store, project.id);
  const byId = new Map(receipts.map((receipt) => [receipt.id, receipt]));
  const files = store.listFiles(project.id).map((file) => {
    const current = file.versions[file.versions.length - 1];
    const receipt = byId.get(current.receiptId) || null;
    return {
      path: file.path,
      version: current.version,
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
    available: true,
    loadError: null,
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
    source: PROJECTFORGE_LINK_SOURCE,
  };
}

/** The ProjectForge project a reference resolves to, or null. */
export function resolveProjectForgeProject(catalog, projectId) {
  if (!projectId || !catalog?.available) return null;
  return catalog.projects.find((project) => project.id === projectId) || null;
}
