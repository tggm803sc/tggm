import { nowIso, pathExists, writeJsonAtomic } from "../core/fsx.ts";
import { badRequest, notFound, unavailable } from "../core/errors.ts";
import type { Config } from "../config.ts";
import type { Capability, ModelRecord, VersionRecord } from "../registry/types.ts";
import type { ModelRegistry } from "../registry/store.ts";
import { HashedCentroidClassifier, embedText, EMBEDDING_DIMENSIONS } from "./builtin.ts";
import { OllamaRuntime } from "./ollama.ts";
import { LlamaCppRuntime } from "./llamacpp.ts";
import type { LlamaCandidate } from "./llamacpp.ts";
import { EMPTY_PROVIDER_CONFIG, ExternalProviderRuntime, loadProviderConfig } from "./external.ts";
import type {
  ClassifyRequest,
  ClassifyResult,
  EmbedResult,
  RuntimeDescriptor,
  TextGenerateRequest,
  TextGenerateResult,
} from "./types.ts";
import { RuntimeUnavailableError } from "./types.ts";

const DESCRIPTOR_TTL_MS = 5000;
const MAX_EMBED_INPUTS = 64;
const MAX_EMBED_CHARS = 8000;

export interface ResolvedModel {
  model: ModelRecord;
  version: VersionRecord | null;
}

export class RuntimeManager {
  readonly ollama: OllamaRuntime;
  readonly llamacpp: LlamaCppRuntime;
  private readonly config: Config;
  private readonly registry: ModelRegistry;
  private providers: ExternalProviderRuntime[] = [];
  private cache: RuntimeDescriptor[] | null = null;
  private cacheAt = 0;
  private readonly classifiers = new Map<string, HashedCentroidClassifier>();

  constructor(config: Config, registry: ModelRegistry) {
    this.config = config;
    this.registry = registry;
    this.ollama = new OllamaRuntime(config.ollamaUrl);
    this.llamacpp = new LlamaCppRuntime({
      bin: config.llamaCppBin,
      candidates: () => this.ggufCandidates(),
    });
  }

  async init(): Promise<void> {
    if (!(await pathExists(this.config.providerConfigPath))) {
      await writeJsonAtomic(this.config.providerConfigPath, EMPTY_PROVIDER_CONFIG);
    }
    const providerConfig = await loadProviderConfig(this.config.providerConfigPath);
    this.providers = providerConfig.providers.map((entry) => new ExternalProviderRuntime(entry));
  }

  async descriptors(force = false): Promise<RuntimeDescriptor[]> {
    if (!force && this.cache && Date.now() - this.cacheAt < DESCRIPTOR_TTL_MS) return this.cache;
    const [ollama, llamacpp] = await Promise.all([this.ollama.probe(), this.llamacpp.probe()]);
    const builtins: RuntimeDescriptor[] = [
      {
        id: "builtin-embedding",
        label: "Built-in lexical embedding",
        status: "available",
        capabilities: ["text.embed"],
        reason: `Deterministic ${EMBEDDING_DIMENSIONS}-dimension hashed lexical embedding. Real local computation, not a neural model.`,
        checkedAt: nowIso(),
        models: ["builtin-lexical-v1"],
      },
      {
        id: "builtin-classifier",
        label: "Built-in hashed-centroid classifier",
        status: "available",
        capabilities: ["text.classify"],
        reason: "Trains locally on a registered dataset with a label field. No network calls.",
        checkedAt: nowIso(),
        models: this.registry.listDatasets().map((dataset) => dataset.id),
      },
    ];
    this.cache = [ollama, llamacpp, ...this.providers.map((provider) => provider.probe()), ...builtins];
    this.cacheAt = Date.now();
    return this.cache;
  }

  async resourceDescriptors(force = false): Promise<RuntimeDescriptor[]> {
    const descriptors = await this.descriptors(force);
    if (!descriptors.some((entry) => entry.id === "ollama" && entry.status === "available")) return descriptors;
    const loadedModels = await this.ollama.probeResources();
    return descriptors.map((entry) => entry.id === "ollama"
      ? { ...entry, detail: { ...entry.detail, loadedModels } }
      : entry);
  }

  async descriptor(id: string): Promise<RuntimeDescriptor | null> {
    return (await this.descriptors()).find((entry) => entry.id === id) ?? null;
  }

