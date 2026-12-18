/**
 * TGG Flow local runtime services.
 *
 * Local mode is deliberately single-writer: workflow history and runtime state
 * live in one storage document and each mutating operation is committed once.
 * This is not a distributed lock or a multi-process transactional claim.
 */
import { FlowActivityError, normalizeFlowActor } from './contracts.js';
import { FlowStore } from './history.js';
import { FlowSecurity, shouldAuditFlowDecision } from './security.js';
import { FlowObserver } from './observability.js';
import { replayWorkflow } from './replay.js';
import { PermissionError } from '../permissions.js';
import {
  EngineeringContractError,
  clonePlain,
  isIsoDate,
  isPlainObject,
  makeId,
  requiredString,
  toIso,
} from '../contracts.js';

export const FLOW_RUNTIME_FORMAT = 'tgg-engineering-flow-runtime';
export const FLOW_RUNTIME_VERSION = 1;
export const FLOW_TIMER_KINDS = Object.freeze(['sleep', 'deadline', 'recurring']);
export const FLOW_SAGA_STATES = Object.freeze(['running', 'compensating', 'compensated', 'partial']);
export const FLOW_AUDIT_FORMAT = 'tgg-engineering-flow-audit';
export const FLOW_AUDIT_VERSION = 1;

function emptyAuditOutbox() {
  return { format: FLOW_AUDIT_FORMAT, version: FLOW_AUDIT_VERSION, entries: [] };
}

function emptyRuntime() {
  return {
    format: FLOW_RUNTIME_FORMAT,
    version: FLOW_RUNTIME_VERSION,
    workers: {},
    queues: {},
    tasks: {},
    leases: {},
    timers: {},
    signals: {},
    approvals: {},
    children: {},
    sagas: {},
    audit: emptyAuditOutbox(),
    events: [],
  };
}

function normalizeQueueName(value) {
  return requiredString(value || 'default', 'queue');
}

function isActiveLease(lease) {
  return lease?.status === 'active';
}

function normalizeRuntimeError(message, code = 'invalid_flow_runtime') {
  return { code, message };
}

export class FlowRuntime {
  constructor({
    storage = null,
    store = null,
    engine = null,
    now = Date.now,
    security = null,
    audit = null,
    observers = [],
    autoFlush = true,
    flushRetryDelayMs = 25,
    maxAuditFlushAttempts = 5,
    leaseMs = 5000,
    heartbeatTimeoutMs = 30000,
    maxEvents = 1000,
    maxAuditEntries = 2000,
  } = {}) {
    this.store = store || new FlowStore({ storage, now });
    this.engine = engine;
    this.now = now;
    this.leaseMs = leaseMs;
    this.heartbeatTimeoutMs = heartbeatTimeoutMs;
    this.maxEvents = maxEvents;
    this.maxAuditEntries = maxAuditEntries;
    this.audit = audit;
    this.auditError = null;
    this.autoFlush = Boolean(autoFlush);
    this.flushDelayMs = 0;
    this.flushRetryDelayMs = Math.max(1, Number(flushRetryDelayMs) || 1);
    this.maxAuditFlushAttempts = Math.max(1, Number(maxAuditFlushAttempts) || 1);
    this.flushPromise = null;
    this.flushTimer = null;
    this.flushRetryTimer = null;
    this.flushScheduled = false;
    this.flushRequested = false;
    this.auditFlushFailures = 0;
    this.auditFlushStalled = false;
    this.auditShutdown = false;
    this.security = security || new FlowSecurity({ audit });
    this.observer = new FlowObserver({ now, limit: maxEvents, sinks: observers });
    this.runtimeError = null;
    if (this.store.loadError) {
      this.runtimeError = normalizeRuntimeError(this.store.loadError.message, this.store.loadError.code);
    } else {
      if (!this.store.runtime) this.store.runtime = emptyRuntime();
      this.validateRuntime();
      if (!this.runtimeError && !this.store.runtime.audit) this.store.runtime.audit = emptyAuditOutbox();
      // A restart resumes delivery for decisions that were never flushed.
      if (!this.runtimeError && this.autoFlush && this.hasAuditSink() && this.pendingAuditCount() > 0) {
        this.scheduleAuditFlush();
      }
    }
  }

  validateRuntime() {
    const runtime = this.store.runtime;
    if (!isPlainObject(runtime)) {
      this.runtimeError = normalizeRuntimeError('Flow runtime must be an object.');
      return false;
    }
    if (runtime.format !== FLOW_RUNTIME_FORMAT) {
      this.runtimeError = normalizeRuntimeError('Stored Flow runtime has an unknown format.');
      return false;
    }
    if (Number(runtime.version) > FLOW_RUNTIME_VERSION) {
      this.runtimeError = normalizeRuntimeError(
        `Stored Flow runtime version ${runtime.version} is newer than ${FLOW_RUNTIME_VERSION}.`,
        'unsupported_flow_runtime',
      );
      return false;
    }
    for (const key of ['workers', 'queues', 'tasks', 'leases', 'timers', 'signals', 'approvals', 'children', 'sagas']) {
      if (!isPlainObject(runtime[key])) {
        this.runtimeError = normalizeRuntimeError(`Stored Flow runtime.${key} must be an object.`);
        return false;
      }
    }
    if (!Array.isArray(runtime.events)) {
      this.runtimeError = normalizeRuntimeError('Stored Flow runtime.events must be an array.');
      return false;
    }
    for (const [id, queue] of Object.entries(runtime.queues)) {
      if (!isPlainObject(queue) || !Array.isArray(queue.taskIds)) {
        this.runtimeError = normalizeRuntimeError(`Stored Flow queue ${id} is invalid.`);
        return false;
      }
    }
    for (const [id, task] of Object.entries(runtime.tasks)) {
      if (!isPlainObject(task) || task.id !== id || typeof task.status !== 'string') {
        this.runtimeError = normalizeRuntimeError(`Stored Flow task ${id} is invalid.`);
        return false;
      }
    }
    for (const [id, timer] of Object.entries(runtime.timers)) {
      if (!isPlainObject(timer) || timer.id !== id || !FLOW_TIMER_KINDS.includes(timer.kind)) {
        this.runtimeError = normalizeRuntimeError(`Stored Flow timer ${id} is invalid.`);
        return false;
      }
      if (timer.status === 'scheduled' && !isIsoDate(timer.fireAt)) {
        this.runtimeError = normalizeRuntimeError(`Stored Flow timer ${id} has an invalid deadline.`);
        return false;
      }
    }
    for (const [id, worker] of Object.entries(runtime.workers)) {
      if (!isPlainObject(worker) || worker.id !== id || !Array.isArray(worker.queues)) {
        this.runtimeError = normalizeRuntimeError(`Stored Flow worker ${id} is invalid.`);
        return false;
      }
    }
    if (runtime.audit != null) {
      if (!isPlainObject(runtime.audit) || !Array.isArray(runtime.audit.entries)) {
        this.runtimeError = normalizeRuntimeError('Stored Flow runtime.audit must be an object with an entries array.');
        return false;
      }
      for (const entry of runtime.audit.entries) {
        if (!isPlainObject(entry)
          || typeof entry.id !== 'string'
          || typeof entry.action !== 'string'
          || typeof entry.outcome !== 'string') {
          this.runtimeError = normalizeRuntimeError('Stored Flow audit entry is invalid.');
          return false;
        }
      }
    }
    return true;
  }

  assertUsable() {
    if (this.runtimeError) throw new EngineeringContractError(this.runtimeError.code, this.runtimeError.message);
  }

  transaction(fn) {
    this.assertUsable();
    const result = this.store.transaction(fn);
    this.scheduleAuditFlush();
    return result;
  }

