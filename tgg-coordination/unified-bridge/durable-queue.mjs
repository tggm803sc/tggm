/**
 * TGG Durable Task Queue & Persistent Job Recovery
 * Persists workers and tasks to disk (JSON) so jobs survive restarts without paid databases.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export class DurableTaskQueue {
  constructor({ stateFile } = {}) {
    this.stateFile = stateFile || null;
    this.workers = new Map();
    this.tasks = new Map();
    this.recoveredJobs = [];

    if (this.stateFile) {
      mkdirSync(dirname(this.stateFile), { recursive: true });
      this._loadAndRecover();
    }
  }

  _loadAndRecover() {
    if (!this.stateFile || !existsSync(this.stateFile)) return;
    const raw = readFileSync(this.stateFile, 'utf8');
    if (!raw.trim()) return;
    const data = JSON.parse(raw);

    for (const w of data.workers || []) {
      w.status = 'idle';
      this.workers.set(w.id, w);
    }

    for (const t of data.tasks || []) {
      if (t.status === 'in_progress') {
        t.status = 'queued';
        t.assignedWorkerId = null;
        t.recoveryCount = (t.recoveryCount || 0) + 1;
        t.updatedAt = new Date().toISOString();
        this.recoveredJobs.push(t.id);
      }
      this.tasks.set(t.id, t);
    }

    if (this.recoveredJobs.length > 0) {
      this._persist();
    }
  }

  _persist() {
    if (!this.stateFile) return;
    const tmp = `${this.stateFile}.tmp`;
    const payload = {
      workers: Array.from(this.workers.values()),
      tasks: Array.from(this.tasks.values()),
      savedAt: new Date().toISOString(),
    };
    writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    renameSync(tmp, this.stateFile);
  }

  registerWorker({ id, name, platform = 'android', capabilities = [] }) {
    if (!name) throw new Error('Worker name is required');
    const workerId = id || `worker-${randomUUID().slice(0, 8)}`;
    const record = {
      id: workerId,
      name,
      platform,
      capabilities: Array.isArray(capabilities) ? capabilities : [],
      status: 'idle',
      lastHeartbeat: new Date().toISOString(),
    };
    if (this.workers.has(workerId)) throw new Error('Worker already registered');
    this.workers.set(workerId, record);
    this._persist();
    return record;
  }

  enqueueTask({ title, targetPlatform = 'any', requiredCapabilities = [], payload = {} }) {
    if (!title) throw new Error('Task title is required');
    const taskId = `task-${randomUUID().slice(0, 8)}`;
    const task = {
      id: taskId,
      title,
      targetPlatform,
      requiredCapabilities,
      payload,
      status: 'queued',
      assignedWorkerId: null,
      recoveryCount: 0,
      result: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.tasks.set(taskId, task);
    this._persist();
    return task;
  }

  claimNextTask(workerId) {
    const worker = this.workers.get(workerId);
    if (!worker) throw new Error(`Unknown worker: ${workerId}`);
    if (worker.status !== 'idle') return null;

    for (const task of this.tasks.values()) {
      if (task.status !== 'queued') continue;
      if (task.targetPlatform !== 'any' && task.targetPlatform !== worker.platform) continue;
      const hasCaps = task.requiredCapabilities.every((cap) => worker.capabilities.includes(cap));
      if (!hasCaps) continue;

      task.status = 'in_progress';
      task.assignedWorkerId = workerId;
      task.updatedAt = new Date().toISOString();
      worker.status = 'busy';
      this._persist();
      return task;
    }
    return null;
  }

  completeTask(taskId, { workerId, ok = true, output = '' }) {
    const task = this.tasks.get(taskId);
    if (!task) throw new Error(`Unknown task: ${taskId}`);
    if (task.status !== 'in_progress' || !workerId || task.assignedWorkerId !== workerId) {
      throw new Error('Task is not assigned to this worker');
    }
    task.status = ok ? 'completed' : 'failed';
    task.result = { ok, output };
    task.updatedAt = new Date().toISOString();

    if (task.assignedWorkerId && this.workers.has(task.assignedWorkerId)) {
      this.workers.get(task.assignedWorkerId).status = 'idle';
    }
    this._persist();
    return task;
  }

  getSnapshot() {
    return {
      workers: Array.from(this.workers.values()),
      tasks: Array.from(this.tasks.values()),
      recoveredJobs: [...this.recoveredJobs],
    };
  }
}
