/**
 * Local Phase B Pulse workspace.
 *
 * This service reads the Forge-owned state through a read-only projection,
 * persists Pulse events in the separate Engineering event log and records an
 * import in the hash-chained audit log. It does not write Forge state and does
 * not require a hosted account or external provider.
 */
import {
  EngineeringAdapterRegistry,
  createCreativeUniverseAdapter,
  createForgeAdapter,
  createRepositoryAdapter,
  createTestResultsAdapter,
} from './adapters.js';
import { EngineeringAuditLog } from './audit.js';
import { EngineeringEventLog } from './event.js';
import { EngineeringProjectRegistry } from './project.js';
import {
  bootstrapLocalOwner,
  localOwner,
  authorize,
} from './permissions.js';
import {
  PULSE_SOURCE,
  mapForgeActivity,
  readForgeState,
} from './pulse-ingest.js';

function emptyImport(status = null) {
  return {
    imported: 0,
    duplicates: 0,
    mappedProjects: 0,
    skippedGlobal: 0,
    skippedUnknownProject: 0,
    skippedInvalid: 0,
    status,
  };
}

function localDayKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildTrend(events, { days = 14, now = Date.now() } = {}) {
  const end = new Date(now());
  end.setHours(0, 0, 0, 0);
  const buckets = new Map();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(end);
    date.setDate(end.getDate() - offset);
    buckets.set(localDayKey(date), { key: localDayKey(date), at: date.toISOString(), count: 0 });
  }
  for (const event of events) {
    const key = localDayKey(new Date(event.occurredAt));
    const bucket = buckets.get(key);
    if (bucket) bucket.count += 1;
  }
  return [...buckets.values()];
}

