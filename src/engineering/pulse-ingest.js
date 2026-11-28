/**
 * Read-only projection of the local Forge workspace into Pulse activity.
 *
 * The Forge store remains the source of truth. This module reads its saved
 * state, maps projects through the shared Engineering contract and turns the
 * existing Forge audit entries into Pulse events. It never writes Forge data
 * and it never invents an activity that is not present in the source state.
 */
import { FORGE_STORAGE_KEY } from '../forge/catalog.js';
import {
  EngineeringContractError,
  isPlainObject,
  optionalString,
} from './contracts.js';
import { createEngineeringEvent } from './event.js';
import { mapForgeProject } from './project.js';

export const PULSE_SOURCE = Object.freeze({
  system: 'tgg-forge',
  product: 'engineering.pulse',
  version: '0.2.0',
});

export const PULSE_EVENT_TYPES = Object.freeze({
  projectCreated: 'pulse.project.created',
  projectUpdated: 'pulse.project.updated',
  projectArchived: 'pulse.project.archived',
  gameplayStaged: 'pulse.gameplay.staged',
  gameplayCommitted: 'pulse.gameplay.committed',
  gameplayRolledBack: 'pulse.gameplay.rolled_back',
  playtestRecorded: 'pulse.playtest.recorded',
  assetSaved: 'pulse.asset.saved',
  assetUpdated: 'pulse.asset.updated',
  assetDeleted: 'pulse.asset.deleted',
  assetMissing: 'pulse.asset.missing',
  assetRecovered: 'pulse.asset.recovered',
  jobQueued: 'pulse.job.queued',
  jobStarted: 'pulse.job.started',
  jobSucceeded: 'pulse.job.succeeded',
  jobFailed: 'pulse.job.failed',
  jobCancelled: 'pulse.job.cancelled',
  jobRetried: 'pulse.job.retried',
  jobRefunded: 'pulse.job.refunded',
  workspaceRecorded: 'pulse.workspace.recorded',
  activityRecorded: 'pulse.activity.recorded',
});

const ACTION_TYPES = Object.freeze({
  'project.created': PULSE_EVENT_TYPES.projectCreated,
  'project.updated': PULSE_EVENT_TYPES.projectUpdated,
  'project.archived': PULSE_EVENT_TYPES.projectArchived,
  'gameplay.staged': PULSE_EVENT_TYPES.gameplayStaged,
  'gameplay.committed': PULSE_EVENT_TYPES.gameplayCommitted,
  'gameplay.rolled_back': PULSE_EVENT_TYPES.gameplayRolledBack,
  'gameplay.playtest': PULSE_EVENT_TYPES.playtestRecorded,
  'asset.saved': PULSE_EVENT_TYPES.assetSaved,
  'asset.updated': PULSE_EVENT_TYPES.assetUpdated,
  'asset.deleted': PULSE_EVENT_TYPES.assetDeleted,
  'asset.missing_bytes': PULSE_EVENT_TYPES.assetMissing,
  'asset.recovered': PULSE_EVENT_TYPES.assetRecovered,
  'job.queued': PULSE_EVENT_TYPES.jobQueued,
  'job.started': PULSE_EVENT_TYPES.jobStarted,
  'job.succeeded': PULSE_EVENT_TYPES.jobSucceeded,
  'job.failed': PULSE_EVENT_TYPES.jobFailed,
  'job.cancelled': PULSE_EVENT_TYPES.jobCancelled,
  'job.retried': PULSE_EVENT_TYPES.jobRetried,
  'job.refunded': PULSE_EVENT_TYPES.jobRefunded,
});

const PREFIX_TYPES = Object.freeze({
  project: PULSE_EVENT_TYPES.projectUpdated,
  gameplay: PULSE_EVENT_TYPES.activityRecorded,
  asset: PULSE_EVENT_TYPES.activityRecorded,
  job: PULSE_EVENT_TYPES.activityRecorded,
  billing: PULSE_EVENT_TYPES.workspaceRecorded,
  account: PULSE_EVENT_TYPES.workspaceRecorded,
  admin: PULSE_EVENT_TYPES.workspaceRecorded,
});

function typeForAction(action) {
  if (ACTION_TYPES[action]) return ACTION_TYPES[action];
  const prefix = String(action || '').split('.')[0];
  return PREFIX_TYPES[prefix] || PULSE_EVENT_TYPES.activityRecorded;
}

function severityForAction(action) {
  return /failed|missing|cancelled|rolled_back/.test(String(action)) ? 'warn' : 'info';
}

function timestamp(value, field) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new EngineeringContractError('invalid_forge_timestamp', `${field} is not a valid date.`);
  }
  return date.toISOString();
}

function indexById(items) {
  return new Map((Array.isArray(items) ? items : []).filter((item) => item?.id).map((item) => [item.id, item]));
}

function nativeProjectIdForAudit(entry, indexes) {
  const meta = isPlainObject(entry.meta) ? entry.meta : {};
  if (optionalString(meta.projectId)) return meta.projectId;
  if (optionalString(meta.assetId)) return indexes.assets.get(meta.assetId)?.projectId || null;
  if (optionalString(meta.jobId)) return indexes.jobs.get(meta.jobId)?.projectId || null;
  if (optionalString(meta.playtestId)) return indexes.playtests.get(meta.playtestId)?.projectId || null;
  if (optionalString(meta.versionId)) return indexes.versions.get(meta.versionId) || null;
  return null;
}