  async runtimeStatusFor(version: VersionRecord, fresh = false): Promise<{ status: string; runtime: string | null; ready: boolean; reason: string }> {
    if (version.runtimeHint === "builtin-embedding") {
      return { status: "available", runtime: "builtin-embedding", ready: true, reason: "Served by the built-in lexical embedder." };
    }
    if (version.runtimeHint === "builtin-classifier") {
      return { status: "available", runtime: "builtin-classifier", ready: true, reason: "Served by the built-in classifier (needs a labeled dataset at call time)." };
    }
    const descriptors = await this.descriptors(fresh);
    const match = descriptors.find((entry) => entry.id === (version.runtimeHint ?? ""));
    if (match?.id === "ollama" && match.status === "available") {
      const runtimeModel = version.runtimeModel;
      const installed = runtimeModel && match.models?.some((model) => ollamaTag(model) === ollamaTag(runtimeModel));
      if (!installed) {
        return {
          status: "awaiting-infrastructure",
          runtime: match.id,
          ready: false,
          reason: runtimeModel
            ? `Ollama model "${runtimeModel}" is not installed.`
            : "Set runtimeModel to the installed Ollama tag for this version.",
        };
      }
    }
    if (match) {
      return {
        status: match.status,
        runtime: match.id,
        ready: match.status === "available",
        reason: match.reason,
      };
    }
    const fallback = descriptors.find((entry) => entry.status === "available" && entry.capabilities.includes("text.generate"));
    if (version.format === "gguf" && fallback) {
      return { status: fallback.status, runtime: fallback.id, ready: true, reason: fallback.reason };
    }
    return {
      status: "unmapped",
      runtime: null,
      ready: false,
      reason: "No runtime hint is set for this artifact. Set runtimeHint/runtimeModel so the gateway knows how to serve it.",
    };
  }

  async generateText(request: TextGenerateRequest): Promise<TextGenerateResult> {
    if (!request.prompt || !request.prompt.trim()) throw badRequest("prompt is required");
    if (request.prompt.length > 200_000) throw badRequest("prompt exceeds 200000 characters");
    const resolved = this.resolveOptional(request.model);
    const hint = resolved?.version?.runtimeHint ?? null;
    const descriptors = await this.descriptors();

    if (hint === "ollama") {
      return this.ollama.generate(request, resolved?.version?.runtimeModel ?? null);
    }
    if (hint === "llamacpp") {
      return this.llamacpp.generate(request, this.candidateFor(resolved?.version ?? null));
    }
    if (hint === "external") {
      const provider = this.providers.find((entry) => entry.probe().status === "available");
      if (provider) return provider.generate(request, resolved?.version?.runtimeModel ?? null);
      throw this.awaiting("text.generate", "The selected version is configured for an external provider, but no provider is enabled.", descriptors);
    }
    if (hint === "builtin-embedding" || hint === "builtin-classifier") {
      throw this.awaiting("text.generate", `Version ${resolved?.version?.version} is not a generative model.`, descriptors);
    }

    const ollama = descriptors.find((entry) => entry.id === "ollama");
    if (ollama?.status === "available") {
      return this.ollama.generate(request, resolved?.version?.runtimeModel ?? null);
    }
    const llama = descriptors.find((entry) => entry.id === "llamacpp");
    if (llama?.status === "available") {
      return this.llamacpp.generate(request, this.candidateFor(resolved?.version ?? null));
    }
    for (const provider of this.providers) {
      if (provider.probe().status === "available") {
        return provider.generate(request, resolved?.version?.runtimeModel ?? null);
      }
    }
    if (this.config.enableSimulated) {
      return {
        text: "[SIMULATED] No local runtime is available. This text was generated by the explicitly enabled simulation adapter, not a model.",
        model: "echo-simulated",
        adapter: "echo-simulated",
        simulated: true,
        latencyMs: 0,
        note: "Simulated output was explicitly enabled with TGG_ENABLE_SIMULATED=1.",
      };
    }
    throw this.awaiting(
      "text.generate",
      "No local text-generation runtime is available. Model Cloud will not fabricate output.",
      descriptors,
    );
  }

  async embed(input: { input: string[]; model?: string | null }): Promise<EmbedResult> {
    if (!Array.isArray(input.input) || input.input.length === 0) throw badRequest("input must be a non-empty array of strings");
    if (input.input.length > MAX_EMBED_INPUTS) throw badRequest(`At most ${MAX_EMBED_INPUTS} inputs per request`);
    for (const text of input.input) {
      if (typeof text !== "string" || !text.trim()) throw badRequest("Every embedding input must be a non-empty string");
      if (text.length > MAX_EMBED_CHARS) throw badRequest(`Embedding input exceeds ${MAX_EMBED_CHARS} characters`);
    }
    const resolved = this.resolveOptional(input.model);
    if (resolved?.version?.runtimeHint === "ollama" && resolved.version.runtimeModel) {
      return this.ollama.embed(input.input, resolved.version.runtimeModel);
    }
    const started = Date.now();
    return {
      embeddings: input.input.map((text) => embedText(text)),
      dimensions: EMBEDDING_DIMENSIONS,
      adapter: "builtin-embedding",
      simulated: false,
      latencyMs: Date.now() - started,
      model: resolved ? `${resolved.model.name}@${resolved.version?.version ?? "none"}` : "builtin-lexical-v1",
      note: "Hashed lexical embedding: real local vector arithmetic, not a neural model.",
    };
  }