  save() {
    this.assertUsable();
    this.store.persist();
  }

  emit(type, data = {}) {
    const event = this.observer.emit(type, data);
    this.store.runtime.events.push({ ...event });
    if (this.store.runtime.events.length > this.maxEvents) {
      this.store.runtime.events.splice(0, this.store.runtime.events.length - this.maxEvents);
    }
    return event;
  }

  append(workflowId, type, data = {}) {
    if (!workflowId || !this.store.has(workflowId)) return null;
    try {
      return this.store.append(workflowId, type, data, { persist: false });
    } catch (error) {
      if (error.code === 'workflow_terminal') return null;
      throw error;
    }
  }

  require(action, { role = 'viewer', scopes = [], actor = null, projectId = null } = {}) {
    const decision = this.security.decide({ action, role, scopes, actor });
    this.emit(decision.allowed ? 'security.allowed' : 'security.denied', {
      action: action || null,
      role: role || null,
      reason: decision.reason,
      actorId: actor?.id || null,
      projectId,
    });
    if (shouldAuditFlowDecision({ action, allowed: decision.allowed })) {
      this.recordAudit(decision.allowed ? 'flow.permission.allowed' : 'flow.permission.denied', {
        outcome: decision.allowed ? 'success' : 'denied',
        actor,
        projectId,
        details: {
          requestedAction: action || null,
          role: role || null,
          scopes: [...scopes],
          reason: decision.reason,
        },
      });
    }
    if (!decision.allowed) {
      // The denied call throws, so its own transaction rolls back. The denial is
      // the only state this call changed, so it is persisted on its own.
      this.persistAudit();
      throw new PermissionError({
        role: decision.role,
        action: decision.action || 'unknown action',
        reason: decision.reason,
      });
    }
    return decision;
  }

  // ---------------------------------------------------------------------
  // Engineering audit trail
  // ---------------------------------------------------------------------

  /**
   * Queue an authorization or administrative decision for the Engineering
   * audit log. The entry is written with the Flow document, so a decision and
   * its audit intent commit or roll back together.
   */
  recordAudit(action, { outcome = 'success', actor = null, projectId = null, details = {} } = {}) {
    this.assertUsable();
    const outbox = this.store.runtime.audit || (this.store.runtime.audit = emptyAuditOutbox());
    const entry = {
      id: makeId('flow-audit'),
      at: this.timestamp(),
      action: requiredString(action, 'audit.action'),
      outcome,
      actor: actor ? normalizeFlowActor(actor) : null,
      projectId: projectId || null,
      details: isPlainObject(details) ? clonePlain(details) : {},
      status: 'pending',
      flushedAt: null,
      auditSequence: null,
      auditHash: null,
    };
    outbox.entries.push(entry);
    this.trimAudit();
    this.emit('audit.recorded', { auditId: entry.id, action, outcome, pending: this.pendingAuditCount() });
    return clonePlain(entry);
  }

  trimAudit() {
    const outbox = this.store.runtime.audit;
    if (!outbox) return;
    const overflow = outbox.entries.length - this.maxAuditEntries;
    if (overflow <= 0) return;
    const flushed = outbox.entries.filter((entry) => entry.status === 'flushed').slice(0, overflow);
    if (!flushed.length) return;
    const droppable = new Set(flushed.map((entry) => entry.id));
    outbox.entries = outbox.entries.filter((entry) => !droppable.has(entry.id));
  }

  pendingAuditCount() {
    const entries = this.store.runtime?.audit?.entries;
    if (!Array.isArray(entries)) return 0;
    return entries.filter((entry) => entry.status === 'pending').length;
  }

  auditEntries({ status = null, limit = null } = {}) {
    return this.transaction(() => {
      let entries = this.store.runtime.audit?.entries || [];
      if (status) entries = entries.filter((entry) => entry.status === status);
      if (limit != null) entries = entries.slice(-Math.max(0, Number(limit)));
      return clonePlain(entries);
    });
  }

  persistAudit() {
    try {
      this.store.persist();
      this.auditError = null;
      this.scheduleAuditFlush();
      return true;
    } catch (error) {
      this.auditError = error.message;
      this.emit('audit.persist_failed', { message: error.message });
      return false;
    }
  }

  hasAuditSink() {
    return Boolean(this.audit && typeof this.audit.append === 'function');
  }

  /**
   * Schedule delivery of pending decisions. Delivery is automatic whenever an
   * audit log is configured; this only decides when it runs. Runs are
   * single-flight: a request during a flush is folded into the next pass.
   */
  scheduleAuditFlush({ delayMs = null } = {}) {
    if (!this.autoFlush || this.auditShutdown || this.auditFlushStalled) return false;
    if (!this.hasAuditSink()) return false;
    if (this.pendingAuditCount() === 0) return false;
    if (this.flushScheduled || this.flushPromise || this.flushRetryTimer) {
      this.flushRequested = true;
      return false;
    }
    const delay = delayMs == null ? this.flushDelayMs : Math.max(0, Number(delayMs) || 0);
    this.flushScheduled = true;
    const run = () => {
      this.flushScheduled = false;
      this.flushTimer = null;
      void this.runScheduledAuditFlush();
    };
    if (delay > 0) {
      const timer = setTimeout(run, delay);
      timer?.unref?.();
      this.flushTimer = timer;
    } else {
      queueMicrotask(run);
    }
    return true;
  }

  async runScheduledAuditFlush() {
    if (this.auditShutdown) return null;
    try {
      const result = await this.flushAudit({ audit: this.audit });
      this.auditFlushFailures = 0;
      this.auditFlushStalled = false;
      this.flushRequested = false;
      if (this.pendingAuditCount() > 0) this.scheduleAuditFlush();
      return result;
    } catch (error) {
      this.auditFlushFailures += 1;
      this.auditError = error.message;
      this.flushRequested = false;
      this.auditFlushStalled = this.auditFlushFailures >= this.maxAuditFlushAttempts;
      if (!this.auditShutdown && !this.auditFlushStalled) {
        const backoff = this.flushRetryDelayMs * (2 ** (this.auditFlushFailures - 1));
        const timer = setTimeout(() => {
          this.flushRetryTimer = null;
          void this.runScheduledAuditFlush();
        }, Math.max(0, backoff));
        timer?.unref?.();
        this.flushRetryTimer = timer;
      }
      return null;
    }
  }

  /**
   * Flush pending decisions into the Engineering audit log. Entries are durable
   * in this runtime document before they are flushed, and flushed entries keep
   * the audit sequence and hash so the two logs can be reconciled. Manual
   * flushing stays available; the runtime also calls this automatically.
   *
   * This is a local outbox: it is not an exactly-once distributed delivery
   * guarantee. A flush that fails part-way leaves entries pending, and a
   * re-flush skips entries the audit log already holds under the same eventId.
   */
  async flushAudit({ audit = this.audit, limit = 500 } = {}) {
    const previous = this.flushPromise;
    const run = (async () => {
      if (previous) await previous.catch(() => {});
      const result = await this.flushAuditOnce({ audit, limit });
      this.auditFlushFailures = 0;
      this.auditFlushStalled = false;
      return result;
    })();
    this.flushPromise = run;
    try {
      return await run;
    } finally {
      if (this.flushPromise === run) this.flushPromise = null;
    }
  }

