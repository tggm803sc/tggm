import path from "node:path";
import { promises as fs } from "node:fs";
import { ensureDir, newId, nowIso, readJson, writeJsonAtomic } from "../core/fsx.ts";
import { badRequest, conflict, notFound } from "../core/errors.ts";
import type { ModelRegistry } from "../registry/store.ts";
import type { VersionRecord } from "../registry/types.ts";
import type { RuntimeManager } from "../runtimes/index.ts";
import { embedText } from "../runtimes/builtin.ts";
import type { AuditLog } from "../security/audit.ts";

export const ENVIRONMENTS = ["lab", "staging", "production"] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

export type DeploymentStatus = "idle" | "active" | "pending-infrastructure" | "failed" | "rolled-back";

export interface DeploymentModelRef {
  modelId: string;
  modelName: string;
  version: string;
  sha256: string;
  format: string;
  runtimeHint: string | null;
  runtimeModel: string | null;
}

export interface HealthCheck {
  id: string;
  label: string;
  ok: boolean;
  required: boolean;
  detail: string;
}

export interface HealthReport {
  ok: boolean;
  checkedAt: string;
  modelName: string;
  version: string;
  checks: HealthCheck[];
}

export interface DeploymentHistoryEntry {
  id: string;
  at: string;
  by: string;
  action: "promote" | "rollback" | "health-check";
  status: DeploymentStatus;
  modelName: string | null;
  version: string | null;
  note: string;
}

export interface DeploymentRecord {
  environment: Environment;
  status: DeploymentStatus;
  /** The version currently serving traffic in this environment, if any. */
  model: DeploymentModelRef | null;
  /** A promoted version that has not passed its health gate yet. Never serves traffic. */
  candidate: DeploymentModelRef | null;
  previous: DeploymentModelRef | null;
  health: HealthReport | null;
  updatedAt: string;
  history: DeploymentHistoryEntry[];
}

export interface DeploymentActor {
  actor: string;
  role: string;
  ip?: string;
}

export class DeploymentService {
  private readonly dir: string;
  private readonly registry: ModelRegistry;
  private readonly runtimes: RuntimeManager;
  private readonly audit: AuditLog;
  private readonly records = new Map<Environment, DeploymentRecord>();

  constructor(deps: { dataDir: string; registry: ModelRegistry; runtimes: RuntimeManager; audit: AuditLog }) {
    this.dir = path.join(deps.dataDir, "deployments");
    this.registry = deps.registry;
    this.runtimes = deps.runtimes;
    this.audit = deps.audit;
  }

  async init(): Promise<void> {
    await ensureDir(this.dir);
    for (const environment of ENVIRONMENTS) {
      const record = await readJson<DeploymentRecord>(this.file(environment));
      this.records.set(environment, record ?? this.emptyRecord(environment));
    }
  }

  list(): DeploymentRecord[] {
    return ENVIRONMENTS.map((environment) => this.records.get(environment) ?? this.emptyRecord(environment));
  }

  get(environment: string): DeploymentRecord {
    this.assertEnvironment(environment);
    return this.records.get(environment as Environment) ?? this.emptyRecord(environment as Environment);
  }