function typeCounts(events) {
  const counts = new Map();
  for (const event of events) {
    counts.set(event.type, (counts.get(event.type) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

function projectStats(projects, events) {
  const stats = new Map(projects.map((project) => [project.id, {
    projectId: project.id,
    count: 0,
    lastAt: null,
    lastType: null,
    warnings: 0,
  }]));
  for (const event of events) {
    const record = stats.get(event.projectId);
    if (!record) continue;
    record.count += 1;
    if (!record.lastAt || Date.parse(event.occurredAt) > Date.parse(record.lastAt)) {
      record.lastAt = event.occurredAt;
      record.lastType = event.type;
    }
    if (event.severity === 'warn' || event.severity === 'error' || event.severity === 'critical') {
      record.warnings += 1;
    }
  }
  return [...stats.values()].sort((a, b) => b.count - a.count || a.projectId.localeCompare(b.projectId));
}

export class EngineeringPulseWorkspace {
  constructor({
    storage = globalThis.localStorage,
    forgeStorage = storage,
    now = Date.now,
  } = {}) {
    this.storage = storage;
    this.forgeStorage = forgeStorage;
    this.now = now;
    this.eventLog = new EngineeringEventLog({ storage, now });
    this.audit = new EngineeringAuditLog({ storage, now });
    this.registry = new EngineeringProjectRegistry();
    this.forgeState = null;
    this.forgeLoad = null;
    this.projection = null;
    this.importResult = emptyImport('not_started');
    this.lastRefresh = null;
    this.auditError = null;

    const self = this;
    this.adapters = new EngineeringAdapterRegistry([
      createForgeAdapter({
        store: { get state() { return self.forgeState; } },
        now,
      }),
      createCreativeUniverseAdapter({ now }),
      createRepositoryAdapter({ now }),
      createTestResultsAdapter({ now }),
    ]);
  }

  get owner() {
    return bootstrapLocalOwner();
  }

  get role() {
    return localOwner().role;
  }

  async refresh() {
    this.forgeLoad = readForgeState(this.forgeStorage);
    this.importResult = emptyImport(this.forgeLoad.ok ? 'reading' : this.forgeLoad.code);
    this.lastRefresh = new Date(this.now()).toISOString();
    this.auditError = null;

    if (!this.forgeLoad.ok) {
      this.forgeState = null;
      this.projection = null;
      this.registry = new EngineeringProjectRegistry();
      return {
        ok: false,
        code: this.forgeLoad.code,
        message: this.forgeLoad.message,
        ...this.importResult,
      };
    }

    this.forgeState = this.forgeLoad.state;
    try {
      this.projection = mapForgeActivity(this.forgeState, { now: this.now });
    } catch (error) {
      this.projection = null;
      this.importResult = { ...this.importResult, status: 'mapping_failed' };
      return {
        ok: false,
        code: error.code || 'mapping_failed',
        message: error.message,
        ...this.importResult,
      };
    }

    this.registry = new EngineeringProjectRegistry(this.projection.projects);
    let imported = 0;
    let duplicates = 0;
    try {
      for (const event of this.projection.events) {
        const result = this.eventLog.ingest(event);
        if (result.duplicate) duplicates += 1;
        else imported += 1;
      }
    } catch (error) {
      this.importResult = {
        ...this.importResult,
        imported,
        duplicates,
        status: 'event_write_failed',
        error: error.message,
      };
      return {
        ok: false,
        code: error.code || 'event_write_failed',
        message: error.message,
        ...this.importResult,
      };
    }

    this.importResult = {
      imported,
      duplicates,
      mappedProjects: this.projection.projects.length,
      skippedGlobal: this.projection.diagnostics.skippedGlobal,
      skippedUnknownProject: this.projection.diagnostics.skippedUnknownProject,
      skippedInvalid: this.projection.diagnostics.skippedInvalid,
      status: imported > 0 ? 'imported' : 'up_to_date',
    };

    if (imported > 0) {
      try {
        await authorize({
          role: this.role,
          action: 'event.ingest',
          actor: this.owner.actor,
          audit: this.audit,
          details: {
            source: PULSE_SOURCE.system,
            imported,
            projectCount: this.projection.projects.length,
          },
        });
        await this.audit.append({
          action: 'pulse.forge_import',
          actor: this.owner.actor,
          outcome: 'success',
          details: {
            source: PULSE_SOURCE.system,
            imported,
            duplicates,
            projectCount: this.projection.projects.length,
          },
        });
      } catch (error) {
        this.auditError = error.message;
      }
    }

    return {
      ok: true,
      code: null,
      ...this.importResult,
      auditError: this.auditError,
    };
  }

  snapshot({ projectId = null, type = null, severity = null, days = 14 } = {}) {
    const allEvents = this.eventLog.query({ order: 'asc' });
    const since = new Date(this.now());
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (Math.max(1, Number(days)) - 1));
    const events = this.eventLog.query({
      projectId,
      type,
      severity,
      since: since.toISOString(),
      order: 'desc',
    });
    return {
      source: PULSE_SOURCE,
      projects: this.registry.list(),
      events,
      allEventCount: allEvents.length,
      projectStats: projectStats(this.registry.list(), allEvents),
      trend: buildTrend(allEvents, { days: Number(days) || 14, now: this.now }),
      typeCounts: typeCounts(allEvents),
      severityCounts: allEvents.reduce((counts, event) => {
        counts[event.severity] = (counts[event.severity] || 0) + 1;
        return counts;
      }, {}),
      lastEventAt: allEvents.length ? allEvents[allEvents.length - 1].occurredAt : null,
      lastRefresh: this.lastRefresh,
      forgeLoad: this.forgeLoad,
      importResult: this.importResult,
      auditCount: this.audit.list().length,
      auditHead: this.audit.last()?.hash || null,
      diagnostics: this.projection?.diagnostics || null,
      storageError: this.eventLog.loadError || this.audit.loadError,
      owner: this.owner,
      role: this.role,
    };
  }

  getEvent(eventId) {
    return this.eventLog.get(eventId);
  }

  async adapterHealth() {
    return this.adapters.health();
  }

  async verifyAudit() {
    return this.audit.verify();
  }

  auditRecords(limit = 12) {
    return this.audit.list({ limit });
  }

  exportEvents() {
    return this.eventLog.export();
  }

  exportAudit() {
    return this.audit.export();
  }

  async exportSnapshot() {
    return JSON.stringify({
      exportedAt: new Date(this.now()).toISOString(),
      source: this.snapshot(),
      adapters: await this.adapterHealth(),
    }, null, 2);
  }
}

export function pulseTypeLabel(type) {
  const labels = {
    'pulse.project.created': 'Project created',
    'pulse.project.updated': 'Project updated',
    'pulse.project.archived': 'Project archived',
    'pulse.gameplay.staged': 'Scenario staged',
    'pulse.gameplay.committed': 'Scenario committed',
    'pulse.gameplay.rolled_back': 'Scenario rolled back',
    'pulse.playtest.recorded': 'Playtest recorded',
    'pulse.asset.saved': 'Asset saved',
    'pulse.asset.updated': 'Asset updated',
    'pulse.asset.deleted': 'Asset deleted',
    'pulse.asset.missing': 'Asset bytes missing',
    'pulse.asset.recovered': 'Asset recovered',
    'pulse.job.queued': 'Job queued',
    'pulse.job.started': 'Job started',
    'pulse.job.succeeded': 'Job succeeded',
    'pulse.job.failed': 'Job failed',
    'pulse.job.cancelled': 'Job cancelled',
    'pulse.job.retried': 'Job retried',
    'pulse.job.refunded': 'Job refunded',
    'pulse.workspace.recorded': 'Workspace activity',
    'pulse.activity.recorded': 'Activity recorded',
  };
  return labels[type] || String(type || 'Activity').replace(/^pulse\./, '').replace(/[._]/g, ' ');
}

export function pulseErrorLabel(code) {
  return {
    no_forge_workspace: 'No local Forge workspace found',
    invalid_forge_workspace: 'Forge workspace shape is unsupported',
    invalid_forge_json: 'Forge workspace could not be parsed',
    storage_unavailable: 'Browser storage is unavailable',
    event_write_failed: 'Pulse event storage failed',
    mapping_failed: 'Forge activity could not be mapped',
  }[code] || 'Pulse could not read the local source';
}