function auditReferences(entry, nativeProjectId) {
  const meta = isPlainObject(entry.meta) ? entry.meta : {};
  return {
    sourceEventId: entry.id,
    projectId: nativeProjectId,
    assetId: optionalString(meta.assetId),
    jobId: optionalString(meta.jobId),
    playtestId: optionalString(meta.playtestId),
    versionId: optionalString(meta.versionId),
  };
}

/**
 * Read the local Forge state without constructing a ForgeStore. This is a read
 * of the same localStorage document the Forge application owns.
 */
export function readForgeState(storage) {
  if (!storage?.getItem) {
    return {
      ok: false,
      code: 'storage_unavailable',
      message: 'Browser localStorage is unavailable. Pulse cannot read the local Forge workspace.',
    };
  }
  let raw;
  try {
    raw = storage.getItem(FORGE_STORAGE_KEY);
  } catch (error) {
    return { ok: false, code: 'storage_unavailable', message: error.message };
  }
  if (!raw) {
    return {
      ok: false,
      code: 'no_forge_workspace',
      message: 'No local Forge workspace was found. Open TGG 3D Forge to create real project activity first.',
    };
  }
  try {
    const state = JSON.parse(raw);
    if (!isPlainObject(state) || state.version !== 1 || !Array.isArray(state.ledger)) {
      return {
        ok: false,
        code: 'invalid_forge_workspace',
        message: 'The local Forge workspace does not match the supported storage shape. It was not changed.',
      };
    }
    return { ok: true, state };
  } catch (error) {
    return {
      ok: false,
      code: 'invalid_forge_json',
      message: `The local Forge workspace could not be parsed and was not changed: ${error.message}`,
    };
  }
}

/**
 * Convert saved Forge projects and audit entries into Engineering Pulse events.
 * Only project-scoped audit entries become events; global account/billing rows
 * are counted as skipped instead of being attached to an arbitrary project.
 */
export function mapForgeActivity(forgeState, { now = Date.now } = {}) {
  if (!isPlainObject(forgeState)) {
    throw new EngineeringContractError('invalid_forge_state', 'A Forge state object is required.');
  }
  const sourceProjects = Array.isArray(forgeState.projects) ? forgeState.projects : [];
  const sourceAudit = Array.isArray(forgeState.audit) ? forgeState.audit : [];
  const indexes = {
    assets: indexById(forgeState.assets),
    jobs: indexById(forgeState.jobs),
    playtests: indexById(forgeState.playtests),
    versions: new Map(),
  };
  for (const project of sourceProjects) {
    for (const version of project?.versions || []) {
      if (version?.id) indexes.versions.set(version.id, project.id);
    }
  }

  const projects = [];
  const projectsById = new Map();
  const diagnostics = {
    sourceProjects: sourceProjects.length,
    mappedProjects: 0,
    auditEntries: sourceAudit.length,
    projectScopedAudit: 0,
    skippedGlobal: 0,
    skippedUnknownProject: 0,
    skippedInvalid: 0,
  };

  for (const native of sourceProjects) {
    try {
      const project = mapForgeProject(native);
      projects.push(project);
      projectsById.set(native.id, project);
      diagnostics.mappedProjects += 1;
    } catch {
      diagnostics.skippedInvalid += 1;
    }
  }

  const actor = {
    kind: 'human',
    id: optionalString(forgeState.user?.id) || 'local-owner',
    name: optionalString(forgeState.user?.name) || 'Local owner',
  };
  const recordedAt = new Date(now()).toISOString();
  const events = [];

  for (const entry of sourceAudit) {
    if (!isPlainObject(entry) || !optionalString(entry.id) || !entry.at || !optionalString(entry.action)) {
      diagnostics.skippedInvalid += 1;
      continue;
    }
    const nativeProjectId = nativeProjectIdForAudit(entry, indexes);
    if (!nativeProjectId) {
      diagnostics.skippedGlobal += 1;
      continue;
    }
    const project = projectsById.get(nativeProjectId);
    if (!project) {
      diagnostics.skippedUnknownProject += 1;
      continue;
    }
    diagnostics.projectScopedAudit += 1;
    try {
      const occurredAt = timestamp(entry.at, 'Forge audit timestamp');
      const event = createEngineeringEvent({
        id: `pulse-forge-audit-${entry.id}`,
        type: typeForAction(entry.action),
        occurredAt,
        recordedAt,
        projectId: project.id,
        actor,
        source: PULSE_SOURCE,
        severity: severityForAction(entry.action),
        correlationId: project.id,
        payload: {
          action: entry.action,
          detail: optionalString(entry.detail) || '',
          native: auditReferences(entry, nativeProjectId),
          projectName: project.name,
        },
        provenance: {
          adapter: 'tgg-forge-audit',
          sourceEventId: entry.id,
          ingestedAt: recordedAt,
          transport: 'local-storage',
        },
      });
      events.push(event);
    } catch {
      diagnostics.skippedInvalid += 1;
    }
  }

  events.sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id));
  const projectIdsWithEvents = new Set(events.map((event) => event.projectId));
  diagnostics.projectsWithoutEvents = projects.filter((project) => !projectIdsWithEvents.has(project.id)).length;

  return {
    projects,
    events,
    diagnostics,
    source: {
      key: FORGE_STORAGE_KEY,
      system: PULSE_SOURCE.system,
      readAt: recordedAt,
    },
  };
}
