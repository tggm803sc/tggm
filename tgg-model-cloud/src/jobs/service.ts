import path from "node:path";
import { promises as fs } from "node:fs";
import { ensureDir, newId, nowIso, readJson, readJsonLines, writeJsonAtomic } from "../core/fsx.ts";
import { badRequest, conflict, notFound } from "../core/errors.ts";
import type { AuditLog } from "../security/audit.ts";
import { WORKFLOWS } from "./workflows.ts";
import type { JobLogLine, JobRecord, JobStatus, WorkflowKind } from "./types.ts";
import type { AppContext } from "../app.ts";

class CancelledError extends Error {
  constructor() {
    super("Job cancelled");
    this.name = "CancelledError";
  }
}

export interface CreateJobInput {
  workflow: WorkflowKind;
  input: Record<string, unknown>;
  actor: { actor: string; role: string };
}

const TERMINAL: JobStatus[] = ["completed", "failed", "cancelled"];

export class JobService {
  private readonly dir: string;
  private readonly getContext: () => AppContext;
  private readonly audit: AuditLog;
  private readonly jobs = new Map<string, JobRecord>();
  private readonly queue: string[] = [];
  private readonly cancelled = new Set<string>();
  private readonly waiters = new Map<string, Array<() => void>>();
  private loopRunning = false;

  constructor(deps: { dataDir: string; getContext: () => AppContext; audit: AuditLog }) {
    this.dir = path.join(deps.dataDir, "jobs");
    this.getContext = deps.getContext;
    this.audit = deps.audit;
  }

  async init(): Promise<{ jobs: number; resumed: number }> {
    await ensureDir(this.dir);
    await this.load();
    const resumed = await this.recover();
    return { jobs: this.jobs.size, resumed: resumed.length };
  }