  async promote(environment: string, ref: string, actor: DeploymentActor): Promise<DeploymentRecord> {
    this.assertEnvironment(environment);
    const env = environment as Environment;
    const { model, version } = this.registry.resolve(ref);
    const record = this.get(env);
    const candidate: DeploymentModelRef = {
      modelId: model.id,
      modelName: model.name,
      version: version.version,
      sha256: version.sha256,
      format: version.format,
      runtimeHint: version.runtimeHint,
      runtimeModel: version.runtimeModel,
    };
    const health = await this.buildHealth(env, candidate);
    record.health = health;
    if (health.ok) {
      const previousActive = record.model && record.model.version !== candidate.version ? record.model : record.previous;
      record.previous = previousActive;
      record.model = candidate;
      record.candidate = null;
      record.status = "active";
    } else {
      // A failed promotion must never take a healthy active deployment offline.
      record.candidate = candidate;
      record.status = versionSuspicious(health) ? "failed" : "pending-infrastructure";
    }
    record.updatedAt = nowIso();
    record.history.push({
      id: newId("dep"),
      at: record.updatedAt,
      by: actor.actor,
      action: "promote",
      status: record.status,
      modelName: model.name,
      version: version.version,
      note: health.ok
        ? "Health probe passed; deployment is active."
        : `Health probe failed: ${health.checks.filter((check) => !check.ok).map((check) => check.id).join(", ")}. ${record.model ? `Active version ${record.model.modelName}@${record.model.version} was left in place.` : "Nothing was activated."}`,
    });
    await this.persist(record);
    await this.audit.append({
      actor: actor.actor,
      role: actor.role,
      action: "deployment.promote",
      target: `${env}:${model.name}@${version.version}`,
      outcome: health.ok ? "success" : "denied",
      ip: actor.ip,
      meta: { status: record.status, health: health.checks },
    });
    return record;
  }

  async rollback(environment: string, actor: DeploymentActor): Promise<DeploymentRecord> {
    this.assertEnvironment(environment);
    const env = environment as Environment;
    const record = this.get(env);
    if (!record.previous) throw conflict(`Environment ${env} has no previous deployment to roll back to`);
    const target = record.previous;
    record.model = target;
    record.candidate = null;
    record.previous = null;
    const health = await this.buildHealth(env, target);
    record.health = health;
    record.status = health.ok ? "active" : "pending-infrastructure";
    record.updatedAt = nowIso();
    record.history.push({
      id: newId("dep"),
      at: record.updatedAt,
      by: actor.actor,
      action: "rollback",
      status: record.status,
      modelName: target.modelName,
      version: target.version,
      note: health.ok ? "Rolled back to the previous deployment." : "Rolled back, but the previous deployment is not currently healthy.",
    });
    await this.persist(record);
    await this.audit.append({
      actor: actor.actor,
      role: actor.role,
      action: "deployment.rollback",
      target: `${env}:${target.modelName}@${target.version}`,
      outcome: health.ok ? "success" : "denied",
      ip: actor.ip,
      meta: { status: record.status },
    });
    return record;
  }

  async health(environment: string, actor?: DeploymentActor): Promise<HealthReport> {
    this.assertEnvironment(environment);
    const env = environment as Environment;
    const record = this.get(env);
    const target = record.candidate ?? record.model;
    if (!target) {
      return { ok: false, checkedAt: nowIso(), modelName: "", version: "", checks: [{ id: "deployment", label: "Deployment", ok: false, required: true, detail: "Nothing is deployed to this environment yet." }] };
    }
    const report = await this.buildHealth(env, target);
    record.health = report;
    if (record.candidate) {
      // A health check never promotes a candidate on its own; it only reports readiness.
      record.status = versionSuspicious(report) ? "failed" : "pending-infrastructure";
    } else {
      record.status = report.ok ? "active" : "pending-infrastructure";
    }
    record.updatedAt = nowIso();
    record.history.push({
      id: newId("dep"),
      at: record.updatedAt,
      by: actor?.actor ?? "system",
      action: "health-check",
      status: record.status,
      modelName: target.modelName,
      version: target.version,
      note: record.candidate
        ? report.ok ? "Candidate is healthy and awaiting an explicit promotion." : "Candidate health probe failed; the active version is unchanged."
        : report.ok ? "Health probe passed." : "Health probe failed.",
    });
    await this.persist(record);
    return report;
  }