  async flushAuditOnce({ audit = this.audit, limit = 500 } = {}) {
    this.assertUsable();
    const outbox = this.store.runtime.audit;
    if (!outbox) return { flushed: 0, pending: 0, auditAvailable: Boolean(audit) };
    const batchSize = Math.max(1, Number(limit) || 500);
    const pending = outbox.entries.filter((entry) => entry.status === 'pending').slice(0, batchSize);
    if (!pending.length) return { flushed: 0, pending: 0, auditAvailable: Boolean(audit) };
    if (!audit || typeof audit.append !== 'function') {
      throw new EngineeringContractError(
        'flow_audit_unavailable',
        'An Engineering audit log is required to flush Flow audit entries.',
      );
    }
    const existing = new Map();
    if (typeof audit.list === 'function') {
      for (const record of audit.list({})) {
        if (record?.eventId) existing.set(record.eventId, record);
      }
    }
    const settled = [];
    const attempted = [];
    let failure = null;
    for (const entry of pending) {
      const already = existing.get(entry.id);
      if (already) {
        settled.push({ id: entry.id, sequence: already.sequence, hash: already.hash });
        continue;
      }
      attempted.push(entry.id);
      try {
        const record = await audit.append({
          action: entry.action,
          outcome: entry.outcome,
          actor: entry.actor,
          projectId: entry.projectId,
          eventId: entry.id,
          at: Date.parse(entry.at),
          details: entry.details,
        });
        existing.set(entry.id, record);
        settled.push({ id: entry.id, sequence: record.sequence, hash: record.hash });
      } catch (error) {
        failure = error;
        break;
      }
    }
    if (settled.length || failure) {
      this.transaction(() => {
        const flushedAt = this.timestamp();
        for (const result of settled) {
          const entry = this.store.runtime.audit.entries.find((item) => item.id === result.id);
          if (!entry || entry.status === 'flushed') continue;
          entry.status = 'flushed';
          entry.flushedAt = flushedAt;
          entry.auditSequence = result.sequence;
          entry.auditHash = result.hash;
        }
        if (failure) {
          for (const id of attempted) {
            const entry = this.store.runtime.audit.entries
              .find((item) => item.id === id && item.status === 'pending');
            if (!entry) continue;
            entry.flushAttempts = (Number(entry.flushAttempts) || 0) + 1;
            entry.lastFlushError = {
              code: typeof failure.code === 'string' && failure.code ? failure.code : 'audit_append_failed',
              message: String(failure.message || failure),
            };
            entry.lastFlushAttemptAt = flushedAt;
          }
        }
        this.emit(failure ? 'audit.flush_failed' : 'audit.flushed', {
          count: settled.length,
          pending: this.pendingAuditCount(),
        });
      });
    }
    if (failure) {
      throw new EngineeringContractError(
        'flow_audit_flush_failed',
        failure.message || 'The Engineering audit log did not accept the Flow audit entries.',
      );
    }
    return { flushed: settled.length, pending: this.pendingAuditCount(), auditAvailable: true };
  }

  /**
   * Wait until scheduled delivery has settled. Useful for tests and for callers
   * that need the audit chain up to date before reporting.
   */
  async whenAuditIdle({ timeoutMs = 2000, pollMs = 2 } = {}) {
    const deadline = Date.now() + timeoutMs;
    const pause = () => new Promise((resolve) => { setTimeout(resolve, pollMs); });
    while (this.flushPromise || this.flushScheduled || this.flushRetryTimer) {
      if (this.flushPromise) await this.flushPromise.catch(() => {});
      else await pause();
      if (Date.now() > deadline) {
        throw new EngineeringContractError(
          'flow_audit_flush_timeout',
          `Flow audit delivery did not settle within ${timeoutMs}ms.`,
        );
      }
    }
    const pending = this.pendingAuditCount();
    return {
      pending,
      delivered: pending === 0,
      failures: this.auditFlushFailures,
      stalled: this.auditFlushStalled,
    };
  }

