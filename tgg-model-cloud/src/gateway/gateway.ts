import { newId, nowIso } from "../core/fsx.ts";
import { HttpError, badRequest, unavailable } from "../core/errors.ts";
import type { Capability, ModelRecord, VersionRecord } from "../registry/types.ts";
import type { ModelRegistry } from "../registry/store.ts";
import type { RuntimeManager } from "../runtimes/index.ts";
import { unavailableFromRuntime } from "../runtimes/index.ts";
import { RuntimeUnavailableError } from "../runtimes/types.ts";
import type { ClassifyResult, EmbedResult, TextGenerateResult } from "../runtimes/types.ts";
import type { AuditLog } from "../security/audit.ts";

export interface CallerContext {
  actor: string;
  role: string;
  ip?: string;
}

export interface GatewayEnvelope<T> {
  requestId: string;
  capability: Capability;
  createdAt: string;
  model: string | null;
  runtimeModel: string | null;
  adapter: string;
  simulated: boolean;
  latencyMs: number;
  output: T;
  note?: string;
  usage?: Record<string, number>;
}

export interface RuntimeVersionView extends VersionRecord {
  runtime: { status: string; runtime: string | null; ready: boolean; reason: string } | null;
}

export interface ModelView extends Omit<ModelRecord, "versions"> {
  versions: RuntimeVersionView[];
}

export class ModelGateway {
  private readonly registry: ModelRegistry;
  private readonly runtimes: RuntimeManager;
  private readonly audit: AuditLog;

  constructor(deps: { registry: ModelRegistry; runtimes: RuntimeManager; audit: AuditLog }) {
    this.registry = deps.registry;
    this.runtimes = deps.runtimes;
    this.audit = deps.audit;
  }

  async inventory(): Promise<ModelView[]> {
    const models = this.registry.list();
    const views: ModelView[] = [];
    for (const model of models) {
      const versions: RuntimeVersionView[] = [];
      for (const version of model.versions) {
        versions.push({ ...version, runtime: await this.runtimes.runtimeStatusFor(version) });
      }
      views.push({ ...model, versions });
    }
    return views;
  }

  async generateText(
    input: { model?: string | null; prompt: string; maxTokens?: number; temperature?: number },
    caller: CallerContext,
  ): Promise<GatewayEnvelope<TextGenerateResult>> {
    const started = Date.now();
    const requestId = newId("req");
    try {
      const result = await this.runtimes.generateText({
        prompt: input.prompt,
        model: input.model ?? null,
        maxTokens: clampNumber(input.maxTokens, 1, 4096, 256),
        temperature: clampNumber(input.temperature, 0, 2, 0.2),
      });
      const resolved = this.maybeResolve(input.model);
      await this.audit.append({
        actor: caller.actor,
        role: caller.role,
        action: "gateway.text.generate",
        target: input.model ?? result.model,
        outcome: "success",
        ip: caller.ip,
        meta: { requestId, adapter: result.adapter, simulated: result.simulated, latencyMs: result.latencyMs },
      });
      return {
        requestId,
        capability: "text.generate",
        createdAt: nowIso(),
        model: resolved ? `${resolved.model.name}@${resolved.version.version}` : null,
        runtimeModel: result.model,
        adapter: result.adapter,
        simulated: result.simulated,
        latencyMs: result.latencyMs,
        output: result,
        note: result.note,
        usage: result.usage,
      };
    } catch (error) {
      await this.recordFailure(caller, requestId, "gateway.text.generate", input.model, error, started);
      throw toHttpError(error);
    }
  }