  list(options: { status?: string; workflow?: string; limit?: number } = {}): JobRecord[] {
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 500);
    return [...this.jobs.values()]
      .filter((job) => (options.status ? job.status === options.status : true))
      .filter((job) => (options.workflow ? job.workflow === options.workflow : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  get(id: string): JobRecord {
    const job = this.jobs.get(id);
    if (!job) throw notFound(`Job ${id} not found`);
    return job;
  }

  stats(): { total: number; byStatus: Record<string, number>; queued: number } {
    const byStatus: Record<string, number> = {};
    for (const job of this.jobs.values()) byStatus[job.status] = (byStatus[job.status] ?? 0) + 1;
    return { total: this.jobs.size, byStatus, queued: this.queue.length };
  }

  async create(request: CreateJobInput): Promise<JobRecord> {
    const definition = WORKFLOWS[request.workflow];
    if (!definition) throw badRequest(`Unknown workflow "${String(request.workflow)}"`);
    const input = definition.validate(request.input ?? {});
    const timestamp = nowIso();
    const job: JobRecord = {
      id: newId("job"),
      workflow: request.workflow,
      input,
      status: "queued",
      progress: 0,
      steps: definition.steps.map((step) => ({ id: step.id, label: step.label, status: "pending", attempts: 0 })),
      createdAt: timestamp,
      updatedAt: timestamp,
      requestedBy: { actor: request.actor.actor, role: request.actor.role },
      resumeCount: 0,
    };
    this.jobs.set(job.id, job);
    await this.persist(job);
    await this.log(job, "info", "Job queued", { workflow: job.workflow });
    await this.audit.append({
      actor: request.actor.actor,
      role: request.actor.role,
      action: "job.created",
      target: job.id,
      meta: { workflow: job.workflow, input },
    });
    this.queue.push(job.id);
    this.kick();
    return clone(job);
  }

  async cancel(id: string, actor: { actor: string; role: string }): Promise<JobRecord> {
    const job = this.jobs.get(id);
    if (!job) throw notFound(`Job ${id} not found`);
    if (TERMINAL.includes(job.status)) throw conflict(`Job is already ${job.status}`);
    this.cancelled.add(id);
    if (job.status === "queued" || job.status === "interrupted") {
      job.status = "cancelled";
      job.finishedAt = nowIso();
      job.updatedAt = nowIso();
      await this.persist(job);
      await this.log(job, "warn", "Job cancelled before it started");
      this.resolveWaiters(job);
    }
    await this.audit.append({ actor: actor.actor, role: actor.role, action: "job.cancelled", target: id });
    return clone(job);
  }

  async logs(id: string, limit = 200): Promise<JobLogLine[]> {
    this.get(id);
    return readJsonLines<JobLogLine>(this.logFile(id), Math.min(Math.max(limit, 1), 2000));
  }

  /** Reload from disk and requeue anything that was running when the process stopped. */
  async recover(): Promise<JobRecord[]> {
    await this.load();
    const recovered: JobRecord[] = [];
    for (const job of this.jobs.values()) {
      if (job.status === "running" || job.status === "interrupted") {
        job.status = "interrupted";
        for (const step of job.steps) {
          if (step.status === "running") {
            step.status = "pending";
            step.error = "Interrupted by a process restart";
            step.finishedAt = undefined;
          }
        }
        job.resumeCount += 1;
        job.updatedAt = nowIso();
        await this.persist(job);
        await this.log(job, "warn", "Recovered an interrupted job; resuming from the first incomplete step");
        recovered.push(job);
      }
      if ((job.status === "interrupted" || job.status === "queued") && !this.queue.includes(job.id)) {
        this.queue.push(job.id);
      }
    }
    if (recovered.length > 0) {
      await this.audit.append({
        actor: "system",
        role: "system",
        action: "job.recovered",
        target: recovered.map((job) => job.id).join(","),
        meta: { count: recovered.length },
      });
    }
    this.kick();
    return recovered.map((job) => clone(job));
  }

  async waitForCompletion(id: string, timeoutMs = 15_000): Promise<JobRecord> {
    const existing = this.jobs.get(id);
    if (!existing) throw notFound(`Job ${id} not found`);
    if (TERMINAL.includes(existing.status)) return clone(existing);
    return new Promise<JobRecord>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Timed out waiting for job ${id} (status ${this.jobs.get(id)?.status ?? "unknown"})`));
      }, timeoutMs);
      const check = () => {
        const job = this.jobs.get(id);
        if (!job) {
          cleanup();
          reject(notFound(`Job ${id} not found`));
          return;
        }
        if (TERMINAL.includes(job.status)) {
          cleanup();
          resolve(clone(job));
        }
      };
      const cleanup = () => {
        clearTimeout(timer);
        const list = this.waiters.get(id) ?? [];
        this.waiters.set(id, list.filter((entry) => entry !== check));
      };
      const list = this.waiters.get(id) ?? [];
      list.push(check);
      this.waiters.set(id, list);
      check();
    });
  }

  private kick(): void {
    if (this.loopRunning) return;
    this.loopRunning = true;
    void this.loop()
      .catch(() => undefined)
      .finally(() => {
        this.loopRunning = false;
        if (this.queue.length > 0) this.kick();
      });
  }

  private async loop(): Promise<void> {
    while (this.queue.length > 0) {
      const id = this.queue.shift();
      if (!id) break;
      const job = this.jobs.get(id);
      if (!job) continue;
      if (this.cancelled.has(id) || job.status === "cancelled") {
        job.status = "cancelled";
        job.updatedAt = nowIso();
        job.finishedAt = job.finishedAt ?? nowIso();
        await this.persist(job);
        this.resolveWaiters(job);
        continue;
      }
      await this.runJob(job);
    }
  }

  private async runJob(job: JobRecord): Promise<void> {
    const definition = WORKFLOWS[job.workflow];
    if (!definition) {
      job.status = "failed";
      job.error = `Workflow ${job.workflow} is not registered`;
      await this.persist(job);
      return;
    }
    job.status = "running";
    job.startedAt = job.startedAt ?? nowIso();
    job.updatedAt = nowIso();
    job.error = undefined;
    await this.persist(job);
    await this.log(job, "info", `Job started (${job.workflow})`, { resumeCount: job.resumeCount });

    const previous: Record<string, unknown> = { input: job.input };
    for (const step of job.steps) {
      if (step.status === "completed" && step.result !== undefined) previous[step.id] = step.result;
    }

    let currentStepId: string | null = null;
    try {
      for (const stepDefinition of definition.steps) {
        if (this.cancelled.has(job.id)) throw new CancelledError();
        const step = job.steps.find((entry) => entry.id === stepDefinition.id);
        if (!step) throw new Error(`Step ${stepDefinition.id} is missing from the job record`);
        if (step.status === "completed") continue;
        currentStepId = step.id;
        step.status = "running";
        step.startedAt = nowIso();
        step.attempts += 1;
        job.updatedAt = nowIso();
        await this.persist(job);
        await this.log(job, "info", `Step started: ${step.label}`);

        const result = await stepDefinition.run(
          {
            app: this.getContext(),
            jobId: job.id,
            input: job.input,
            attempt: step.attempts,
            actor: job.requestedBy,
            log: async (message, meta) => {
              await this.log(job, "info", message, meta);
            },
            throwIfCancelled: () => {
              if (this.cancelled.has(job.id)) throw new CancelledError();
            },
          },
          previous,
        );

        previous[step.id] = result;
        step.status = "completed";
        step.finishedAt = nowIso();
        step.result = result;
        step.error = undefined;
        job.progress = Number((job.steps.filter((entry) => entry.status === "completed").length / job.steps.length).toFixed(4));
        job.updatedAt = nowIso();
        await this.persist(job);
        await this.log(job, "info", `Step completed: ${step.label}`);
      }

      job.status = "completed";
      job.progress = 1;
      job.finishedAt = nowIso();
      job.updatedAt = nowIso();
      const stepResults: Record<string, unknown> = {};
      for (const step of job.steps) stepResults[step.id] = step.result;
      job.result = {
        steps: stepResults,
        output: job.steps[job.steps.length - 1]?.result ?? null,
      };
      await this.persist(job);
      await this.log(job, "info", "Job completed");
      await this.audit.append({
        actor: job.requestedBy.actor,
        role: job.requestedBy.role,
        action: "job.completed",
        target: job.id,
        meta: { workflow: job.workflow, steps: job.steps.length },
      });
    } catch (error) {
      const cancelled = error instanceof CancelledError || this.cancelled.has(job.id);
      job.status = cancelled ? "cancelled" : "failed";
      job.error = cancelled ? "Job cancelled" : (error as Error).message;
      job.finishedAt = nowIso();
      job.updatedAt = nowIso();
      if (currentStepId) {
        const step = job.steps.find((entry) => entry.id === currentStepId);
        if (step && step.status === "running") {
          step.status = cancelled ? "skipped" : "failed";
          step.error = job.error;
          step.finishedAt = nowIso();
        }
      }
      await this.persist(job);
      await this.log(job, cancelled ? "warn" : "error", cancelled ? "Job cancelled" : `Job failed: ${job.error}`);
      await this.audit.append({
        actor: job.requestedBy.actor,
        role: job.requestedBy.role,
        action: cancelled ? "job.cancelled" : "job.failed",
        target: job.id,
        outcome: cancelled ? "denied" : "failure",
        meta: { workflow: job.workflow, error: job.error },
      });
    } finally {
      this.resolveWaiters(job);
    }
  }

  private resolveWaiters(job: JobRecord): void {
    const list = this.waiters.get(job.id) ?? [];
    this.waiters.set(job.id, []);
    for (const waiter of list) waiter();
  }

  private async load(): Promise<void> {
    let entries: string[];
    try {
      entries = await fs.readdir(this.dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.endsWith(".json")) continue;
      if (entry.startsWith(".")) continue;
      const record = await readJson<JobRecord>(path.join(this.dir, entry));
      if (record && typeof record.id === "string") this.jobs.set(record.id, record);
    }
  }

  private async persist(job: JobRecord): Promise<void> {
    await ensureDir(this.dir);
    await writeJsonAtomic(path.join(this.dir, `${job.id}.json`), job);
  }

  private async log(job: JobRecord, level: JobLogLine["level"], message: string, meta?: Record<string, unknown>): Promise<void> {
    const line: JobLogLine = { at: nowIso(), level, message, meta };
    await fs.appendFile(this.logFile(job.id), `${JSON.stringify(line)}\n`, { mode: 0o600 });
  }

  private logFile(id: string): string {
    return path.join(this.dir, `${id}.log.jsonl`);
  }
}

function clone(job: JobRecord): JobRecord {
  return JSON.parse(JSON.stringify(job)) as JobRecord;
}