  /**
   * Stop automatic delivery, settle anything in flight and make one final
   * attempt. Pending entries are never discarded: they stay durable in the Flow
   * document and the next runtime delivers them.
   */
  async shutdown({ audit = this.audit, limit = 500 } = {}) {
    this.auditShutdown = true;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
      this.flushScheduled = false;
    }
    if (this.flushRetryTimer) {
      clearTimeout(this.flushRetryTimer);
      this.flushRetryTimer = null;
    }
    if (this.flushPromise) await this.flushPromise.catch(() => {});
    let flushed = 0;
    let error = null;
    const before = this.pendingAuditCount();
    if (before > 0) {
      try {
        const result = await this.flushAudit({ audit, limit });
        flushed = result.flushed;
      } catch (failure) {
        error = failure.message;
      }
    }
    const pending = this.pendingAuditCount();
    try {
      this.transaction(() => this.emit('audit.shutdown', { flushed, pending, error }));
    } catch {
      this.emit('audit.shutdown', { flushed, pending, error });
    }
    this.auditShutdown = false;
    return { flushed, pending, durable: pending > 0, closed: pending === 0, error };
  }

  recover() {
    return this.transaction(() => {
      const timestamp = this.now();
      const leasesExpired = this.expireLeases(timestamp);
      const workersStale = this.expireWorkers(timestamp);
      const timersFired = this.fireDueTimers(timestamp);
      const approvalsExpired = this.expireApprovals(timestamp);
      this.emit('runtime.recovered', {
        leasesExpired,
        workersStale,
        timersFired,
        approvalsExpired,
      });
      return { leasesExpired, workersStale, timersFired, approvalsExpired };
    });
  }

  // ---------------------------------------------------------------------
  // Workers and queues
  // ---------------------------------------------------------------------

  registerWorker({
    id = null,
    name = 'Flow worker',
    queues = ['default'],
    concurrency = 1,
    role = 'operator',
    registrationRole = role,
    scopes = [],
    actor = null,
    projectId = null,
  } = {}) {
    this.require('flow.worker.register', { role: registrationRole, actor, projectId });
    const workerId = id ? requiredString(id, 'worker.id') : makeId('flow-worker');
    const normalizedQueues = [...new Set((Array.isArray(queues) ? queues : [queues]).map(normalizeQueueName))];
    const normalizedConcurrency = Number(concurrency);
    if (!Number.isInteger(normalizedConcurrency) || normalizedConcurrency < 1 || normalizedConcurrency > 100) {
      throw new EngineeringContractError('invalid_worker_concurrency', 'Worker concurrency must be an integer from 1 to 100.');
    }
    const normalizedActor = normalizeFlowActor(actor || { kind: 'service', id: workerId, name });
    return this.transaction(() => {
      if (this.store.runtime.workers[workerId]) {
        throw new EngineeringContractError('worker_exists', `Worker ${workerId} is already registered.`);
      }
      const worker = {
        id: workerId,
        name: requiredString(name, 'worker.name'),
        queues: normalizedQueues,
        concurrency: normalizedConcurrency,
        role,
        scopes: Array.isArray(scopes) ? [...scopes] : [],
        status: 'online',
        actor: normalizedActor,
        registeredAt: this.timestamp(),
        lastHeartbeatAt: this.timestamp(),
      };
      this.store.runtime.workers[workerId] = worker;
      this.recordAudit('flow.worker.registered', {
        actor: normalizedActor,
        projectId,
        details: { workerId, queues: worker.queues, concurrency: worker.concurrency, role: worker.role },
      });
      this.emit('worker.registered', { workerId, queues: worker.queues, concurrency: worker.concurrency });
      return clonePlain(worker);
    });
  }

  heartbeat(workerId) {
    const worker = this.worker(workerId);
    this.require('flow.worker.heartbeat', {
      role: worker.role,
      scopes: worker.scopes,
      actor: worker.actor,
    });
    return this.transaction(() => {
      const timestamp = this.now();
      this.expireLeases(timestamp);
      worker.lastHeartbeatAt = toIso(timestamp, 'heartbeat');
      worker.status = 'online';
      let renewed = 0;
      for (const lease of Object.values(this.store.runtime.leases)) {
        if (lease.workerId === workerId && isActiveLease(lease)) {
          lease.lastHeartbeatAt = worker.lastHeartbeatAt;
          lease.expiresAt = toIso(timestamp + this.leaseMs, 'lease.expiresAt');
          renewed += 1;
        }
      }
      this.emit('worker.heartbeat', { workerId, renewed });
      return { worker: clonePlain(worker), renewed };
    });
  }

  enqueueTask({
    id = null,
    queue = 'default',
    workflowId = null,
    stepId = null,
    activity,
    idempotencyKey = null,
    maxAttempts = 3,
    input = {},
    role = 'operator',
    actor = null,
    projectId = null,
  } = {}) {
    this.require('flow.workflow.modify', { role, actor, projectId });
    const taskId = id ? requiredString(id, 'task.id') : makeId('flow-task');
    const queueName = normalizeQueueName(queue);
    if (!Number.isInteger(Number(maxAttempts)) || Number(maxAttempts) < 1) {
      throw new EngineeringContractError('invalid_task_retries', 'maxAttempts must be a positive integer.');
    }
    return this.transaction(() => {
      const existing = this.store.runtime.tasks[taskId]
        || Object.values(this.store.runtime.tasks).find((task) => idempotencyKey && task.idempotencyKey === idempotencyKey);
      if (existing) {
        this.emit('task.duplicate', { taskId: existing.id, workflowId: existing.workflowId, status: existing.status });
        return { duplicate: true, task: clonePlain(existing) };
      }
      const task = {
        id: taskId,
        queue: queueName,
        workflowId,
        stepId,
        activity: requiredString(activity, 'activity'),
        idempotencyKey: idempotencyKey || `${taskId}:${activity}`,
        maxAttempts: Number(maxAttempts),
        attempts: 0,
        status: 'queued',
        leaseId: null,
        input: isPlainObject(input) ? clonePlain(input) : {},
        createdAt: this.timestamp(),
        updatedAt: this.timestamp(),
      };
      this.store.runtime.tasks[task.id] = task;
      this.ensureQueue(queueName).taskIds.push(task.id);
      this.emitQueueDepth(queueName);
      this.emit('task.enqueued', {
        taskId: task.id,
        queue: queueName,
        workflowId,
        depth: this.queueDepthInternal(queueName),
      });
      return { duplicate: false, task: clonePlain(task) };
    });
  }

  claimTask(workerId, { queue = 'default' } = {}) {
    const worker = this.worker(workerId);
    this.require('flow.worker.claim', {
      role: worker.role,
      scopes: worker.scopes,
      actor: worker.actor,
    });
    return this.transaction(() => {
      const timestamp = this.now();
      this.expireLeases(timestamp);
      this.expireWorkers(timestamp);
      if (worker.status !== 'online') {
        this.emit('worker.unavailable', { workerId, status: worker.status });
        return { task: null, lease: null, reason: 'worker_unavailable' };
      }
      const active = this.activeLeaseCount(workerId);
      if (active >= worker.concurrency) {
        this.emit('worker.concurrency_exhausted', { workerId, active, concurrency: worker.concurrency });
        return { task: null, lease: null, reason: 'concurrency_exhausted' };
      }
      const queueName = normalizeQueueName(queue);
      const queueState = this.ensureQueue(queueName);
      const taskId = queueState.taskIds.find((id) => this.store.runtime.tasks[id]?.status === 'queued');
      if (!taskId) return { task: null, lease: null, reason: 'empty' };
      queueState.taskIds = queueState.taskIds.filter((id) => id !== taskId);
      const task = this.store.runtime.tasks[taskId];
      task.attempts += 1;
      task.status = 'leased';
      task.updatedAt = this.timestamp();
      const lease = {
        id: makeId('flow-lease'),
        taskId,
        workerId,
        token: makeId('flow-lease-token'),
        status: 'active',
        acquiredAt: this.timestamp(),
        lastHeartbeatAt: this.timestamp(),
        expiresAt: toIso(timestamp + this.leaseMs, 'lease.expiresAt'),
      };
      task.leaseId = lease.id;
      this.store.runtime.leases[lease.id] = lease;
      this.emitQueueDepth(queueName);
      this.emit('worker.task_claimed', {
        workerId,
        taskId,
        leaseId: lease.id,
        queue: queueName,
        attempt: task.attempts,
        depth: this.queueDepthInternal(queueName),
      });
      return { task: clonePlain(task), lease: clonePlain(lease), reason: null };
    });
  }

  heartbeatTask({ workerId, taskId, leaseToken }) {
    const worker = this.worker(workerId);
    this.require('flow.worker.claim', {
      role: worker.role,
      scopes: worker.scopes,
      actor: worker.actor,
    });
    return this.transaction(() => {
      const { task, lease } = this.requireLease({ workerId, taskId, leaseToken });
      lease.lastHeartbeatAt = this.timestamp();
      lease.expiresAt = toIso(this.now() + this.leaseMs, 'lease.expiresAt');
      task.updatedAt = this.timestamp();
      this.emit('worker.lease_renewed', { workerId, taskId, leaseId: lease.id });
      return clonePlain(lease);
    });
  }

  completeTask({ workerId, taskId, leaseToken, result = null }) {
    const worker = this.worker(workerId);
    this.require('flow.worker.claim', {
      role: worker.role,
      scopes: worker.scopes,
      actor: worker.actor,
    });
    return this.transaction(() => {
      const { task, lease } = this.requireLease({ workerId, taskId, leaseToken });
      task.status = 'completed';
      task.updatedAt = this.timestamp();
      lease.status = 'completed';
      lease.releasedAt = this.timestamp();
      this.append(task.workflowId, 'ActivityCompleted', {
        stepId: task.stepId,
        activity: task.activity,
        attempt: task.attempts,
        result: result == null ? null : clonePlain(result),
      });
      this.emit('task.completed', { workerId, taskId, workflowId: task.workflowId, attempt: task.attempts });
      return clonePlain(task);
    });
  }

  failTask({ workerId, taskId, leaseToken, error = null }) {
    const worker = this.worker(workerId);
    this.require('flow.worker.claim', {
      role: worker.role,
      scopes: worker.scopes,
      actor: worker.actor,
    });
    return this.transaction(() => {
      const { task, lease } = this.requireLease({ workerId, taskId, leaseToken });
      const failure = {
        code: typeof error?.code === 'string' ? error.code : 'activity_failed',
        message: typeof error?.message === 'string' ? error.message : String(error || 'Activity failed.'),
        retryable: error?.retryable !== false,
      };
      lease.status = 'failed';
      lease.releasedAt = this.timestamp();
      task.error = failure;
      task.updatedAt = this.timestamp();
      this.append(task.workflowId, 'ActivityFailed', {
        stepId: task.stepId,
        activity: task.activity,
        attempt: task.attempts,
        error: failure,
      });
      if (failure.retryable && task.attempts < task.maxAttempts) {
        task.status = 'queued';
        this.ensureQueue(task.queue).taskIds.push(task.id);
        this.append(task.workflowId, 'ActivityRetryScheduled', {
          stepId: task.stepId,
          activity: task.activity,
          attempt: task.attempts + 1,
          delayMs: 0,
          errorCode: failure.code,
        });
        this.emit('task.retry_scheduled', { workerId, taskId, attempt: task.attempts + 1 });
      } else {
        task.status = 'failed';
        this.append(task.workflowId, 'WorkflowFailed', {
          stepId: task.stepId,
          activity: task.activity,
          attempts: task.attempts,
          error: failure,
        });
        this.emit('task.failed', { workerId, taskId, error: failure });
      }
      return clonePlain(task);
    });
  }

  shutdownWorker(workerId) {
    const worker = this.worker(workerId);
    this.require('flow.worker.shutdown', {
      role: worker.role,
      scopes: worker.scopes,
      actor: worker.actor,
    });
    return this.transaction(() => {
      worker.status = 'offline';
      worker.lastHeartbeatAt = this.timestamp();
      const released = this.releaseWorkerLeases(workerId, 'worker_shutdown');
      this.recordAudit('flow.worker.shutdown', {
        actor: worker.actor,
        details: { workerId, released },
      });
      this.emit('worker.shutdown', { workerId, released });
      return { worker: clonePlain(worker), released };
    });
  }

  worker(workerId) {
    const worker = this.store.runtime.workers[workerId];
    if (!worker) throw new EngineeringContractError('worker_not_found', `Worker ${workerId} is not registered.`);
    return worker;
  }

  activeLeaseCount(workerId) {
    return Object.values(this.store.runtime.leases)
      .filter((lease) => lease.workerId === workerId && isActiveLease(lease))
      .length;
  }

  releaseWorkerLeases(workerId, reason) {
    let released = 0;
    for (const lease of Object.values(this.store.runtime.leases)) {
      if (lease.workerId === workerId && isActiveLease(lease)) {
        this.releaseLease(lease, reason);
        released += 1;
      }
    }
    return released;
  }

  releaseLease(lease, reason) {
    if (!isActiveLease(lease)) return false;
    const task = this.store.runtime.tasks[lease.taskId];
    lease.status = reason;
    lease.releasedAt = this.timestamp();
    if (!task || task.status !== 'leased') return false;
    task.leaseId = null;
    task.error = { code: reason, message: `Lease ended: ${reason}.`, retryable: true };
    task.updatedAt = this.timestamp();
    this.append(task.workflowId, 'ActivityFailed', {
      stepId: task.stepId,
      activity: task.activity,
      attempt: task.attempts,
      error: task.error,
    });
    if (task.attempts < task.maxAttempts) {
      task.status = 'queued';
      this.ensureQueue(task.queue).taskIds.push(task.id);
      this.emitQueueDepth(task.queue);
      this.append(task.workflowId, 'ActivityRetryScheduled', {
        stepId: task.stepId,
        activity: task.activity,
        attempt: task.attempts + 1,
        delayMs: 0,
        errorCode: reason,
      });
    } else {
      task.status = 'failed';
      this.append(task.workflowId, 'WorkflowFailed', {
        stepId: task.stepId,
        activity: task.activity,
        attempts: task.attempts,
        error: task.error,
      });
    }
    this.emit('worker.lease_expired', {
      workerId: lease.workerId,
      taskId: task.id,
      leaseId: lease.id,
      reason,
      requeued: task.status === 'queued',
    });
    return true;
  }

  expireLeases(nowMs = this.now()) {
    let expired = 0;
    for (const lease of Object.values(this.store.runtime.leases)) {
      if (isActiveLease(lease) && Date.parse(lease.expiresAt) <= nowMs) {
        this.releaseLease(lease, 'lease_expired');
        expired += 1;
      }
    }
    return expired;
  }

  expireWorkers(nowMs = this.now()) {
    let stale = 0;
    for (const worker of Object.values(this.store.runtime.workers)) {
      if (worker.status === 'online' && nowMs - Date.parse(worker.lastHeartbeatAt) > this.heartbeatTimeoutMs) {
        worker.status = 'offline';
        const released = this.releaseWorkerLeases(worker.id, 'worker_stale');
        this.emit('worker.stale', { workerId: worker.id, released });
        stale += 1;
      }
    }
    return stale;
  }

  requireLease({ workerId, taskId, leaseToken }) {
    const task = this.store.runtime.tasks[taskId];
    if (!task) throw new EngineeringContractError('task_not_found', `Task ${taskId} does not exist.`);
    if (task.status !== 'leased' || task.leaseId == null) {
      throw new EngineeringContractError('task_not_leased', `Task ${taskId} is not leased.`);
    }
    const lease = this.store.runtime.leases[task.leaseId];
    if (!lease || lease.workerId !== workerId || lease.token !== leaseToken || !isActiveLease(lease)) {
      throw new EngineeringContractError('lease_mismatch', 'The task lease does not belong to this worker and token.');
    }
    if (Date.parse(lease.expiresAt) <= this.now()) {
      throw new EngineeringContractError('lease_expired', `Task ${taskId} lease has expired.`);
    }
    return { task, lease };
  }

  ensureQueue(name) {
    if (!this.store.runtime.queues[name]) {
      this.store.runtime.queues[name] = { name, taskIds: [] };
    }
    return this.store.runtime.queues[name];
  }

  queueDepthInternal(queue) {
    return this.store.runtime.queues[queue]?.taskIds.filter((id) => this.store.runtime.tasks[id]?.status === 'queued').length || 0;
  }

  emitQueueDepth(queue) {
    this.emit('queue.depth', { queue, depth: this.queueDepthInternal(queue) });
  }

  queueDepth(queue = null) {
    return this.transaction(() => {
      if (queue) return { [queue]: this.queueDepthInternal(queue) };
      return Object.fromEntries(Object.keys(this.store.runtime.queues).map((name) => [name, this.queueDepthInternal(name)]));
    });
  }

  workerHealth(workerId = null) {
    return this.transaction(() => {
      const workers = workerId ? [this.worker(workerId)] : Object.values(this.store.runtime.workers);
      return workers.map((worker) => ({
        ...clonePlain(worker),
        activeLeases: this.activeLeaseCount(worker.id),
        available: worker.status === 'online' && this.activeLeaseCount(worker.id) < worker.concurrency,
      }));
    });
  }

  // ---------------------------------------------------------------------
  // Durable timers
  // ---------------------------------------------------------------------

  scheduleTimer({
    id = null,
    workflowId,
    kind = 'sleep',
    fireAt = null,
    delayMs = null,
    intervalMs = null,
    signalName = null,
    correlationId = null,
    payload = {},
    taskId = null,
    role = 'operator',
    actor = null,
    projectId = null,
  } = {}) {
    this.require('flow.workflow.modify', { role, actor, projectId });
    if (!FLOW_TIMER_KINDS.includes(kind)) {
      throw new EngineeringContractError('invalid_timer_kind', `Unknown timer kind: ${kind}.`);
    }
    if (!this.store.has(workflowId)) {
      throw new EngineeringContractError('workflow_not_found', `Workflow ${workflowId} does not exist.`);
    }
    const timerId = id ? requiredString(id, 'timer.id') : makeId('flow-timer');
    const deadline = fireAt
      ? toIso(fireAt, 'fireAt')
      : toIso(this.now() + Number(delayMs || 0), 'fireAt');
    if (kind === 'recurring' && (!Number.isInteger(Number(intervalMs)) || Number(intervalMs) < 1)) {
      throw new EngineeringContractError('invalid_timer_interval', 'Recurring timers need a positive intervalMs.');
    }
    return this.transaction(() => {
      if (this.store.runtime.timers[timerId]) {
        return { duplicate: true, timer: clonePlain(this.store.runtime.timers[timerId]) };
      }
      const timer = {
        id: timerId,
        workflowId,
        kind,
        fireAt: deadline,
        intervalMs: intervalMs == null ? null : Number(intervalMs),
        signalName,
        correlationId,
        payload: isPlainObject(payload) ? clonePlain(payload) : {},
        taskId,
        status: 'scheduled',
        createdAt: this.timestamp(),
        firedAt: null,
      };
      this.store.runtime.timers[timerId] = timer;
      this.append(workflowId, 'TimerScheduled', {
        timerId,
        kind,
        fireAt: timer.fireAt,
        intervalMs: timer.intervalMs,
        signalName,
        correlationId,
      });
      this.emit('timer.scheduled', { timerId, workflowId, kind, fireAt: timer.fireAt });
      return { duplicate: false, timer: clonePlain(timer) };
    });
  }

  sleep(workflowId, delayMs, options = {}) {
    return this.scheduleTimer({ workflowId, kind: 'sleep', delayMs, ...options });
  }

  scheduleActivityDeadline({ workflowId, taskId, deadlineAt = null, delayMs = null, ...options }) {
    return this.scheduleTimer({
      workflowId,
      kind: 'deadline',
      taskId,
      fireAt: deadlineAt,
      delayMs,
      ...options,
    });
  }

  cancelTimer(timerId, { role = 'operator', actor = null } = {}) {
    this.require('flow.workflow.modify', { role, actor });
    return this.transaction(() => {
      const timer = this.store.runtime.timers[timerId];
      if (!timer) throw new EngineeringContractError('timer_not_found', `Timer ${timerId} does not exist.`);
      if (timer.status !== 'scheduled') return { cancelled: false, timer: clonePlain(timer) };
      timer.status = 'cancelled';
      timer.cancelledAt = this.timestamp();
      this.append(timer.workflowId, 'TimerCancelled', { timerId, kind: timer.kind });
      this.emit('timer.cancelled', { timerId, workflowId: timer.workflowId });
      return { cancelled: true, timer: clonePlain(timer) };
    });
  }

  fireDueTimers(nowMs = this.now()) {
    let fired = 0;
    for (const timer of Object.values(this.store.runtime.timers)) {
      if (timer.status !== 'scheduled' || Date.parse(timer.fireAt) > nowMs) continue;
      timer.status = 'fired';
      timer.firedAt = new Date(nowMs).toISOString();
      this.append(timer.workflowId, 'TimerFired', {
        timerId: timer.id,
        kind: timer.kind,
        signalName: timer.signalName,
        correlationId: timer.correlationId,
        payload: timer.payload,
      });
      if (timer.kind === 'deadline' && timer.taskId && this.store.runtime.tasks[timer.taskId]?.status === 'leased') {
        const lease = this.store.runtime.leases[this.store.runtime.tasks[timer.taskId].leaseId];
        if (lease) this.releaseLease(lease, 'activity_deadline');
      }
      this.emit('timer.fired', { timerId: timer.id, workflowId: timer.workflowId, kind: timer.kind });
      fired += 1;
      if (timer.kind === 'recurring' && timer.intervalMs) {
        timer.status = 'scheduled';
        timer.fireAt = new Date(nowMs + timer.intervalMs).toISOString();
        this.append(timer.workflowId, 'TimerScheduled', {
          timerId: timer.id,
          kind: timer.kind,
          fireAt: timer.fireAt,
          intervalMs: timer.intervalMs,
        });
        this.emit('timer.rescheduled', { timerId: timer.id, fireAt: timer.fireAt });
      }
    }
    return fired;
  }

  // ---------------------------------------------------------------------
  // Signals and approvals
  // ---------------------------------------------------------------------

  sendSignal({
    workflowId,
    id = null,
    name,
    correlationId = null,
    payload = {},
    role = 'operator',
    actor = null,
  } = {}) {
    this.require('flow.signal.send', { role, actor });
    if (!this.store.has(workflowId)) {
      throw new EngineeringContractError('workflow_not_found', `Workflow ${workflowId} does not exist.`);
    }
    const signalId = id ? requiredString(id, 'signal.id') : makeId('flow-signal');
    const signalName = requiredString(name, 'signal.name');
    const dedupeKey = correlationId
      ? `${workflowId}:${signalName}:${correlationId}`
      : signalId;
    return this.transaction(() => {
      const existing = this.store.runtime.signals[signalId]
        || Object.values(this.store.runtime.signals).find((signal) => signal.dedupeKey === dedupeKey);
      if (existing) {
        this.emit('signal.duplicate', { signalId: existing.id, workflowId, name: signalName });
        return { duplicate: true, signal: clonePlain(existing) };
      }
      const signal = {
        id: signalId,
        workflowId,
        name: signalName,
        correlationId,
        dedupeKey,
        payload: isPlainObject(payload) ? clonePlain(payload) : {},
        status: 'received',
        receivedAt: this.timestamp(),
      };
      this.store.runtime.signals[signalId] = signal;
      this.append(workflowId, 'SignalReceived', {
        signalId,
        name: signalName,
        correlationId,
        payload: signal.payload,
      });
      this.emit('signal.received', { signalId, workflowId, name: signalName, correlationId });
      return { duplicate: false, signal: clonePlain(signal) };
    });
  }

  consumeSignal(signalId, { role = 'operator', actor = null } = {}) {
    this.require('flow.workflow.modify', { role, actor });
    return this.transaction(() => {
      const signal = this.store.runtime.signals[signalId];
      if (!signal) throw new EngineeringContractError('signal_not_found', `Signal ${signalId} does not exist.`);
      if (signal.status === 'consumed') return { consumed: false, signal: clonePlain(signal) };
      signal.status = 'consumed';
      signal.consumedAt = this.timestamp();
      this.append(signal.workflowId, 'SignalConsumed', { signalId });
      this.emit('signal.consumed', { signalId, workflowId: signal.workflowId });
      return { consumed: true, signal: clonePlain(signal) };
    });
  }

  requestApproval({
    workflowId,
    id = null,
    name,
    correlationId = null,
    timeoutMs = null,
    expiresAt = null,
    role = 'operator',
    actor = null,
  } = {}) {
    this.require('flow.approval.request', { role, actor });
    if (!this.store.has(workflowId)) {
      throw new EngineeringContractError('workflow_not_found', `Workflow ${workflowId} does not exist.`);
    }
    const approvalId = id ? requiredString(id, 'approval.id') : makeId('flow-approval');
    const approvalName = requiredString(name, 'approval.name');
    const deadline = expiresAt
      ? toIso(expiresAt, 'expiresAt')
      : timeoutMs == null ? null : toIso(this.now() + Number(timeoutMs), 'expiresAt');
    return this.transaction(() => {
      if (this.store.runtime.approvals[approvalId]) {
        return { duplicate: true, approval: clonePlain(this.store.runtime.approvals[approvalId]) };
      }
      const approval = {
        id: approvalId,
        workflowId,
        name: approvalName,
        correlationId,
        status: 'pending',
        requestedAt: this.timestamp(),
        expiresAt: deadline,
        requestedBy: actor ? clonePlain(actor) : null,
        decision: null,
        decisionBy: null,
        decisionAt: null,
      };
      this.store.runtime.approvals[approvalId] = approval;
      this.append(workflowId, 'ApprovalRequested', {
        approvalId,
        name: approvalName,
        correlationId,
        expiresAt: deadline,
      });
      this.emit('approval.requested', { approvalId, workflowId, name: approvalName, expiresAt: deadline });
      return { duplicate: false, approval: clonePlain(approval) };
    });
  }

  decideApproval({
    approvalId,
    decision,
    reason = null,
    role = 'reviewer',
    actor = null,
  }) {
    this.require('flow.approval.decide', { role, actor });
    if (!['approved', 'rejected'].includes(decision)) {
      throw new EngineeringContractError('invalid_approval_decision', 'Approval decision must be approved or rejected.');
    }
    const approval = this.store.runtime.approvals[approvalId];
    if (!approval) throw new EngineeringContractError('approval_not_found', `Approval ${approvalId} does not exist.`);
    if (approval.status !== 'pending') {
      throw new EngineeringContractError('approval_not_pending', `Approval ${approvalId} is ${approval.status}.`);
    }
    if (approval.expiresAt && Date.parse(approval.expiresAt) <= this.now()) {
      this.transaction(() => {
        this.expireApproval(approval);
      });
      throw new EngineeringContractError('approval_expired', `Approval ${approvalId} has expired.`);
    }
    return this.transaction(() => {
      approval.status = decision;
      approval.decision = decision;
      approval.decisionBy = actor ? clonePlain(actor) : null;
      approval.decisionAt = this.timestamp();
      approval.reason = reason;
      this.append(approval.workflowId, decision === 'approved' ? 'ApprovalGranted' : 'ApprovalRejected', {
        approvalId,
        decision,
        reason,
      });
      this.recordAudit(decision === 'approved' ? 'flow.approval.granted' : 'flow.approval.rejected', {
        actor,
        details: {
          approvalId,
          workflowId: approval.workflowId,
          name: approval.name,
          decision,
          reason,
          expiresAt: approval.expiresAt,
        },
      });
      this.emit(`approval.${decision}`, { approvalId, workflowId: approval.workflowId, reason });
      return clonePlain(approval);
    });
  }

  expireApprovals(nowMs = this.now()) {
    let expired = 0;
    for (const approval of Object.values(this.store.runtime.approvals)) {
      if (approval.status === 'pending' && approval.expiresAt && Date.parse(approval.expiresAt) <= nowMs) {
        this.expireApproval(approval);
        expired += 1;
      }
    }
    return expired;
  }

  expireApproval(approval) {
    approval.status = 'expired';
    approval.decision = 'rejected';
    approval.decisionAt = this.timestamp();
    approval.reason = 'expired';
    this.append(approval.workflowId, 'ApprovalRejected', {
      approvalId: approval.id,
      decision: 'expired',
      reason: 'expired',
    });
    this.recordAudit('flow.approval.expired', {
      details: {
        approvalId: approval.id,
        workflowId: approval.workflowId,
        name: approval.name,
        expiresAt: approval.expiresAt,
      },
    });
    this.emit('approval.expired', { approvalId: approval.id, workflowId: approval.workflowId });
  }

  pauseWorkflow(workflowId, { role = 'operator', actor = null } = {}) {
    this.require('flow.workflow.modify', { role, actor });
    return this.transaction(() => {
      const view = this.replay(workflowId);
      if (view.isTerminal) return view;
      if (view.state !== 'PAUSED') this.append(workflowId, 'WorkflowPaused', {});
      this.recordAudit('flow.workflow.paused', { actor, details: { workflowId } });
      this.emit('workflow.paused', { workflowId });
      return this.replay(workflowId);
    });
  }

  resumeWorkflow(workflowId, { role = 'operator', actor = null } = {}) {
    this.require('flow.workflow.modify', { role, actor });
    return this.transaction(() => {
      const view = this.replay(workflowId);
      if (view.state !== 'PAUSED') return view;
      this.append(workflowId, 'WorkflowResumed', {});
      this.recordAudit('flow.workflow.resumed', { actor, details: { workflowId } });
      this.emit('workflow.resumed', { workflowId });
      return this.replay(workflowId);
    });
  }

  cancelWorkflow(workflowId, { role = 'operator', actor = null } = {}) {
    this.require('flow.workflow.cancel', { role, actor });
    return this.transaction(() => {
      const view = this.replay(workflowId);
      if (view.isTerminal) return view;
      for (const approval of Object.values(this.store.runtime.approvals)) {
        if (approval.workflowId === workflowId && approval.status === 'pending') {
          approval.status = 'cancelled';
          approval.decision = 'cancelled';
          approval.decisionAt = this.timestamp();
          approval.reason = 'workflow_cancelled';
          this.append(workflowId, 'ApprovalRejected', {
            approvalId: approval.id,
            decision: 'cancelled',
            reason: 'workflow_cancelled',
          });
        }
      }
      if (view.state !== 'CANCEL_REQUESTED') this.append(workflowId, 'CancellationRequested', {});
      this.append(workflowId, 'WorkflowCancelled', {});
      this.recordAudit('flow.workflow.cancelled', { actor, details: { workflowId } });
      this.emit('workflow.cancelled', { workflowId });
      return this.replay(workflowId);
    });
  }

  replay(workflowId) {
    const workflow = this.store.get(workflowId);
    if (!workflow) throw new EngineeringContractError('workflow_not_found', `Workflow ${workflowId} does not exist.`);
    return replayWorkflow(workflow.history);
  }

  workflow(workflowId) {
    return this.store.get(workflowId);
  }

  // ---------------------------------------------------------------------
  // Child workflows
  // ---------------------------------------------------------------------

  async startChildWorkflow({
    parentWorkflowId,
    childWorkflowId = null,
    type,
    version = 1,
    input = {},
    role = 'operator',
    actor = null,
  } = {}) {
    this.require('flow.workflow.modify', { role, actor });
    if (!this.engine) throw new EngineeringContractError('flow_engine_unavailable', 'A Flow engine is required for child workflows.');
    if (this.engine.store !== this.store) {
      throw new EngineeringContractError(
        'flow_store_mismatch',
        'Child workflows need an engine and runtime that share one FlowStore so creation and the parent relationship commit atomically.',
      );
    }
    const parent = this.store.get(parentWorkflowId);
    if (!parent) throw new EngineeringContractError('workflow_not_found', `Parent workflow ${parentWorkflowId} does not exist.`);
    if (replayWorkflow(parent.history).isTerminal) {
      throw new EngineeringContractError('parent_terminal', `Parent workflow ${parentWorkflowId} is terminal.`);
    }
    const childId = childWorkflowId || makeId('flow-child');
    // One local transaction: the child record, the parent relationship and the
    // parent history event are written by a single persist, so a storage
    // failure cannot leave a child workflow without its parent link.
    return this.transaction(() => {
      const child = this.engine.createWorkflow({
        id: childId,
        type,
        version,
        input,
        actor,
        persist: false,
      });
      this.store.runtime.children[childId] = {
        id: childId,
        parentWorkflowId,
        childWorkflowId: childId,
        status: 'running',
        createdAt: this.timestamp(),
      };
      this.append(parentWorkflowId, 'ChildWorkflowStarted', {
        childWorkflowId: childId,
        type,
        version,
      });
      this.recordAudit('flow.child.started', {
        actor,
        details: { parentWorkflowId, childWorkflowId: childId, type, version },
      });
      this.emit('child.started', { parentWorkflowId, childWorkflowId: childId, type });
      return { relationship: clonePlain(this.store.runtime.children[childId]), child };
    });
  }

  finishChildWorkflow({
    parentWorkflowId,
    childWorkflowId,
    status,
    error = null,
    role = 'operator',
    actor = null,
  }) {
    this.require('flow.workflow.modify', { role, actor });
    if (!['completed', 'failed'].includes(status)) {
      throw new EngineeringContractError('invalid_child_status', 'Child status must be completed or failed.');
    }
    return this.transaction(() => {
      const relation = this.store.runtime.children[childWorkflowId];
      if (!relation || relation.parentWorkflowId !== parentWorkflowId) {
        throw new EngineeringContractError('child_not_found', `Child ${childWorkflowId} is not attached to ${parentWorkflowId}.`);
      }
      if (relation.status !== 'running') return clonePlain(relation);
      relation.status = status;
      relation.completedAt = this.timestamp();
      if (status === 'completed') {
        this.append(parentWorkflowId, 'ChildWorkflowCompleted', { childWorkflowId });
        this.recordAudit('flow.child.completed', {
          actor,
          details: { parentWorkflowId, childWorkflowId },
        });
        this.emit('child.completed', { parentWorkflowId, childWorkflowId });
      } else {
        relation.error = error ? clonePlain(error) : { code: 'child_failed', message: 'Child workflow failed.' };
        this.append(parentWorkflowId, 'ChildWorkflowFailed', {
          childWorkflowId,
          error: relation.error,
        });
        this.append(parentWorkflowId, 'WorkflowFailed', {
          childWorkflowId,
          error: relation.error,
        });
        this.recordAudit('flow.child.failed', {
          outcome: 'failure',
          actor,
          details: { parentWorkflowId, childWorkflowId, error: relation.error },
        });
        this.emit('child.failed', { parentWorkflowId, childWorkflowId, error: relation.error });
      }
      return clonePlain(relation);
    });
  }

  // ---------------------------------------------------------------------
  // Saga compensation
  // ---------------------------------------------------------------------

  createSaga({
    id = null,
    workflowId,
    steps,
    role = 'operator',
    actor = null,
  } = {}) {
    this.require('flow.workflow.modify', { role, actor });
    if (!this.store.has(workflowId)) {
      throw new EngineeringContractError('workflow_not_found', `Workflow ${workflowId} does not exist.`);
    }
    if (!Array.isArray(steps) || !steps.length) {
      throw new EngineeringContractError('invalid_saga_steps', 'A saga needs at least one step.');
    }
    const sagaId = id || makeId('flow-saga');
    const normalizedSteps = steps.map((step, index) => ({
      stepId: requiredString(step.stepId, `steps[${index}].stepId`),
      activity: requiredString(step.activity, `steps[${index}].activity`),
      compensationActivity: requiredString(step.compensationActivity, `steps[${index}].compensationActivity`),
      forwardStatus: step.forwardStatus || 'completed',
      compensationStatus: 'pending',
      attempts: 0,
      error: null,
    }));
    return this.transaction(() => {
      if (this.store.runtime.sagas[sagaId]) {
        throw new EngineeringContractError('saga_exists', `Saga ${sagaId} already exists.`);
      }
      const saga = {
        id: sagaId,
        workflowId,
        status: 'running',
        steps: normalizedSteps,
        createdAt: this.timestamp(),
        completedAt: null,
      };
      this.store.runtime.sagas[sagaId] = saga;
      this.emit('saga.created', { sagaId, workflowId, steps: normalizedSteps.length });
      return clonePlain(saga);
    });
  }

  recordForwardStep({ sagaId, stepId, status = 'completed', result = null, role = 'operator', actor = null } = {}) {
    this.require('flow.workflow.modify', { role, actor });
    return this.transaction(() => {
      const saga = this.saga(sagaId);
      const step = saga.steps.find((item) => item.stepId === stepId);
      if (!step) throw new EngineeringContractError('saga_step_not_found', `Saga step ${stepId} does not exist.`);
      step.forwardStatus = status;
      step.result = result == null ? null : clonePlain(result);
      this.emit('saga.forward_step', { sagaId, stepId, status });
      return clonePlain(saga);
    });
  }

  async compensateSaga({
    sagaId,
    activities = {},
    role = 'operator',
    actor = null,
  } = {}) {
    this.require('flow.saga.compensate', { role, actor });
    const saga = this.saga(sagaId);
    if (saga.status === 'compensated') return this.sagaReport(saga);
    saga.status = 'compensating';
    this.emit('saga.compensating', { sagaId, workflowId: saga.workflowId });
    this.save();

    const ordered = [...saga.steps].reverse().filter((step) => step.forwardStatus === 'completed');
    for (const step of ordered) {
      if (step.compensationStatus === 'compensated') continue;
      step.compensationStatus = 'compensating';
      step.attempts += 1;
      step.error = null;
      this.append(saga.workflowId, 'CompensationStarted', {
        sagaId,
        stepId: step.stepId,
        compensationActivity: step.compensationActivity,
        attempt: step.attempts,
      });
      this.emit('saga.compensation_started', { sagaId, stepId: step.stepId, attempt: step.attempts });
      this.save();

      try {
        const handler = activities[step.compensationActivity];
        if (typeof handler !== 'function') {
          throw new FlowActivityError(
            'compensation_unavailable',
            `No compensation handler is registered for ${step.compensationActivity}.`,
          );
        }
        const result = await handler({
          sagaId,
          workflowId: saga.workflowId,
          stepId: step.stepId,
          compensationActivity: step.compensationActivity,
          attempt: step.attempts,
          idempotencyKey: `${sagaId}:${step.stepId}:compensation`,
        });
        step.compensationStatus = 'compensated';
        step.compensatedAt = this.timestamp();
        step.result = result == null ? null : clonePlain(result);
        this.append(saga.workflowId, 'CompensationCompleted', {
          sagaId,
          stepId: step.stepId,
          compensationActivity: step.compensationActivity,
        });
        this.emit('saga.compensation_completed', { sagaId, stepId: step.stepId });
      } catch (error) {
        step.compensationStatus = 'failed';
        step.error = {
          code: typeof error?.code === 'string' ? error.code : 'compensation_failed',
          message: typeof error?.message === 'string' ? error.message : String(error || 'Compensation failed.'),
        };
        this.append(saga.workflowId, 'CompensationFailed', {
          sagaId,
          stepId: step.stepId,
          compensationActivity: step.compensationActivity,
          error: step.error,
        });
        this.emit('saga.compensation_failed', { sagaId, stepId: step.stepId, error: step.error });
      }
      this.save();
    }

    const failed = saga.steps.filter((step) => step.forwardStatus === 'completed' && step.compensationStatus !== 'compensated');
    saga.status = failed.length ? 'partial' : 'compensated';
    saga.completedAt = this.timestamp();
    this.recordAudit('flow.saga.finished', {
      outcome: failed.length ? 'partial' : 'success',
      actor,
      details: {
        sagaId,
        workflowId: saga.workflowId,
        status: saga.status,
        compensatedSteps: saga.steps
          .filter((step) => step.forwardStatus === 'completed' && step.compensationStatus === 'compensated')
          .map((step) => step.stepId),
        uncompensatedSteps: failed.map((step) => step.stepId),
      },
    });
    this.emit('saga.finished', { sagaId, status: saga.status, uncompensated: failed.length });
    this.save();
    return this.sagaReport(saga);
  }

  resumeCompensation(options = {}) {
    return this.compensateSaga(options);
  }

  async recoverSagas({ activities = {}, role = 'admin', actor = null } = {}) {
    const reports = [];
    for (const saga of Object.values(this.store.runtime.sagas)) {
      if (saga.status === 'compensating' || saga.status === 'partial') {
        reports.push(await this.compensateSaga({ sagaId: saga.id, activities, role, actor }));
      }
    }
    return reports;
  }

  sagaReport(saga) {
    const completed = saga.steps.filter((step) => step.forwardStatus === 'completed');
    const compensated = completed.filter((step) => step.compensationStatus === 'compensated');
    const uncompensated = completed.filter((step) => step.compensationStatus !== 'compensated');
    return {
      sagaId: saga.id,
      workflowId: saga.workflowId,
      status: saga.status,
      compensatedSteps: compensated.map((step) => step.stepId),
      uncompensatedSteps: uncompensated.map((step) => step.stepId),
      partial: uncompensated.length > 0,
      steps: clonePlain(saga.steps),
    };
  }

  saga(sagaId) {
    const saga = this.store.runtime.sagas[sagaId];
    if (!saga) throw new EngineeringContractError('saga_not_found', `Saga ${sagaId} does not exist.`);
    return saga;
  }

  events({ type = null, limit = null } = {}) {
    return this.transaction(() => {
      let events = type
        ? this.store.runtime.events.filter((event) => event.type === type)
        : this.store.runtime.events;
      if (limit != null) events = events.slice(-Math.max(0, Number(limit)));
      return clonePlain(events);
    });
  }

  timestamp() {
    return new Date(this.now()).toISOString();
  }
}