  async embed(
    input: { input: string[]; model?: string | null },
    caller: CallerContext,
  ): Promise<GatewayEnvelope<EmbedResult>> {
    const started = Date.now();
    const requestId = newId("req");
    try {
      const result = await this.runtimes.embed(input);
      const resolved = this.maybeResolve(input.model);
      await this.audit.append({
        actor: caller.actor,
        role: caller.role,
        action: "gateway.text.embed",
        target: input.model ?? "builtin-lexical-v1",
        outcome: "success",
        ip: caller.ip,
        meta: { requestId, adapter: result.adapter, count: result.embeddings.length, latencyMs: result.latencyMs },
      });
      return {
        requestId,
        capability: "text.embed",
        createdAt: nowIso(),
        model: resolved ? `${resolved.model.name}@${resolved.version.version}` : null,
        runtimeModel: result.model,
        adapter: result.adapter,
        simulated: result.simulated,
        latencyMs: result.latencyMs,
        output: result,
        note: result.note,
      };
    } catch (error) {
      await this.recordFailure(caller, requestId, "gateway.text.embed", input.model, error, started);
      throw toHttpError(error);
    }
  }

  async classify(
    input: { text: string; datasetId: string; model?: string | null },
    caller: CallerContext,
  ): Promise<GatewayEnvelope<ClassifyResult>> {
    const started = Date.now();
    const requestId = newId("req");
    try {
      const result = await this.runtimes.classify(input);
      await this.audit.append({
        actor: caller.actor,
        role: caller.role,
        action: "gateway.text.classify",
        target: input.datasetId,
        outcome: "success",
        ip: caller.ip,
        meta: { requestId, label: result.label, confidence: result.confidence, latencyMs: result.latencyMs },
      });
      return {
        requestId,
        capability: "text.classify",
        createdAt: nowIso(),
        model: null,
        runtimeModel: result.model,
        adapter: result.adapter,
        simulated: result.simulated,
        latencyMs: result.latencyMs,
        output: result,
        note: result.note,
      };
    } catch (error) {
      await this.recordFailure(caller, requestId, "gateway.text.classify", input.datasetId, error, started);
      throw toHttpError(error);
    }
  }

  async unsupported(
    capability: Capability,
    caller: CallerContext,
    target?: string,
  ): Promise<never> {
    const descriptors = await this.runtimes.descriptors();
    await this.audit.append({
      actor: caller.actor,
      role: caller.role,
      action: `gateway.${capability}`,
      target,
      outcome: "denied",
      ip: caller.ip,
      meta: { reason: "no local runtime" },
    });
    throw unavailable(`No local runtime can serve ${capability}. Model Cloud will not fabricate output.`, {
      capability,
      remediation: [
        "A compatible local runtime and artifact must be installed on this host.",
        "Model Cloud never downloads weights or calls a hosted inference API implicitly.",
      ],
      runtimes: descriptors
        .filter((descriptor) => descriptor.capabilities.includes(capability))
        .map((descriptor) => ({ id: descriptor.id, status: descriptor.status, reason: descriptor.reason })),
      simulatedFallbackAvailable: false,
    });
  }

  private maybeResolve(ref?: string | null): { model: ModelRecord; version: VersionRecord } | null {
    if (!ref) return null;
    try {
      return this.registry.resolve(ref);
    } catch {
      return null;
    }
  }

  private async recordFailure(
    caller: CallerContext,
    requestId: string,
    action: string,
    target: string | null | undefined,
    error: unknown,
    started: number,
  ): Promise<void> {
    await this.audit.append({
      actor: caller.actor,
      role: caller.role,
      action,
      target: target ?? undefined,
      outcome: "failure",
      ip: caller.ip,
      meta: {
        requestId,
        latencyMs: Date.now() - started,
        code: error instanceof RuntimeUnavailableError ? "awaiting_infrastructure" : (error as Error).name,
        message: (error as Error).message,
      },
    });
  }
}

function clampNumber(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  if (error instanceof RuntimeUnavailableError) return unavailableFromRuntime(error);
  if (error instanceof Error && error.message.startsWith("Cannot train")) return badRequest(error.message);
  return new HttpError(500, "internal_error", (error as Error).message);
}
