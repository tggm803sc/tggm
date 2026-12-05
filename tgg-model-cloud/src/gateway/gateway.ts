import { newId, nowIso } from "../core/fsx.ts";
import { HttpError, badRequest, unavailable } from "../core/errors.ts";
import { CAPABILITIES } from "../registry/types.ts";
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

export interface CapabilityReadiness {
  capability: Capability;
  available: boolean;
  runtimes: Array<{ id: string; status: string; reason: string }>;
  readyModels: Array<{ ref: string; model: string; version: string; adapter: string }>;
}

export interface InferenceRequest {
  capability: Capability;
  model?: string | null;
  input: Record<string, unknown>;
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

  /**
   * One contract for every capability. This is the endpoint the Universal AI
   * Bridge and the TGG systems call: they name a capability and an input, and
   * Model Cloud resolves the runtime or refuses honestly. It never invents a
   * backend and never becomes a second registry.
   */
  async infer(request: InferenceRequest, caller: CallerContext): Promise<GatewayEnvelope<unknown>> {
    const { capability, model } = request;
    const input = request.input ?? {};
    switch (capability) {
      case "text.generate":
        return this.generateText(
          {
            model: model ?? null,
            prompt: typeof input.prompt === "string" ? input.prompt : "",
            maxTokens: typeof input.maxTokens === "number" ? input.maxTokens : undefined,
            temperature: typeof input.temperature === "number" ? input.temperature : undefined,
          },
          caller,
        );
      case "text.embed": {
        const raw = input.input;
        const list = Array.isArray(raw)
          ? raw.filter((entry): entry is string => typeof entry === "string")
          : typeof raw === "string"
            ? [raw]
            : null;
        if (!list) throw badRequest('text.embed requires "input" as a string or an array of strings');
        return this.embed({ input: list, model: model ?? null }, caller);
      }
      case "text.classify":
        return this.classify(
          {
            text: typeof input.text === "string" ? input.text : "",
            datasetId: typeof input.datasetId === "string" ? input.datasetId : "",
            model: model ?? null,
          },
          caller,
        );
      case "image.generate":
      case "audio.transcribe":
      case "audio.synthesize":
      case "multimodal.understand":
        return this.unsupported(capability, caller, model ?? capability);
      default:
        throw badRequest(`Unsupported capability "${String(capability)}"`);
    }
  }

  /** Real readiness per capability, computed from descriptors and registered versions. */
  async capabilityCatalog(): Promise<CapabilityReadiness[]> {
    const descriptors = await this.runtimes.descriptors();
    const models = await this.inventory();
    return CAPABILITIES.map((capability) => {
      const runtimes = descriptors
        .filter((descriptor) => descriptor.capabilities.includes(capability))
        .map((descriptor) => ({ id: descriptor.id, status: descriptor.status, reason: descriptor.reason }));
      const readyModels: CapabilityReadiness["readyModels"] = [];
      for (const model of models) {
        if (!model.capabilities.includes(capability)) continue;
        for (const version of model.versions) {
          if (!version.runtime?.ready) continue;
          readyModels.push({
            ref: `${model.name}@${version.version}`,
            model: model.name,
            version: version.version,
            adapter: version.runtime.runtime ?? "unknown",
          });
        }
      }
      return {
        capability,
        available: readyModels.length > 0 || runtimes.some((runtime) => runtime.status === "available"),
        runtimes,
        readyModels,
      };
    });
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