  private async buildHealth(env: Environment, candidate: DeploymentModelRef): Promise<HealthReport> {
    const checks: HealthCheck[] = [];
    const found = this.registry.getVersion(candidate.modelId, candidate.version);
    checks.push({
      id: "artifact-present",
      label: "Artifact present",
      ok: Boolean(found),
      required: true,
      detail: found ? `${found.record.filename} (${found.record.format})` : "Version is no longer in the registry.",
    });
    let verified = false;
    if (found) {
      const verifiedVersion = await this.registry.verify(candidate.modelId, candidate.version);
      verified = verifiedVersion.status === "verified";
      checks.push({
        id: "artifact-integrity",
        label: "SHA-256 checksum",
        ok: verified,
        required: true,
        detail: verified ? `${verifiedVersion.sha256.slice(0, 16)}… matches the recorded digest` : `Status is ${verifiedVersion.status}`,
      });
    }
    const runtime = found ? await this.runtimes.runtimeStatusFor(found.record) : null;
    checks.push({
      id: "runtime-ready",
      label: "Runtime ready",
      ok: runtime?.ready === true,
      required: true,
      detail: runtime?.reason ?? "No runtime could be resolved.",
    });
    if (runtime?.runtime === "ollama") {
      const descriptor = await this.runtimes.descriptor("ollama");
      const runtimeModel = candidate.runtimeModel;
      const installed = descriptor?.models ?? [];
      const mapped = runtimeModel ? installed.includes(runtimeModel) : installed.length > 0;
      checks.push({
        id: "runtime-model",
        label: "Runtime model installed",
        ok: mapped,
        required: false,
        detail: runtimeModel ? `Looking for ${runtimeModel}; installed: ${installed.length}` : "No runtimeModel mapping; the adapter will use the request model.",
      });
    }
    if (runtime?.runtime === "builtin-embedding") {
      const vector = embedText("deployment health probe");
      checks.push({
        id: "inference-smoke",
        label: "Inference smoke test",
        ok: vector.length === 256 && vector.some((value) => value !== 0),
        required: true,
        detail: "Ran the embedded lexical probe locally.",
      });
    }
    if (runtime?.runtime === "builtin-classifier") {
      const labeled = this.registry.listDatasets().some((dataset) => dataset.labels.length >= 2);
      checks.push({
        id: "inference-smoke",
        label: "Inference smoke test",
        ok: labeled,
        required: true,
        detail: labeled ? "A labeled dataset is available for training." : "Register a labeled dataset so the classifier can train locally.",
      });
    }
    const ok = checks.filter((check) => check.required).every((check) => check.ok);
    return { ok, checkedAt: nowIso(), modelName: candidate.modelName, version: candidate.version, checks };
  }

  private emptyRecord(environment: Environment): DeploymentRecord {
    return {
      environment,
      status: "idle",
      model: null,
      candidate: null,
      previous: null,
      health: null,
      updatedAt: nowIso(),
      history: [],
    };
  }

  private assertEnvironment(environment: string): void {
    if (!(ENVIRONMENTS as readonly string[]).includes(environment)) {
      throw badRequest(`Unknown environment "${environment}". Expected one of: ${ENVIRONMENTS.join(", ")}`);
    }
  }

  private file(environment: Environment): string {
    return path.join(this.dir, `${environment}.json`);
  }

  private async persist(record: DeploymentRecord): Promise<void> {
    this.records.set(record.environment, record);
    await ensureDir(this.dir);
    await writeJsonAtomic(this.file(record.environment), record);
  }
}

function versionSuspicious(report: HealthReport): boolean {
  return report.checks.some((check) => (check.id === "artifact-integrity" || check.id === "artifact-present") && !check.ok);
}

export async function ensureDeploymentsDir(dir: string): Promise<void> {
  await fs.mkdir(path.join(dir, "deployments"), { recursive: true });
}

export function assertDeployableTarget(registry: ModelRegistry, ref: string): VersionRecord {
  const { version } = registry.resolve(ref);
  if (version.status === "corrupt" || version.status === "missing") {
    throw notFound(`Version ${ref} is ${version.status} and cannot be deployed`);
  }
  return version;
}