  async classify(request: ClassifyRequest): Promise<ClassifyResult> {
    if (!request.text || !request.text.trim()) throw badRequest("text is required");
    if (!request.datasetId) throw badRequest("datasetId is required: the classifier trains on registered rows");
    const started = Date.now();
    const { dataset, rows } = await this.registry.readDataset(request.datasetId, 5000);
    const examples = rows
      .map((row) => ({
        text: String(row.text ?? row.input ?? row.prompt ?? row.sentence ?? ""),
        label: String(row.label ?? row.class ?? row.target ?? ""),
      }))
      .filter((example) => example.text.trim() && example.label.trim());
    if (examples.length === 0) {
      throw badRequest(`Dataset ${dataset.name} needs rows with a "text" field and a "label" field`);
    }
    let classifier = this.classifiers.get(dataset.sha256);
    if (!classifier) {
      classifier = new HashedCentroidClassifier().train(examples);
      this.classifiers.set(dataset.sha256, classifier);
    }
    const prediction = classifier.predict(request.text);
    return {
      label: prediction.label,
      confidence: prediction.confidence,
      scores: prediction.scores,
      adapter: "builtin-classifier",
      simulated: false,
      latencyMs: Date.now() - started,
      model: `dataset:${dataset.name}`,
      trainingRows: prediction.trainingRows,
      note: "Locally trained hashed-centroid classifier. Training and inference stay on this machine.",
    };
  }

  async smoke(): Promise<{ ok: boolean; checks: Array<{ name: string; ok: boolean; required: boolean; detail: string }> }> {
    const descriptors = await this.descriptors(true);
    const vector = embedText("model cloud health probe");
    const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    const checks = [
      {
        name: "builtin-embedding",
        ok: vector.length === EMBEDDING_DIMENSIONS && magnitude > 0.9 && magnitude < 1.1,
        required: true,
        detail: `dimension=${vector.length} magnitude=${magnitude.toFixed(3)}`,
      },
      {
        name: "registry",
        ok: true,
        required: true,
        detail: `${this.registry.stats().models} models / ${this.registry.stats().datasets} datasets`,
      },
      ...descriptors
        .filter((descriptor) => descriptor.id !== "builtin-embedding")
        .map((descriptor) => ({
          name: descriptor.id,
          ok: descriptor.status === "available",
          required: false,
          detail: descriptor.reason,
        })),
    ];
    return { ok: checks.filter((check) => check.required).every((check) => check.ok), checks };
  }

  async shutdown(): Promise<void> {
    await this.llamacpp.stop();
  }

  private async ggufCandidates(): Promise<LlamaCandidate[]> {
    const candidates: LlamaCandidate[] = [];
    for (const model of this.registry.list()) {
      for (const version of model.versions) {
        if (version.format !== "gguf") continue;
        if (version.status === "corrupt" || version.status === "missing") continue;
        candidates.push({
          ref: `${model.name}@${version.version}`,
          path: this.registry.blobAbsolute(version.blobPath),
          filename: version.filename,
        });
      }
    }
    return candidates;
  }

  private candidateFor(version: VersionRecord | null): LlamaCandidate | null {
    if (!version) return null;
    const model = this.registry.list().find((entry) => entry.versions.some((candidate) => candidate.sha256 === version.sha256));
    if (!model) return null;
    return {
      ref: `${model.name}@${version.version}`,
      path: this.registry.blobAbsolute(version.blobPath),
      filename: version.filename,
    };
  }

  private resolveOptional(ref?: string | null): ResolvedModel | null {
    if (!ref) return null;
    try {
      const resolved = this.registry.resolve(ref);
      return { model: resolved.model, version: resolved.version };
    } catch (error) {
      if (error instanceof Error && error.name === "HttpError") throw error;
      throw notFound(`Unknown model reference "${ref}"`);
    }
  }

  private awaiting(capability: Capability, reason: string, descriptors: RuntimeDescriptor[]): RuntimeUnavailableError {
    const remediation = descriptors
      .filter((descriptor) => descriptor.capabilities.includes(capability) && descriptor.install)
      .flatMap((descriptor) => descriptor.install?.steps ?? []);
    return new RuntimeUnavailableError(
      capability,
      reason,
      remediation.length > 0
        ? remediation
        : [
            "Install a local runtime (Ollama or llama.cpp) on this host and re-run the runtime probe.",
            "Model Cloud never downloads weights or calls a hosted inference API unless an operator configures one explicitly.",
          ],
      descriptors,
    );
  }
}

export function unavailableFromRuntime(error: RuntimeUnavailableError) {
  return unavailable(error.message, {
    capability: error.capability,
    remediation: error.remediation,
    runtimes: error.runtimes.map((descriptor) => ({
      id: descriptor.id,
      status: descriptor.status,
      reason: descriptor.reason,
    })),
    simulatedFallbackAvailable: false,
  });
}

function ollamaTag(model: string): string {
  // An untagged reference uses latest. A colon in the registry host can be a port.
  return model.slice(model.lastIndexOf("/") + 1).includes(":") ? model : `${model}:latest`;
}
